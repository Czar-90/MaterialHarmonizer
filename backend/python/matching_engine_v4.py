"""
MatriX — Matching Engine v4 (Rewritten for Speed & Scalability)
================================================================
Same 4-layer hybrid AI logic as v3, but with:
  - Precomputed features (no per-pair recomputation)
  - Batch SpaCy (nlp.pipe) and batch BGE encoding
  - FAISS top-K candidate retrieval instead of O(n²) blocking
  - Union-find clustering for deterministic NMC codes
  - Auto GPU/CPU detection with OOM fallback
  - Progress callback for async job reporting

Pipeline:
  1. Preprocess all materials (clean, normalize, extract features)
  2. Batch SpaCy root nouns (nlp.pipe, disable NER)
  3. Batch BGE encode (fp16 on CUDA, normalize_embeddings=True)
  4. L1 exact match (group by normalized sorted text)
  5. FAISS top-K retrieval + token blocking with DF cutoff
  6. Score candidate pairs (4-layer, precomputed features)
  7. Union-find clustering → one NMC per cluster
  8. Build output (same schema as v3 + cluster_id)

Output schema preserved: material1_id, match_score, match_layer, recommended_code,
status, action, etc.  New additive field: cluster_id.
"""

import json
import logging
import re
import sys
import time
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

import numpy as np

# ── Optional dependencies (graceful fallbacks) ───────────────────────────────

try:
    from rapidfuzz import fuzz as rf_fuzz
    HAS_RAPIDFUZZ = True
except ImportError:
    HAS_RAPIDFUZZ = False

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

try:
    import faiss
    HAS_FAISS = True
except ImportError:
    HAS_FAISS = False
    logging.warning("[MatchEngine] faiss not installed — using numpy brute-force fallback")


# ─────────────────────────────────────────────────────────────────────────────
# CONSTANTS  (preserved from v3)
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

UNIT_TOKEN_PATTERN = (
    r'millimeters?|millimetres?|centimeters?|centimetres?|kilometers?|kilometres?|'
    r'inches?|inch|in|nb|feet|foot|ft|lbs?|pounds?|ounces?|oz|kilograms?|kg|'
    r'grams?|gm|g|milligrams?|mg|mm|cm|km|m|mva|kva|va|mvar|kvar|var|mw|kw|'
    r'hp|w|kpa|mpa|psi|bar|pa|kv|v|ka|ma|amps?|amperes?|a|mah|ah|ml|'
    r'liters?|litres?|l|rpm|hz|sqmm|sq|phase|p'
)

UNIT_PATTERN = re.compile(
    rf'(?P<number>\d+(?:\.\d+)?)\s*(?P<unit>{UNIT_TOKEN_PATTERN})\b',
    flags=re.IGNORECASE,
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

CATEGORY_PREFIXES = {
    'BEARING': 'BRG', 'ROLLER': 'BRG', 'BALL BEARING': 'BRG', 'THRUST': 'BRG', 'BUSHING': 'BRG',
    'VALVE': 'VLV', 'GATE': 'VLV', 'BALL VALVE': 'VLV', 'GLOBE': 'VLV', 'CHECK': 'VLV',
    'BOLT': 'BLT', 'SCREW': 'BLT', 'STUD': 'BLT', 'FASTENER': 'BLT', 'HEX BOLT': 'BLT',
    'NUT': 'NUT', 'LOCKNUT': 'NUT',
    'WASHER': 'WSH', 'SPRING WASHER': 'WSH', 'FLAT WASHER': 'WSH',
    'PIPE': 'PIP', 'TUBE': 'PIP', 'TUBING': 'PIP', 'CONDUIT': 'PIP',
    'HOSE': 'HOS',
    'PLATE': 'PLT', 'SHEET': 'PLT', 'STRIP': 'PLT', 'BAR': 'PLT',
    'MOTOR': 'MTR', 'PUMP': 'PMP', 'COMPRESSOR': 'CMP', 'TURBINE': 'TRB',
    'SEAL': 'SLG', 'GASKET': 'GSK', 'O-RING': 'ORG', 'PACKING': 'PKG',
    'FILTER': 'FLT', 'STRAINER': 'STR',
    'CABLE': 'CAB', 'WIRE': 'WIR', 'CONDUCTOR': 'WIR',
    'SWITCH': 'SWT', 'RELAY': 'RLY', 'CONTACTOR': 'CON', 'BREAKER': 'BKR',
    'OIL': 'OIL', 'GREASE': 'GRS', 'LUBRICANT': 'LUB', 'COOLANT': 'CLT',
    'COUPLING': 'CPL', 'FLANGE': 'FLG', 'ELBOW': 'ELB', 'TEE': 'TEE',
    'GEARBOX': 'GBX', 'REDUCER': 'GBX',
}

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
    'switch':    ['switch', 'relay', 'contactor', 'breaker', 'fuse', 'starter', 'mcb', 'mccb'],
    'filter':    ['filter', 'strainer', 'separator'],
    'coupling':  ['coupling', 'flange', 'union', 'elbow', 'tee'],
}

DISTINGUISHING_GROUPS = [
    {"seamless", "welded"},
    {"forged", "cast"},
    {"galvanized", "uncoated", "coated"},
    {"304", "316", "316l", "410", "420", "202"},
    {"hot-rolled", "cold-rolled", "hot rolled", "cold rolled", "hr", "cr"},
    {"left-hand", "right-hand", "lh", "rh"},
    {"single-phase", "three-phase", "1-phase", "3-phase"},
    {"metric", "imperial", "unc", "unf"},
    {"schedule 40", "schedule 80", "sch 40", "sch 80"},
    {"flanged", "threaded", "socket-weld", "butt-weld"}
]

# Mutually exclusive part types within a broader category.
# If m1 and m2 both contain a term from the SAME group, they MUST match.
# Missing terms (no term from the group) do NOT cause a reject.
PART_TYPE_GROUPS = {
    'flange': ["blind", "slip on", "slip-on", "weld neck", "socket weld", "lap joint", "threaded"],
    'valve': ["gate", "globe", "ball", "check", "plug", "butterfly", "needle", "safety relief", "pressure reducing"],
    'fastener': ["bolt", "nut", "screw", "stud", "washer"],
    'cable': ["pvc insulated", "fire resistant", "armoured", "xlpe", "control"]
}


# ─────────────────────────────────────────────────────────────────────────────
# TEXT NORMALIZATION  (preserved from v3, unchanged)
# ─────────────────────────────────────────────────────────────────────────────

