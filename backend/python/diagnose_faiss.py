import json
from benchmark_generator import generate_dataset
from matching_engine_v4 import MaterialMatcherV4

def diagnose_pair(matcher, id1, id2, desc1, desc2):
    print(f"\n--- Diagnosing Pair: {id1} vs {id2} ---")
    print(f"Desc1: {desc1}")
    print(f"Desc2: {desc2}")
    
    # Find indices
    i, j = None, None
    for idx, m in enumerate(matcher.materials):
        if m['id'] == id1: i = idx
        if m['id'] == id2: j = idx
        
    if i is None or j is None:
        print("Materials not found in valid set!")
        return
        
    m1, m2 = matcher.materials[i], matcher.materials[j]
    
    # 1. Check Layer 1
    s1 = m1.get('_normalized_sorted', '')
    s2 = m2.get('_normalized_sorted', '')
    print(f"L1 Normalization 1: '{s1}'")
    print(f"L1 Normalization 2: '{s2}'")
    
    if s1 == s2:
        print("=> L1 Normalized strings are IDENTICAL. Should have been caught by L1!")
    else:
        print("=> L1 Normalized strings differ.")
        
    # 2. Check Cosine Similarity directly
    if matcher._embeddings is not None:
        cos_sim = float(matcher._embeddings[i] @ matcher._embeddings[j])
        print(f"Cosine Similarity (Embeddings): {cos_sim:.4f}")
        
        # 3. Check Top-K rank
        dists = matcher._embeddings[i] @ matcher._embeddings.T
        import numpy as np
        ranks = np.argsort(-dists)
        rank_j = np.where(ranks == j)[0][0]
        print(f"Rank of {id2} in FAISS query for {id1}: {rank_j} (1-indexed rank: {rank_j + 1})")
        print(f"Number of items with higher cosine similarity: {rank_j}")
        print(f"Current FAISS Top-K setting: {matcher.config.faiss_top_k}")
        
    else:
        print("Embeddings not loaded.")

def main():
    print("Generating dataset...")
    materials, ground_truth = generate_dataset(n_rows=2500, seed=42)
    
    print("Running engine...")
    matcher = MaterialMatcherV4()
    result = matcher.match_materials(materials)
    
    print(f"\nTotal clusters formed: {len(result['clusters'])}")
    
    # Verify CLU-0389/CLU-0027 fixes
    has_pipe_mismatch = False
    for c in result['clusters']:
        descs = [m['desc'] for m in c['members']]
        # check if 6" and 10" are in the same cluster
        if any("6" in d for d in descs) and any("10 inch" in d for d in descs):
            has_pipe_mismatch = True
    print(f"Does any cluster still group 6 inch and 10 inch pipes? {has_pipe_mismatch}")
    
    # Diagnose FAISS recall bug
    diagnose_pair(matcher, 'MAT-00884', 'MAT-00890', 'Spring Washer M16', 'Spring Washer M16')
    diagnose_pair(matcher, 'MAT-01144', 'MAT-01156', 'Instrumentation Cable 2 Pair 1.5 sq mm', 'Instrumentaion Cable 2 Pair 1.5 millimeter sq')
    diagnose_pair(matcher, 'MAT-00221', 'MAT-00232', 'Ball Miniature Bearin g608', 'Miniature Ball Bearing 608')
    diagnose_pair(matcher, 'MAT-00942', 'MAT-00945', 'U Bolt M12 for 2" Pipe', 'U Bolt 1M2 for 2 inch Pipe')
    diagnose_pair(matcher, 'MAT-00134', 'MAT-00138', 'Deep Groove Ball Bearing 6305', 'Deep Groove Ball Bearing 6305')
    

if __name__ == '__main__':
    main()
