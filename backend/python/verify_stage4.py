import json
from benchmark_generator import generate_dataset
from matching_engine_v4 import MaterialMatcherV4

def main():
    print("Generating dataset...")
    materials, _ = generate_dataset(n_rows=2500, seed=42)
    
    print("Running engine...")
    matcher = MaterialMatcherV4()
    result = matcher.match_materials(materials)
    
    clusters = result['clusters']
    singletons = result['singletons']
    
    print(f"\nTotal clusters formed: {len(clusters)}")
    print(f"Total singletons: {len(singletons)}")
    print(f"Clustering Runtime: {matcher.timing.get('cluster_nmc', 0):.2f}s")
    
    sizes = {
        '2': 0,
        '3-5': 0,
        '6-10': 0,
        '10+': 0
    }
    
    auto_merge = 0
    human_review = 0
    
    for c in clusters:
        m = c['member_count']
        if m == 2: sizes['2'] += 1
        elif 3 <= m <= 5: sizes['3-5'] += 1
        elif 6 <= m <= 10: sizes['6-10'] += 1
        else: sizes['10+'] += 1
        
        if c['status'] == 'auto_merged':
            auto_merge += 1
        else:
            human_review += 1
            
    print("\n--- CLUSTER SIZE DISTRIBUTION ---")
    for k, v in sizes.items():
        print(f"Size {k}: {v} clusters")
        
    print(f"\nAuto-merge (>=90% min internal): {auto_merge}")
    print(f"Human review (<90% min internal): {human_review}")
    
    print("\n--- TOP 3 LARGEST CLUSTERS ---")
    for c in clusters[:3]:
        print(f"\n{c['cluster_id']} - {c['member_count']} members")
        print(f"Min Score: {c['min_internal_score']}")
        print(f"Weakest Pair: {c['weakest_pair']}")
        print("Sample members:")
        for m in c['members'][:3]:
            print(f"  - {m['desc']}")

if __name__ == '__main__':
    main()
