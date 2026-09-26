import json
import random
from benchmark_generator import generate_dataset
from matching_engine_v4 import MaterialMatcherV4

# 1. Distinguishing Adjective Groups
DISTINGUISHING_GROUPS = [
    {"seamless", "welded"},
    {"forged", "cast"},
    {"galvanized", "uncoated", "coated"},
    {"304", "316", "316l", "410", "420", "202"}, # stainless grades
    {"hot-rolled", "cold-rolled", "hot rolled", "cold rolled", "hr", "cr"},
    {"left-hand", "right-hand", "lh", "rh"},
    {"single-phase", "three-phase", "1-phase", "3-phase"},
    {"metric", "imperial", "unc", "unf"},
    {"schedule 40", "schedule 80", "sch 40", "sch 80"},
    {"flanged", "threaded", "socket-weld", "butt-weld"}
]

def check_conflict(desc1, desc2):
    d1 = desc1.lower()
    d2 = desc2.lower()
    for group in DISTINGUISHING_GROUPS:
        # Find which terms from this group appear in d1 and d2
        terms_in_1 = {t for t in group if t in d1}
        terms_in_2 = {t for t in group if t in d2}
        
        # If both descriptions contain at least one term from the group,
        # and their sets of terms for this group do NOT intersect, it's a conflict.
        if terms_in_1 and terms_in_2 and not (terms_in_1 & terms_in_2):
            return True
    return False

def main():
    print("Generating dataset...")
    materials, _ = generate_dataset(n_rows=2500, seed=42)
    
    print("Running engine...")
    matcher = MaterialMatcherV4()
    # match_materials populates matcher.matches
    matcher.match_materials(materials)
    
    print("\n--- ENGINE STATS ---")
    print(json.dumps(matcher.stage1_stats, indent=2))
    
    semantic_matches = [m for m in matcher.matches if m['match_layer'] == 'semantic']
    print(f"Total semantic matches found: {len(semantic_matches)}")
    
    conflicts = 0
    no_conflicts = []
    
    for match in semantic_matches:
        d1 = match['material1_desc']
        d2 = match['material2_desc']
        
        if check_conflict(d1, d2):
            conflicts += 1
        else:
            no_conflicts.append((d1, d2, match['match_score']))
            
    print(f"\n--- ANALYSIS RESULTS ---")
    print(f"Total semantic matches: {len(semantic_matches)}")
    print(f"Has distinguishing conflict (Stage 3 will fix): {conflicts}")
    print(f"No conflict detected: {len(no_conflicts)}")
    
    print("\n--- SAMPLE OF 'NO CONFLICT' PAIRS (first 20) ---")
    random.seed(42)
    sample = no_conflicts[:20]
    for i, (d1, d2, score) in enumerate(sample):
        print(f"{i+1}. Score: {score}")
        print(f"   A: {d1}")
        print(f"   B: {d2}")
        print()

if __name__ == '__main__':
    main()
