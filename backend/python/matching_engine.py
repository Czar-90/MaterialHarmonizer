"""
MatriX — Matching Engine v3
==============================
Pipeline order:
  PART 0-1  Data Ingestion & Preprocessing  (from part_0to4.py)
  PART 2    NLP + Text Normalization         (from part_0to4.py)
  PART 3    L1 Exact Match                   (from part_0to4.py)
  FUZZY     Candidate Generation (RapidFuzz) (from part_0to4.py)
  PART 4    4-Layer Hybrid AI Engine         (from original matching_engine.py)
              Layer 1: Attribute Matching
              Layer 2: Fuzzy (fuzzywuzzy/token_set_ratio)
              Layer 3: Engineering Rules (spec comparison)
              Layer 4: Semantic (BGE + SpaCy root-noun guard)
  NMC       Standardized Code Generation     (new)
"""

import json
import re
import sys
import logging


# ── Optional deps (graceful fallbacks) ───────────────────────────────────────
try:
    from rapidfuzz import fuzz as rf_fuzz, process as rf_process
    HAS_RAPIDFUZZ = True
except ImportError:
    HAS_RAPIDFUZZ = False
    logging.warning("[MatchEngine] rapidfuzz not installed — falling back to fuzzywuzzy")

try:
    from fuzzywuzzy import fuzz as fw_fuzz
    HAS_FUZZYWUZZY = True
except ImportError:
    HAS_FUZZYWUZZY = False

try:
    import Levenshtein as lev_lib
    HAS_LEVENSHTEIN = True
except ImportError:
    HAS_LEVENSHTEIN = False

_encoder = None
_nlp     = None


def _get_encoder():
    global _encoder
    if _encoder is None:
        try:
            from sentence_transformers import SentenceTransformer
            logging.info("[MatchEngine] Loading BAAI/bge-base-en-v1.5 …")
            _encoder = SentenceTransformer("BAAI/bge-base-en-v1.5", device="cuda")
            logging.info("[MatchEngine] BGE model loaded.")
        except Exception as exc:
            logging.warning(f"[MatchEngine] Could not load BGE model: {exc}")
            _encoder = None
    return _encoder


def _get_nlp():
    global _nlp
    if _nlp is None:
        try:
            import spacy
            _nlp = spacy.load("en_core_web_sm")
        except Exception as exc:
            logging.warning(f"[MatchEngine] SpaCy unavailable: {exc}")
            _nlp = None
    return _nlp


def _cosine(v1, v2):
    import numpy as np
    n1, n2 = float(np.linalg.norm(v1)), float(np.linalg.norm(v2))
    if n1 == 0 or n2 == 0:
        return 0.0
    return float(np.dot(v1, v2) / (n1 * n2))


# ─────────────────────────────────────────────────────────────────────────────
# PART 2 — NLP + TEXT NORMALIZATION  (from part_0to4.py)
# ─────────────────────────────────────────────────────────────────────────────

WORD_MAP = {
    "alternating current": "ac", "direct current": "dc",
    "ampere": "a", "amperes": "a", "amp": "a", "amps": "a",
    "volt": "v", "volts": "v", "kilovolt": "kv", "kilovolts": "kv",
    "millimeter": "mm", "millimeters": "mm", "millimetre": "mm", "millimetres": "mm",
    "centimeter": "cm", "centimeters": "cm", "centimetre": "cm", "centimetres": "cm",
    "meter": "m", "meters": "m", "metre": "m", "metres": "m",
    "pascal": "pa", "pascals": "pa", "bar": "bar", "bars": "bar",
    "kilogram": "kg", "kilograms": "kg", "gram": "g", "grams": "g",
    "diameter": "dia", "diam": "dia", "number": "no", "nos": "no",
    "inch": "in", "inches": "in", "foot": "ft", "feet": "ft",
}

