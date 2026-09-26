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
    
    auto_merged = [c for c in clusters if c['status'] == 'auto_merged']
    
    print(f"\nFound {len(auto_merged)} auto-merged clusters.")
    
    errors = []
    
    # Check each auto-merged cluster for spec consistency
    for c in auto_merged:
        # Collect all extracted specs from all members
        member_specs = []
        for m_brief in c['members']:
            # Find full material
            idx = matcher.materials[0]['id'] # We need to map material_id to the actual extracted specs
            m = next((mat for mat in matcher.materials if str(mat.get('id', mat.get('code'))) == str(m_brief['material_id'])), None)
            if m and '_specs_extracted' in m:
                member_specs.append((m['desc'], m['_specs_extracted']))
                
        # Compare all members to the first member that has specs
        if not member_specs:
            continue
            
        base_desc, base_specs = member_specs[0]
        
        for desc, specs in member_specs[1:]:
            # We want to ensure no CONTRADICTIONS exist.
            # E.g. if one has DN80 and another has DN100, that's a contradiction.
            for s1 in base_specs:
                # Find if there is at least one matching value for this type
                has_type = False
                matched = False
                for s2 in specs:
                    if s1['type'] == s2['type']:
                        has_type = True
                        if s1['type'] in ('dimension', 'thread', 'model_number'):
                            if s1['value'] == s2['value']:
                                matched = True
                        else:
                            denom = max(abs(s1['value']), abs(s2['value']), 1e-9)
                            if abs(s1['value'] - s2['value']) / denom < 0.05:
                                matched = True
                if has_type and not matched:
                    errors.append(f"Cluster {c['cluster_id']}: Mismatch in {s1['type']} between '{base_desc}' ({s1['value']}) and '{desc}'")
    
    if errors:
        print("\nCRITICAL FAILURE: Spec mismatches found in auto-merged clusters!")
        for e in errors[:20]:
            print(" -", e)
        if len(errors) > 20:
            print(f"...and {len(errors) - 20} more errors.")
    else:
        print("\nSUCCESS: All auto-merged clusters are perfectly internally consistent regarding extracted specs.")

    # Also sample 15-20 auto-merged clusters
    import random
    random.seed(42)
    sample_c = random.sample(auto_merged, min(15, len(auto_merged)))
    print("\n--- SAMPLE OF 15 AUTO-MERGED CLUSTERS ---")
    for c in sample_c:
        print(f"\nCluster {c['cluster_id']} (Members: {c['member_count']}, Min Score: {c['min_internal_score']:.4f})")
        for m in c['members'][:5]:
            print(f"  - {m['desc']}")
            
if __name__ == '__main__':
    main()
