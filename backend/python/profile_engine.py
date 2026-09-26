"""
profile_engine.py — Profiling harness for the existing MatriX matching engine.

Instruments every stage with wall-clock timers. Does NOT modify matching_engine.py;
instead it monkey-patches key methods to capture timing.

Usage:
    python profile_engine.py --rows 2500
    python profile_engine.py --rows 500   # quick smoke test
"""

import argparse
import json
import logging
import sys
import time
from collections import OrderedDict
from functools import wraps
from typing import Dict, List

# Ensure this directory is on the path so we can import the engine
sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))

from benchmark_generator import generate_dataset

logging.basicConfig(level=logging.INFO, stream=sys.stderr, format="%(message)s")


# ── Timing infrastructure ────────────────────────────────────────────────────

class StageTimer:
    """Accumulate wall-clock time per named stage."""

    def __init__(self):
        self.stages: OrderedDict[str, float] = OrderedDict()
        self.call_counts: OrderedDict[str, int] = OrderedDict()
        self._start_stack: List[tuple] = []

    def start(self, name: str):
        self._start_stack.append((name, time.perf_counter()))

    def stop(self, name: str = None):
        stage_name, t0 = self._start_stack.pop()
        if name:
            assert name == stage_name, f"Timer mismatch: expected {name}, got {stage_name}"
        elapsed = time.perf_counter() - t0
        self.stages[stage_name] = self.stages.get(stage_name, 0.0) + elapsed
        self.call_counts[stage_name] = self.call_counts.get(stage_name, 0) + 1

    def report(self, total_rows: int) -> str:
        lines = []
        total = sum(self.stages.values())
        lines.append("")
        lines.append("=" * 80)
        lines.append(f"  PROFILING REPORT — {total_rows} rows — Total: {total:.2f}s")
        lines.append("=" * 80)
        lines.append(f"  {'Stage':<40} {'Time (s)':>10} {'Calls':>8} {'% Total':>8}")
        lines.append("-" * 80)
        for name, elapsed in self.stages.items():
            pct = (elapsed / total * 100) if total > 0 else 0
            calls = self.call_counts.get(name, 0)
            lines.append(f"  {name:<40} {elapsed:>10.3f} {calls:>8} {pct:>7.1f}%")
        lines.append("-" * 80)
        lines.append(f"  {'TOTAL':<40} {total:>10.3f} {'':>8} {'100.0':>7}%")
        lines.append(f"  Throughput: {total_rows / total:.1f} rows/sec" if total > 0 else "")
        lines.append("=" * 80)
        return "\n".join(lines)


TIMER = StageTimer()


# ── Monkey-patch wrappers ─────────────────────────────────────────────────────

def _wrap_method(cls, method_name: str, stage_name: str):
    """Wrap cls.method_name to record time under stage_name."""
    original = getattr(cls, method_name)

    @wraps(original)
    def timed(self, *args, **kwargs):
        TIMER.start(stage_name)
        try:
            return original(self, *args, **kwargs)
        finally:
            TIMER.stop(stage_name)

    setattr(cls, method_name, timed)


def _wrap_function(module, func_name: str, stage_name: str):
    """Wrap a module-level function to record time under stage_name."""
    original = getattr(module, func_name)

    @wraps(original)
    def timed(*args, **kwargs):
        TIMER.start(stage_name)
        try:
            return original(*args, **kwargs)
        finally:
            TIMER.stop(stage_name)

    setattr(module, func_name, timed)


def instrument_engine():
    """Apply timing instrumentation to matching_engine module."""
    import matching_engine as me

    cls = me.MaterialMatcherV3

    # Per-pair layer calls
    _wrap_method(cls, "_layer1_exact",    "L1_exact_match (per-pair)")
    _wrap_method(cls, "_layer2_fuzzy",    "L2_fuzzy (per-pair)")
    _wrap_method(cls, "_layer3_attribute","L3_attribute (per-pair)")
    _wrap_method(cls, "_layer4_semantic", "L4_semantic (per-pair)")

    # Root noun / SpaCy
    _wrap_method(cls, "_get_root_noun",   "SpaCy _get_root_noun")
    _wrap_method(cls, "_keyword_category","_keyword_category")

    # Preprocessing
    _wrap_method(cls, "_preprocess",      "Preprocessing (per-row)")

    # Module-level functions
    _wrap_function(me, "_l1_exact_match_groups", "L1_exact_match_groups")
    _wrap_function(me, "_build_block_index",     "Build block index")
    _wrap_function(me, "_calculate_textual_similarity", "Textual similarity (per-pair)")
    _wrap_function(me, "_generate_nmc_code",     "NMC code generation")

    return me