UNIT_PATTERN = re.compile(
    r'(?P<number>\d+(?:\.\d+)?)\s*(?P<unit>mm|cm|m|kv|v|a|bar|pa|kg|g)\b',
    flags=re.IGNORECASE
)

MISSING_TOKENS = {
    "", "na", "n/a", "n.a", "n.a.", "nan", "null", "none", "nil",
    "not available", "not applicable", "not specified", "not provided",
    "unknown", "undefined", "-", "--", "---", ".", "..", "...", "?", "??", "???",
}

GENERIC_WORDS = {
    "material", "type", "grade", "rating", "current", "voltage", "pressure",
    "size", "industrial", "duty", "standard", "specification", "specifications",
    "the", "and", "for", "with", "of", "is", "as", "to",
}


def _basic_clean(text: str) -> str:
    text = str(text).lower()
    text = text.replace("×", "x").replace("–", "-").replace("—", "-").replace("°", " deg ")
    return re.sub(r"\s+", " ", text).strip()


def _standardize_words(text: str) -> str:
    text = _basic_clean(text)
    for phrase, replacement in sorted(WORD_MAP.items(), key=lambda x: len(x[0]), reverse=True):
        text = re.sub(rf'\b{re.escape(phrase)}\b', replacement, text)
    return text


def _normalize_number_units(text: str) -> str:
    text = _standardize_words(text)

    def _replace(m):
        return f"{m.group('number')}{m.group('unit').lower()}"

    return UNIT_PATTERN.sub(_replace, text)


