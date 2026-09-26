import json
from collections import defaultdict
from benchmark_generator import generate_dataset
from matching_engine_v4 import MaterialMatcherV4
import random

def main():
    print("Generating dataset...")
    materials, ground_truth = generate_dataset(n_rows=2500, seed=42)
    
    print("Running engine...")
    matcher = MaterialMatcherV4()
    result = matcher.match_materials(materials)
    
    clusters = result['clusters']
    singletons = result['singletons']
    
    # 1. Recall Regression Metrics
    
    # Map material_id -> base_id
    id_to_base = ground_truth
    
    # Map material_id -> cluster_id
    id_to_cluster = {}
    for c in clusters:
        for m in c['members']:
            id_to_cluster[m['material_id']] = c['cluster_id']
    for s in singletons:
        id_to_cluster[s['material_id']] = f"SINGLETON_{s['material_id']}"
        
    # Find all True pairs (Cross-CPSE only)
    base_groups = defaultdict(list)
    for mat_id, base_id in ground_truth.items():
        base_groups[base_id].append(mat_id)
        
    id_to_cpse = {m['id']: m['cpse'] for m in materials}
        
    true_pairs = set()
    for base_id, members in base_groups.items():
        for i in range(len(members)):
            for j in range(i+1, len(members)):
                m1, m2 = members[i], members[j]
                if id_to_cpse[m1] != id_to_cpse[m2]:
                    true_pairs.add(tuple(sorted([m1, m2])))
                
    # Find all Predicted pairs (clustered together)
    cluster_groups = defaultdict(list)
    for mat_id, c_id in id_to_cluster.items():
        if not str(c_id).startswith('SINGLETON_'):
            cluster_groups[c_id].append(mat_id)
            
    pred_pairs = set()
    for c_id, members in cluster_groups.items():
        for i in range(len(members)):
            for j in range(i+1, len(members)):
                m1, m2 = members[i], members[j]
                pred_pairs.add(tuple(sorted([m1, m2])))
                
    tp = len(true_pairs & pred_pairs)
    fp = len(pred_pairs - true_pairs)
    fn = len(true_pairs - pred_pairs)
    
    precision = tp / (tp + fp) if tp + fp > 0 else 0
    recall = tp / (tp + fn) if tp + fn > 0 else 0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall > 0 else 0
    
    print("\n=== METRICS ===")
    print(f"Total True Pairs: {len(true_pairs)}")
    print(f"Total Pred Pairs: {len(pred_pairs)}")
    print(f"TP: {tp}, FP: {fp}, FN: {fn}")
    print(f"Precision: {precision:.4f}")
    print(f"Recall: {recall:.4f}")
    print(f"F1 Score: {f1:.4f}")
    
    # False Negatives (Split True Duplicates)
    print("\n=== FN (Split True Duplicates) ===")
    fn_pairs = list(true_pairs - pred_pairs)
    # create mapping from id to desc to print
    id_to_desc = {m['id']: m['desc'] for m in materials}
    for p in fn_pairs[:10]:
        print(f"  {p[0]} ({id_to_base[p[0]]}): {id_to_desc[p[0]]}")
        print(f"  {p[1]} ({id_to_base[p[1]]}): {id_to_desc[p[1]]}")
        print(f"  Split into: {id_to_cluster[p[0]]} and {id_to_cluster[p[1]]}")
        print()
        
    # Check 2: Sample 8-10 Human-Review Clusters
    print("\n=== HUMAN REVIEW CLUSTERS ===")
    human_review = [c for c in clusters if c['status'] == 'human_review']
    random.seed(42)
    sample_hr = random.sample(human_review, min(10, len(human_review)))
    for c in sample_hr:
        print(f"Cluster: {c['cluster_id']} (Members: {c['member_count']})")
        print(f"Min Score: {c['min_internal_score']}")
        if c['weakest_pair']:
            wp = c['weakest_pair']
            m1d = id_to_desc[wp['material1_id']]
            m2d = id_to_desc[wp['material2_id']]
            print(f"Weakest Pair:")
            print(f"  A: {m1d}")
            print(f"  B: {m2d}")
            print(f"  Reason: {wp['reason']}")
        print()
        
    print(f"\n--- Total Pipeline Runtime: {matcher.timing.get('total', 0):.2f}s ---")

if __name__ == '__main__':
    main()
