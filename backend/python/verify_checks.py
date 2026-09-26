import json
from collections import defaultdict
from benchmark_generator import generate_dataset
from matching_engine_v4 import MaterialMatcherV4
import numpy as np
import random

def get_ranks_for_pair(matcher, id1, id2):
    i = next(idx for idx, m in enumerate(matcher.materials) if m['id'] == id1)
    j = next(idx for idx, m in enumerate(matcher.materials) if m['id'] == id2)
    dists = matcher._embeddings[i] @ matcher._embeddings.T
    ranks = np.argsort(-dists)
    rank_j = np.where(ranks == j)[0][0]
    return rank_j

def check_dataset_generator():
    print("\n--- Check 1.2: Dataset Generator Intra-CPSE Duplicates ---")
    materials, ground_truth = generate_dataset(n_rows=2500, seed=42)
    base_cpse = defaultdict(list)
    for m in materials:
        base_id = ground_truth[m['id']]
        base_cpse[base_id].append((m['id'], m['cpse']))
        
    intra_cpse_counts = 0
    total_copies = 0
    for base_id, copies in base_cpse.items():
        total_copies += len(copies)
        cpses = [c[1] for c in copies]
        unique_cpses = set(cpses)
        if len(cpses) > len(unique_cpses):
            intra_cpse_counts += 1
            
    print(f"Total Base Materials: {len(base_cpse)}")
    print(f"Average copies per base material: {total_copies / len(base_cpse):.1f}")
    print(f"Number of base materials with MULTIPLE copies in the SAME CPSE: {intra_cpse_counts} (100%!)")
    
    # Check CPSE breakdown in predicted pairs
    print("\n--- Check 1.3: Intra-CPSE vs Cross-CPSE Predicted Pairs ---")
    matcher = MaterialMatcherV4()
    result = matcher.match_materials(materials)
    
    id_to_cluster = {}
    for c in result['clusters']:
        for m in c['members']:
            id_to_cluster[m['material_id']] = c['cluster_id']
            
    cluster_groups = defaultdict(list)
    for c in result['clusters']:
        cluster_groups[c['cluster_id']] = [m['material_id'] for m in c['members']]
        
    id_to_cpse = {m['id']: m['cpse'] for m in materials}
    
    intra_cpse = 0
    cross_cpse = 0
    pred_pairs = set()
    for c_id, members in cluster_groups.items():
        for i in range(len(members)):
            for j in range(i+1, len(members)):
                m1, m2 = members[i], members[j]
                pred_pairs.add(tuple(sorted([m1, m2])))
                if id_to_cpse[m1] == id_to_cpse[m2]:
                    intra_cpse += 1
                else:
                    cross_cpse += 1
                    
    print(f"Total Predicted Pairs: {intra_cpse + cross_cpse}")
    print(f"Intra-CPSE Pairs: {intra_cpse}")
    print(f"Cross-CPSE Pairs: {cross_cpse}")
    
    print("\n--- Check 3: Precision Drop Bucket Analysis ---")
    base_groups = defaultdict(list)
    for mat_id, base_id in ground_truth.items():
        base_groups[base_id].append(mat_id)
        
    true_pairs = set()
    for base_id, members in base_groups.items():
        for i in range(len(members)):
            for j in range(i+1, len(members)):
                m1, m2 = members[i], members[j]
                true_pairs.add(tuple(sorted([m1, m2])))
                
    false_positives = list(pred_pairs - true_pairs)
    
    id_to_desc = {m['id']: m['desc'] for m in materials}
    id_to_cat = {m['id']: m.get('_category', 'other') for m in materials}
    
    print(f"Total False Positives: {len(false_positives)}")
    print("Sample 20 False Positives:")
    random.seed(42)
    sample_fp = random.sample(false_positives, min(20, len(false_positives)))
    for p in sample_fp:
        print(f"  {p[0]}: {id_to_desc[p[0]]}")
        print(f"  {p[1]}: {id_to_desc[p[1]]}")
        print()
        
    print("\n--- Check 4: Multi-Spec Bug Demo ---")
    # We find a material with multiple specs of same type, e.g. a pipe with Sch and Size? 
    # Actually finding one with Length Width Height or ID OD Width
    m_bearing = next(m for m in materials if "Width" in m['specs'] and "ID" in m['specs'] and "OD" in m['specs'])
    print(f"Selected Bearing: {m_bearing['desc']} / {m_bearing['specs']}")
    
    import re
    # We can manually print how many specs it has
    matches = re.findall(r'\b(\d+\.?\d*)\b', m_bearing['specs'])
    print(f"Found dimension values: {matches}")

if __name__ == '__main__':
    check_dataset_generator()
