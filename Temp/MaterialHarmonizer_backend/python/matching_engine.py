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
from rapidfuzz import fuzz as rf_fuzz

# ── Lazy singletons — loaded once on first use ───────────────────────────────
_encoder  = None   # SentenceTransformer (BGE)
_nlp      = None   # SpaCy model


def _get_encoder():
    """Load BAAI/bge-base-en-v1.5 on CPU, cached after first call."""
    global _encoder
    if _encoder is None:
        try:
            from sentence_transformers import SentenceTransformer
            logging.info("[MatchEngine] Loading BAAI/bge-base-en-v1.5 on CPU …")
            _encoder = SentenceTransformer("BAAI/bge-base-en-v1.5", device="cpu")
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
    Four-layer hybrid matcher + Decision Engine.

    Architecture:
      Exact match -> RapidFuzz filter -> Hybrid Engine -> Decision -> Routing

    Hybrid Layers:
      1. Attribute Matching (Categorical fields e.g., UOM, Sector)
      2. Semantic Matching (BGE cosine similarity)
      3. Specification Compatibility (Numeric specs extraction and match)
      4. Engineering Rules (SpaCy root-noun guard & Category validation)
    """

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

    _LENGTH = {'mm': 0.001, 'millimeter': 0.001, 'cm': 0.01, 'm': 1.0, 'in': 0.0254, 'ft': 0.3048}
    _MASS   = {'gm': 0.001, 'gram': 0.001, 'kg': 1.0, 'lb': 0.453592, 'oz': 0.028349}

    def __init__(self):
        self.materials = []
        self.matches   = []

    # ── Text helpers ──────────────────────────────────────────────────────────

    def _clean(self, text: str) -> str:
        if not text: return ""
        text = re.sub(r'[^\w\s\-./]', ' ', str(text))
        return re.sub(r'\s+', ' ', text.upper().strip())

    def _normalize_unit(self, value: float, unit: str):
        unit = unit.lower().strip()
        if unit in self._LENGTH: return ('length', value * self._LENGTH[unit])
        if unit in self._MASS:   return ('mass', value * self._MASS[unit])
        return ('unknown', value)

    def _extract_specs(self, spec_string: str) -> list:
        if not spec_string: return []
        pattern = r'(?:[a-z]*\s*[:=]?\s*)?(\d+\.?\d*)\s*(mm|cm|m|kg|gm|in|ft|lb|oz)\b'
        results = []
        for value, unit in re.findall(pattern, str(spec_string).lower()):
            n = self._normalize_unit(float(value), unit)
            if n: results.append({'type': n[0], 'value': n[1], 'original': f"{value}{unit}"})
        return results

    # ── SpaCy root noun extraction ────────────────────────────────────────────

    def _get_root_noun(self, text: str) -> str | None:
        nlp = _get_nlp()
        if nlp is None: return None
        doc = nlp(text.lower()[:256])
        root = next((t for t in doc if t.dep_ == 'ROOT'), None)
        if root and root.pos_ in ('NOUN', 'PROPN'): return root.lemma_.lower()
        nouns = [t.lemma_.lower() for t in doc if t.pos_ in ('NOUN', 'PROPN')]
        return nouns[0] if nouns else None

    def _keyword_category(self, desc: str) -> str:
        desc_lower = desc.lower()
        for cat, keywords in self.KEYWORD_CATEGORIES.items():
            if any(kw in desc_lower for kw in keywords):
                return cat
        return 'other'

    # ── Pre-Filter: Exact match ───────────────────────────────────────────────

    def _exact_match(self, m1: dict, m2: dict):
        code1 = m1.get('code', '').strip().upper()
        code2 = m2.get('code', '').strip().upper()
        if code1 and code1 == code2 and m1.get('cpse') != m2.get('cpse'):
            return 1.0, "Exact duplicate material code across CPSEs"
        d1 = self._clean(m1.get('desc', ''))
        d2 = self._clean(m2.get('desc', ''))
        if d1 and d1 == d2:
            return 0.98, "Exact description match after normalization"
        return None, None

    # ── Hybrid Layer 1: Attribute Matching ────────────────────────────────────

    def _layer1_attributes(self, m1: dict, m2: dict):
        score_mod = 0.0
        reason = []
        uom1 = m1.get('uom', '').strip().lower()
        uom2 = m2.get('uom', '').strip().lower()
        if uom1 and uom2 and uom1 == uom2:
            score_mod += 0.05
            reason.append("Matching UOM")
        
        sector1 = m1.get('sector', '').strip().lower()
        sector2 = m2.get('sector', '').strip().lower()
        if sector1 and sector2 and sector1 == sector2:
            score_mod += 0.05
            reason.append("Matching Sector")
            
        return score_mod, ", ".join(reason) if reason else "No strong attribute match"

    # ── Hybrid Layer 2: Semantic Matching ─────────────────────────────────────

    def _layer2_semantic(self, m1: dict, m2: dict):
        if '_embedding' in m1 and '_embedding' in m2 and m1['_embedding'] is not None and m2['_embedding'] is not None:
            base_score = _cosine(m1['_embedding'], m2['_embedding'])
            return base_score, f"BGE Semantic Score: {int(base_score*100)}%"
            
        # Fallback if no embeddings
        d1 = self._clean(m1.get('desc', ''))
        d2 = self._clean(m2.get('desc', ''))
        return fuzz.ratio(d1, d2) / 100.0, "Semantic proxy (no BGE)"

    # ── Hybrid Layer 3: Specification Compatibility ───────────────────────────

    def _layer3_specs(self, m1: dict, m2: dict):
        s1 = m1.get('_specs', [])
        s2 = m2.get('_specs', [])
        
        if not s1 or not s2:
            return None, "Missing specs"
            
        hits, total, mismatches = 0, 0, []
        for a in s1:
            for b in s2:
                if a['type'] == b['type']:
                    total += 1
                    denom = max(abs(a['value']), abs(b['value']), 1e-9)
                    if abs(a['value'] - b['value']) / denom < 0.05:
                        hits += 1
                    else:
                        mismatches.append(f"{a['original']}↔{b['original']}")
                        
        if total == 0:
            return None, "No comparable specs"
            
        score = (hits / total)
        note = f"{hits}/{total} specs match"
        if mismatches:
            note += f" (mismatches: {', '.join(mismatches[:2])})"
        return score, note

    # ── Hybrid Layer 4: Engineering Rules ─────────────────────────────────────

    def _layer4_engineering_rules(self, m1: dict, m2: dict):
        r1 = m1.get('_root_noun')
        r2 = m2.get('_root_noun')
        
        if r1 is not None and r2 is not None and r1 != r2:
            return -0.40, f"Root noun mismatch: '{r1}' vs '{r2}'"
            
        c1 = m1.get('_category', 'other')
        c2 = m2.get('_category', 'other')
        if c1 != 'other' and c2 != 'other' and c1 != c2:
            return -0.35, f"Category mismatch: '{c1}' vs '{c2}'"
            
        return 0.0, "Engineering rules passed"

    # ── Hybrid Decision Engine ────────────────────────────────────────────────
    
    def _hybrid_decision(self, m1, m2, l1_attr, l2_sem, l3_spec, l4_eng):
        attr_score_mod, attr_reason = l1_attr
        sem_score, sem_reason = l2_sem
        spec_score, spec_reason = l3_spec
        eng_penalty, eng_reason = l4_eng
        
        # Base confidence is max of semantic and spec compatibility
        # If specs exist, they are strong evidence. If not, rely entirely on semantics.
        if spec_score is not None:
            base_score = max(sem_score, spec_score * 0.90) # slightly discount pure spec match to require some semantic correlation
        else:
            base_score = sem_score
            
        final_score = base_score + attr_score_mod + eng_penalty
        
        # Cap score at 0.99 for non-exact matches
        final_score = min(max(final_score, 0.0), 0.99)
        
        reasons = [sem_reason]
        if spec_score is not None: reasons.append(spec_reason)
        if attr_score_mod > 0: reasons.append(attr_reason)
        if eng_penalty < 0: reasons.append(f"Penalty: {eng_reason}")
        
        return final_score, " | ".join(reasons)

    # ── Action thresholds ─────────────────────────────────────────────────────

    @staticmethod
    def _action(score: float) -> str:
        if score >= 0.85: return 'suggest_merge'
        if score >= 0.70: return 'human_review'
        return 'keep_separate'

    # ── Main matching loop ────────────────────────────────────────────────────

    def match_materials(self, materials_list: list) -> list:
        self.materials = materials_list
        self.matches   = []
        
        # --- BATCH PRECOMPUTATION ---
        logging.info(f"[MatchEngine] Precomputing attributes for {len(materials_list)} materials...")
        encoder = _get_encoder()
        
        # Batch extract semantic embeddings if model loaded
        if encoder:
            descs = [m.get('desc', '') for m in materials_list]
            try:
                embeddings = encoder.encode(descs, batch_size=64, show_progress_bar=False)
                for i, m in enumerate(materials_list):
                    m['_embedding'] = embeddings[i]
            except Exception as e:
                logging.warning(f"[MatchEngine] Batch BGE encode error: {e}")
                for m in materials_list: m['_embedding'] = None
        else:
            for m in materials_list: m['_embedding'] = None
            
        # Batch extract specs, categories, and NLP root nouns
        for m in materials_list:
            m['_specs'] = self._extract_specs(m.get('specs', ''))
            m['_category'] = self._keyword_category(m.get('desc', ''))
            m['_root_noun'] = self._get_root_noun(m.get('desc', ''))
            
        logging.info("[MatchEngine] Precomputation complete.")
        # ----------------------------

        total_pairs = 0
        candidates_passed = 0
        scored_pairs = 0

        for i in range(len(materials_list)):
            for j in range(i + 1, len(materials_list)):
                total_pairs += 1
                m1 = materials_list[i]
                m2 = materials_list[j]
                
                # 1. Exact Match Short-circuit
                score, reason = self._exact_match(m1, m2)
                if score is not None and score >= 0.70:
                    scored_pairs += 1
                    self.matches.append(self._build_match_obj(m1, m2, i, j, score, reason, "exact"))
                    continue
                
                # 2. RapidFuzz Candidate Generation
                text1 = f"{m1.get('desc', '')} {m1.get('specs', '')}".strip()
                text2 = f"{m2.get('desc', '')} {m2.get('specs', '')}".strip()
                rf_score = rf_fuzz.token_set_ratio(text1.upper(), text2.upper())
                
                if rf_score < 50:
                    continue  # Prune candidate
                    
                candidates_passed += 1
                
                # 3. Hybrid AI Engine
                l1_attr = self._layer1_attributes(m1, m2)
                l2_sem  = self._layer2_semantic(m1, m2)
                l3_spec = self._layer3_specs(m1, m2)
                l4_eng  = self._layer4_engineering_rules(m1, m2)
                
                # 4. Hybrid Decision Engine
                final_score, decision_reason = self._hybrid_decision(m1, m2, l1_attr, l2_sem, l3_spec, l4_eng)
                
                # DEBUG
                if m1['id'] in [5,7,9] and m2['id'] in [6,8,10]:
                    logging.info(f"DEBUG: {m1['id']} & {m2['id']} -> rf={rf_score}, sem={l2_sem[0]}, spec={l3_spec[0]}, final={final_score}")
                
                # 5. Routing Filter
                if final_score >= 0.70:
                    scored_pairs += 1
                    self.matches.append(self._build_match_obj(m1, m2, i, j, final_score, decision_reason, "hybrid"))

        logging.info(f"[MatchEngine] Total pairs: {total_pairs}, Candidates after RapidFuzz: {candidates_passed}, Scored >= 0.70: {scored_pairs}")
        self.matches.sort(key=lambda x: x['match_score'], reverse=True)
        return self.matches

    def _build_match_obj(self, m1, m2, i, j, score, reason, layer):
        return {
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
        }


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
