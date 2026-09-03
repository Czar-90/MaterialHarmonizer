
from fuzzywuzzy import fuzz
import json
import sys
import re

class MaterialMatcherFixed:
    def __init__(self):
        self.materials = []
        self.matches = []
        
        # Material categories (for semantic understanding)
        self.categories = {
            'bearing': ['bearing', 'roller', 'ball', 'bushing', 'thrust'],
            'bolt': ['bolt', 'screw', 'fastener', 'nut', 'washer', 'rivet'],
            'plate': ['plate', 'sheet', 'bar', 'strip', 'coil'],
            'pipe': ['pipe', 'tube', 'tubing', 'conduit', 'hose'],
            'motor': ['motor', 'pump', 'compressor', 'turbine'],
            'valve': ['valve', 'regulator', 'actuator'],
            'seal': ['seal', 'gasket', 'ring', 'o-ring']
        }
    
    # ════════════════════════════════════════════════════════════════════════
    # FIX #1: MATERIAL CATEGORIZATION
    # ════════════════════════════════════════════════════════════════════════
    
    def categorize_material(self, description):
        """Determine material type from description"""
        desc_lower = description.lower()
        
        for category, keywords in self.categories.items():
            for keyword in keywords:
                if keyword in desc_lower:
                    return category
        
        return 'other'  # Default category
    
    # ════════════════════════════════════════════════════════════════════════
    # FIX #2: IMPROVED NORMALIZATION
    # ════════════════════════════════════════════════════════════════════════
    
    def normalize_text(self, text):
        """Clean and standardize text"""
        if not text:
            return ""
        # Remove special chars, extra spaces
        text = re.sub(r'\s+', ' ', str(text).upper().strip())
        # Replace common abbreviations
        text = text.replace('MM', 'MILLIMETER').replace('M ', 'METER ')
        return text
    
    def normalize_unit(self, value, unit):
        """Convert all units to SI base"""
        if not value or not unit:
            return None
        
        try:
            value = float(value)
        except:
            return None
        
        # Normalize unit
        unit = str(unit).upper().strip()
        
        # Length conversions (to meters)
        length_map = {
            'MM': 0.001, 'MILLIMETER': 0.001,
            'CM': 0.01, 'CENTIMETER': 0.01,
            'M': 1.0, 'METER': 1.0,
            'IN': 0.0254, 'INCH': 0.0254,
            'FT': 0.3048, 'FOOT': 0.3048
        }
        
        # Mass conversions (to kg)
        mass_map = {
            'GM': 0.001, 'GRAM': 0.001,
            'KG': 1.0, 'KILOGRAM': 1.0,
            'LB': 0.453592, 'POUND': 0.453592,
            'OZ': 0.0283495, 'OUNCE': 0.0283495
        }
        
        # Check length
        if unit in length_map:
            return ('length', value * length_map[unit])
        
        # Check mass
        if unit in mass_map:
            return ('mass', value * mass_map[unit])
        
        # Unknown unit, return as-is
        return ('unknown', value)
    
    def extract_specs(self, spec_string):
        """Extract numeric specifications from string"""
        if not spec_string:
            return {}
        
        specs = {}
        # Pattern: "10mm", "5kg", "diameter: 10mm", etc.
        pattern = r'(?:([a-z]+)\s*[:=]?\s*)?(\d+\.?\d*)\s*(mm|cm|m|kg|gm|in|ft|lb|oz)?'
        
        matches = re.findall(pattern, str(spec_string).lower())
        
        spec_list = []
        for label, value, unit in matches:
            if unit:
                norm = self.normalize_unit(float(value), unit)
                if norm:
                    spec_type, normalized_val = norm
                    spec_list.append({
                        'label': label or spec_type,
                        'value': normalized_val,
                        'type': spec_type,
                        'original': f"{value}{unit}"
                    })
        
        return spec_list
    
    # ════════════════════════════════════════════════════════════════════════
    # FIX #3: LAYER 1 - EXACT MATCH (IMPROVED)
    # ════════════════════════════════════════════════════════════════════════
    
    def layer1_exact_match(self, mat1, mat2):
        """Layer 1: Check for exact duplicates"""
        
        # Same code = definite duplicate
        if mat1['code'].strip().upper() == mat2['code'].strip().upper():
            if mat1['cpse'] != mat2['cpse']:  # Different CPSE
                return 1.0, "Exact duplicate code across CPSEs", 'exact'
        
        # Exact description match (after normalization)
        desc1_norm = self.normalize_text(mat1['desc'])
        desc2_norm = self.normalize_text(mat2['desc'])
        
        if desc1_norm == desc2_norm:
            return 0.98, "Exact description match", 'exact'
        
        return None, None, None
    
    # ════════════════════════════════════════════════════════════════════════
    # FIX #4: LAYER 2 - FUZZY MATCH (IMPROVED)
    # ════════════════════════════════════════════════════════════════════════
    
    def layer2_fuzzy_match(self, mat1, mat2):
        """Layer 2: Fuzzy string matching with category check"""
        
        desc1 = self.normalize_text(mat1['desc'])
        desc2 = self.normalize_text(mat2['desc'])
        
        # First check: Are they same material TYPE?
        cat1 = self.categorize_material(mat1['desc'])
        cat2 = self.categorize_material(mat2['desc'])
        
        # If categories differ, reduce score significantly
        if cat1 != cat2 and cat1 != 'other' and cat2 != 'other':
            # BEARING vs BOLT? Reduce score to <50%
            fuzzy_score = fuzz.token_set_ratio(desc1, desc2) / 100.0
            final_score = fuzzy_score * 0.4  # Penalize category mismatch
            
            if final_score > 0.35:
                return final_score, f"Different categories ({cat1} vs {cat2}): {int(fuzzy_score*100)}% text match", 'fuzzy'
            else:
                return None, None, None
        
        # Same category: use full fuzzy score
        fuzzy_score = fuzz.token_set_ratio(desc1, desc2) / 100.0
        
        if fuzzy_score > 0.85:
            return fuzzy_score, f"Fuzzy match: {int(fuzzy_score*100)}% description similarity ({cat1})", 'fuzzy'
        
        return None, None, None
    
    # ════════════════════════════════════════════════════════════════════════
    # FIX #5: LAYER 3 - ATTRIBUTE MATCH (COMPLETELY REWRITTEN)
    # ════════════════════════════════════════════════════════════════════════
    
    def layer3_attribute_match(self, mat1, mat2):
        """Layer 3: Compare actual specification VALUES"""
        
        # First: Check material categories match
        cat1 = self.categorize_material(mat1['desc'])
        cat2 = self.categorize_material(mat2['desc'])
        
        if cat1 != cat2 and cat1 != 'other' and cat2 != 'other':
            return None, None, None  # Different categories = no match
        
        # Extract specs
        specs1 = self.extract_specs(mat1['specs'])
        specs2 = self.extract_specs(mat2['specs'])
        
        if len(specs1) == 0 or len(specs2) == 0:
            return None, None, None  # No specs to compare
        
        # CRITICAL FIX: Compare actual values, not just presence
        matches = 0
        comparisons = 0
        mismatches = []
        
        # Compare specs by type (length vs length, mass vs mass)
        for spec1 in specs1:
            for spec2 in specs2:
                if spec1['type'] == spec2['type']:
                    comparisons += 1
                    
                    # Allow 5% variance for exact specs
                    variance = abs(spec1['value'] - spec2['value']) / max(
                        abs(spec1['value']), abs(spec2['value']), 0.0001
                    )
                    
                    if variance < 0.05:  # Within 5% tolerance
                        matches += 1
                    else:
                        mismatches.append({
                            'spec': spec1['label'],
                            'val1': spec1['original'],
                            'val2': spec2['original'],
                            'variance': f"{variance*100:.1f}%"
                        })
        
        # Score calculation
        if comparisons == 0:
            return None, None, None
        
        score = matches / comparisons
        
        # Only return if at least 50% of specs match
        if score >= 0.5:
            reason = f"Attribute match: {matches}/{comparisons} specs within tolerance"
            if mismatches:
                mismatch_strs = [f"{m['spec']}: {m['variance']}" for m in mismatches[:2]]
                reason += f" ({len(mismatches)} variance: {', '.join(mismatch_strs)})"
            
            # Return lower confidence than fuzzy (specs are less reliable)
            return score * 0.85, reason, 'attribute'
        
        return None, None, None
    
    # ════════════════════════════════════════════════════════════════════════
    # FIX #6: LAYER 4 - SEMANTIC VERIFICATION (IMPROVED)
    # ════════════════════════════════════════════════════════════════════════
    
    def layer4_semantic_match(self, mat1, mat2):
        """Layer 4: LLM semantic verification (simplified for hackathon)"""
        
        # For hackathon, use keyword matching instead of LLM
        # Real deployment would call OpenAI API
        
        keywords_equivalent = {
            'bearing': ['bearing', 'roller', 'ball bearing'],
            'bolt': ['bolt', 'screw'],
            'plate': ['plate', 'sheet', 'bar']
        }
        
        cat1 = self.categorize_material(mat1['desc'])
        cat2 = self.categorize_material(mat2['desc'])
        
        # If different categories, semantic match fails
        if cat1 != cat2 and cat1 != 'other' and cat2 != 'other':
            return None, None, None
        
        # Same category: might be equivalent
        if cat1 == cat2:
            fuzzy = fuzz.ratio(
                self.normalize_text(mat1['desc']),
                self.normalize_text(mat2['desc'])
            ) / 100.0
            
            if fuzzy > 0.75:
                return 0.85, f"Semantic match ({cat1}): {int(fuzzy*100)}% similarity", 'semantic'
        
        return None, None, None
    
    # ════════════════════════════════════════════════════════════════════════
    # MAIN MATCHING FUNCTION
    # ════════════════════════════════════════════════════════════════════════
    
    def match_materials(self, materials_list):
        """Main matching logic with improved confidence scoring"""
        
        self.materials = materials_list
        self.matches = []
        
        for i in range(len(materials_list)):
            for j in range(i + 1, len(materials_list)):
                mat1 = materials_list[i]
                mat2 = materials_list[j]
                
                score = None
                reason = None
                layer_used = None
                
                # Try each layer sequentially
                layers = [
                    self.layer1_exact_match,
                    self.layer2_fuzzy_match,
                    self.layer3_attribute_match,
                    self.layer4_semantic_match
                ]
                
                for layer_func in layers:
                    score, reason, layer_used = layer_func(mat1, mat2)
                    if score is not None and score >= 0.5:
                        break
                
                # Only record if confidence >= 50%
                if score and score >= 0.5:
                    match = {
                        'material1_id': mat1.get('id', i),
                        'material2_id': mat2.get('id', j),
                        'material1_code': mat1['code'],
                        'material1_desc': mat1['desc'],
                        'material1_cpse': mat1.get('cpse', 'Unknown'),
                        'material2_code': mat2['code'],
                        'material2_desc': mat2['desc'],
                        'material2_cpse': mat2.get('cpse', 'Unknown'),
                        'match_score': round(score, 2),
                        'reason': reason,
                        'layer': layer_used,
                        'action': self.get_action_v2(score),  # Improved thresholds
                        'category': self.categorize_material(mat1['desc'])
                    }
                    self.matches.append(match)
        
        # Sort by score (highest first)
        self.matches.sort(key=lambda x: x['match_score'], reverse=True)
        
        return self.matches
    
    def get_action_v2(self, score):
        """Improved action determination with better thresholds"""
        
        # FIX #7: Better scoring thresholds
        if score >= 0.95:
            return 'auto_merge'       # Definite duplicates
        elif score >= 0.85:
            return 'human_review'     # Strong likelihood
        elif score >= 0.70:
            return 'human_review'     # Moderate likelihood
        elif score >= 0.50:
            return 'flag_for_review'  # Possible match, needs review
        else:
            return 'keep_separate'    # Not a match

# ════════════════════════════════════════════════════════════════════════════
# EXECUTION
# ════════════════════════════════════════════════════════════════════════════

if __name__ == '__main__':
    materials_json = sys.stdin.read()
    materials = json.loads(materials_json)
    
    matcher = MaterialMatcherFixed()
    matches = matcher.match_materials(materials)
    
    print(json.dumps(matches))
