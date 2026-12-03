"""Evidence extractors (area A; docs/features/01-detection.md).

Independent evidence next to the neural scores: provenance (C2PA), watermarks,
metadata and container flags, and classical image forensics. Extractors run in the
workers only; none is imported by the API process. Each returns ``Evidence`` items
(shown in the result) and optional ``ForensicLayer`` grids (numbers, never pixels),
served by ``GET /api/v1/analyses/{id}/forensics``.
"""
