# Google OAuth & RBAC Security Remediation and Deployment Guide

**Repository Branch Note:** Work was applied directly on the existing `docs-tanish` branch (`tanish-docs` was not present in git refs; no new branch was created).

---

## 1. Root Causes Found

1. **Predictable & Unchecked OAuth `state` + Role Coupling in Frontend (`StakeholderModal.tsx`, `App.tsx`):**
   - `StakeholderModal.tsx` generated `state` using `Math.random().toString(36).substring(2) + ":::" + roleToUse`.
   - `App.tsx` never read `sessionStorage.getItem("mml_oauth_state")`, never compared the returned URL `state` parameter, never enforced expiry or single-use replay prevention, never cleared `mml_oauth_state`, and fell back to parsing `state.split(":::")[1]` from an untrusted URL parameter.
   - PKCE (`S256`) was absent.

2. **Client-Driven Privilege Escalation & Role Clobbering on Backend (`auth_routes.py`, `users.py`):**
   - `register()` and `google_oauth_callback()` immediately granted verified `journalist` (`journalist_pro`) permissions whenever the client sent `role="journalist"`.
   - `google_oauth_callback()` granted `govt_officer` (`sovereign_govtech`) based solely on email domain suffix (`is_valid_government_email`) without requiring an explicit server-side provisioning/approval record, and its `403` error detail leaked the internal domain allowlist.
   - `google_oauth_callback()` called `update_user_role(...)` on existing accounts based on the untrusted request `role`, allowing persisted privileged roles to be downgraded/overwritten during login, and omitted an `is_active` check for returning Google users.
   - If DB user creation failed in `google_oauth_callback()`, the route caught the exception and minted a temporary in-memory `UserRecord` instead of failing closed.

3. **Stale JWT Authorization & Incomplete Claim Enforcement (`auth.py`, `auth_routes.py`):**
   - `get_optional_user()` read `role`, `tier`, and `permissions` directly from the decoded JWT instead of verifying the current database record, leaving deleted, deactivated, or role-downgraded users with stale privileges until token expiration (`60` minutes).
   - `User` records lacked a `token_version`, `role_status`, `requested_role`, and approval audit metadata.
   - `decode_token()` did not validate `iss`, `aud`, or `tv`, and `get_user_record()` swallowed database lookup errors (`log.debug`) instead of failing closed (`HTTP 503`).

4. **OAuth Configuration, Secret Hygiene & Connectivity Handling (`auth_routes.py`, `StakeholderModal.tsx`):**
   - `auth_routes.py` and `StakeholderModal.tsx` fell back to a hardcoded legacy `GOOGLE_CLIENT_ID` when environment variables were unset.
   - `google_oauth_callback()` did not validate `redirect_uri` against an allowlist.
   - DNS/network failures talking to `oauth2.googleapis.com` or JWKS endpoints (`www.googleapis.com`) surfaced raw exception strings or mapped JWKS connection errors to `401 Invalid ID token`.

---

## 2. Code Changes Made

