import json
from collections import defaultdict
from benchmark_generator import generate_dataset
from matching_engine_v4 import MaterialMatcherV4
import time

def main():
    print("Generating dataset...")
    materials, ground_truth = generate_dataset(n_rows=2500, seed=42)
    
    print("Running engine...")
    matcher = MaterialMatcherV4()
    
    # Initialize the new stat so we can print it
    matcher.stage1_stats["part_type_hard_reject"] = 0
    
    t0 = time.time()
    result = matcher.match_materials(materials)
    total_time = time.time() - t0
    
    cluster_groups = defaultdict(list)
    for c in result['clusters']:
        cluster_groups[c['cluster_id']] = [m['material_id'] for m in c['members']]
        
    pred_pairs = set()
    for c_id, members in cluster_groups.items():
        for i in range(len(members)):
            for j in range(i+1, len(members)):
                m1, m2 = members[i], members[j]
                pred_pairs.add(tuple(sorted([m1, m2])))
                
    base_groups = defaultdict(list)
    for mat_id, base_id in ground_truth.items():
        base_groups[base_id].append(mat_id)
        
    true_pairs = set()
    for base_id, members in base_groups.items():
        for i in range(len(members)):
            for j in range(i+1, len(members)):
                m1, m2 = members[i], members[j]
                true_pairs.add(tuple(sorted([m1, m2])))
                
    tp = len(pred_pairs & true_pairs)
    fp = len(pred_pairs - true_pairs)
    fn = len(true_pairs - pred_pairs)
    
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0
    f1 = 2 * (precision * recall) / (precision + recall) if (precision + recall) > 0 else 0
    
    print("\n=== FINAL METRICS ===")
    print(f"Total True Pairs: {len(true_pairs)}")
    print(f"Total Pred Pairs: {len(pred_pairs)}")
    print(f"TP: {tp}, FP: {fp}, FN: {fn}")
    print(f"Precision: {precision:.4f}")
    print(f"Recall: {recall:.4f}")
    print(f"F1 Score: {f1:.4f}")
    print(f"Part-Type Hard Rejects: {matcher.stage1_stats.get('part_type_hard_reject', 0)}")
    print(f"Total Pipeline Runtime: {total_time:.2f}s")
    
    # Re-verify specific FP pairs
    print("\n=== Verifying Fixed False Positives ===")
    fp_list = [
        ('MAT-00323', 'MAT-00384', 'Ball Valve vs Plug Valve'),
        ('MAT-01905', 'MAT-01932', 'Slip On vs Blind Flange'),
        ('MAT-00783', 'MAT-00852', 'Hex Bolt vs Hex Nut'),
        ('MAT-01117', 'MAT-01184', 'PVC vs Fire Resistant Cable'),
        ('MAT-01802', 'MAT-02292', 'Induction Motor vs Star Delta Starter (Category Split)')
    ]
    
    for id1, id2, desc in fp_list:
        pair = tuple(sorted([id1, id2]))
        is_matched = pair in pred_pairs
        print(f"  {desc}: {'STILL MATCHED (FAIL)' if is_matched else 'REJECTED (PASS)'}")
        
    print("\n=== PPT Stats ===")
    print(f"Total Clusters: {len(result['clusters'])}")
    print(f"Total Singletons: {len(result['singletons'])}")

if __name__ == '__main__':
    main()
