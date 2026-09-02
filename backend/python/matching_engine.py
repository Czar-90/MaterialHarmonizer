#!/usr/bin/env python3
"""
MaterialHarmonizer — 4-Layer AI Matching Engine
SIH 2026 PS26099

Layers:
  1. Exact Match      — Identical codes/descriptions across CPSEs
  2. Fuzzy Match      — Levenshtein-based text similarity (fuzzywuzzy)
  3. Attribute Match  — Numeric specification comparison (5% tolerance)
  4. Semantic Match   — LLM (OpenAI GPT) functional equivalence check
"""

import sys
import json
import re
import os
import logging

# Configure logging to stderr (stdout is reserved for JSON output)
logging.basicConfig(stream=sys.stderr, level=logging.INFO,
                    format='[Python] %(levelname)s: %(message)s')
logger = logging.getLogger(__name__)

try:
    from fuzzywuzzy import fuzz
    FUZZ_AVAILABLE = True
    logger.info("fuzzywuzzy loaded")
except ImportError:
    FUZZ_AVAILABLE = False
    logger.warning("fuzzywuzzy not installed — using basic similarity fallback")

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass


class MaterialMatcher:
    """4-layer material matching engine"""

    FUZZY_THRESHOLD = 0.82      # Layer 2 minimum
    ATTRIBUTE_THRESHOLD = 0.75  # Layer 3 minimum
    SEMANTIC_THRESHOLD = 0.80   # Layer 4 minimum
    RECORD_SCORE_MIN = 0.50     # Only record if score >= this

    def __init__(self):
        self.materials = []
        self.matches = []

    # ─── Text helpers ───────────────────────────────────────────────────────────

    def normalize_text(self, text: str) -> str:
        """Uppercase, strip, collapse spaces, remove punctuation"""
        if not text:
            return ""
        text = text.upper().strip()
        text = re.sub(r'[-_/\\]', ' ', text)
        text = re.sub(r'\s+', ' ', text)
        return text

    def normalize_unit(self, value: float, unit: str) -> float | None:
        """Convert measurements to SI base units"""
        conversions = {
            'mm': 0.001, 'cm': 0.01, 'm': 1.0, 'km': 1000.0,
            'gm': 0.001, 'g': 0.001, 'kg': 1.0, 'ton': 1000.0,
            'ml': 0.001, 'l': 1.0, 'litre': 1.0,
            'inch': 0.0254, 'in': 0.0254, 'ft': 0.3048
        }
        factor = conversions.get(unit.lower(), 1.0)
        try:
            return float(value) * factor
        except (TypeError, ValueError):
            return None

    def extract_specs(self, spec_string: str) -> dict:
        """Extract numeric specs: '10mm bore, 5kg weight' → {mm: 0.01, kg: 5.0}"""
        if not spec_string:
            return {}
        specs = {}
        # Match patterns like "10mm", "5 kg", "100.5 m"
        pattern = r'(\d+\.?\d*)\s*(mm|cm|m|km|g|gm|kg|ton|ml|l|litre|inch|in|ft)?(?:\b|(?=\s|,|;))'
        for value, unit in re.findall(pattern, spec_string.lower()):
            unit = unit or 'unit'
            normalized = self.normalize_unit(float(value), unit)
            if normalized is not None and normalized > 0:
                specs[unit] = normalized
        return specs

    # ─── Layer 1: Exact Match ───────────────────────────────────────────────────

    def layer1_exact_match(self, mat1: dict, mat2: dict):
        """100% match: same code OR same normalized description across CPSEs"""
        # Same code, different CPSE → cross-CPSE duplicate
        if (mat1['code'].strip().upper() == mat2['code'].strip().upper()
                and mat1.get('cpse', '') != mat2.get('cpse', '')):
            return 1.0, "Exact code match across CPSEs", "exact"

        # Normalized description identical
        d1 = self.normalize_text(mat1['desc'])
        d2 = self.normalize_text(mat2['desc'])
        if d1 and d2 and d1 == d2:
            return 0.97, "Exact description match", "exact"

        return None, None, None

    # ─── Layer 2: Fuzzy Match ───────────────────────────────────────────────────

    def layer2_fuzzy_match(self, mat1: dict, mat2: dict):
        """Levenshtein token-set ratio on normalized descriptions"""
        d1 = self.normalize_text(mat1['desc'])
        d2 = self.normalize_text(mat2['desc'])
        if not d1 or not d2:
            return None, None, None

        if FUZZ_AVAILABLE:
            # token_set_ratio handles word order differences well
            raw_score = fuzz.token_set_ratio(d1, d2)
            score = raw_score / 100.0
        else:
            # Fallback: Jaccard similarity on word sets
            s1, s2 = set(d1.split()), set(d2.split())
            if not s1 or not s2:
                return None, None, None
            score = len(s1 & s2) / len(s1 | s2)

        if score >= self.FUZZY_THRESHOLD:
            return score, f"Fuzzy match: {int(score * 100)}% description similarity", "fuzzy"

        return None, None, None

    # ─── Layer 3: Attribute Match ───────────────────────────────────────────────

    def layer3_attribute_match(self, mat1: dict, mat2: dict):
        """Compare numeric specs with 5% tolerance"""
        specs1 = self.extract_specs(mat1.get('specs', ''))
        specs2 = self.extract_specs(mat2.get('specs', ''))

        if not specs1 or not specs2:
            return None, None, None

        common_keys = set(specs1.keys()) & set(specs2.keys())
        if not common_keys:
            return None, None, None

        matched = 0
        total = len(common_keys)

        for key in common_keys:
            v1, v2 = specs1[key], specs2[key]
            max_v = max(abs(v1), abs(v2))
            if max_v == 0:
                matched += 1
            elif abs(v1 - v2) / max_v < 0.05:   # 5% tolerance
                matched += 1

        score = (matched / total) * 0.92        # Slight discount vs fuzzy
        if score >= self.ATTRIBUTE_THRESHOLD:
            return score, f"Attribute match: {matched}/{total} specs within 5% tolerance", "attribute"

        return None, None, None

    # ─── Layer 4: Semantic Match (OpenAI) ──────────────────────────────────────

    def layer4_semantic_match(self, mat1: dict, mat2: dict):
        """LLM semantic equivalence check via OpenAI API"""
        import os
        api_key = os.getenv('OPENAI_API_KEY', '')
        if not api_key or api_key.startswith('sk-your'):
            return None, None, None

        try:
            import requests
            prompt = (
                f"Are these two industrial materials functionally equivalent?\n"
                f"Material 1: {mat1['desc']} | Specs: {mat1.get('specs', 'N/A')}\n"
                f"Material 2: {mat2['desc']} | Specs: {mat2.get('specs', 'N/A')}\n\n"
                f"Respond with exactly: YES <confidence 0-100> or NO <confidence 0-100>"
            )
            resp = requests.post(
                'https://api.openai.com/v1/chat/completions',
                headers={'Authorization': f'Bearer {api_key}', 'Content-Type': 'application/json'},
                json={
                    'model': 'gpt-3.5-turbo',
                    'messages': [{'role': 'user', 'content': prompt}],
                    'temperature': 0.1,
                    'max_tokens': 30
                },
                timeout=10
            )
            result = resp.json()['choices'][0]['message']['content'].strip().upper()
            if result.startswith('YES'):
                # Extract confidence number
                nums = re.findall(r'\d+', result)
                conf = int(nums[0]) / 100.0 if nums else 0.85
                conf = min(conf, 1.0)
                if conf >= self.SEMANTIC_THRESHOLD:
                    return conf, f"Semantic match (LLM): {int(conf*100)}% confidence", "semantic"
        except Exception as e:
            logger.warning(f"Semantic match failed: {e}")

        return None, None, None

    # ─── Main Orchestrator ──────────────────────────────────────────────────────

    def get_action(self, score: float) -> str:
        if score >= 0.90:
            return 'auto_merge'
        elif score >= 0.75:
            return 'human_review'
        else:
            return 'keep_separate'

    def generate_proposed_code(self, mat1: dict, mat2: dict) -> str:
        """Generate a proposed unified standard code"""
        code1 = mat1['code'].upper().strip()
        code2 = mat2['code'].upper().strip()
        if code1 == code2:
            return code1
        # Use first code with UNI- prefix for unified code
        return f"UNI-{code1}"

    def match_materials(self, materials_list: list) -> list:
        """Run 4-layer matching on all pairs"""
        n = len(materials_list)
        logger.info(f"Starting matching for {n} materials ({n*(n-1)//2} pairs)")

        self.materials = materials_list
        self.matches = []

        layers = [
            self.layer1_exact_match,
            self.layer2_fuzzy_match,
            self.layer3_attribute_match,
            self.layer4_semantic_match
        ]

        pair_count = 0
        for i in range(n):
            for j in range(i + 1, n):
                mat1 = materials_list[i]
                mat2 = materials_list[j]
                pair_count += 1

                score, reason, layer = None, None, None

                for layer_func in layers:
                    score, reason, layer = layer_func(mat1, mat2)
                    if score is not None:
                        break

                if score is not None and score >= self.RECORD_SCORE_MIN:
                    self.matches.append({
                        'material1_id': mat1['id'],
                        'material2_id': mat2['id'],
                        'material1_code': mat1['code'],
                        'material1_desc': mat1['desc'],
                        'material2_code': mat2['code'],
                        'material2_desc': mat2['desc'],
                        'match_score': round(score, 3),
                        'reason': reason,
                        'layer': layer,
                        'action': self.get_action(score),
                        'proposed_code': self.generate_proposed_code(mat1, mat2)
                    })

        self.matches.sort(key=lambda x: x['match_score'], reverse=True)
        logger.info(f"Processed {pair_count} pairs → {len(self.matches)} matches found")
        return self.matches


# ─── Entry Point ────────────────────────────────────────────────────────────────

if __name__ == '__main__':
    try:
        raw = sys.stdin.read().strip()
        if not raw:
            logger.error("No input received on stdin")
            print(json.dumps([]))
            sys.exit(0)

        materials = json.loads(raw)
        logger.info(f"Received {len(materials)} materials")

        matcher = MaterialMatcher()
        matches = matcher.match_materials(materials)

        # Write JSON result to stdout
        print(json.dumps(matches))
        sys.exit(0)

    except json.JSONDecodeError as e:
        logger.error(f"JSON decode error: {e}")
        print(json.dumps([]))
        sys.exit(1)
    except Exception as e:
        logger.error(f"Unexpected error: {e}", exc_info=True)
        print(json.dumps([]))
        sys.exit(1)