def run_profiled_benchmark(n_rows: int, seed: int = 42):
    """Generate data, run the engine with profiling, print report."""

    # 1. Generate data
    logging.info(f"Generating {n_rows} synthetic materials...")
    t0 = time.perf_counter()
    materials, ground_truth = generate_dataset(n_rows=n_rows, seed=seed)
    gen_time = time.perf_counter() - t0
    logging.info(f"  Data generation: {gen_time:.2f}s")

    # 2. Instrument engine
    logging.info("Instrumenting matching engine...")
    me = instrument_engine()

    # 3. Measure model loading separately
    logging.info("Pre-loading models (BGE + SpaCy)...")
    TIMER.start("Model loading (BGE)")
    try:
        me._get_encoder()
    except Exception as e:
        logging.warning(f"  BGE load failed: {e}")
    TIMER.stop("Model loading (BGE)")

    TIMER.start("Model loading (SpaCy)")
    try:
        me._get_nlp()
    except Exception as e:
        logging.warning(f"  SpaCy load failed: {e}")
    TIMER.stop("Model loading (SpaCy)")

    # 4. Run the matching engine
    logging.info(f"Running matching engine on {len(materials)} materials...")
    matcher = me.MaterialMatcherV3()

    TIMER.start("TOTAL match_materials()")
    matches = matcher.match_materials(materials)
    TIMER.stop("TOTAL match_materials()")

    # 5. Report
    logging.info(f"  Found {len(matches)} matches")
    print(TIMER.report(n_rows))

    # 6. Additional diagnostics
    print("\n── Bottleneck Diagnosis ──")

    # Check blocking fan-out
    block_index = me._build_block_index(matcher.materials)
    sizes = [len(v) for v in block_index.values()]
    if sizes:
        top_tokens = sorted(block_index.items(), key=lambda x: len(x[1]), reverse=True)[:10]
        print(f"\n  Block index: {len(block_index)} tokens, max fan-out: {max(sizes)}")
        print(f"  Top 10 high-frequency tokens (cause near-O(n²) pairs):")
        for tok, idxs in top_tokens:
            pairs_from_tok = len(idxs) * (len(idxs) - 1) // 2
            print(f"    '{tok}': {len(idxs)} materials → {pairs_from_tok} potential pairs")

    # Layer distribution
    layer_counts: Dict[str, int] = {}
    for m in matches:
        layer = m.get("match_layer", "unknown")
        layer_counts[layer] = layer_counts.get(layer, 0) + 1
    if layer_counts:
        print(f"\n  Match layer distribution:")
        for layer, count in sorted(layer_counts.items()):
            print(f"    {layer}: {count}")

    # Per-pair call stats
    semantic_calls = TIMER.call_counts.get("L4_semantic (per-pair)", 0)
    spacy_calls = TIMER.call_counts.get("SpaCy _get_root_noun", 0)
    text_sim_calls = TIMER.call_counts.get("Textual similarity (per-pair)", 0)
    print(f"\n  Per-pair function calls:")
    print(f"    L4 semantic encode calls: {semantic_calls}")
    print(f"    SpaCy root noun calls:    {spacy_calls}")
    print(f"    Textual similarity calls: {text_sim_calls}")

    if semantic_calls > 0:
        sem_time = TIMER.stages.get("L4_semantic (per-pair)", 0)
        print(f"    Avg semantic call:        {sem_time / semantic_calls * 1000:.1f}ms")
    if spacy_calls > 0:
        spacy_time = TIMER.stages.get("SpaCy _get_root_noun", 0)
        print(f"    Avg SpaCy call:           {spacy_time / spacy_calls * 1000:.1f}ms")

    return matches, ground_truth


def main():
    parser = argparse.ArgumentParser(description="Profile the existing matching engine")
    parser.add_argument("--rows", type=int, default=2500, help="Number of synthetic rows")
    parser.add_argument("--seed", type=int, default=42, help="Random seed")
    args = parser.parse_args()

    run_profiled_benchmark(n_rows=args.rows, seed=args.seed)


if __name__ == "__main__":
    main()