| Component | File | Summary of Changes |
|---|---|---|
| DB Schema & Migration | `functional-ui-models-backend/backend/app/db/models.py`, `migrations/versions/0006_user_auth_security.py` | Added `role_status`, `requested_role`, `approved_by`, `approved_at`, `token_version` to `users`, and added `role_provisionings` table for pre-approved privileged roles. |
| User Repository & CLI | `backend/app/services/users.py`, `backend/scripts/provision_user.py` | Added strict provisioning helpers (`get_role_provisioning`, `upsert_role_provisioning`), `set_user_requested_role`, `set_user_active_status` (bumps `token_version`), `delete_user_by_email`, and CLI script for server-side provisioning/moderation. |
| Live Auth & JWT | `backend/app/core/auth.py` | Reduced access token TTL to 15 min; added `JWT_ISSUER`, `JWT_AUDIENCE`, and `tv` claim validation; implemented `get_user_record_strict()` (fail-closed `503` on DB outage); updated `get_optional_user()` to verify active status, `token_version`, and derive `role`/`tier`/`permissions` strictly from live DB state. |
| OAuth & RBAC Routes | `backend/app/api/auth_routes.py`, `backend/app/schemas.py`, `backend/app/core/config.py`, `backend/app/main.py` | Removed hardcoded fallback `GOOGLE_CLIENT_ID`; added `require_google_oauth_config()` (`503` if unconfigured) and lifespan startup warning; added redirect URI allowlist (`DEFAULT_PRODUCTION_CALLBACK_URI` + `GOOGLE_ALLOWED_REDIRECT_URIS`); added PKCE `code_verifier` forwarding; mapped Google `invalid_grant`/`redirect_uri_mismatch`/`invalid_client`/DNS/timeout errors safely without secrets/code logging or retries; enforced RBAC policy on `register`, `google_oauth_callback`, `/refresh` (single-use rotation + `tv` check), and added `/admin/users/*` approval/role/status routes. |
| Frontend OAuth, Session & UI | `frontend/src/utils/oauthState.ts`, `frontend/src/utils/sessionRefresh.ts`, `frontend/src/components/StakeholderModal.tsx`, `frontend/src/App.tsx`, `frontend/src/hooks/useAuth.ts`, `frontend/src/api/auth.ts`, `frontend/src/components/StakeholderWorkspace.tsx` | Replaced `Math.random()` state with `crypto.getRandomValues()`, separate role storage, 10-minute expiry, exact comparison, replay block, and PKCE S256 (`code_challenge` + `code_verifier`); added single-flight automatic session refresh (`sessionRefresh.ts`), `sessionStorage` refresh token rotation, and combined `/logout` access+refresh revocation; removed hardcoded client ID fallback; added StrictMode-safe callback handling & pending-journalist banner. |
| Deploy & Env Config | `render.yaml`, `.env.example`, `backend/.env.dev.example`, `frontend/.env.example`, `frontend/vitest.config.ts`, `frontend/package.json` | Documented/configured `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_ALLOWED_REDIRECT_URIS`, `MML_ALLOW_MOCK_OAUTH=false`, and `VITE_GOOGLE_CLIENT_ID` placeholders cleanly. |
| Automated Tests | `backend/tests/test_oauth_rbac_security.py`, `backend/tests/test_auth.py`, `backend/tests/test_security_remediation.py`, `frontend/tests/oauthState.test.mjs`, `frontend/tests/sessionRefresh.test.mjs`, `frontend/tests/oauth.ui.test.tsx` | Added comprehensive backend, unit, and UI regression coverage covering all required OAuth, RBAC, and session-refresh scenarios (mock OAuth tests explicitly labeled). |

---

## 3. Authoritative Role Authorization Policy

1. **Public Users (`public` / `community`):**
   - Self-service registration and Google sign-in allowed immediately with `role="public"`, `role_status="active"`.

2. **Journalists (`journalist` / `journalist_pro`):**
   - Selecting Journalist during `/register` or `/oauth/google` **never** grants immediate `journalist_pro` permissions.
   - Unapproved requests create the user with `role="public"`, `subscription_tier="community"`, `role_status="pending_approval"`, and `requested_role="journalist"`.
   - **Approval Workflow:** An authorized administrator (`enterprise_admin` or `govt_officer`) approves the request via `POST /api/v1/auth/admin/users/approve-journalist`, or an operator runs:
     ```bash
     python -m scripts.provision_user --email reporter@news.org --role journalist --org "Editorial Desk"
     ```
     This sets `role="journalist"`, `role_status="active"`, clears `requested_role`, records `approved_by`/`approved_at`, and increments `token_version`.

3. **Government Officers (`govt_officer` / `sovereign_govtech`):**
   - Blocked (`HTTP 403`) on public self-registration (`/register`).
   - During Google OAuth, requires **BOTH**:
     1. Eligible official government email domain (`is_valid_government_email`, or `MML_GOVT_ALLOWED_DOMAINS`), **AND**
     2. An explicit server-side provisioning record (`role_provisionings` row with `approved_role="govt_officer"` created via `scripts/provision_user.py` or a `govt_officer` admin, or an existing active `User` with `role="govt_officer"`).
   - Unauthorized attempts return `HTTP 403` with a generic denial message (`"Access denied: this Google account is not authorized for Government Official access."`) that does not disclose internal domain allowlists or rules.