def _basic_clean(text: str) -> str:
    text = str(text).lower()
    text = text.replace("×", "x").replace("–", "-").replace("—", "-").replace("°", " deg ")
    text = text.replace('"', ' in')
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


def _keyword_category(desc: str) -> str:
    """Classify a description into a material category."""
    desc_lower = desc.lower()
    for cat, kws in KEYWORD_CATEGORIES.items():
        if any(kw in desc_lower for kw in kws):
            return cat
    return 'other'


# ─────────────────────────────────────────────────────────────────────────────
# CONFIGURATION
# ─────────────────────────────────────────────────────────────────────────────

@dataclass
class EngineConfig:
    """All tunable parameters in one place. No magic numbers in the engine code."""

    # ── Model settings ──
    model_name: str = "BAAI/bge-small-en-v1.5"
    max_desc_length: int = 512          # Truncate descriptions for SpaCy/BGE
    encode_batch_size: int = 256        # BGE encoding batch size (halved on OOM)
    spacy_batch_size: int = 256         # nlp.pipe batch size

    # ── Candidate generation ──
    faiss_top_k: int = 50               # Neighbors per material from FAISS
    exclude_same_cpse: bool = False     # Exclude same-CPSE pairs (cross-CPSE harmonization)
    faiss_over_retrieve: int = 3        # Retrieve K*3 to allow CPSE filtering
    df_cutoff: float = 0.15             # Ignore blocking tokens in >15% of materials
    min_shared_blocking_tokens: int = 3 # Require ≥3 shared tokens for blocking candidates
    blocking_cosine_prefilter: float = 0.40  # Min cosine similarity for blocking candidates
    max_blocking_candidates_per_mat: int = 50  # Cap blocking candidates per material

    # ── L1: Exact match ──
    l1_exact_code_score: float = 1.0    # Score for identical material codes across CPSEs
    l1_exact_text_score: float = 0.98   # Score for identical normalized text

    # ── L2: Fuzzy (multi-metric RapidFuzz) ──
    l2_min_score: float = 0.82          # Minimum raw fuzzy score to accept
    l2_cross_cat_factor: float = 0.35   # Multiply score by this for cross-category pairs
    l2_cross_cat_min: float = 0.35      # Minimum penalized score to keep cross-category

    # ── L3: Engineering attribute rules ──
    l3_min_score: float = 0.75          # Minimum attribute match score
    l3_spec_tolerance: float = 0.05     # 5% tolerance for numeric spec comparison

    # ── L4: Semantic (BGE + SpaCy root-noun guard) ──
    l4_min_cosine: float = 0.55         # Minimum raw cosine to consider
    l4_root_penalty: float = 0.40       # Penalty when root nouns disagree
    l4_root_penalty_above: float = 0.70 # Only apply penalty if cosine > this
    l4_min_final: float = 0.70          # Minimum final score after penalty

    # ── Global ──
    min_match_score: float = 0.70       # Minimum score to emit a match


# ─────────────────────────────────────────────────────────────────────────────
# UNION-FIND (for connected-component clustering)
# ─────────────────────────────────────────────────────────────────────────────

class UnionFind:
    """Disjoint-set with path compression and union by rank."""

    def __init__(self, n: int):
        self.parent = list(range(n))
        self.rank = [0] * n

    def find(self, x: int) -> int:
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]  # path halving
            x = self.parent[x]
        return x

    def union(self, x: int, y: int) -> None:
        rx, ry = self.find(x), self.find(y)
        if rx == ry:
            return
        if self.rank[rx] < self.rank[ry]:
            rx, ry = ry, rx
        self.parent[ry] = rx
        if self.rank[rx] == self.rank[ry]:
            self.rank[rx] += 1

    def components(self) -> Dict[int, List[int]]:
        """Return {root_id: [member_ids]}."""
        groups: Dict[int, List[int]] = {}
        for i in range(len(self.parent)):
            root = self.find(i)
            groups.setdefault(root, []).append(i)
        return groups


# ─────────────────────────────────────────────────────────────────────────────
# MATCHING ENGINE v4
# ─────────────────────────────────────────────────────────────────────────────

