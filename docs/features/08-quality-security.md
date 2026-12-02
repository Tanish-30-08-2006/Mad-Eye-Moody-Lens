# Area H: Quality engineering, security and delivery

This is a Software Engineering course: test strategy, security process and CI are graded deliverables, not extras.

---

## H1. Test pyramid expansion

| | |
|---|---|
| Priority | **Must** |
| Effort | L (3 person-weeks, spread over the project) |
| Estimated lines | **~4.5k** of tests |

| Layer | Tool | What |
|---|---|---|
| Property-based | Hypothesis | Upload validation (random bytes never cause 500), verdict banding (monotone in score), aggregation invariants (A5), forensic grid shapes (A3) |
| API contract fuzzing | Schemathesis against the OpenAPI schema (dev mode) | Every route: no 500s, responses match the schema, error bodies are `{"error"}` |
| Frontend unit / component | Vitest + Testing Library | Result card, evidence viewer (F2), history (F1), i18n fallbacks |
| End-to-end | Playwright | Web: upload, then result + heatmap, against the stub stack in CI. Extension: `--load-extension` smoke test (G1) |
| Accessibility | axe-core in Playwright | No serious violations on every page |
| Load | Locust or k6 | 50 virtual users on the stub stack. Record p95 latency, 429/503 behaviour and queue depth. Results go in `docs/benchmarks/` |
| Mutation (sample) | `mutmut` on `app/services/verdict.py` and `ratelimit.py` | The mutation score shows the tests actually check logic |

Coverage target: ≥ 85 % lines for `app/` (excluding real-model code that needs weights), enforced in CI with `pytest-cov --fail-under`.

**Status: partly built.**
- **Built:** Hypothesis property tests (`tests/test_aggregate.py`, `tests/test_forensics.py`, `tests/bench/test_metrics.py`); a Locust load test on the stub stack (`backend/load/locustfile.py`, results in `docs/benchmarks/2026-11-21-load/`); the coverage gate, now enforced in CI (`pytest --cov=app --cov-fail-under=85`; the full suite measures about 92 %). Mutation testing is the team's work in `docs/mutation-testing/`.
- **Not built:** Schemathesis fuzzing, Vitest component tests, Playwright end-to-end tests and the axe-core check. The frontend's unit tests are the team's `node --test` suite (`npm test`), which the team's CI runs.

---

## H2. Security engineering

| | |
|---|---|
| Priority | **Must** for a public (Render/Vercel) deployment |
| Effort | M (2 weeks) |
| Estimated lines | config + small fixes **~0.5k**, plus the threat-model document |

**Deliverables**
1. **Threat model** (`docs/security/threat-model.md`): STRIDE per component, covering:
   - the upload path;
   - workers parsing untrusted media (ffmpeg, Pillow);
   - extension message passing;
   - API keys;
   - webhooks and URL fetch (SSRF);
   - the hash list (poisoning).
2. **OWASP ASVS level 2 checklist** with status per item. Much is already in place: upload order 413 → 415 → 422, no stack traces, HMAC rate-limit ids.
3. **Automated scanning in CI:**
   - `bandit` and `semgrep` (Python);
   - `npm audit` / `osv-scanner` (JS);
   - `pip-audit`;
   - container scanning with `trivy`;
   - an SBOM with `syft`;
   - secret scanning (`gitleaks`).
4. **Media-parser hardening:**
   - run ffprobe and ffmpeg with resource limits (`ulimit -v`, timeouts);
   - keep `Image.MAX_IMAGE_PIXELS` (already set once at import);
   - add a fuzz corpus of malformed files to H1.
5. **Extension security review:**
   - message-sender checks (done for settings; extend them to every new message in G1);
   - a CSP for extension pages;
   - no remote code.

**Status: partly built.**
- **Built:** the threat model and ASVS checklist (`docs/security/`); media-parser hardening (decompression-bomb check, 4K and frame-rate caps in `app/core/uploads.py`; ffmpeg `-max_alloc` and thread caps with timeouts in `app/preprocessing/media.py`); SSRF-safe link fetching (`app/core/fetch.py`).
- **Scanning in CI:** the team's `security-audit.yml` runs `pip-audit` and `npm audit` (advisory). `bandit`, `semgrep`, `trivy`, `gitleaks` and an SBOM are **not** set up.
- **Not built:** the extension security review (item 5).

---

## H3. CI/CD at the repository root

| | |
|---|---|
| Priority | **Must** |
| Effort | S (1 week) |
| Estimated lines | **~0.6k** (workflow YAML) |

**Status: built by the team; extended in this pull request.** The root `.github/workflows/` has `ci.yml`, `cd.yml` and `security-audit.yml`. This pull request extends `ci.yml`:
- **backend:** also installs the optional evidence and ONNX libraries (`requirements-evidence.txt` with `--no-deps`, `requirements-onnx.txt`), so the C2PA, watermark, known-fake and ONNX tests run instead of skipping, and enforces the 85 % coverage gate;
- **backend images:** builds `functional-ui-models-backend/backend/Dockerfile` and `Dockerfile.render` and smoke-tests `/api/v1/health` with stub models.

**Not built:** per-component path filters, Playwright jobs and branch-protection settings (repository settings are the owner's to change).