4. **Enterprise Administrators (`enterprise_admin` / `enterprise_suite`):**
   - Blocked (`HTTP 403`) on self-registration.
   - Requires an existing active `enterprise_admin` database user or explicit `role_provisionings` entry provisioned via `scripts/provision_user.py` or an existing administrator.

5. **Existing Users:**
   - deactivated users (`is_active=False`) are blocked with `HTTP 403` at login/OAuth and `HTTP 401` on API requests / refresh.
   - Logging in with a different `role` parameter never overwrites, upgrades, or downgrades a user's persisted privileged role.

---

## 4. OAuth State & PKCE Implementation Details

Implemented in `functional-ui-models-backend/frontend/src/utils/oauthState.ts`:
- **Entropy:** `state` (32 random bytes, base64url) and `codeVerifier` (48 random bytes, base64url) are generated solely via `window.crypto.getRandomValues()`.
- **PKCE (`S256`):** `codeChallenge` is derived via `crypto.subtle.digest("SHA-256", ...)` and sent in the Google authorization URL with `code_challenge_method=S256`. The verifier is sent to `POST /api/v1/auth/oauth/google` as `code_verifier` and forwarded to `https://oauth2.googleapis.com/token`.
- **Storage Isolation:** `mml_oauth_state`, `mml_selected_authority` (intended role), `mml_oauth_pkce_verifier`, and `mml_oauth_created_at` are stored in separate `sessionStorage` keys with a 10-minute TTL (`600,000 ms`).
- **Validation & Replay Protection:** `consumeOAuthCallback()` clears all 4 `sessionStorage` keys immediately on any pass or failure, validates exact constant-time equality of `state`, rejects missing/mismatched/expired/uninitiated/replayed states, ignores untrusted URL `role` parameters, and handles `?error=...` safely.

### 4b. Automatic Single-Flight Session Refresh & Revocation

Implemented in `functional-ui-models-backend/frontend/src/utils/sessionRefresh.ts`, `frontend/src/api/auth.ts`, `frontend/src/hooks/useAuth.ts`, and `backend/app/api/auth_routes.py`:
- **Token Storage Split:** Short-lived access tokens (`15` min `mml_access_token`) sit in `localStorage`; rotating `mml_refresh_token` tokens are stored in per-tab `sessionStorage` (or an explicit same-tab refresh callback), reducing long-lived credential exposure across browser sessions.
- **Single-Flight Refresh (`refreshSessionSingleFlight`):** Concurrent `401` responses or proactive refresh checks within `60s` of JWT `exp` deduplicate onto one `POST /api/v1/auth/refresh` promise and update tokens atomically.
- **No Infinite Retry Loops:** `failedRefreshTokens` tracks rejected refresh tokens in-memory; failed refreshes immediately clear session storage and signed-in state without retrying repeatedly.
- **Combined Logout Revocation:** `POST /api/v1/auth/logout` accepts optional `LogoutRequest(refresh_token)` so both the Bearer access JTI and the refresh JTI are blacklisted in Redis immediately on sign-out.

---

## 5. Render & Vercel Environment Variables

### Render (`mml-api` & `mml-shared` in `render.yaml`)

| Variable Name | Required | Render Scope / Where to Set | Purpose / Notes |
|---|---|---|---|
| `MML_ENV` | Required | `mml-shared` env group (`production`) | Enables production security enforcement (no dev fallbacks, no mock OAuth). |
| `MML_JWT_SECRET` | Required | `mml-shared` env group (`generateValue: true` or 32+ char `openssl rand -hex 32`) | HS256 JWT signing key; API refuses production startup if missing/weak/compromised. |
| `MML_ALLOW_MOCK_OAUTH` | Required | `mml-api` service (`false`) | Must be `false` in production; mock codes are always rejected when `MML_ENV=production`. |
| `GOOGLE_CLIENT_ID` | Required for Google OAuth | `mml-api` service (Secret/Env Var) | Exact Web Application OAuth Client ID (not `MML_` prefixed). |
| `GOOGLE_CLIENT_SECRET` | Required for Google OAuth | `mml-api` service **ONLY** (never frontend or workers) | Exact OAuth Client Secret matching `GOOGLE_CLIENT_ID`. |
| `GOOGLE_ALLOWED_REDIRECT_URIS` | Required for custom domains | `mml-api` service (set to `https://mad-eye-moody-lens.vercel.app/oauth/callback`) | Exact comma-separated allowlist for backend `/token` redirect validation. |
| `MML_GOVT_ALLOWED_DOMAINS` | Optional | `mml-api` service | Optional JSON list overriding default sovereign suffixes (still requires explicit DB provisioning). |
| `MML_DATABASE_URL` | Required | `mml-api` & workers (`fromDatabase: mml-postgres`) | PostgreSQL connection string for users, role provisionings, analyses, and jobs. |
| `MML_REDIS_URL` | Required | `mml-api` & workers (`fromService: mml-redis`) | Redis URL for JWT JTI blacklist, Celery broker, and BitMind job state. |
| `MML_CORS_ORIGINS` | Optional | `mml-api` service | Leave blank when Vercel `/api/*` rewrite proxies same-origin; set JSON list only for direct cross-origin requests. |

