from benchmark_generator import generate_dataset
from matching_engine_v4 import MaterialMatcherV4
import json

def main():
    materials, ground_truth = generate_dataset(n_rows=2500, seed=42)
    matcher = MaterialMatcherV4()
    # Preprocess
    matcher.materials = matcher._preprocess_all(materials)
    
    i = next(idx for idx, m in enumerate(matcher.materials) if m['id'] == 'MAT-00172')
    j = next(idx for idx, m in enumerate(matcher.materials) if m['id'] == 'MAT-00176')
    
    m1, m2 = matcher.materials[i], matcher.materials[j]
    print(f"MAT-00172: desc='{m1['desc']}', specs='{m1['specs']}', category='{m1['_category']}'")
    print(f"MAT-00176: desc='{m2['desc']}', specs='{m2['specs']}', category='{m2['_category']}'")
    print(f"s1='{m1['_normalized_sorted']}'")
    print(f"s2='{m2['_normalized_sorted']}'")
    print(f"s1_specs={m1.get('_specs_extracted')}")
    print(f"s2_specs={m2.get('_specs_extracted')}")
    
    print("\nSimulating _score_pair:")
    
    score, reason, layer = matcher._score_pair(i, j)
    print(f"Result: {score}, {reason}, {layer}")
    print(f"Mismatches stats: {matcher.stage1_stats.get('dimensional_hard_reject')}")

if __name__ == '__main__':
    main()
