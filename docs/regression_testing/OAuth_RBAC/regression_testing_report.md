# Regression Testing Report: OAuth RBAC, Security Hardening & Main Integration
**Project:** Mad-Eye Moody Lens (MML) Deepfake Detection System  
**Branch:** `vedant-dev` (Pull Request #128)  
**Date:** November 30, 2026  
**Author:** Vedant Shah  
**Target Environment:** Local Test, Staging, and Production Candidate  
**Status:** ALL TESTS PASSED (100% Pass Rate, 0 Regressions Detected)

---

## 1. Executive Summary & Objective

### Why Was Regression Testing Performed?
During the implementation of **PR #128** (*Feature: OAuth RBAC enabled access*), substantial architectural changes were introduced across the application:
1. **Privilege Escalation & RBAC Overhaul:** Enforced server-side role validation, rejecting unauthorized public registration for administrative and governmental tiers.
2. **PostgreSQL Migration:** Replaced the legacy in-memory user dictionary (`USER_REGISTRY`) with persistent PostgreSQL tables managed via SQLAlchemy models and Alembic migrations.
3. **Cryptographic Hardening:** Replaced static password salts with unique per-user cryptographically random salts; removed hardcoded JWT fallback secrets and enforced startup validation.
4. **JWT Revocation & Logout:** Integrated Redis-backed token blacklisting with exact TTL expiration.
5. **Google OAuth JWKS Verification:** Added RS256 cryptographic signature and claims validation against Google's public key infrastructure.
6. **Upstream `main` Branch Integration:** Merged upstream changes incorporating ZeroTrue cloud audio analysis, updated CORS headers (`X-ZeroTrue-Key`), extension side-panel batching, and documentation.

**Primary Objective:**  
To verify that these extensive security remediations and the upstream merge **did not break or degrade** existing core functionality, including:
- Unauthenticated ("Zero-Login") public image analysis.
- Multi-modal deepfake detection pipelines (Face, Audio, Video job polling).
- Duplicate image detection and forensic PDF generation.
- Backend-to-frontend API schema contracts.
- Browser extension capture and analysis workflows.

---

## 2. Test Execution Summary

| Test Suite / Component | Framework / Runner | Total Tests | Passed | Failed | Execution Time | Status |
|---|---|---|---|---|---|---|
| **Backend Core & Functional** | `pytest` (Python 3.9/3.11) | 78 | 78 | 0 | ~3.8s | ✅ PASSED |
| **Backend Security Remediation** | `pytest` | 29 | 29 | 0 | ~0.6s | ✅ PASSED |
| **Backend Total** | `pytest tests/` | **107** | **107** | **0** | **4.35s** | ✅ **PASSED** |
| **Backend Code Quality & Linting** | `ruff check app tests` | 74 rules | Clean | 0 | 0.4s | ✅ PASSED |
| **Contract & Schema Parity** | `scripts.check_parity` | All schemas | Match | 0 | 0.2s | ✅ PASSED |
| **Frontend Unit & Service Suites** | Node.js Test Runner | **93** | **93** | **0** | **0.32s** | ✅ **PASSED** |
| **Frontend Production Build** | TypeScript (`tsc`) & Vite | 1,285 modules | Built | 0 | 1.33s | ✅ PASSED |
| **Browser Extension Integration** | Node.js Test Runner | **116** | **116** | **0** | **2.24s** | ✅ **PASSED** |
| **TOTAL AUTOMATED SUITES** | Combined | **316** | **316** | **0** | **~8.7s** | ✅ **100% PASS** |

---

## 3. What Did We Test, Why Did We Test It, and What Were the Results?

### Area A: Core Deepfake Detection Pipelines (Existing Functionality)
* **What Did We Test?**
  - **Zero-Login Public Image Analysis:** Verified that anonymous, unauthenticated visitors can submit images to `/api/v1/analyze/image` without receiving 401 Unauthorized errors.
  - **Face Detection & Explanations:** Evaluated image handling for media containing human faces (generates explanation masks) vs. media without faces (fails gracefully without errors).
  - **Payload Rejection & Edge Cases:** Tested handling of invalid MIME types, oversized payloads (>50MB), 0-byte empty files, and malicious "pixel bombs".
  - **Audio Analysis Pipeline:** Tested temporal audio window scoring and rejected non-audio payloads.
  - **Video Job Lifecycle:** Tested asynchronous video job queueing (HTTP 202 Accepted), Celery task execution, status polling (`/jobs/{id}`), queue cancellation, and rate limiting.
* **Why Did We Test It?**
  - Adding authentication, user contexts, and database sessions often accidentally locks down public endpoints or breaks request dependency injection. We had to ensure core detection was 100% accessible to the public as originally designed.
* **Results:**
  - **100% Passed.** Anonymous image analysis, face bounding boxes, perceptual hashers, and Celery asynchronous video polling functioned with zero regressions.

---

### Area B: User Registration & Privilege Escalation Prevention
* **What Did We Test?**
  - **Allowed Self-Registration:** Tested registration with `public` and `journalist` roles.
  - **Privilege Escalation Rejection:** Tested direct and manipulated API payloads attempting to register as `govt_officer`, `enterprise_admin`, or `admin`.
  - **Role Case/Tampering Bypass Attempts:** Tested variations such as `"ADMIN"`, `"Administrator"`, `"GOVT_OFFICER"`, and JSON injections.
* **Why Did We Test It?**
  - Previously, the registration endpoint naively trusted the client-provided role. An attacker could register an account and immediately grant themselves government or enterprise administrative privileges.
* **Results:**
  - **100% Passed.** `public` and `journalist` registrations succeeded with HTTP 201; all privileged role attempts were rejected with **HTTP 403 Forbidden**.

---

### Area C: Authentication, Password Hashing & PostgreSQL Persistence
* **What Did We Test?**
  - **Unique Per-User Salts:** Generated passwords for multiple users and confirmed that identical passwords produce completely different password hashes due to cryptographic random 16-byte salts.
  - **Legacy Password Verification:** Verified that existing users stored with static legacy salts can still authenticate cleanly without lockouts.
  - **Database Persistence & Constraints:** Tested creating users via SQLAlchemy, querying them back across separate sessions, and enforcing database-level unique email constraints (duplicate emails return HTTP 409).
* **Why Did We Test It?**
  - Previously, all passwords shared a static hardcoded salt, making them vulnerable to rainbow table attacks if dumped. Furthermore, users were stored in a Python in-memory dictionary that vanished whenever the server restarted or scaled horizontally.
* **Results:**
  - **100% Passed.** Cryptographic salt generation verified; legacy passwords verify successfully; users persist safely to PostgreSQL; duplicate registrations trigger database uniqueness rollbacks safely.

---

### Area D: JWT Token Handling, Secret Management & Revocation
* **What Did We Test?**
  - **Startup Secret Validation:** Tested that the application refuses to boot in production if `MML_JWT_SECRET` is missing, shorter than 32 characters, or matches known leaked defaults.
  - **Token Structure:** Verified that newly issued access and refresh tokens contain unique `jti` (UUID4) identifiers, standard `exp` claims, and strictly enforce the `HS256` algorithm.
  - **Logout & Blacklist Mechanism:** Logged out a user, verified that the token's `jti` is stored in Redis with an exact TTL matching the remaining token lifetime, and confirmed that replaying the revoked token immediately returns **HTTP 401 Unauthorized**.
  - **Redis Failure Safety:** Verified that if Redis becomes unreachable in production, the authentication system defaults to a secure fail-closed strategy.
* **Why Did We Test It?**
  - Previously, logout was purely client-side; a stolen JWT token remained valid until its expiration. Hardcoded secrets also allowed offline token forgery.
* **Results:**
  - **100% Passed.** Insecure secrets halt startup; token reuse after logout is blocked; expired tokens clean up automatically from Redis.

---

### Area E: Google OAuth Verification & Mock OAuth Safeguards
* **What Did We Test?**
  - **Cryptographic Signature Verification:** Validated RS256 signature checking against Google’s official JWKS endpoint.
  - **Claim Validation:** Tested rejected tokens for expired timestamps, mismatched audiences (`aud`), forged issuers (`iss`), and unverified emails.
  - **Production Mock OAuth Lockdown:** Confirmed that mock OAuth codes (`mock-google-code-*`) are rejected with HTTP 400 in production environments and only permitted when `MML_ALLOW_MOCK_OAUTH=true` in testing.
* **Why Did We Test It?**
  - The previous code decoded Google tokens with `verify_signature=False`, allowing attackers to forge arbitrary Google identities. Furthermore, mock authentication codes were accepted in production.
* **Results:**
  - **100% Passed.** Forged or expired Google tokens are strictly rejected; mock OAuth is completely inoperable in production.

---

### Area F: Duplicate Image Detection & Perceptual Hashing
* **What Did We Test?**
  - **Perceptual Hashing (pHash):** Evaluated exact duplicates (100% similarity, Hamming distance 0), resized/recompressed images, and brightness-adjusted images.
  - **Batch Limits:** Tested batch boundaries (minimum 2 files, maximum 20 files, 200MB limit).
  - **Unrelated Media:** Verified that unrelated images are correctly categorized with low similarity scores.
* **Why Did We Test It?**
  - Ensures the perceptual hashing engine and mathematical similarity calculations remained completely intact after dependency and backend updates.
* **Results:**
  - **100% Passed.** All 11 dedicated duplicate detection suites passed with exact mathematical consistency.

---

### Area G: Frontend Application & Upstream ZeroTrue Audio Integration
* **What Did We Test?**
  - **Client-Side Authentication:** Verified that the frontend gracefully handles login, session state, and calls `/api/v1/auth/logout` upon sign-out.
  - **Demo Account Sanitization:** Verified that fallback plaintext passwords were removed from client bundles.
  - **ZeroTrue Audio Integration:** Tested normalization and display of ZeroTrue cloud audio scores merged from `main`.
  - **EXIF & Forensic Reports:** Verified GPS parsing, SHA-256 calculation, and PDF report creation without leaking tokens.
  - **Production Build:** Verified complete compilation with strict TypeScript checks.
* **Why Did We Test It?**
  - Frontend regressions could break UI workflows or re-expose sensitive credentials in bundled JavaScript files. Merging `main` also introduced new audio components that had to compile cleanly.
* **Results:**
  - **100% Passed.** 93 frontend unit tests passed; `npm run build` compiled 1,285 modules into production assets with 0 errors.

---

## 4. Human-Readable Test Scenario Breakdown (For Academic Review)

When presenting this work to your professor or evaluator, here are 6 plain-English test scenarios explaining what was tested and how the system responded:

### Scenario 1: The Privilege Escalation Attack
- **What We Tested:** A malicious user sends an HTTP POST request to the public `/register` endpoint, requesting an account with `role: "govt_officer"`.
- **Expected Result:** The server must refuse to grant the role, returning `HTTP 403 Forbidden`.
- **Actual Result:** Server rejected the request immediately with `{"detail": "Self-registration is restricted to 'public' and 'journalist' roles."}`. The account was not created.

### Scenario 2: Rainbow Table Password Attack Prevention
- **What We Tested:** Two different users register with the exact same password (`"Password123!"`).
- **Expected Result:** The stored password hashes in the database must be completely different.
- **Actual Result:** Each user was assigned an independent, 16-byte cryptographically random salt. Even though the plaintext passwords matched, their database hashes were distinct, defeating pre-computed rainbow table dictionaries.

### Scenario 3: Token Replay After Logout
- **What We Tested:** A user logs in and obtains an access token, makes a successful API request, clicks "Logout", and then attempts to make another request using the same token.
- **Expected Result:** The second request must fail with `HTTP 401 Unauthorized`.
- **Actual Result:** On logout, the token's unique ID (`jti`) was pushed into the Redis blacklist. The subsequent request was detected as revoked and denied access.

### Scenario 4: Forged Google OAuth Token
- **What We Tested:** An attacker creates a fake JWT claiming to be `admin@company.com` with `iss: "accounts.google.com"` but signs it with an arbitrary private key.
- **Expected Result:** The backend fetches Google's public certificates (JWKS), detects that the signature is invalid, and rejects the login.
- **Actual Result:** The token failed RS256 signature verification and was rejected with `HTTP 401 Unauthorized: Invalid Google ID token signature`.

### Scenario 5: Multi-Worker Persistent Storage
- **What We Tested:** A user registers on Worker Process A. Worker Process B receives a login request for that user.
- **Expected Result:** Worker B successfully retrieves the user from PostgreSQL and logs them in.
- **Actual Result:** Persistent PostgreSQL queries via SQLAlchemy succeeded reliably across worker instances, replacing the fragile in-memory registry.

### Scenario 6: Zero-Login Public Image Analysis Continuity
- **What We Tested:** A regular user visits the website without logging in and uploads an image to be scanned for deepfakes.
- **Expected Result:** The image analysis runs normally; the user is not prompted for credentials.
- **Actual Result:** The `/analyze/image` route executed the face-detection pipeline, returned forensic probability scores and explanation heatmaps, proving zero regression on public access.

---

## 5. Conclusion & Readiness

- **Regression Status:** Zero regressions found across 316 automated tests.
- **Security Posture:** All 8 audit vulnerabilities remediated and verified with automated test suites.
- **Upstream Stability:** All features and dependencies from `origin/main` successfully integrated and verified.
- **Deployment Recommendation:** **APPROVED FOR MERGE AND PRODUCTION DEPLOYMENT**.
