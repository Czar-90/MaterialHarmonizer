"""
evaluate.py — Precision/Recall/F1 evaluation for MatriX matching engine v4.

Usage:
  python evaluate.py --rows 500
  python evaluate.py --rows 2500 --model BAAI/bge-small-en-v1.5

Generates synthetic data with known ground-truth clusters, runs the engine,
then computes pairwise precision, recall, F1, and per-layer breakdown.
"""

import argparse, json, sys, time, os
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from benchmark_generator import generate_dataset
from matching_engine_v4 import MaterialMatcherV4, EngineConfig


def pairwise_metrics(predicted_pairs, ground_truth_pairs):
    """Compute pairwise precision, recall, F1."""
    tp = len(predicted_pairs & ground_truth_pairs)
    fp = len(predicted_pairs - ground_truth_pairs)
    fn = len(ground_truth_pairs - predicted_pairs)
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) > 0 else 0.0
    return {"precision": precision, "recall": recall, "f1": f1, "tp": tp, "fp": fp, "fn": fn}


def build_ground_truth_pairs(materials, ground_truth):
    """Build set of (i, j) pairs from ground truth cluster assignments."""
    # ground_truth maps material index -> base_material_index
    cluster_members = defaultdict(list)
    for idx, base_idx in enumerate(ground_truth):
        cluster_members[base_idx].append(idx)

    pairs = set()
    cpse_list = [m.get("cpse", "") for m in materials]
    for members in cluster_members.values():
        for a in range(len(members)):
            for b in range(a + 1, len(members)):
                i, j = members[a], members[b]
                # Only cross-CPSE pairs count (same as engine config)
                if cpse_list[i] != cpse_list[j]:
                    pairs.add((min(i, j), max(i, j)))
    return pairs


def extract_predicted_pairs(matches, materials):
    """Extract (i, j) index pairs from engine match output."""
    id_to_idx = {}
    for idx, m in enumerate(materials):
        mid = m.get("id", m.get("code", idx))
        id_to_idx[str(mid)] = idx

    pairs = set()
    for m in matches:
        i = id_to_idx.get(str(m["material1_id"]))
        j = id_to_idx.get(str(m["material2_id"]))
        if i is not None and j is not None:
            pairs.add((min(i, j), max(i, j)))
    return pairs


def per_layer_breakdown(matches, materials, gt_pairs):
    """Compute metrics per match layer."""
    id_to_idx = {}
    for idx, m in enumerate(materials):
        mid = m.get("id", m.get("code", idx))
        id_to_idx[str(mid)] = idx

    layer_pairs = defaultdict(set)
    for m in matches:
        i = id_to_idx.get(str(m["material1_id"]))
        j = id_to_idx.get(str(m["material2_id"]))
        if i is not None and j is not None:
            pair = (min(i, j), max(i, j))
            layer_pairs[m.get("match_layer", "unknown")].add(pair)

    results = {}
    for layer, pairs in layer_pairs.items():
        tp = len(pairs & gt_pairs)
        fp = len(pairs - gt_pairs)
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        results[layer] = {"count": len(pairs), "true_positives": tp, "false_positives": fp, "precision": prec}
    return results


def confidence_band_analysis(matches, materials, gt_pairs):
    """Analyze accuracy by confidence band."""
    id_to_idx = {}
    for idx, m in enumerate(materials):
        mid = m.get("id", m.get("code", idx))
        id_to_idx[str(mid)] = idx

    bands = {"90-100%": (0.90, 1.01), "80-89%": (0.80, 0.90), "70-79%": (0.70, 0.80)}
    results = {}
    for band_name, (lo, hi) in bands.items():
        band_pairs = set()
        for m in matches:
            score = float(m.get("match_score", 0))
            if lo <= score < hi:
                i = id_to_idx.get(str(m["material1_id"]))
                j = id_to_idx.get(str(m["material2_id"]))
                if i is not None and j is not None:
                    band_pairs.add((min(i, j), max(i, j)))
        tp = len(band_pairs & gt_pairs)
        fp = len(band_pairs - gt_pairs)
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        results[band_name] = {"count": len(band_pairs), "precision": prec}
    return results


def main():
    parser = argparse.ArgumentParser(description="Evaluate MatriX engine v4")
    parser.add_argument("--rows", type=int, default=500)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--model", type=str, default="BAAI/bge-small-en-v1.5")
    parser.add_argument("--json", action="store_true", help="Output as JSON")
    args = parser.parse_args()

    # Generate
    materials, ground_truth = generate_dataset(n_rows=args.rows, seed=args.seed)
    gt_pairs = build_ground_truth_pairs(materials, ground_truth)

    # Run engine
    config = EngineConfig(model_name=args.model)
    matcher = MaterialMatcherV4(config=config)
    t0 = time.perf_counter()
    matches = matcher.match_materials(materials)
    elapsed = time.perf_counter() - t0
    summary = matcher.get_summary()

    # Evaluate
    pred_pairs = extract_predicted_pairs(matches, materials)
    overall = pairwise_metrics(pred_pairs, gt_pairs)
    per_layer = per_layer_breakdown(matches, materials, gt_pairs)
    by_confidence = confidence_band_analysis(matches, materials, gt_pairs)

    report = {
        "rows": args.rows,
        "elapsed_seconds": round(elapsed, 2),
        "rows_per_second": round(args.rows / elapsed, 1),
        "device": summary.get("device", "unknown"),
        "ground_truth_pairs": len(gt_pairs),
        "predicted_pairs": len(pred_pairs),
        "overall": overall,
        "per_layer": per_layer,
        "by_confidence": by_confidence,
    }

    if args.json:
        print(json.dumps(report, indent=2))
        return

    print(f"\n{'='*60}")
    print(f"  MatriX v4 Evaluation — {args.rows} rows")
    print(f"{'='*60}")
    print(f"  Time: {elapsed:.2f}s ({args.rows/elapsed:.0f} rows/sec) on {summary.get('device')}")
    print(f"  Ground truth pairs: {len(gt_pairs)}")
    print(f"  Predicted pairs:    {len(pred_pairs)}")
    print(f"\n  Overall:")
    print(f"    Precision: {overall['precision']:.4f}")
    print(f"    Recall:    {overall['recall']:.4f}")
    print(f"    F1:        {overall['f1']:.4f}")
    print(f"    TP={overall['tp']}  FP={overall['fp']}  FN={overall['fn']}")
    print(f"\n  Per Layer:")
    for layer, stats in sorted(per_layer.items()):
        print(f"    {layer:<15} count={stats['count']:>6}  TP={stats['true_positives']:>5}  FP={stats['false_positives']:>5}  prec={stats['precision']:.3f}")
    print(f"\n  By Confidence Band:")
    for band, stats in by_confidence.items():
        print(f"    {band:<12} count={stats['count']:>6}  precision={stats['precision']:.3f}")
    print(f"{'='*60}\n")


if __name__ == "__main__":
    main()