### Vercel (Frontend — `functional-ui-models-backend/frontend`)

| Variable Name | Required | Where to Set | Notes |
|---|---|---|---|
| `VITE_GOOGLE_CLIENT_ID` | Optional (Recommended) | Vercel Project Settings -> Environment Variables | Public OAuth Client ID matching `GOOGLE_CLIENT_ID` on Render (fallback fetched from `/api/v1/auth/oauth/providers` if omitted, never put `GOOGLE_CLIENT_SECRET` here). |
| `VITE_API_URL` | Leave empty with `vercel.json` rewrite | Vercel Project Settings | Empty uses same-origin `/api/v1/...` proxied via `vercel.json`. |

> [!NOTE]
> **Render Service Hostname (`madeye-moody-backend.onrender.com` vs Blueprint `mml-api`):**
> `functional-ui-models-backend/frontend/vercel.json` (`/api/:path*` rewrite) and `telegram-bot/render.yaml` target the existing Render production hostname `https://madeye-moody-backend.onrender.com` (documented in `docs/deployment/web-frontend-vercel.md`). Root `render.yaml` names its Blueprint API service `mml-api` (`mml-api.onrender.com`). Keep `vercel.json` unchanged if deploying to the existing `madeye-moody-backend` service; if deploying a brand-new Blueprint from root `render.yaml`, update `vercel.json` and `telegram-bot/render.yaml` to point to `https://mml-api.onrender.com`.

---

## 6. Google Cloud Console Configuration

In **Google Cloud Console -> APIs & Services -> Credentials -> OAuth 2.0 Client IDs (Web application)**:

1. **Authorized JavaScript origins:**
   - Production: `https://mad-eye-moody-lens.vercel.app`
   - Local Dev (if needed on dev client): `http://localhost:5173`
2. **Authorized redirect URIs (exact string match, no trailing slash):**
   - Production: `https://mad-eye-moody-lens.vercel.app/oauth/callback`
   - Local Dev (optional): `http://localhost:5173/oauth/callback`
3. Verify `GOOGLE_CLIENT_ID` (`VITE_GOOGLE_CLIENT_ID`) and `GOOGLE_CLIENT_SECRET` belong to this **same** Web Application OAuth client.

---

## 7. Rotating the Exposed Google Client Secret

1. Open **Google Cloud Console -> APIs & Services -> Credentials** and select the Web Application OAuth 2.0 Client ID.
2. Click **Add secret** (or Reset Secret) under **Client secrets** to generate a new `GOOGLE_CLIENT_SECRET`.
3. Update `GOOGLE_CLIENT_SECRET` in **Render Dashboard -> `mml-api` -> Environment** (never commit it to Git or put it in Vercel).
4. If creating a brand-new OAuth Client ID as well, update `GOOGLE_CLIENT_ID` on Render `mml-api` and `VITE_GOOGLE_CLIENT_ID` on Vercel (redeploy Vercel to rebuild the bundle).
5. Trigger deploy / restart of `mml-api` on Render and verify live login succeeds with the new secret.
6. Return to Google Cloud Console and **disable then delete the old exposed client secret**.

---

## 8. Deployment & Outbound Connectivity Smoke-Test Steps