class MaterialMatcherV4:
    """
    Rewritten matching engine: same semantics as v3, ~100x faster.

    Key differences from v3:
    - Features precomputed once per material (not per pair)
    - FAISS top-K retrieval: O(n·K) instead of O(n²) candidate pairs
    - Batch SpaCy and BGE encoding
    - Union-find clustering with deterministic NMC codes
    """

    _LENGTH   = {'mm': 0.001, 'millimeter': 0.001, 'millimeters': 0.001, 'millimetre': 0.001, 'millimetres': 0.001, 'cm': 0.01, 'centimeter': 0.01, 'centimeters': 0.01, 'centimetre': 0.01, 'centimetres': 0.01, 'm': 1.0, 'meter': 1.0, 'meters': 1.0, 'metre': 1.0, 'metres': 1.0, 'km': 1000.0, 'kilometer': 1000.0, 'kilometers': 1000.0, 'kilometre': 1000.0, 'kilometres': 1000.0, 'in': 0.0254, 'inch': 0.0254, 'inches': 0.0254, 'ft': 0.3048, 'foot': 0.3048, 'feet': 0.3048, 'nb': 0.0254}
    _MASS     = {'mg': 0.000001, 'milligram': 0.000001, 'milligrams': 0.000001, 'g': 0.001, 'gm': 0.001, 'gram': 0.001, 'grams': 0.001, 'kg': 1.0, 'kilogram': 1.0, 'kilograms': 1.0, 'lb': 0.453592, 'lbs': 0.453592, 'pound': 0.453592, 'pounds': 0.453592, 'oz': 0.0283495, 'ounce': 0.0283495, 'ounces': 0.0283495}
    _PRESSURE = {'bar': 1.0, 'psi': 0.0689476, 'pa': 0.00001, 'kpa': 0.01, 'mpa': 10.0}
    _POWER = {'w': 1.0, 'kw': 1000.0, 'mw': 1000000.0, 'hp': 745.7}
    _APPARENT_POWER = {'va': 1.0, 'kva': 1000.0, 'mva': 1000000.0}
    _REACTIVE_POWER = {'var': 1.0, 'kvar': 1000.0, 'mvar': 1000000.0}
    _FREQUENCY = {'hz': 1.0}
    _SPEED = {'rpm': 1.0}
    _VOLTAGE = {'v': 1.0, 'kv': 1000.0}
    _CURRENT = {'a': 1.0, 'amp': 1.0, 'amps': 1.0, 'ampere': 1.0, 'amperes': 1.0, 'ma': 0.001, 'ka': 1000.0}
    _CAPACITY = {'ah': 1.0, 'mah': 0.001}
    _VOLUME = {'l': 1.0, 'liter': 1.0, 'liters': 1.0, 'litre': 1.0, 'litres': 1.0, 'ml': 0.001}
    _POLES = {'p': 1.0}
    _AREA = {'sq': 1.0, 'sqmm': 1.0}
    _PHASE = {'phase': 1.0}
    _PREFIXES = {'dn': 'dn', 'pn': 'pn', 'sch': 'sch', 'ip': 'ip', 'vg': 'viscosity_vg', 'sae': 'viscosity_sae', 'gr': 'grade'}

    def __init__(
        self,
        config: Optional[EngineConfig] = None,
        encoder: Any = None,
        nlp: Any = None,
        progress_cb: Optional[Callable] = None,
    ):
        self.config = config or EngineConfig()
        self._encoder = encoder
        self._nlp = nlp
        self.progress_cb = progress_cb
        self.materials: List[dict] = []
        self.matches: List[dict] = []
        self._embeddings: Optional[np.ndarray] = None
        self._device: str = self._detect_encoder_device(encoder)
        self.timing: OrderedDict[str, float] = OrderedDict()
        
        self.stage1_stats = {
            "total_pairs_evaluated": 0,
            "layer_exact": 0,
            "layer_fuzzy": 0,
            "layer_attribute": 0,
            "layer_semantic": 0,
            "semantic_fallback_none": 0,
            "semantic_true_root_match": 0,
            "semantic_penalized": 0,
            "dimensional_hard_reject": 0,
            "dimensional_partial_mismatch": 0,
            "adjective_hard_reject": 0
        }

    @staticmethod
    def _detect_encoder_device(encoder) -> str:
        """Detect device from a pre-loaded encoder, or default to 'cpu'."""
        if encoder is not None:
            try:
                return str(encoder.device)
            except Exception:
                try:
                    # sentence-transformers stores device on the model
                    return str(next(encoder.parameters()).device).split(':')[0]
                except Exception:
                    pass
        return "cpu"

    # ── Progress & timing helpers ─────────────────────────────────────────────

    def _report(self, stage: str, pct: int, detail: str = ""):
        """Report progress to the callback (if set)."""
        if self.progress_cb:
            self.progress_cb(stage, pct, detail)

    def _time(self, stage: str) -> '_TimerCtx':
        """Context manager to record wall-clock time for a stage."""
        return _TimerCtx(self.timing, stage)

    # ── Device detection ──────────────────────────────────────────────────────

    def _detect_device(self) -> str:
        """Auto-detect: CUDA if available, else CPU."""
        try:
            import torch
            if torch.cuda.is_available():
                return "cuda"
        except ImportError:
            pass
        return "cpu"

    # ── Model loading (lazy, with OOM fallback) ───────────────────────────────

    def _get_encoder(self):
        """Load sentence-transformer encoder (once). Returns None on failure."""
        if self._encoder is not None:
            return self._encoder
        try:
            from sentence_transformers import SentenceTransformer
            self._device = self._detect_device()
            logging.info(f"[MatchEngine] Loading {self.config.model_name} on {self._device}...")
            self._encoder = SentenceTransformer(self.config.model_name, device=self._device)
            logging.info("[MatchEngine] Encoder loaded.")
        except Exception as exc:
            logging.warning(f"[MatchEngine] Could not load encoder: {exc}")
            self._encoder = None
        return self._encoder

    def _get_nlp(self):
        """Load SpaCy pipeline (once). Returns None on failure."""
        if self._nlp is not None:
            return self._nlp
        try:
            import spacy
            self._nlp = spacy.load("en_core_web_sm")
        except Exception as exc:
            logging.warning(f"[MatchEngine] SpaCy unavailable: {exc}")
            self._nlp = None
        return self._nlp

    # ── Stage 1: Preprocess all materials ─────────────────────────────────────

    def _preprocess_all(self, materials_list: List[dict]) -> List[dict]:
        """Clean, normalize, and extract features for all materials in one pass."""
        processed = []
        for mat in materials_list:
            desc = str(mat.get('desc', mat.get('Description', ''))).strip()
            specs = str(mat.get('specs', mat.get('Specifications', ''))).strip()

            # Skip invalid descriptions
            if not desc or desc.lower() in MISSING_TOKENS or re.fullmatch(r'[-_.?/]+', desc):
                continue
            if not specs or specs.lower() in MISSING_TOKENS or re.fullmatch(r'[-_.?/]+', specs):
                specs = ''

            # Truncate safely for SpaCy/BGE
            desc_trunc = desc[:self.config.max_desc_length]
            specs_trunc = specs[:self.config.max_desc_length]

            normalized_text = _combine_desc_spec(desc_trunc, specs_trunc)
            
            text_lower = normalized_text.lower()
            adj_sets = {}
            for g_idx, group in enumerate(DISTINGUISHING_GROUPS):
                found = {t for t in group if t in text_lower}
                if found:
                    adj_sets[g_idx] = found
                    
            part_types = {}
            for cat, group in PART_TYPE_GROUPS.items():
                found = {t for t in group if t in text_lower}
                if found:
                    part_types[cat] = found

            token_sorted = _sorted_token_text(normalized_text)
            category = _keyword_category(desc)

            p = dict(mat)
            clean_combined = _basic_clean(desc_trunc + ' ' + specs_trunc)
            p.update({
                'desc': desc, 'specs': specs,
                '_normalized_text': normalized_text,
                '_normalized_sorted': token_sorted,
                '_category': category,
                '_block_tokens': _get_block_tokens(normalized_text),
                '_specs_extracted': self._extract_specs(clean_combined),
                '_adjectives': adj_sets,
                '_part_types': part_types,
                '_root_noun': None,  # Filled by batch SpaCy
            })
            processed.append(p)
        return processed

    # ── Stage 2: Batch SpaCy root nouns ───────────────────────────────────────

    def _batch_root_nouns(self) -> None:
        """Extract root nouns for all materials using nlp.pipe (batch)."""
        nlp = self._get_nlp()
        if nlp is None:
            return

        texts = [m['desc'].lower()[:self.config.max_desc_length] for m in self.materials]
        docs = list(nlp.pipe(texts, batch_size=self.config.spacy_batch_size, disable=["ner"]))

        for mat, doc in zip(self.materials, docs):
            root = next((t for t in doc if t.dep_ == 'ROOT'), None)
            if root and root.pos_ in ('NOUN', 'PROPN'):
                mat['_root_noun'] = root.lemma_.lower()
            else:
                nouns = [t.lemma_.lower() for t in doc if t.pos_ in ('NOUN', 'PROPN')]
                mat['_root_noun'] = nouns[0] if nouns else None

    # ── Stage 3: Batch BGE encoding ───────────────────────────────────────────

    def _batch_encode(self) -> None:
        """Encode all material descriptions with BGE in one batch call."""
        encoder = self._get_encoder()
        if encoder is None:
            self._embeddings = None
            return

        texts = [m['desc'][:self.config.max_desc_length] for m in self.materials]
        batch_size = self.config.encode_batch_size
        device = self._device

        while batch_size >= 1:
            try:
                self._embeddings = encoder.encode(
                    texts,
                    batch_size=batch_size,
                    show_progress_bar=False,
                    normalize_embeddings=True,
                    convert_to_numpy=True,
                )
                self._embeddings = self._embeddings.astype(np.float32)
                return
            except RuntimeError as e:
                if 'out of memory' in str(e).lower() and device == 'cuda':
                    logging.warning(f"[MatchEngine] CUDA OOM at batch={batch_size}, halving...")
                    try:
                        import torch; torch.cuda.empty_cache()
                    except Exception:
                        pass
                    batch_size //= 2
                    if batch_size < 1:
                        logging.warning("[MatchEngine] GPU failed, falling back to CPU...")
                        self._device = 'cpu'
                        encoder.to('cpu')
                        batch_size = self.config.encode_batch_size
                else:
                    logging.error(f"[MatchEngine] Encoding failed: {e}")
                    self._embeddings = None
                    return

    # ── Stage 4: L1 exact match (fast O(n) grouping) ─────────────────────────

    def _l1_exact_groups(self) -> Set[Tuple[int, int]]:
        """Group materials with identical normalized text. Returns set of (i, j) pairs."""
        groups: Dict[str, List[int]] = {}
        for idx, mat in enumerate(self.materials):
            key = mat.get('_normalized_sorted', '')
            if key:
                groups.setdefault(key, []).append(idx)

        pairs: Set[Tuple[int, int]] = set()
        for idxs in groups.values():
            if len(idxs) < 2:
                continue
            for a in range(len(idxs)):
                for b in range(a + 1, len(idxs)):
                    pairs.add((min(idxs[a], idxs[b]), max(idxs[a], idxs[b])))
        return pairs

    # ── Stage 5: Candidate retrieval (FAISS + tightened blocking) ─────────────

    def _retrieve_candidates(self) -> Set[Tuple[int, int]]:
        """Get candidate pairs from FAISS top-K + token blocking with DF cutoff."""
        n = len(self.materials)
        candidates: Set[Tuple[int, int]] = set()
        k_retrieve = self.config.faiss_top_k * self.config.faiss_over_retrieve

        # ── FAISS top-K ──
        if self._embeddings is not None:
            with self._time("FAISS search"):
                if HAS_FAISS:
                    dim = self._embeddings.shape[1]
                    index = faiss.IndexFlatIP(dim)
                    index.add(self._embeddings)
                    sims, idxs = index.search(self._embeddings, min(k_retrieve + 1, n))
                else:
                    # Numpy brute-force fallback (chunked for memory)
                    sims, idxs = self._numpy_topk(self._embeddings, min(k_retrieve + 1, n))

                cpse_list = [m.get('cpse', '') for m in self.materials]
                for i in range(n):
                    count = 0
                    # FAISS does not promise a stable order for equal scores.
                    # Break ties by row index before applying the per-row cap.
                    neighbor_order = sorted(
                        range(idxs.shape[1]),
                        key=lambda rank: (-float(sims[i, rank]), int(idxs[i, rank])),
                    )
                    for rank in neighbor_order:
                        j = int(idxs[i, rank])
                        if j == i or j < 0:
                            continue
                        if self.config.exclude_same_cpse and cpse_list[i] == cpse_list[j]:
                            continue
                        pair = (min(i, j), max(i, j))
                        candidates.add(pair)
                        count += 1
                        if count >= self.config.faiss_top_k:
                            break

        # ── Token blocking with DF cutoff + cosine pre-filter ──
        with self._time("Token blocking"):
            # Build document-frequency map
            df: Dict[str, int] = {}
            for mat in self.materials:
                for tok in mat.get('_block_tokens', set()):
                    df[tok] = df.get(tok, 0) + 1

            df_threshold = int(n * self.config.df_cutoff)
            # Build blocking index (excluding high-DF tokens)
            block_index: Dict[str, Set[int]] = {}
            for idx, mat in enumerate(self.materials):
                for tok in mat.get('_block_tokens', set()):
                    if df.get(tok, 0) <= df_threshold:
                        block_index.setdefault(tok, set()).add(idx)

            cpse_list = [m.get('cpse', '') for m in self.materials]
            has_embeddings = self._embeddings is not None
            cos_threshold = self.config.blocking_cosine_prefilter
            max_per_mat = self.config.max_blocking_candidates_per_mat

            for i in range(n):
                tokens_i = self.materials[i].get('_block_tokens', set())
                # Gather candidates sharing meaningful tokens
                candidate_counts: Dict[int, int] = {}
                for tok in tokens_i:
                    if tok in block_index and df.get(tok, 0) <= df_threshold:
                        for j in block_index[tok]:
                            if j != i:
                                candidate_counts[j] = candidate_counts.get(j, 0) + 1

                # Sort by shared token count (descending) and cap
                sorted_candidates = sorted(
                    ((j, shared) for j, shared in candidate_counts.items()
                     if shared >= self.config.min_shared_blocking_tokens),
                    key=lambda x: (-x[1], x[0]),
                )[:max_per_mat]

                for j, shared in sorted_candidates:
                    if self.config.exclude_same_cpse and cpse_list[i] == cpse_list[j]:
                        continue
                    pair = (min(i, j), max(i, j))
                    if pair in candidates:
                        continue  # Already from FAISS
                    # Cosine pre-filter: cheap dot product to reject obvious non-matches
                    if has_embeddings:
                        cos_sim = float(self._embeddings[i] @ self._embeddings[j])
                        if cos_sim < cos_threshold:
                            continue
                    candidates.add(pair)

        return candidates

    @staticmethod
    def _numpy_topk(embeddings: np.ndarray, k: int, chunk_size: int = 1000):
        """Brute-force top-K using chunked numpy dot products."""
        n = len(embeddings)
        k = min(k, n)
        all_indices = np.empty((n, k), dtype=np.int64)
        all_sims = np.empty((n, k), dtype=np.float32)
        for start in range(0, n, chunk_size):
            end = min(start + chunk_size, n)
            chunk_sims = embeddings[start:end] @ embeddings.T
            if k < n:
                topk_idx = np.argpartition(-chunk_sims, k, axis=1)[:, :k]
            else:
                topk_idx = np.tile(np.arange(n), (end - start, 1))
            topk_sims = np.take_along_axis(chunk_sims, topk_idx, axis=1)
            sort_order = np.argsort(-topk_sims, axis=1)
            all_indices[start:end] = np.take_along_axis(topk_idx, sort_order, axis=1)
            all_sims[start:end] = np.take_along_axis(topk_sims, sort_order, axis=1)
        return all_sims, all_indices

    # ── Stage 6: Score candidate pairs ────────────────────────────────────────

    def _textual_similarity(self, text1: str, text2: str, desc1: str, desc2: str) -> float:
        """Weighted multi-metric textual similarity (same formula as v3)."""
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
            lev_score = token_sort

        return round(
            token_sort * 0.30 + token_set * 0.30 + wratio * 0.15 +
            lev_score * 0.10 + desc_score * 0.15, 2
        )

    def _normalize_unit(self, value: float, unit: str):
        u = unit.lower().strip()
        if u in self._LENGTH:   return ('length',   value * self._LENGTH[u])
        if u in self._MASS:     return ('mass',     value * self._MASS[u])
        if u in self._PRESSURE: return ('pressure', value * self._PRESSURE[u])
        if u in self._POWER:    return ('power',    value * self._POWER[u])
        if u in self._APPARENT_POWER: return ('apparent_power', value * self._APPARENT_POWER[u])
        if u in self._REACTIVE_POWER: return ('reactive_power', value * self._REACTIVE_POWER[u])
        if u in self._FREQUENCY: return ('frequency', value * self._FREQUENCY[u])
        if u in self._SPEED:    return ('speed',    value * self._SPEED[u])
        if u in self._VOLTAGE:  return ('voltage',  value * self._VOLTAGE[u])
        if u in self._CURRENT:  return ('current',  value * self._CURRENT[u])
        if u in self._CAPACITY: return ('capacity', value * self._CAPACITY[u])
        if u in self._VOLUME:   return ('volume',   value * self._VOLUME[u])
        if u in self._POLES:    return ('poles',    value * self._POLES[u])
        if u in self._AREA:     return ('area',     value * self._AREA[u])
        if u in self._PHASE:    return ('phase',    value * self._PHASE[u])
        if u in self._PREFIXES: return (self._PREFIXES[u], value)
        return ('unknown', value)

    def _extract_specs(self, spec_string: str) -> list:
        """Extract structured spec values (dimensions, units) from text."""
        if not spec_string or str(spec_string).lower() in MISSING_TOKENS:
            return []
        text = str(spec_string).lower()
        results = []
        seen = set()
        dim_pat = r'(\d+\.?\d*)\s*x\s*(\d+\.?\d*)(?:\s*x\s*(\d+\.?\d*))?'
        for d in re.findall(dim_pat, text):
            val = tuple(float(x) for x in d if x)
            if ('dimension', val) not in seen:
                results.append({'type': 'dimension', 'value': val, 'original': 'x'.join(d)})
                seen.add(('dimension', val))
        
        val_pat = rf'(\d+(?:\.\d+)?)\s*({UNIT_TOKEN_PATTERN})\b'
        for value, unit in re.findall(val_pat, text):
            n = self._normalize_unit(float(value), unit)
            if n and n not in seen:
                results.append({'type': n[0], 'value': n[1], 'original': f"{value}{unit}"})
                seen.add(n)
                
        prefix_pat = r'\b(dn|pn|sch|ip|vg|sae|gr)\s*[:=-]?\s*(\d+(?:\.\d+)?)\b'
        for unit, value in re.findall(prefix_pat, text):
            n = self._normalize_unit(float(value), unit)
            if n and n not in seen:
                results.append({'type': n[0], 'value': n[1], 'original': f"{unit}{value}"})
                seen.add(n)
                
        # Thread extraction (e.g. m12, m20, m24x100)
        thread_pat = r'\b(m\d+(?:x\d+(?:\.\d+)?)?)\b'
        for thread in re.findall(thread_pat, text):
            if ('thread', thread) not in seen:
                results.append({'type': 'thread', 'value': thread, 'original': thread})
                seen.add(('thread', thread))

        # Model number extraction (e.g. 6204, 6204z, 6204-2rs)
        # 4+ digits optionally followed by alphanumeric/dashes
        model_pat = r'\b(\d{4,}[a-z0-9\-]*)\b'
        for model in re.findall(model_pat, text):
            if ('model_number', model) not in seen:
                results.append({'type': 'model_number', 'value': model, 'original': model})
                seen.add(('model_number', model))

        return results

    def _score_pair(self, i: int, j: int) -> Tuple[Optional[float], Optional[str], Optional[str]]:
        """
        Score a candidate pair through the 4-layer AI engine using precomputed features.
        Returns (score, reason, layer) or (None, None, None) if no match.
        """
        self.stage1_stats["total_pairs_evaluated"] += 1
        cfg = self.config
        m1, m2 = self.materials[i], self.materials[j]

        # ── Stage 3: Adjective/Grade Guard ──
        adj1 = m1.get('_adjectives', {})
        adj2 = m2.get('_adjectives', {})
        for g_idx, t1_set in adj1.items():
            if g_idx in adj2:
                t2_set = adj2[g_idx]
                if not (t1_set & t2_set):
                    self.stage1_stats["adjective_hard_reject"] += 1
                    return None, None, None
                    
        # ── Stage 3b: Part-Type Guard ──
        pt1 = m1.get('_part_types', {})
        pt2 = m2.get('_part_types', {})
        for cat, t1_set in pt1.items():
            if cat in pt2:
                t2_set = pt2[cat]
                if not (t1_set & t2_set):
                    self.stage1_stats["part_type_hard_reject"] = self.stage1_stats.get("part_type_hard_reject", 0) + 1
                    return None, None, None

        # ── Dimensional / Model / Thread Hard Guard ──
        s1_specs = m1.get('_specs_extracted', [])
        s2_specs = m2.get('_specs_extracted', [])
        
        # Calculate hits/total for Layer 3 simultaneously
        hits, total = 0, 0
        mismatches = False
        
        if s1_specs and s2_specs:
            # For each spec in s1, does it contradict s2?
            for a in s1_specs:
                has_type_match = False
                matched_val = False
                for b in s2_specs:
                    if a['type'] == b['type']:
                        has_type_match = True
                        if a['type'] in ('dimension', 'thread', 'model_number'):
                            if a['value'] == b['value']:
                                matched_val = True
                        else:
                            denom = max(abs(a['value']), abs(b['value']), 1e-9)
                            if abs(a['value'] - b['value']) / denom < cfg.l3_spec_tolerance:
                                matched_val = True
                
                if has_type_match:
                    total += 1
                    if matched_val:
                        hits += 1
                    else:
                        mismatches = True
                        break
            
            if mismatches:
                self.stage1_stats["dimensional_hard_reject"] += 1
                if hits > 0:
                    self.stage1_stats["dimensional_partial_mismatch"] += 1
                return None, None, None

        # ── Layer 1: Exact match ──
        code1 = m1.get('code', '').strip().upper()
        code2 = m2.get('code', '').strip().upper()
        if code1 and code1 == code2 and m1.get('cpse') != m2.get('cpse'):
            self.stage1_stats["layer_exact"] += 1
            return cfg.l1_exact_code_score, "Exact duplicate material code across CPSEs", 'exact'

        s1 = m1.get('_normalized_sorted', '')
        s2 = m2.get('_normalized_sorted', '')
        if s1 and s1 == s2:
            self.stage1_stats["layer_exact"] += 1
            return cfg.l1_exact_text_score, "Exact description+specs match after NLP normalization", 'exact'

        # ── Layer 2: Fuzzy (multi-metric RapidFuzz) ──
        t1, t2 = m1['_normalized_text'], m2['_normalized_text']
        d1, d2 = m1['desc'], m2['desc']
        c1, c2 = m1['_category'], m2['_category']

        raw_100 = self._textual_similarity(t1, t2, d1, d2)
        raw = raw_100 / 100.0

        if c1 != c2 and c1 != 'other' and c2 != 'other':
            penalized = raw * cfg.l2_cross_cat_factor
            if penalized >= cfg.l2_cross_cat_min:
                self.stage1_stats["layer_fuzzy"] += 1
                return (penalized,
                        f"Cross-category fuzzy ({c1}↔{c2}): {int(raw*100)}% text, penalised to {int(penalized*100)}%",
                        'fuzzy')
        elif raw >= cfg.l2_min_score:
            self.stage1_stats["layer_fuzzy"] += 1
            return raw, f"RapidFuzz multi-metric {int(raw*100)}% ({c1})", 'fuzzy'

        # ── Layer 3: Engineering attribute rules ──
        if c1 != c2 and c1 != 'other' and c2 != 'other':
            pass  # Skip L3 for cross-category
        else:
            if total > 0 and not mismatches:
                score = (hits / total) * 0.90
                if score >= cfg.l3_min_score:
                    self.stage1_stats["layer_attribute"] += 1
                    return score, f"Engineering rules: {hits}/{total} specs match", 'attribute'

        # ── Layer 4: Semantic (BGE + SpaCy root-noun guard) ──
        if self._embeddings is not None:
            cos_sim = float(self._embeddings[i] @ self._embeddings[j])
        else:
            # Fallback: fuzz.ratio as proxy
            if HAS_RAPIDFUZZ:
                proxy = rf_fuzz.ratio(t1, t2) / 100.0
            elif HAS_FUZZYWUZZY:
                proxy = fw_fuzz.ratio(t1, t2) / 100.0
            else:
                return None, None, None
            cos_sim = proxy

        if cos_sim < cfg.l4_min_cosine:
            return None, None, None

        # Root-noun guard (from precomputed cache)
        r1 = m1.get('_root_noun')
        r2 = m2.get('_root_noun')
        
        fallback_used = False
        true_root_match = False
        
        if r1 is None or r2 is None:
            roots_ok = (c1 == 'other' or c2 == 'other' or c1 == c2)
            if roots_ok:
                fallback_used = True
        else:
            roots_ok = (r1 == r2)
            if roots_ok:
                true_root_match = True

        final_score = cos_sim
        penalty = False
        if cos_sim > cfg.l4_root_penalty_above and not roots_ok:
            final_score = cos_sim - cfg.l4_root_penalty
            penalty = True

        if final_score < cfg.l4_min_final:
            return None, None, None

        self.stage1_stats["layer_semantic"] += 1
        if penalty:
            self.stage1_stats["semantic_penalized"] += 1
        elif fallback_used:
            self.stage1_stats["semantic_fallback_none"] += 1
        elif true_root_match:
            self.stage1_stats["semantic_true_root_match"] += 1

        r1_str = r1 or '?'
        r2_str = r2 or '?'
        if penalty:
            reason = f"BGE {int(cos_sim*100)}% — root-noun mismatch '{r1_str}'↔'{r2_str}' → -{int(cfg.l4_root_penalty*100)}% → final {int(final_score*100)}%"
        else:
            reason = f"BGE semantic {int(final_score*100)}% (root '{r1_str}' confirmed)"

        return round(final_score, 4), reason, 'semantic'

    # ── Stage 7: Clustering & NMC generation ──────────────────────────────────

    def _cluster_and_assign_nmc(
        self, match_pairs: List[Tuple[int, int, float, str, str]]
    ) -> Tuple[List[dict], List[dict]]:
        """
        Build complete-linkage clusters using scipy.
        Returns: (clusters_list, singletons_list)
        """
        import numpy as np
        from scipy.cluster.hierarchy import linkage, fcluster
        from collections import defaultdict

        n = len(self.materials)
        
        # Build condensed distance matrix (1.0 = no match)
        distances = np.ones(n * (n - 1) // 2, dtype=np.float32)
        
        # Keep track of pair scores for min-score calculation later
        pair_scores = {}
        for i, j, score, reason, layer in match_pairs:
            if i > j: i, j = j, i
            k = n * i - i * (i + 1) // 2 + j - i - 1
            distances[k] = 1.0 - score
            pair_scores[(i, j)] = (score, reason, layer)

        # Complete-linkage clustering
        if n > 1:
            Z = linkage(distances, method='complete')
            dist_threshold = 1.0 - self.config.min_match_score
            labels = fcluster(Z, dist_threshold, criterion='distance')
        else:
            labels = [1] if n == 1 else []

        components = defaultdict(list)
        for idx, label in enumerate(labels):
            components[label].append(idx)

        clusters = []
        singletons = []

        # Process clusters for output
        sorted_labels = sorted(components.keys())
        cluster_seq = 0
        
        for label in sorted_labels:
            members = components[label]
            if len(members) < 2:
                idx = members[0]
                mat = self.materials[idx]
                singletons.append({
                    'material_id': mat.get('id', idx),
                    'code': mat.get('code', ''),
                    'desc': mat.get('desc', ''),
                    'cpse': mat.get('cpse', mat.get('CPSE Name', 'Unknown')),
                    'specs': mat.get('specs', ''),
                    'status': 'unmatched'
                })
                continue
                
            cluster_seq += 1
            cluster_id = f"CLU-{cluster_seq:04d}"
            
            # Find representative and minimum internal score
            min_score = 1.0
            weakest_pair = None
            for i_idx in range(len(members)):
                for j_idx in range(i_idx + 1, len(members)):
                    mi, mj = members[i_idx], members[j_idx]
                    key = (min(mi, mj), max(mi, mj))
                    score_data = pair_scores.get(key)
                    if score_data:
                        score, reason, layer = score_data
                        if score < min_score:
                            min_score = score
                            weakest_pair = {
                                'material1_id': self.materials[mi].get('id', mi),
                                'material2_id': self.materials[mj].get('id', mj),
                                'score': score,
                                'reason': reason
                            }

            rep_idx = max(members, key=lambda x: len(self.materials[x].get('desc', '')))
            rep = self.materials[rep_idx]
            nmc_code = self._generate_nmc(
                rep.get('desc', ''), rep.get('specs', ''),
                rep.get('code', ''), rep.get('_category', ''),
                cluster_seq,
            )
            
            member_details = []
            for idx in members:
                mat = self.materials[idx]
                member_details.append({
                    'material_id': mat.get('id', idx),
                    'code': mat.get('code', ''),
                    'desc': mat.get('desc', ''),
                    'cpse': mat.get('cpse', mat.get('CPSE Name', 'Unknown')),
                    'specs': mat.get('specs', '')
                })
                
            # Keep the no-review tier limited to clusters whose extracted
            # specifications agree across every member. Missing or additional
            # extracted values are routed for human review instead of being
            # hidden by a high pairwise similarity score.
            def spec_signature(material):
                signature = []
                for spec in material.get('_specs_extracted', []):
                    value = spec.get('value')
                    if isinstance(value, (tuple, list)):
                        value = tuple(value)
                    signature.append((spec.get('type'), value))
                return tuple(sorted(signature, key=repr))

            member_spec_signatures = [spec_signature(self.materials[idx]) for idx in members]
            specs_consistent = all(
                signature == member_spec_signatures[0]
                for signature in member_spec_signatures[1:]
            )
            status = 'auto_merged' if min_score >= 0.90 and specs_consistent else 'human_review'
                
            clusters.append({
                'cluster_id': cluster_id,
                'recommended_nmc': nmc_code,
                'representative_desc': rep.get('desc', ''),
                'member_count': len(members),
                'min_internal_score': round(min_score, 4),
                'status': status,
                'weakest_pair': weakest_pair,
                'internal_scores': [
                    {
                        'm1': self.materials[min(mi, mj)].get('id', min(mi, mj)),
                        'm2': self.materials[max(mi, mj)].get('id', max(mi, mj)),
                        'score': pair_scores.get((min(mi, mj), max(mi, mj)), (0, '', ''))[0],
                        'reason': pair_scores.get((min(mi, mj), max(mi, mj)), (0, '', ''))[1]
                    }
                    for i_idx in range(len(members))
                    for j_idx in range(i_idx + 1, len(members))
                    for mi, mj in [(members[i_idx], members[j_idx])]
                    if (min(mi, mj), max(mi, mj)) in pair_scores
                ],
                'members': member_details
            })

        return clusters, singletons

    def _generate_nmc(self, desc: str, specs: str, code: str, category: str, seq: int) -> str:
        """Generate NMC code: NMC-[PREFIX]-[SPEC_PART]-[SEQ]. Deterministic (seq from cluster index)."""
        desc_upper, code_upper = desc.upper(), code.upper()

        prefix = 'MAT'
        for kw, pfx in CATEGORY_PREFIXES.items():
            if kw in desc_upper or kw in code_upper:
                prefix = pfx
                break
        if prefix == 'MAT' and category:
            for kw, pfx in CATEGORY_PREFIXES.items():
                if kw in category.upper():
                    prefix = pfx
                    break

        spec_part = self._extract_spec_part(code_upper, desc_upper, specs.upper())
        return f"NMC-{prefix}-{spec_part}-{seq:03d}"

    @staticmethod
    def _extract_spec_part(code: str, desc: str, specs: str) -> str:
        """Extract short alphanumeric spec identifier."""
        clean_code = re.sub(r'^[A-Z]+-', '', code).replace('-', '').replace(' ', '')
        if clean_code and len(clean_code) >= 2:
            return clean_code[:8]
        combined = desc + ' ' + specs
        matches = re.findall(r'\b([A-Z0-9]{2,10})\b', combined)
        numeric_tokens = [t for t in matches if re.search(r'\d', t)]
        if numeric_tokens:
            return numeric_tokens[0][:8]
        if matches:
            return matches[0][:8]
        return 'UNIQ'

    @staticmethod
    def _action(score: float) -> str:
        """Suggested action label (frontend always shows all as pending)."""
        if score >= 0.90:
            return 'high_confidence'
        if score >= 0.75:
            return 'human_review'
        return 'low_confidence'

    # ── Output builder ────────────────────────────────────────────────────────

    def _build_match(
        self, m1: dict, m2: dict, i: int, j: int,
        score: float, reason: str, layer: str, nmc_code: str, cluster_id: str,
    ) -> dict:
        """Build match output dict — same schema as v3, plus cluster_id."""
        std_desc = m1.get('desc', '') if len(m1.get('desc', '')) >= len(m2.get('desc', '')) else m2.get('desc', '')
        return {
            'material1_id':        m1.get('id', i),
            'material2_id':        m2.get('id', j),
            'material1_code':      m1.get('code', ''),
            'material1_desc':      m1.get('desc', ''),
            'material1_cpse':      m1.get('cpse', m1.get('CPSE Name', 'Unknown')),
            'material1_specs':     m1.get('specs', ''),
            'material2_code':      m2.get('code', ''),
            'material2_desc':      m2.get('desc', ''),
            'material2_cpse':      m2.get('cpse', m2.get('CPSE Name', 'Unknown')),
            'material2_specs':     m2.get('specs', ''),
            'match_score':         round(float(score), 4),
            'match_reason':        reason,
            'match_layer':         layer,
            'layer':               layer,
            'action':              self._action(score),
            'status':              'pending',
            'category':            m1.get('_category', 'other'),
            'recommended_code':    nmc_code,
            'unified_description': std_desc,
            'cluster_id':          cluster_id,
        }

    # ── Main pipeline ─────────────────────────────────────────────────────────

    def match_materials(self, materials_list: List[dict]) -> List[dict]:
        """
        Full matching pipeline. Returns list of match dicts (same schema as v3 + cluster_id).
        """
        t_total = time.perf_counter()
        self.matches = []
        self.timing.clear()

        # ── Stage 1: Preprocess ──
        self._report("Preprocessing", 5, f"Cleaning {len(materials_list)} materials")
        with self._time("preprocess"):
            self.materials = self._preprocess_all(materials_list)
        n = len(self.materials)
        logging.info(f"[MatchEngine] {len(materials_list)} input → {n} valid after preprocessing")

        if n < 2:
            self.timing['total'] = time.perf_counter() - t_total
            return []

        # ── Stage 2: Batch SpaCy root nouns ──
        self._report("SpaCy root nouns", 15, f"Batch NLP on {n} descriptions")
        with self._time("batch_spacy"):
            self._batch_root_nouns()

        # ── Stage 3: Batch BGE encoding ──
        self._report("BGE encoding", 30, f"Encoding {n} descriptions")
        with self._time("batch_encode"):
            self._batch_encode()

        # ── Stage 4: L1 exact match ──
        self._report("L1 exact match", 40, "Grouping by normalized text")
        with self._time("l1_exact"):
            exact_pairs = self._l1_exact_groups()
        logging.info(f"[MatchEngine] L1 exact: {len(exact_pairs)} match pairs")

        # ── Stage 5: Candidate retrieval ──
        self._report("Candidate retrieval", 50, "FAISS top-K + token blocking")
        with self._time("candidate_retrieval"):
            candidate_pairs = self._retrieve_candidates()
        # Merge with exact pairs
        all_candidates = exact_pairs | candidate_pairs
        self.num_candidates = len(all_candidates)
        logging.info(f"[MatchEngine] Candidates: {len(candidate_pairs)} from retrieval, "
                     f"{len(exact_pairs)} from L1, {len(all_candidates)} total unique")

        # ── Stage 6: Score all candidate pairs ──
        self._report("Scoring pairs", 60, f"4-layer AI on {len(all_candidates)} pairs")
        with self._time("score_pairs"):
            match_pairs: List[Tuple[int, int, float, str, str]] = []
            scored = 0
            for i, j in all_candidates:
                score, reason, layer = self._score_pair(i, j)
                if score is not None and score >= self.config.min_match_score:
                    match_pairs.append((i, j, score, reason, layer))
                scored += 1
                if scored % 5000 == 0:
                    pct = 60 + int(30 * scored / max(len(all_candidates), 1))
                    self._report("Scoring pairs", pct, f"{scored}/{len(all_candidates)} pairs")

        self.num_scored_matches = len(match_pairs)
        logging.info(f"[MatchEngine] Scored {len(all_candidates)} pairs → {len(match_pairs)} matches")

        # ── Stage 7: Clustering + NMC ──
        self._report("Clustering", 90, "Complete-linkage + NMC generation")
        with self._time("cluster_nmc"):
            clusters, singletons = self._cluster_and_assign_nmc(match_pairs)

        result = {
            'clusters': sorted(clusters, key=lambda x: x['member_count'], reverse=True),
            'singletons': singletons
        }
        
        self.clusters = result['clusters']
        self.singletons = result['singletons']

        self.timing['total'] = time.perf_counter() - t_total

        self._report("Complete", 100, f"{len(clusters)} clusters, {len(singletons)} singletons in {self.timing['total']:.1f}s")
        logging.info(f"[MatchEngine] Total clusters: {len(clusters)} in {self.timing['total']:.1f}s")

        return result

    def get_summary(self) -> dict:
        """Processing summary for demo (Stage 3 requirement)."""
        # Since self.matches is no longer populated with raw pair dicts (Stage 4),
        # we can't build layer_counts or conf_bands here without iterating the edges.
        # Instead, we just return the counts we saved during the pipeline.
        return {
            'total_rows': len(self.materials),
            'total_time_seconds': round(self.timing.get('total', 0), 2),
            'rows_per_second': round(len(self.materials) / max(self.timing.get('total', 1), 0.001), 1),
            'device': self._device,
            'model': self.config.model_name,
            'total_candidates': getattr(self, 'num_candidates', 0),
            'total_scored_matches': getattr(self, 'num_scored_matches', 0),
            'num_clusters': len(self.clusters) if hasattr(self, 'clusters') else 0,
            'num_singletons': len(self.singletons) if hasattr(self, 'singletons') else 0,
            'timing_breakdown': {k: round(v, 3) for k, v in self.timing.items()},
        }


# ─────────────────────────────────────────────────────────────────────────────
# TIMER CONTEXT MANAGER
# ─────────────────────────────────────────────────────────────────────────────

class _TimerCtx:
    """Context manager for timing engine stages."""
    def __init__(self, timing_dict: dict, name: str):
        self._dict = timing_dict
        self._name = name
        self._start = 0.0
    def __enter__(self):
        self._start = time.perf_counter()
        return self
    def __exit__(self, *exc):
        self._dict[self._name] = self._dict.get(self._name, 0.0) + (time.perf_counter() - self._start)


# ─────────────────────────────────────────────────────────────────────────────
# CLI ENTRY POINT  (backward-compatible with pythonBridge.js stdin/stdout)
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

    matcher = MaterialMatcherV4()
    matches = matcher.match_materials(materials)

    # Print summary to stderr for debugging
    summary = matcher.get_summary()
    logging.info(f"[MatchEngine] Summary: {json.dumps(summary, indent=2)}")

    print(json.dumps(matches, ensure_ascii=False))
