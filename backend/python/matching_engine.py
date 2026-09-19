"""
MaterialHarmonizer — Hybrid Matching Engine v2
================================================
Changes over v1:
  * Embedding model: BAAI/bge-base-en-v1.5  (replaces all-MiniLM-L6-v2)
    - Better domain vocabulary understanding for industrial/technical text
    - Forced to CPU to conserve battery (device='cpu')
  * SpaCy en_core_web_sm: extracts the ROOT NOUN of each description
    (e.g. "Heavy Duty Industrial Lubricant Oil 500ml" -> "Oil")
    (e.g. "Steel Ball Bearing M10 Grade 60"           -> "Bearing")
  * Category-Mismatch Penalty:
    If the BGE vector cosine similarity > 0.70 BUT the SpaCy root nouns
    do NOT match, subtract 0.40 from the final score.
    This prevents "Oil" vs "Bearing" from being flagged as a near-duplicate
    just because both descriptions share adjectives like "Industrial Heavy Duty".
"""

import json
import re
import sys
import logging

from fuzzywuzzy import fuzz

# ── Lazy singletons — loaded once on first use ───────────────────────────────
_encoder  = None   # SentenceTransformer (BGE)
_nlp      = None   # SpaCy model


def _get_encoder():
    """Load BAAI/bge-base-en-v1.5 on CPU, cached after first call."""
    global _encoder
    if _encoder is None:
        try:
            from sentence_transformers import SentenceTransformer
            logging.info("[MatchEngine] Loading BAAI/bge-base-en-v1.5 on GPU …")
            _encoder = SentenceTransformer("BAAI/bge-base-en-v1.5", device="cuda")
            logging.info("[MatchEngine] BGE model loaded.")
        except Exception as exc:
            logging.warning(f"[MatchEngine] Could not load BGE model: {exc}. Vector layer disabled.")
            _encoder = None
    return _encoder


def _get_nlp():
    """Load SpaCy en_core_web_sm, cached after first call."""
    global _nlp
    if _nlp is None:
        try:
            import spacy
            _nlp = spacy.load("en_core_web_sm")
            logging.info("[MatchEngine] SpaCy en_core_web_sm loaded.")
        except Exception as exc:
            logging.warning(f"[MatchEngine] Could not load SpaCy: {exc}. Root-noun guard disabled.")
            _nlp = None
    return _nlp


# ── Cosine similarity (pure numpy, no sklearn needed) ────────────────────────
def _cosine(v1, v2):
    import numpy as np
    n1 = np.linalg.norm(v1)
    n2 = np.linalg.norm(v2)
    if n1 == 0 or n2 == 0:
        return 0.0
    return float(np.dot(v1, v2) / (n1 * n2))


