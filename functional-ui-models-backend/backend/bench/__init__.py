"""Benchmark harness v2 (C1; docs/features/03-evaluation.md).

    python -m bench --target face --adapter folder --data ../data/faces --out ../docs/benchmarks/2026-11-18

Runs the production detectors and evidence extractors over a labelled dataset and
writes CSV, JSON and an HTML report (ROC, reliability, bands, slices). Supersedes
``scripts/benchmark.py``, which is kept for the original commands in CLAUDE.md.
"""
