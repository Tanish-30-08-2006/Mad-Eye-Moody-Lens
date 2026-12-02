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

---

## H3. CI/CD at the repository root

| | |
|---|---|
| Priority | **Must** |
| Effort | S (1 week) |
| Estimated lines | **~0.6k** (workflow YAML) |

**Problem.** `functional-ui-models-backend/.github/workflows/ci.yml` is not at the repository root, so **GitHub never runs it**.

**What to build.** `.github/workflows/` at the root, with path filters per component:

| Workflow | Runs |
|---|---|
| `backend.yml` | ruff, mypy, pytest (with and without the Reddit package), `check_parity`, coverage gate |
| `frontend.yml` | `tsc`, Vitest, build, Playwright against the stub stack (docker compose with `MML_DETECTOR_BACKEND=stub`) |
| `extension.yml` | `node --test`, extension build, Playwright extension smoke test |
| `bot.yml` | ruff, pytest |
| `security.yml` | H2 scanners, weekly plus on PRs |
| `deploy.yml` (optional) | Vercel preview per PR (Vercel's GitHub integration does this by itself); Render deploy on merge to `main` |

Plus branch protection on `main`, with these checks required.