def _clean_text(text: str) -> str:
    """Full NLP pipeline: clean → standardize → normalize units → strip punctuation."""
    text = _normalize_number_units(text)
    text = re.sub(r"[,;:()\[\]{}]", " ", text)
    text = re.sub(r"(?<=\D)-(?=\D)", " ", text)
    text = re.sub(r"(?<=\D)/(?=\D)", " ", text)
    text = re.sub(r"[^a-z0-9.\-/ ]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _combine_desc_spec(desc: str, specs: str) -> str:
    """Merge description and specifications, deduplicating tokens."""
    desc_tokens = _clean_text(desc).split()
    spec_tokens = _clean_text(specs).split()
    seen = set(desc_tokens)
    combined = list(desc_tokens)
    for tok in spec_tokens:
        if tok not in seen:
            combined.append(tok)
            seen.add(tok)
    return " ".join(combined)


def _sorted_token_text(text: str) -> str:
    """Token-sorted canonical form (for exact match comparison)."""
    return " ".join(sorted(set(text.split())))


def _get_block_tokens(text: str) -> set:
    tokens = re.findall(r'\b[a-z0-9]+\b', str(text).lower())
    return {t for t in tokens if t not in GENERIC_WORDS and len(t) >= 2}


# ─────────────────────────────────────────────────────────────────────────────
# PART 3 — L1 EXACT MATCH + FUZZY CANDIDATE GENERATION  (from part_0to4.py)
# ─────────────────────────────────────────────────────────────────────────────

def _calculate_textual_similarity(text1: str, text2: str, desc1: str, desc2: str) -> float:
    """
    Weighted multi-metric textual similarity (from part_0to4.py §3.10):
      30% Token Sort Ratio
      30% Token Set Ratio
      15% WRatio
      10% Levenshtein
      15% Description Token Set Ratio
    """
    if HAS_RAPIDFUZZ:
        token_sort = rf_fuzz.token_sort_ratio(text1, text2)
        token_set  = rf_fuzz.token_set_ratio(text1, text2)
        wratio     = rf_fuzz.WRatio(text1, text2)
        desc_score = rf_fuzz.token_set_ratio(desc1, desc2)
    elif HAS_FUZZYWUZZY:
        token_sort = fw_fuzz.token_sort_ratio(text1, text2)
        token_set  = fw_fuzz.token_set_ratio(text1, text2)
        wratio     = fw_fuzz.WRatio(text1, text2)
        desc_score = fw_fuzz.token_set_ratio(desc1, desc2)
    else:
        return 0.0

    if HAS_LEVENSHTEIN:
        max_len = max(len(text1), len(text2), 1)
        lev_score = (1 - lev_lib.distance(text1, text2) / max_len) * 100
    else:
        lev_score = token_sort  # fallback

    return round(
        token_sort * 0.30 +
        token_set  * 0.30 +
        wratio     * 0.15 +
        lev_score  * 0.10 +
        desc_score * 0.15,
        2
    )


def _l1_exact_match_groups(materials: list) -> dict:
    """
    L1 Exact Match: group materials that have identical normalized_text.
    Returns dict mapping normalized_text → list of material indices.
    """
    groups: dict = {}
    for idx, mat in enumerate(materials):
        norm = mat.get('_normalized_sorted', '')
        if not norm:
            continue
        groups.setdefault(norm, []).append(idx)
    # Only groups with 2+ members
    return {k: v for k, v in groups.items() if len(v) >= 2}


def _build_block_index(materials: list) -> dict:
    """Token-based blocking index: token → set of material indices."""
    index: dict = {}
    for idx, mat in enumerate(materials):
        for tok in _get_block_tokens(mat.get('_normalized_text', '')):
            index.setdefault(tok, set()).add(idx)
    return index


# ─────────────────────────────────────────────────────────────────────────────
# NMC CODE GENERATION  (new)
# ─────────────────────────────────────────────────────────────────────────────

CATEGORY_PREFIXES = {
    'BEARING':   'BRG', 'ROLLER':    'BRG', 'BALL BEARING': 'BRG', 'THRUST': 'BRG', 'BUSHING': 'BRG',
    'VALVE':     'VLV', 'GATE':      'VLV', 'BALL VALVE':   'VLV', 'GLOBE': 'VLV', 'CHECK': 'VLV',
    'BOLT':      'BLT', 'SCREW':     'BLT', 'STUD':         'BLT', 'FASTENER': 'BLT', 'HEX BOLT': 'BLT',
    'NUT':       'NUT', 'LOCKNUT':   'NUT',
    'WASHER':    'WSH', 'SPRING WASHER': 'WSH', 'FLAT WASHER': 'WSH',
    'PIPE':      'PIP', 'TUBE':      'PIP', 'TUBING':       'PIP', 'CONDUIT': 'PIP',
    'HOSE':      'HOS',
    'PLATE':     'PLT', 'SHEET':     'PLT', 'STRIP':        'PLT', 'BAR': 'PLT',
    'MOTOR':     'MTR', 'PUMP':      'PMP', 'COMPRESSOR':   'CMP', 'TURBINE': 'TRB',
    'SEAL':      'SLG', 'GASKET':    'GSK', 'O-RING':       'ORG', 'PACKING': 'PKG',
    'FILTER':    'FLT', 'STRAINER':  'STR',
    'CABLE':     'CAB', 'WIRE':      'WIR', 'CONDUCTOR':    'WIR',
    'SWITCH':    'SWT', 'RELAY':     'RLY', 'CONTACTOR':    'CON', 'BREAKER': 'BKR',
    'OIL':       'OIL', 'GREASE':   'GRS', 'LUBRICANT':    'LUB', 'COOLANT': 'CLT',
    'COUPLING':  'CPL', 'FLANGE':   'FLG', 'ELBOW':        'ELB', 'TEE': 'TEE',
    'GEARBOX':   'GBX', 'REDUCER':  'GBX',
    'CONTACTOR': 'CON',
}

_NMC_COUNTERS: dict = {}


def _generate_nmc_code(desc: str, specs: str, code: str, category: str) -> str:
    """
    Generate NMC code: NMC-[CATEGORY_PREFIX]-[SPEC_PART]-[SEQ]
    e.g. NMC-BRG-6204Z-001
    """
    desc_upper  = desc.upper()
    specs_upper = specs.upper()
    code_upper  = code.upper()

    # Category prefix
    prefix = 'MAT'
    for kw, pfx in CATEGORY_PREFIXES.items():
        if kw in desc_upper or kw in code_upper:
            prefix = pfx
            break
    if prefix == 'MAT' and category:
        cat = category.upper()
        for kw, pfx in CATEGORY_PREFIXES.items():
            if kw in cat:
                prefix = pfx
                break

    # Spec part: prefer alphanumeric tokens with digits from code or description
    spec_part = _extract_spec_part(code_upper, desc_upper, specs_upper)

    # Sequence number per prefix
    _NMC_COUNTERS[prefix] = _NMC_COUNTERS.get(prefix, 0) + 1
    seq = str(_NMC_COUNTERS[prefix]).zfill(3)

    return f"NMC-{prefix}-{spec_part}-{seq}"


def _extract_spec_part(code: str, desc: str, specs: str) -> str:
    """Extract the most meaningful short alphanumeric spec identifier."""
    # Strip leading prefix like "MAT-" or "BRG-" from code
    clean_code = re.sub(r'^[A-Z]+-', '', code).replace('-', '').replace(' ', '')
    if clean_code and len(clean_code) >= 2:
        return clean_code[:8]

    # Try to find numeric-containing token in desc/specs
    combined = desc + ' ' + specs
    matches = re.findall(r'\b([A-Z0-9]{2,10})\b', combined)
    numeric_tokens = [t for t in matches if re.search(r'\d', t)]
    if numeric_tokens:
        return numeric_tokens[0][:8]
    if matches:
        return matches[0][:8]

    return 'UNIQ'


# ─────────────────────────────────────────────────────────────────────────────
# MAIN ENGINE CLASS
# ─────────────────────────────────────────────────────────────────────────────

class MaterialMatcherV3:
    """
    MatriX Matching Engine v3
    Pipeline:
      1. Preprocessing (PART 1 from part_0to4.py): clean, validate mandatory fields
      2. NLP Normalization (PART 2): standardize vocabulary, units, build combined text
      3. L1 Exact Match (PART 3): identical normalized_text → guaranteed match group
      4. RapidFuzz Candidate Generation: blocking + multi-metric fuzzy score
      5. 4-Layer AI Engine (PART 4): attribute, fuzzy, engineering rules, semantic (BGE)
      6. NMC Code Generation: assign standardized national code to each match pair
    """

    KEYWORD_CATEGORIES = {
        'bearing':   ['bearing', 'roller', 'ball bearing', 'bushing', 'thrust bearing'],
        'bolt':      ['bolt', 'screw', 'fastener', 'hex', 'stud'],
        'nut':       ['nut', 'locknut', 'coupling nut'],
        'washer':    ['washer', 'spring washer', 'flat washer'],
        'pipe':      ['pipe', 'tube', 'tubing', 'conduit', 'hose'],
        'plate':     ['plate', 'sheet', 'bar', 'strip', 'coil', 'flat'],
        'motor':     ['motor', 'pump', 'compressor', 'turbine', 'gearbox'],
        'valve':     ['valve', 'regulator', 'actuator', 'solenoid'],
        'seal':      ['seal', 'gasket', 'o-ring', 'packing'],
        'lubricant': ['oil', 'grease', 'lubricant', 'coolant', 'fluid'],
        'cable':     ['cable', 'wire', 'conductor', 'armoured'],
        'switch':    ['switch', 'relay', 'contactor', 'breaker', 'fuse'],
        'filter':    ['filter', 'strainer', 'separator'],
        'coupling':  ['coupling', 'flange', 'union', 'elbow', 'tee'],
    }

    _LENGTH   = {'mm': 0.001, 'cm': 0.01, 'm': 1.0, 'in': 0.0254, 'inch': 0.0254, 'ft': 0.3048}
    _MASS     = {'g': 0.001, 'gm': 0.001, 'kg': 1.0, 'lb': 0.453592, 'lbs': 0.453592}
    _PRESSURE = {'bar': 1.0, 'psi': 0.0689476, 'pa': 0.00001, 'mpa': 10.0}

    def __init__(self):
        self.materials = []
        self.matches   = []
        _NMC_COUNTERS.clear()

    # ── PART 1: Preprocessing ─────────────────────────────────────────────────

    def _preprocess(self, mat: dict) -> dict:
        """
        Validate and clean a single material record (PART 1 logic from part_0to4.py).
        Returns the mat dict with extra _norm fields, or None if invalid.
        """
        desc  = str(mat.get('desc', mat.get('Description', ''))).strip()
        specs = str(mat.get('specs', mat.get('Specifications', ''))).strip()

        # Standardize missing value tokens
        def _is_valid(val):
            if not val:
                return False
            return val.lower() not in MISSING_TOKENS and not re.fullmatch(r'[-_.?/]+', val)

        # If description is invalid → skip (part_0to4 removes these)
        if not _is_valid(desc):
            return None

        # Specs allowed to be empty (optional in our pipeline for matching)
        if not _is_valid(specs):
            specs = ''

        # PART 2: NLP normalization
        normalized_desc  = _clean_text(desc)
        normalized_specs = _clean_text(specs)
        normalized_text  = _combine_desc_spec(desc, specs)
        token_sorted     = _sorted_token_text(normalized_text)

        mat = dict(mat)
        mat.update({
            'desc':                desc,
            'specs':               specs,
            '_normalized_desc':    normalized_desc,
            '_normalized_specs':   normalized_specs,
            '_normalized_text':    normalized_text,
            '_normalized_sorted':  token_sorted,
        })
        return mat

    # ── Legacy clean (for layer2/3 within the engine) ─────────────────────────

    def _clean(self, text: str) -> str:
        return _clean_text(text).upper()

    # ── Unit normalisation ─────────────────────────────────────────────────────

    def _normalize_unit(self, value: float, unit: str):
        u = unit.lower().strip()
        if u in self._LENGTH:   return ('length',   value * self._LENGTH[u])
        if u in self._MASS:     return ('mass',     value * self._MASS[u])
        if u in self._PRESSURE: return ('pressure', value * self._PRESSURE[u])
        return ('unknown', value)

    def _extract_specs(self, spec_string: str) -> list:
        if not spec_string or str(spec_string).lower() in MISSING_TOKENS:
            return []
        text = str(spec_string).lower()
        results = []
        dim_pat = r'(\d+\.?\d*)\s*x\s*(\d+\.?\d*)(?:\s*x\s*(\d+\.?\d*))?'
        for d in re.findall(dim_pat, text):
            results.append({'type': 'dimension', 'value': tuple(float(x) for x in d if x), 'original': 'x'.join(d)})
        val_pat = r'(?:[a-z]*\s*[:=]?\s*)?(\d+\.?\d*)\s*(mm|cm|m|kg|g|gm|in|inch|ft|lb|oz|bar|psi|pa|mpa|v|kv|a)\b'
        for value, unit in re.findall(val_pat, text):
            n = self._normalize_unit(float(value), unit)
            if n:
                results.append({'type': n[0], 'value': n[1], 'original': f"{value}{unit}"})
        return results

    # ── SpaCy / keyword category ───────────────────────────────────────────────

    def _get_root_noun(self, text: str):
        nlp = _get_nlp()
        if nlp is None:
            return None
        doc = nlp(text.lower()[:256])
        root = next((t for t in doc if t.dep_ == 'ROOT'), None)
        if root and root.pos_ in ('NOUN', 'PROPN'):
            return root.lemma_.lower()
        nouns = [t.lemma_.lower() for t in doc if t.pos_ in ('NOUN', 'PROPN')]
        return nouns[0] if nouns else None

    def _keyword_category(self, desc: str) -> str:
        desc_lower = desc.lower()
        for cat, kws in self.KEYWORD_CATEGORIES.items():
            if any(kw in desc_lower for kw in kws):
                return cat
        return 'other'

    def _roots_match(self, desc1: str, desc2: str) -> bool:
        r1, r2 = self._get_root_noun(desc1), self._get_root_noun(desc2)
        if r1 is None or r2 is None:
            c1, c2 = self._keyword_category(desc1), self._keyword_category(desc2)
            if c1 == 'other' or c2 == 'other':
                return True
            return c1 == c2
        return r1 == r2

    # ── Layer 1: Exact code match ──────────────────────────────────────────────

    def _layer1_exact(self, m1: dict, m2: dict):
        code1 = m1.get('code', '').strip().upper()
        code2 = m2.get('code', '').strip().upper()
        if code1 and code1 == code2 and m1.get('cpse') != m2.get('cpse'):
            return 1.0, "Exact duplicate material code across CPSEs", 'exact'
        s1 = m1.get('_normalized_sorted', '')
        s2 = m2.get('_normalized_sorted', '')
        if s1 and s1 == s2:
            return 0.98, "Exact description+specs match after NLP normalization", 'exact'
        return None, None, None

    # ── Layer 2: RapidFuzz / fuzzywuzzy ───────────────────────────────────────

    def _layer2_fuzzy(self, m1: dict, m2: dict):
        t1  = m1.get('_normalized_text', self._clean(m1.get('desc', '') + ' ' + m1.get('specs', '')))
        t2  = m2.get('_normalized_text', self._clean(m2.get('desc', '') + ' ' + m2.get('specs', '')))
        d1  = m1.get('desc', '')
        d2  = m2.get('desc', '')
        c1  = self._keyword_category(d1)
        c2  = self._keyword_category(d2)

        # Use multi-metric similarity from part_0to4 §3.10
        score_100 = _calculate_textual_similarity(t1, t2, d1, d2)
        raw = score_100 / 100.0

        # Cross-category penalty
        if c1 != c2 and c1 != 'other' and c2 != 'other':
            penalized = raw * 0.35
            if penalized >= 0.35:
                return (penalized, f"Cross-category fuzzy ({c1}↔{c2}): {int(raw*100)}% text, penalised to {int(penalized*100)}%", 'fuzzy')
            return None, None, None

        if raw >= 0.82:
            return raw, f"RapidFuzz multi-metric {int(raw*100)}% ({c1})", 'fuzzy'
        return None, None, None

    # ── Layer 3: Attribute / Engineering Rules ─────────────────────────────────

    def _layer3_attribute(self, m1: dict, m2: dict):
        c1 = self._keyword_category(m1.get('desc', ''))
        c2 = self._keyword_category(m2.get('desc', ''))
        if c1 != c2 and c1 != 'other' and c2 != 'other':
            return None, None, None
        full1 = m1.get('desc', '') + ' ' + m1.get('specs', '')
        full2 = m2.get('desc', '') + ' ' + m2.get('specs', '')
        s1 = self._extract_specs(full1)
        s2 = self._extract_specs(full2)
        if not s1 or not s2:
            return None, None, None
        hits, total, mismatches = 0, 0, []
        for a in s1:
            for b in s2:
                if a['type'] == b['type']:
                    total += 1
                    if a['type'] == 'dimension':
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
        if total == 0 or mismatches:
            return None, None, None
        score = (hits / total) * 0.90
        if score >= 0.75:
            return score, f"Engineering rules: {hits}/{total} specs match", 'attribute'
        return None, None, None

    # ── Layer 4: Semantic (BGE + SpaCy) ───────────────────────────────────────

    def _layer4_semantic(self, m1: dict, m2: dict):
        encoder = _get_encoder()
        desc1 = m1.get('desc', '')
        desc2 = m2.get('desc', '')

        if encoder is None:
            # Fallback: fuzz.ratio on normalized text
            t1 = m1.get('_normalized_text', self._clean(desc1))
            t2 = m2.get('_normalized_text', self._clean(desc2))
            if HAS_RAPIDFUZZ:
                score = rf_fuzz.ratio(t1, t2) / 100.0
            elif HAS_FUZZYWUZZY:
                score = fw_fuzz.ratio(t1, t2) / 100.0
            else:
                return None, None, None
            if score >= 0.75 and self._roots_match(desc1, desc2):
                return score, f"Semantic proxy (no BGE): {int(score*100)}%", 'semantic'
            return None, None, None

        try:
            emb1, emb2 = encoder.encode([desc1, desc2], show_progress_bar=False)
            base_score = _cosine(emb1, emb2)
        except Exception as exc:
            logging.warning(f"[MatchEngine] BGE encode error: {exc}")
            return None, None, None

        if base_score < 0.55:
            return None, None, None

        roots_ok    = self._roots_match(desc1, desc2)
        final_score = base_score
        penalty     = False
        if base_score > 0.70 and not roots_ok:
            final_score = base_score - 0.40
            penalty = True

        if final_score < 0.70:
            return None, None, None

        r1 = self._get_root_noun(desc1) or '?'
        r2 = self._get_root_noun(desc2) or '?'
        if penalty:
            reason = f"BGE {int(base_score*100)}% — root-noun mismatch '{r1}'↔'{r2}' → -40% → final {int(final_score*100)}%"
        else:
            reason = f"BGE semantic {int(final_score*100)}% (root '{r1}' confirmed)"
        return round(final_score, 4), reason, 'semantic'

    # ── Action label (for reference, NOT auto-approval) ───────────────────────

    @staticmethod
    def _action(score: float) -> str:
        """Returns suggested action — frontend always shows ALL as pending."""
        if score >= 0.90:
            return 'high_confidence'
        if score >= 0.75:
            return 'human_review'
        return 'low_confidence'

    # ── Main matching pipeline ─────────────────────────────────────────────────

    def match_materials(self, materials_list: list) -> list:
        """
        Full pipeline:
          PART 1+2: Preprocess + NLP normalize all materials
          PART 3 L1: Find exact normalized-text matches
          FUZZY: RapidFuzz blocking + candidate generation
          PART 4: 4-layer AI engine on candidates
          NMC: Generate standardized codes for all match pairs
        """
        _NMC_COUNTERS.clear()
        self.matches = []

        # ── PART 1+2: Preprocess ────────────────────────────────────────────
        processed = []
        for mat in materials_list:
            p = self._preprocess(mat)
            if p is not None:
                processed.append(p)
        self.materials = processed
        n = len(processed)
        logging.info(f"[MatchEngine] {len(materials_list)} input → {n} valid after preprocessing")

        if n < 2:
            return []

        # ── PART 3: L1 Exact Match ───────────────────────────────────────────
        exact_groups = _l1_exact_match_groups(processed)
        exact_pairs: set = set()

        for norm_text, idxs in exact_groups.items():
            for a in range(len(idxs)):
                for b in range(a + 1, len(idxs)):
                    i, j = idxs[a], idxs[b]
                    pair_key = (min(i, j), max(i, j))
                    if pair_key not in exact_pairs:
                        exact_pairs.add(pair_key)
                        m1, m2 = processed[i], processed[j]
                        nmc = _generate_nmc_code(m1.get('desc', ''), m1.get('specs', ''), m1.get('code', ''), self._keyword_category(m1.get('desc', '')))
                        self.matches.append(self._build_match(m1, m2, i, j, 1.0, "L1 Exact normalized text match", 'exact', nmc))

        logging.info(f"[MatchEngine] L1 exact: {len(self.matches)} match pairs")

        # ── FUZZY + PART 4: Candidate generation & AI layers ─────────────────
        block_index = _build_block_index(processed)
        seen_pairs: set = set(exact_pairs)

        for i in range(n):
            m1 = processed[i]
            t1 = m1.get('_normalized_text', '')
            tokens1 = _get_block_tokens(t1)

            # Blocking: gather candidates sharing at least one meaningful token
            candidate_idxs: set = set()
            for tok in tokens1:
                if tok in block_index:
                    candidate_idxs.update(block_index[tok])
            candidate_idxs.discard(i)

            # Fallback: rapidfuzz process.extract
            if not candidate_idxs and HAS_RAPIDFUZZ:
                hits = rf_process.extract(
                    t1,
                    [p.get('_normalized_text', '') for p in processed],
                    scorer=rf_fuzz.token_set_ratio,
                    limit=12,
                    score_cutoff=60,
                )
                candidate_idxs = {h[2] for h in hits if h[2] != i}

            for j in sorted(candidate_idxs):
                if j <= i:
                    continue
                pair_key = (i, j)
                if pair_key in seen_pairs:
                    continue

                m2 = processed[j]
                t2 = m2.get('_normalized_text', '')

                # Part 0to4 §3 filter: shared tokens OR high textual similarity
                tokens2 = _get_block_tokens(t2)
                shared  = len(tokens1 & tokens2)
                text_sim = _calculate_textual_similarity(t1, t2, m1.get('desc', ''), m2.get('desc', ''))

                if not (shared >= 1 or text_sim >= 82):
                    continue
                if text_sim < 60:
                    continue

                # PART 4: 4-layer AI engine
                score, reason, layer = None, None, None
                for fn in [self._layer1_exact, self._layer2_fuzzy, self._layer3_attribute, self._layer4_semantic]:
                    score, reason, layer = fn(m1, m2)
                    if score is not None and score >= 0.70:
                        break

                if score is not None and score >= 0.70:
                    seen_pairs.add(pair_key)
                    nmc = _generate_nmc_code(m1.get('desc', ''), m1.get('specs', ''), m1.get('code', ''), self._keyword_category(m1.get('desc', '')))
                    self.matches.append(self._build_match(m1, m2, i, j, score, reason, layer, nmc))

        self.matches.sort(key=lambda x: x['match_score'], reverse=True)
        logging.info(f"[MatchEngine] Total matches: {len(self.matches)}")
        return self.matches

    def _build_match(self, m1, m2, i, j, score, reason, layer, nmc_code):
        std_desc = m1.get('desc', '') if len(m1.get('desc', '')) >= len(m2.get('desc', '')) else m2.get('desc', '')
        return {
            'material1_id':           m1.get('id', i),
            'material2_id':           m2.get('id', j),
            'material1_code':         m1.get('code', ''),
            'material1_desc':         m1.get('desc', ''),
            'material1_cpse':         m1.get('cpse', m1.get('CPSE Name', 'Unknown')),
            'material1_specs':        m1.get('specs', ''),
            'material2_code':         m2.get('code', ''),
            'material2_desc':         m2.get('desc', ''),
            'material2_cpse':         m2.get('cpse', m2.get('CPSE Name', 'Unknown')),
            'material2_specs':        m2.get('specs', ''),
            'match_score':            round(float(score), 4),
            'match_reason':           reason,
            'match_layer':            layer,
            'layer':                  layer,
            'action':                 self._action(score),
            'status':                 'pending',          # always pending — human decides
            'category':               self._keyword_category(m1.get('desc', '')),
            'recommended_code':       nmc_code,
            'unified_description':    std_desc,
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
        logging.error(f"[MatchEngine] Invalid JSON: {e}")
        print(json.dumps([]))
        sys.exit(1)

    matcher = MaterialMatcherV3()
    matches = matcher.match_materials(materials)
    print(json.dumps(matches, ensure_ascii=False))