1. **Run Alembic Migrations (on Render pre-deploy or manually via Render Shell):**
   ```bash
   cd functional-ui-models-backend/backend
   alembic upgrade head
   ```
   Confirm revision `0006_user_auth_security` is applied (`users` new columns + `role_provisionings` table).

2. **Pre-provision & Audit Existing Privileged Accounts (Render Shell / PostgreSQL):**
   ```sql
   SELECT u.id, u.email, u.role, u.role_status, u.is_active, u.approved_by,
          (rp.email IS NOT NULL AND rp.is_active) AS has_provisioning_record
   FROM users u
   LEFT JOIN role_provisionings rp ON lower(u.email) = rp.email
   WHERE u.role IN ('govt_officer', 'enterprise_admin', 'journalist')
   ORDER BY u.role, u.email;
   ```
   Backfill `role_provisionings` records safely for authorized operators (without deleting or downgrading active DB rows):
   ```bash
   python -m scripts.provision_user --email <admin-email> --role enterprise_admin --org "<Org>" --actor "<approver>"
   python -m scripts.provision_user --email <officer-email@dept.gov.in> --role govt_officer --org "<Agency>" --actor "<approver>"
   ```
   Rollback procedure if needed before traffic cutover: `alembic downgrade 0005_known_fakes` drops only the 5 new `users` columns (`role_status`, `requested_role`, `approved_by`, `approved_at`, `token_version`) and `role_provisionings` table cleanly.

3. **Verify Outbound DNS & HTTPS Connectivity from `mml-api` Environment (Render Shell):**
   ```bash
   python -c "import socket, httpx; print('oauth2 DNS:', socket.gethostbyname('oauth2.googleapis.com')); print('www DNS:', socket.gethostbyname('www.googleapis.com')); r = httpx.get('https://www.googleapis.com/oauth2/v3/certs', timeout=5); print('JWKS HTTP:', r.status_code)"
   ```
   Must resolve `oauth2.googleapis.com` and `www.googleapis.com` and return `JWKS HTTP: 200`.

4. **Verify Staging / Live Google OAuth Flow End-to-End in Browser:**
   - Check `GET /api/v1/auth/oauth/providers` returns `"enabled": true` for `google`.
   - Test **Public** login on `https://mad-eye-moody-lens.vercel.app` -> verifies `200`, `role="public"`.
   - Test **Journalist** login without approval -> verifies `role="public"`, `role_status="pending_approval"`.
   - Test **Government** login with unapproved `.gov` account -> verifies `HTTP 403`.
   - Test **Government** login with provisioned `.gov` account -> verifies `HTTP 200`, `role="govt_officer"`.
   - Test **Deactivate user** via `/admin/users/status` or `provision_user.py --deactivate` -> verifies existing JWT immediately gets `HTTP 401`.

---

## 9. Test Commands & Actual Observed Results

All checks below were executed on the final edited codebase on branch `docs-tanish`:

1. **Full Backend CI Suite (WSL2 Ubuntu Linux, `/root/mml-venv`, `ffmpeg 6.1.1`, CPU `torch`/`torchvision`, `onnxruntime`):**
   ```bash
   cd functional-ui-models-backend/backend
   ruff check app tests scripts
   mypy app --ignore-missing-imports --disable-error-code=attr-defined --disable-error-code=list-item --disable-error-code=assignment
   python -m scripts.check_parity ../frontend
   pytest -q --cov=app --cov-report=term --cov-fail-under=85
   ```
   - **Result:** `ruff` passed (`All checks passed!`), `mypy` passed (`Success: no issues found in 86 source files`), `check_parity` passed (`Backend and frontend agree on models, limits, bands and schemas.`), and `pytest` passed **`696 passed, 24 skipped, 0 failed`** (`87.49%` coverage). Targeted re-run of the 7 previously failing modules (`test_aasist.py`, `test_api.py`, `test_audio_explain.py`, `test_batch_url.py`, `test_cache.py`, `test_evidence_api.py`, `test_explain.py`): **`121 passed, 2 skipped, 0 failed`**.
   - **Skips (`24`):** Optional forensics extras (`c2pa-python`, `invisible-watermark`, `audioseal`, `pdqhash`) and un-downloaded optional weights (`AASIST.pth`, `syncnet_v2.model`, `ssl-aasist.pt`). Note: API/route integration tests use `MML_DETECTOR_BACKEND=stub` and mock Google HTTP transport (`[MOCK]`), whereas `test_explain.py` and `test_ssl_audio.py` run real PyTorch forward/backward tensor inference on synthetic architectures.

