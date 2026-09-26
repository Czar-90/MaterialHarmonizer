import json
from benchmark_generator import generate_dataset
from matching_engine_v4 import MaterialMatcherV4
from collections import defaultdict

def main():
    print("Generating dataset...")
    materials, _ = generate_dataset(n_rows=2500, seed=42)
    
    print("Running engine...")
    matcher = MaterialMatcherV4()
    matcher.match_materials(materials)
    
    print("\n--- ENGINE STATS ---")
    print(json.dumps(matcher.stage1_stats, indent=2))
    
    semantic_matches = [m for m in matcher.matches if m['match_layer'] == 'semantic']
    print(f"\nTotal semantic matches found: {len(semantic_matches)}")
    
    print("\n--- SAMPLE OF SEMANTIC PAIRS (first 10) ---")
    for i, match in enumerate(semantic_matches[:10]):
        print(f"{i+1}. Score: {match['match_score']}")
        print(f"   A: {match['material1_desc']}")
        print(f"   B: {match['material2_desc']}")
        print()
        
    print("\n--- CHECKING COMBINATORICS (LARGEST CLUSTERS) ---")
    # Group matches by cluster_id
    clusters = defaultdict(list)
    for m in matcher.matches:
        if m['cluster_id']:
            clusters[m['cluster_id']].append(m)
            
    # Find largest clusters
    sorted_clusters = sorted(clusters.items(), key=lambda x: len(x[1]), reverse=True)
    
    for i, (cid, pairs) in enumerate(sorted_clusters[:5]):
        # A pair list has length = pairs in the cluster.
        # Find unique members
        members = set()
        min_score = 1.0
        for p in pairs:
            members.add(p['material1_id'])
            members.add(p['material2_id'])
            if p['match_score'] < min_score:
                min_score = p['match_score']
                
        print(f"Cluster {cid}: {len(members)} materials, {len(pairs)} pairwise links.")
        print(f"  Minimum internal pairwise score: {min_score}")
        print(f"  Is fully tight (min score >= 0.90)? {'YES' if min_score >= 0.90 else 'NO (Chaining Risk!)'}")
        
        # Sample descriptions from this cluster
        desc_sample = list(set([p['material1_desc'] for p in pairs[:5]]))[:2]
        print(f"  Sample items: {desc_sample}\n")

if __name__ == '__main__':
    main()