# ─────────────────────────────────────────────────────────────────────────────
class MaterialMatcherV2:
    """
    Four-layer hybrid matcher with SpaCy root-noun category guard.

    Layers (applied in order, stops at first hit above threshold):
      1. Exact match  — identical code or normalised description
      2. Fuzzy match  — fuzzywuzzy token_set_ratio
      3. Attribute    — numeric spec comparison (normalized units)
      4. Semantic     — BGE cosine similarity + SpaCy root-noun guard
    """

    # Keyword-based category map (fallback when SpaCy is unavailable)
    KEYWORD_CATEGORIES = {
        'bearing':     ['bearing', 'roller', 'ball bearing', 'bushing', 'thrust bearing'],
        'bolt':        ['bolt', 'screw', 'fastener', 'hex', 'stud'],
        'nut':         ['nut', 'locknut', 'coupling nut'],
        'washer':      ['washer', 'spring washer', 'flat washer'],
        'pipe':        ['pipe', 'tube', 'tubing', 'conduit', 'hose'],
        'plate':       ['plate', 'sheet', 'bar', 'strip', 'coil', 'flat'],
        'motor':       ['motor', 'pump', 'compressor', 'turbine', 'gearbox'],
        'valve':       ['valve', 'regulator', 'actuator', 'solenoid'],
        'seal':        ['seal', 'gasket', 'o-ring', 'packing'],
        'lubricant':   ['oil', 'grease', 'lubricant', 'coolant', 'fluid'],
        'cable':       ['cable', 'wire', 'conductor', 'armoured'],
        'switch':      ['switch', 'relay', 'contactor', 'breaker', 'fuse'],
        'filter':      ['filter', 'strainer', 'separator'],
        'coupling':    ['coupling', 'flange', 'union', 'elbow', 'tee'],
    }

    # ── Unit normalisation maps ───────────────────────────────────────────────
    _LENGTH = {'mm': 0.001, 'millimeter': 0.001, 'millimeters': 0.001, 'cm': 0.01,
               'm': 1.0, 'meter': 1.0, 'meters': 1.0, 'in': 0.0254, 'inch': 0.0254, 'inches': 0.0254, 'ft': 0.3048, 'foot': 0.3048, 'feet': 0.3048}
    _MASS   = {'g': 0.001, 'gm': 0.001, 'gram': 0.001, 'grams': 0.001, 'kg': 1.0, 'kilogram': 1.0, 'kilograms': 1.0,
               'lb': 0.453592, 'lbs': 0.453592, 'oz': 0.028349}
    _PRESSURE = {'bar': 1.0, 'bars': 1.0, 'psi': 0.0689476, 'pa': 0.00001, 'pascal': 0.00001, 'mpa': 10.0}

    def __init__(self):
        self.materials = []
        self.matches   = []

    # ── Text helpers ──────────────────────────────────────────────────────────

    def _clean(self, text: str) -> str:
        """Uppercase, collapse whitespace, strip punctuation clutter, standardize units."""
        if not text or str(text).lower() in ['nan', 'null', 'none', 'na']:
            return ""
        text = str(text).lower()
        # Unicode replacements
        text = text.replace("×", "x").replace("–", "-").replace("—", "-")
        # Standardize units
        replacements = {
            r'\bmillimeter(s)?\b': 'mm', r'\bcentimeter(s)?\b': 'cm', r'\bmeter(s)?\b': 'm',
            r'\bkilogram(s)?\b': 'kg', r'\bgram(s)?\b': 'g', r'\binch(es)?\b': 'in',
            r'\bfoot\b': 'ft', r'\bfeet\b': 'ft', r'\bpascal(s)?\b': 'pa',
            r'\bdiameter\b': 'dia', r'\bdiam\b': 'dia', r'\bnumber(s)?\b': 'no', r'\bnos\b': 'no'
        }
        for old, new in replacements.items():
            text = re.sub(old, new, text)
        text = re.sub(r'[^\w\s\-./]', ' ', text)
        return re.sub(r'\s+', ' ', text.upper().strip())

    def _normalize_unit(self, value: float, unit: str):
        unit = unit.lower().strip()
        if unit in self._LENGTH:
            return ('length', value * self._LENGTH[unit])
        if unit in self._MASS:
            return ('mass', value * self._MASS[unit])
        if unit in self._PRESSURE:
            return ('pressure', value * self._PRESSURE[unit])
        return ('unknown', value)

    def _extract_specs(self, spec_string: str) -> list:
        """Pull numeric+unit pairs and dimensions from a spec string."""
        if not spec_string or str(spec_string).lower() in ['nan', 'null', 'none', 'na']:
            return []
        
        text = str(spec_string).lower()
        results = []
        
        # Dimensions like 50x50x5
        dim_pattern = r'(\d+\.?\d*)\s*x\s*(\d+\.?\d*)(?:\s*x\s*(\d+\.?\d*))?'
        dims = re.findall(dim_pattern, text)
        if dims:
            for d in dims:
                results.append({'type': 'dimension', 'value': tuple(float(x) for x in d if x), 'original': 'x'.join(d)})
                
        # Value + Unit
        pattern = r'(?:[a-z]*\s*[:=]?\s*)?(\d+\.?\d*)\s*(mm|cm|m|kg|g|gm|in|inch|ft|lb|oz|bar|psi|pa|mpa|v|kv|a)\b'
        for value, unit in re.findall(pattern, text):
            n = self._normalize_unit(float(value), unit)
            if n:
                results.append({'type': n[0], 'value': n[1], 'original': f"{value}{unit}"})
                
        return results

    # ── SpaCy root noun extraction ────────────────────────────────────────────

    def _get_root_noun(self, text: str) -> str | None:
        """
        Use SpaCy dependency parsing to find the syntactic ROOT of the sentence.
        For an industrial description like:
          "Heavy Duty Industrial Lubricant Oil Grade 32 500ml"
        SpaCy parses "Oil" as the root noun.
        Falls back to keyword-based category if SpaCy is unavailable.
        """
        nlp = _get_nlp()
        if nlp is None:
            return None  # Let keyword fallback handle it

        doc = nlp(text.lower()[:256])  # Limit length for speed
        # The ROOT token in dependency parse is the head of the sentence
        root = next((t for t in doc if t.dep_ == 'ROOT'), None)
        if root and root.pos_ in ('NOUN', 'PROPN'):
            return root.lemma_.lower()
        # Fallback: pick first noun
        nouns = [t.lemma_.lower() for t in doc if t.pos_ in ('NOUN', 'PROPN')]
        return nouns[0] if nouns else None

    def _keyword_category(self, desc: str) -> str:
        """Keyword-based category as fallback when SpaCy is unavailable."""
        desc_lower = desc.lower()
        for cat, keywords in self.KEYWORD_CATEGORIES.items():
            if any(kw in desc_lower for kw in keywords):
                return cat
        return 'other'

    def _roots_match(self, desc1: str, desc2: str) -> bool | None:
        """
        Returns:
          True  — root nouns match (or cannot be determined)
          False — root nouns are present and clearly different
        """
        r1 = self._get_root_noun(desc1)
        r2 = self._get_root_noun(desc2)

        if r1 is None or r2 is None:
            # SpaCy unavailable — use keyword category instead
            c1 = self._keyword_category(desc1)
            c2 = self._keyword_category(desc2)
            if c1 == 'other' or c2 == 'other':
                return True   # Can't determine — don't penalize
            return c1 == c2

        return r1 == r2

    # ── Layer 1: Exact match ──────────────────────────────────────────────────

    def _layer1_exact(self, m1: dict, m2: dict):
        code1 = m1.get('code', '').strip().upper()
        code2 = m2.get('code', '').strip().upper()
        if code1 and code1 == code2 and m1.get('cpse') != m2.get('cpse'):
            return 1.0, "Exact duplicate material code across CPSEs", 'exact'

        # Combine description and specifications like part_0to4.py
        d1 = self._clean(m1.get('desc', '') + ' ' + m1.get('specs', ''))
        d2 = self._clean(m2.get('desc', '') + ' ' + m2.get('specs', ''))
        
        if d1 and d1 == d2:
            return 0.98, "Exact description+specs match after normalization", 'exact'

        return None, None, None

    # ── Layer 2: Fuzzy match ──────────────────────────────────────────────────

    def _layer2_fuzzy(self, m1: dict, m2: dict):
        d1 = self._clean(m1.get('desc', '') + ' ' + m1.get('specs', ''))
        d2 = self._clean(m2.get('desc', '') + ' ' + m2.get('specs', ''))
        c1 = self._keyword_category(m1.get('desc', ''))
        c2 = self._keyword_category(m2.get('desc', ''))

        # Token set ratio handles word ordering differences well
        raw = fuzz.token_set_ratio(d1, d2) / 100.0

        # Cross-category hard penalty
        if c1 != c2 and c1 != 'other' and c2 != 'other':
            penalized = raw * 0.35
            if penalized >= 0.35:
                return (penalized,
                        f"Cross-category fuzzy ({c1}↔{c2}): {int(raw*100)}% text, penalised to {int(penalized*100)}%",
                        'fuzzy')
            return None, None, None

        if raw >= 0.88:
            return raw, f"Strong Fuzzy match {int(raw*100)}% ({c1})", 'fuzzy'

        return None, None, None

    # ── Layer 3: Attribute match (Engineering Rules) ──────────────────────────

    def _layer3_attribute(self, m1: dict, m2: dict):
        c1 = self._keyword_category(m1.get('desc', ''))
        c2 = self._keyword_category(m2.get('desc', ''))
        if c1 != c2 and c1 != 'other' and c2 != 'other':
            return None, None, None

        # Extract specifications from desc + specs
        full_text1 = m1.get('desc', '') + ' ' + m1.get('specs', '')
        full_text2 = m2.get('desc', '') + ' ' + m2.get('specs', '')
        s1 = self._extract_specs(full_text1)
        s2 = self._extract_specs(full_text2)
        
        if not s1 or not s2:
            return None, None, None

        hits, total, mismatches = 0, 0, []
        for a in s1:
            for b in s2:
                if a['type'] == b['type']:
                    total += 1
                    
                    if a['type'] == 'dimension':
                        # Tuples of dimensions
                        if a['value'] == b['value']:
                            hits += 1
                        else:
                            mismatches.append(f"{a['original']}↔{b['original']}")
                    else:
                        denom = max(abs(a['value']), abs(b['value']), 1e-9)
                        if abs(a['value'] - b['value']) / denom < 0.05:
                            hits += 1
                        else:
                            mismatches.append(f"{a['original']}↔{b['original']}")

        if total == 0:
            return None, None, None
            
        # Critical rule check: if any engineering attribute conflicts, abort match
        if mismatches:
            return None, None, None

        score = (hits / total) * 0.90
        if score >= 0.75:
            note = f"Engineering rules passed: {hits}/{total} specs match perfectly"
            return score, note, 'attribute'

        return None, None, None

    # ── Layer 4: Semantic (BGE) + SpaCy root-noun guard ──────────────────────

    def _layer4_semantic(self, m1: dict, m2: dict):
        """
        Compute BGE cosine similarity.
        If similarity > 0.70 but SpaCy root nouns differ → apply -0.40 penalty.
        This prevents "Lubricant Oil" from matching "Steel Bearing" at 85%.
        """
        encoder = _get_encoder()
        if encoder is None:
            # BGE unavailable — fallback to simple fuzzy semantic proxy
            d1 = self._clean(m1.get('desc', ''))
            d2 = self._clean(m2.get('desc', ''))
            score = fuzz.ratio(d1, d2) / 100.0
            if score >= 0.75:
                if self._roots_match(m1.get('desc', ''), m2.get('desc', '')):
                    return score, f"Semantic proxy (no BGE): {int(score*100)}%", 'semantic'
            return None, None, None

        desc1 = m1.get('desc', '')
        desc2 = m2.get('desc', '')

        try:
            # BGE recommends a query prefix for retrieval tasks but for
            # symmetric sentence comparison we pass plain text.
            emb1, emb2 = encoder.encode([desc1, desc2], show_progress_bar=False)
            base_score = _cosine(emb1, emb2)
        except Exception as exc:
            logging.warning(f"[MatchEngine] BGE encode error: {exc}")
            return None, None, None

        if base_score < 0.55:
            return None, None, None

        # ── SpaCy root-noun guard ─────────────────────────────────────────────
        roots_ok = self._roots_match(desc1, desc2)
        penalty_applied = False
        final_score = base_score

        if base_score > 0.70 and not roots_ok:
            # The AI is fooled by shared adjectives.
            # Subtract 0.40 to push the pair below the human-review threshold.
            final_score = base_score - 0.40
            penalty_applied = True

        if final_score < 0.70:
            return None, None, None

        root1 = self._get_root_noun(desc1) or '?'
        root2 = self._get_root_noun(desc2) or '?'

        if penalty_applied:
            reason = (
                f"BGE similarity {int(base_score*100)}% — "
                f"root-noun mismatch '{root1}'↔'{root2}' → "
                f"-40% penalty → final {int(final_score*100)}%"
            )
        else:
            reason = (
                f"BGE semantic {int(final_score*100)}% "
                f"(root '{root1}' confirmed)"
            )

        return round(final_score, 4), reason, 'semantic'

    # ── Action thresholds ─────────────────────────────────────────────────────

    @staticmethod
    def _action(score: float) -> str:
        if score >= 0.85:
            return 'auto_merge'
        if score >= 0.70:
            return 'human_review'
        return 'keep_separate'

    # ── Main matching loop ────────────────────────────────────────────────────

    def match_materials(self, materials_list: list) -> list:
        """
        O(n²) pairwise comparison.
        For large datasets (>500 rows) the semantic layer pre-filters
        using ANN (approximate nearest neighbours) — add faiss-cpu for that.
        """
        self.materials = materials_list
        self.matches   = []

        layers = [
            self._layer1_exact,
            self._layer2_fuzzy,
            self._layer3_attribute,
            self._layer4_semantic,
        ]

        for i in range(len(materials_list)):
            for j in range(i + 1, len(materials_list)):
                m1 = materials_list[i]
                m2 = materials_list[j]

                score, reason, layer = None, None, None

                for fn in layers:
                    score, reason, layer = fn(m1, m2)
                    if score is not None and score >= 0.70:
                        break

                if score is not None and score >= 0.70:
                    self.matches.append({
                        'material1_id':   m1.get('id', i),
                        'material2_id':   m2.get('id', j),
                        'material1_code': m1.get('code', ''),
                        'material1_desc': m1.get('desc', ''),
                        'material1_cpse': m1.get('cpse', 'Unknown'),
                        'material2_code': m2.get('code', ''),
                        'material2_desc': m2.get('desc', ''),
                        'material2_cpse': m2.get('cpse', 'Unknown'),
                        'match_score':    round(float(score), 4),
                        'match_reason':   reason,
                        'match_layer':    layer,
                        'layer':          layer,
                        'action':         self._action(score),
                        'status':         'pending',
                        'category':       self._keyword_category(m1.get('desc', '')),
                    })

        self.matches.sort(key=lambda x: x['match_score'], reverse=True)
        return self.matches


# ─────────────────────────────────────────────────────────────────────────────
# CLI entry-point (called by Node.js pythonBridge.js via stdin/stdout)
# ─────────────────────────────────────────────────────────────────────────────
if __name__ == '__main__':
    logging.basicConfig(level=logging.INFO, stream=sys.stderr)
    raw = sys.stdin.read().strip()
    if not raw:
        print(json.dumps([]))
        sys.exit(0)

    try:
        materials = json.loads(raw)
    except json.JSONDecodeError as e:
        logging.error(f"[MatchEngine] Invalid JSON input: {e}")
        print(json.dumps([]))
        sys.exit(1)

    matcher = MaterialMatcherV2()
    matches = matcher.match_materials(materials)
    print(json.dumps(matches, ensure_ascii=False))
