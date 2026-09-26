"""
profile_v4.py — Benchmark the rewritten engine (v4) and compare with v3 numbers.

Usage:
    python profile_v4.py --rows 500
    python profile_v4.py --rows 2500
    python profile_v4.py --rows 10000
"""

import argparse
import json
import logging
import sys
import time

sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))

from benchmark_generator import generate_dataset
from matching_engine_v4 import MaterialMatcherV4, EngineConfig

logging.basicConfig(level=logging.INFO, stream=sys.stderr, format="%(message)s")


def run_benchmark(n_rows: int, seed: int = 42, model: str = "BAAI/bge-small-en-v1.5"):
    """Run v4 engine on synthetic data and report timing."""

    logging.info(f"{'='*70}")
    logging.info(f"  MatriX Engine v4 Benchmark — {n_rows} rows")
    logging.info(f"{'='*70}")

    # 1. Generate data
    logging.info(f"\n[1] Generating {n_rows} synthetic materials...")
    t0 = time.perf_counter()
    materials, ground_truth = generate_dataset(n_rows=n_rows, seed=seed)
    gen_time = time.perf_counter() - t0
    logging.info(f"    Generated {len(materials)} materials in {gen_time:.2f}s")

    # 2. Run engine
    config = EngineConfig(model_name=model)
    logging.info(f"\n[2] Running v4 engine (model={config.model_name})...")

    def progress(stage, pct, detail):
        logging.info(f"    [{pct:3d}%] {stage}: {detail}")

    matcher = MaterialMatcherV4(config=config, progress_cb=progress)

    t_start = time.perf_counter()
    matches = matcher.match_materials(materials)
    t_end = time.perf_counter()

    wall_time = t_end - t_start

    # 3. Report
    summary = matcher.get_summary()

    print(f"\n{'='*70}")
    print(f"  BENCHMARK RESULTS — {len(materials)} materials")
    print(f"{'='*70}")
    print(f"  Total wall time:    {wall_time:.2f}s")
    print(f"  Throughput:         {len(materials) / wall_time:.1f} rows/sec")
    print(f"  Device:             {summary['device']}")
    print(f"  Model:              {summary['model']}")
    print(f"  Total matches:      {summary['total_matches']}")
    print(f"  Num clusters:       {summary['num_clusters']}")

    print(f"\n  Timing breakdown:")
    for stage, secs in summary['timing_breakdown'].items():
        pct = (secs / wall_time * 100) if wall_time > 0 else 0
        print(f"    {stage:<30} {secs:>8.3f}s  ({pct:>5.1f}%)")

    print(f"\n  Matches by layer:")
    for layer, count in summary['matches_by_layer'].items():
        print(f"    {layer:<20} {count:>6}")

    print(f"\n  Matches by confidence:")
    for band, count in summary['matches_by_confidence'].items():
        print(f"    {band:<20} {count:>6}")

    # 4. Verify output schema
    if matches:
        required_fields = {
            'material1_id', 'material2_id', 'material1_code', 'material1_desc',
            'material1_cpse', 'material1_specs', 'material2_code', 'material2_desc',
            'material2_cpse', 'material2_specs', 'match_score', 'match_reason',
            'match_layer', 'layer', 'action', 'status', 'category',
            'recommended_code', 'unified_description', 'cluster_id',
        }
        m0 = matches[0]
        missing = required_fields - set(m0.keys())
        extra = set(m0.keys()) - required_fields
        print(f"\n  Schema check:")
        if missing:
            print(f"    ❌ MISSING fields: {missing}")
        else:
            print(f"    ✅ All required fields present")
        if extra:
            print(f"    ℹ️  Extra fields: {extra}")

        # Verify types
        assert isinstance(m0['match_score'], float), "match_score must be float"
        assert isinstance(m0['status'], str), "status must be str"
        assert m0['status'] == 'pending', f"status must be 'pending', got '{m0['status']}'"
        print(f"    ✅ Type checks passed")

    print(f"\n{'='*70}")

    return matches, summary


def main():
    parser = argparse.ArgumentParser(description="Benchmark MatriX engine v4")
    parser.add_argument("--rows", type=int, default=500, help="Number of rows")
    parser.add_argument("--seed", type=int, default=42, help="Random seed")
    parser.add_argument("--model", type=str, default="BAAI/bge-small-en-v1.5",
                        help="Sentence transformer model name")
    args = parser.parse_args()

    run_benchmark(n_rows=args.rows, seed=args.seed, model=args.model)


if __name__ == "__main__":
    main()