2. **Telegram Bot Suite (WSL2 Ubuntu Linux with `ffmpeg 6.1.1`):**
   ```bash
   cd telegram-bot && pytest -q
   ```
   - **Result:** **`40 passed, 0 failed`** (`test_image_audio_and_status_through_the_real_api` plus `39` unit tests including real WAV upload).

3. **Live PostgreSQL 16 + Redis 7 + Dual Celery Workers + Uvicorn Stack Verification (WSL2 Ubuntu):**
   - Verified pre-`0006` PostgreSQL legacy-row migration (`PG_MIGRATION_COMPAT_OK 5`), `alembic downgrade 0005_known_fakes` + `upgrade head` (`PG_DOWNGRADE_UPGRADE_OK`), live Celery workers `worker-fast` and `worker-video` (`WORKERS_READY_OK ['image', 'face', 'audio', 'video']`, `/ready == 200`), Postgres/Redis auth + rotation + revocation lifecycle (`PG_REDIS_AUTH_LIFECYCLE_OK`), real PNG image + Redis cache (`CELERY_FAST_IMAGE_CACHE_PG_OK`), real WAV audio with `ffmpeg` (`CELERY_FAST_AUDIO_PG_OK`), real 1s MP4 async job via `worker-video` (`CELERY_VIDEO_JOB_PG_OK`), corrupted MP4 rejection (`415`/`422`), and outbound Google DNS/JWKS HTTPS reachability (`oauth2.googleapis.com`, `www.googleapis.com` -> `HTTP 200`).

4. **Frontend Unit Tests, React UI Tests & Production Build (Windows):**
   ```bash
   cd functional-ui-models-backend/frontend
   npm test
   npm run test:ui
   npm run build
   ```
   - **Result:** `npm test` -> **`153 passed, 0 failed`** (includes `tests/oauthState.test.mjs` and `tests/sessionRefresh.test.mjs`); `npm run test:ui` -> **`2 passed` files (`10 passed` tests: `6` in `oauth.ui.test.tsx`, `4` in `bitmind.ui.test.tsx`)**; `npm run build` (`tsc --noEmit && vite build`) exited `0`.

5. **Browser Extension Backend & Engine Tests (Windows):**
   ```bash
   cd Browser_Extension/backend && npm test
   cd Browser_Extension && node --test tests/provider-engine.test.cjs
   ```
   - **Result:** Extension backend **`186 passed, 5 skipped, 0 failed`** (`MML_E2E_URL` live API tests skipped cleanly); provider engine **`13 passed, 0 failed`**.

**Pending live deployment verification:** Interactive browser Google OAuth against deployed Render + Vercel endpoints (`https://mad-eye-moody-lens.vercel.app`) and live inference with production HuggingFace/PyTorch weights (HF production caches are not stored locally in this workspace).

---

## 10. Known Limitations & Remaining Risks

- **Access Token in `localStorage` (`useAuth.ts`):** `mml_access_token` remains stored in `localStorage` to maintain compatibility across both the Vercel `/api/*` rewrite deployment and cross-origin `VITE_API_URL` setups and existing Bearer API clients. To limit impact, access token lifetime was tightened from `60` minutes to `15` minutes, logout revokes the JTI server-side, strict CSP (`script-src 'self'`) is enforced in `vercel.json`, and no `dangerouslySetInnerHTML`/`innerHTML` sinks exist in `frontend/src/`. If the application settles permanently on same-origin proxying, migrating tokens to `HttpOnly; Secure; SameSite=Lax` cookies with CSRF tokens is recommended as a follow-up.
- **Unprovisioned Pre-Existing DB Users on First Deployment:** After running `0006_user_auth_security`, any previously created `govt_officer` or `enterprise_admin` rows in production `users` receive `role_status='active'` by migration default; audit those existing DB rows and ensure `role_provisionings` rows exist for authorized institutional operators.
