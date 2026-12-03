# Mad-Eye Moody Lens
## Concise Software Requirements Specification

**Version:** 1.1 (concise revision)  |  **Branch:** `main`  |  **Reviewed:** 2 December 2026
**Commit:** `0a06a1f5a1e490b4a4e6c357c615fa0aaf95b008`

## 1. Purpose and scope
Mad-Eye Moody Lens analyses AI-generated or manipulated images, audio and video. The system includes a React web app, FastAPI backend/workers, Chrome extension, Telegram bot and browser-based forensic utilities.
This document defines concise functional requirements, non-functional requirements, user stories and use cases. **Implemented** describes code found in `main`; **Partial**, **UI prototype** and **Target / Gap** identify incomplete functionality.

## 2. User roles
The code defines four roles. No separate `admin` or `analyst` stakeholder role exists.

- **Guest / Public** — `public` · `community` · Basic analysis and forensic utilities.
- **Investigative Journalist** — `journalist` · `journalist_pro` · Explainability, provenance and reporting.
- **Social Media Platform** — `enterprise_admin` · `enterprise_suite` · Moderation and batch review.
- **Government Official** — `govt_officer` · `sovereign_govtech` · Threat review, cases and evidence.

### 2.1 Permission matrix
- **All roles:** basic analysis, verdicts and duplicate comparison.
- **Journalist, Enterprise and Government:** heatmaps, PDF dossier and provenance.
- **Enterprise and Government:** telemetry extraction.
- **Enterprise only:** platform warnings, government escalation and batch scans.
- **Government only:** threat feed, case management, takedown and court-evidence export.

**Security finding:** permission claims exist, but the main analysis/result routes do not consistently enforce permissions or resource ownership. Institutional workflows must not be considered production-ready until server-side checks exist.

## 3. System capabilities and fixed rules
- **Image:** up to 10 MB; whole-image AI-generation check plus face-manipulation check when faces are detected.
- **Audio:** up to 25 MB; 16 kHz mono; 4-second scoring windows.
- **Video:** up to 100 MB; up to 24 sampled frames; optional non-silent soundtrack check; asynchronous job.
- **Verdicts:** `likely_real` ≤ 0.35; `uncertain` between 0.35 and 0.65; `likely_fake` ≥ 0.65.
- **Retention:** analysis results/explanations default to seven days; source uploads are deleted after processing.
- **Utilities:** duplicate comparison (2–20 images), local SHA-256, manifest verification, EXIF/GPS, file signatures and hex viewing.
- **Extension:** opt-in webpage scanning, provider configuration, video review, tab audio capture and C2PA provenance checks.
- **Telegram:** image/audio/video intake; `real`, `stub` and `backend` modes must be distinguished.
- **Interpretation:** model scores are estimates, not proof. Missing or unavailable checks must not be shown as authentic.

## 4. Functional requirements
Each item contains one requirement statement and a short verification condition. Status reflects the reviewed `main` branch.

### Identity and access
- **FR-AUTH-001 — Anonymous public access** *( P1 · Implemented )*  
  The system shall provide anonymous public access to basic analysis and duplicate comparison. **Pass when:** Anonymous users can analyse supported media and compare images without signing in.
- **FR-AUTH-002 — Account registration** *( P1 · Partial )*  
  The system shall support public registration and apply an approved eligibility process to journalist accounts. **Pass when:** Public registration succeeds; privileged roles cannot self-register; duplicate emails are rejected.
- **FR-AUTH-003 — Government identity clearance** *( P0 · Partial )*  
  The system shall grant `govt_officer` only after identity and government affiliation are verified. **Pass when:** Unverified applicants are denied; approvals and revocations are recorded.
- **FR-AUTH-004 — Enterprise account provisioning** *( P0 · Partial )*  
  The system shall grant `enterprise_admin` only to provisioned organization members. **Pass when:** Unprovisioned accounts are denied; provisioning and revocation are auditable.
- **FR-AUTH-005 — Email/password login** *( P1 · Implemented )*  
  The system shall authenticate email/password users and reject inactive accounts. **Pass when:** Valid credentials issue tokens; invalid credentials return 401; inactive accounts return 403.
- **FR-AUTH-006 — Google OAuth sign-in** *( P1 · Partial )*  
  The system shall verify Google OAuth identity and bind each callback to its login attempt. **Pass when:** Invalid tokens, expired tokens and mismatched state are rejected.
- **FR-AUTH-007 — OAuth provider catalogue** *( P2 · Partial )*  
  The system shall list only OAuth providers enabled for the current environment. **Pass when:** Production lists only fully integrated providers; mock providers are disabled.
- **FR-AUTH-008 — Access and refresh token lifecycle** *( P0 · Partial )*  
  The system shall refresh, expire and revoke user sessions securely. **Pass when:** Valid refresh works; revoked or expired refresh tokens fail; logout revokes the session.
- **FR-AUTH-009 — Role and permission claims** *( P1 · Implemented (claims only) )*  
  The backend shall derive role, tier and permissions from the stored user role. **Pass when:** Each role receives only its defined permission set.
- **FR-AUTH-010 — Server-side authorization on protected operations** *( P0 · Target / Gap )*  
  The backend shall enforce permissions and resource ownership on every protected operation. **Pass when:** Unauthorized calls return 401/403; cross-user and cross-organization access is denied.
- **FR-AUTH-011 — User and organization lifecycle** *( P1 · Target / Gap )*  
  The system shall support invitation, approval, suspension and revocation of institutional users. **Pass when:** Each action records actor, organization, role and timestamp.

### Media analysis
- **FR-AN-001 — Image analysis** *( P1 · Implemented )*  
  The system shall analyse supported images up to 10 MB for AI generation and face manipulation. **Pass when:** Invalid files are rejected; whole-image and face-check results are reported separately.
- **FR-AN-002 — Audio analysis** *( P1 · Implemented )*  
  The system shall analyse supported audio up to 25 MB in 4-second windows at 16 kHz mono. **Pass when:** The result includes verdict, duration, model and window scores.
- **FR-AN-003 — Video analysis** *( P1 · Implemented with limitation )*  
  The system shall analyse supported videos up to 100 MB using up to 24 sampled frames and an available soundtrack. **Pass when:** The job exposes progress, cancellation, coverage and distinct failure/no-face states.
- **FR-AN-004 — Verdict calculation and explanation** *( P1 · Implemented )*  
  The system shall return detector scores, an aggregate score, verdict band and model versions. **Pass when:** Scores at or below 0.35 are likely real; scores at or above 0.65 are likely fake; others are uncertain.
- **FR-AN-005 — Grad-CAM explanation** *( P1 · Implemented (not role-gated) )*  
  The system shall provide Grad-CAM heatmaps for eligible face detections. **Pass when:** Each heatmap identifies its matching image/frame and face.
- **FR-AN-006 — Result retrieval and expiration** *( P1 · Implemented )*  
  The system shall retain structured results and explanations for seven days by default. **Pass when:** Expired results and explanations return not-found; uploaded media is deleted after processing.
- **FR-AN-007 — Browser-local result history** *( P2 · Implemented )*  
  The web client shall store up to 20 recent result records locally and allow users to clear them. **Pass when:** History stores no media bytes and can be cleared.
- **FR-AN-008 — Model and service readiness** *( P1 · Implemented )*  
  The API shall expose health, readiness and loaded-model status. **Pass when:** The UI distinguishes API, worker and model unavailability.
- **FR-AN-009 — Alternative ZeroTrue audio analysis** *( P2 · External / Optional )*  
  The web client shall support optional ZeroTrue audio analysis when configured. **Pass when:** The selected provider is shown; key, timeout and provider errors are surfaced.
- **FR-AN-010 — User-selectable detector/model profiles** *( P1 · Target / Gap )*  
  The system shall support multiple named model/provider profiles for each media type. **Pass when:** Profiles retain independent settings, credentials, version and readiness; selection is per analysis.

### Forensic utilities
- **FR-UTIL-001 — Duplicate image comparison** *( P1 · Implemented )*  
  The system shall compare 2–20 images for exact and perceptual duplicates. **Pass when:** The 10 MB per-file and 200 MB batch limits are enforced; exact and similar matches are separated.
- **FR-UTIL-002 — SHA-256 generation** *( P1 · Implemented )*  
  The browser shall generate SHA-256 hashes locally and export results as CSV or JSON. **Pass when:** Hash generation does not upload file bytes.
- **FR-UTIL-003 — SHA-256 comparison** *( P2 · Implemented )*  
  The browser shall compare pasted SHA-256 values or hashes generated from two files. **Pass when:** Invalid hashes are rejected; equality is reported accurately.
- **FR-UTIL-004 — SHA-256 manifest verification** *( P1 · Implemented )*  
  The browser shall verify selected files against a SHA-256 JSON manifest. **Pass when:** Each entry is labelled matched, modified, missing, unexpected or invalid.
- **FR-UTIL-005 — EXIF and image metadata inspection** *( P2 · Implemented )*  
  The browser shall extract supported image metadata, including EXIF and GPS, locally. **Pass when:** Metadata, warnings and GPS validity are displayed without uploading the image.
- **FR-UTIL-006 — File signature analysis** *( P2 · Implemented )*  
  The browser shall compare file signatures with filename extensions and MIME types. **Pass when:** The result identifies matches and mismatches without claiming malware detection.
- **FR-UTIL-007 — Hexadecimal viewer and search** *( P2 · Implemented )*  
  The browser shall display and search file bytes in hexadecimal and ASCII form. **Pass when:** Reads and searches obey configured size limits; files remain unchanged.

### Chrome extension
- **FR-EXT-001 — Extension installation and permission lifecycle** *( P1 · Implemented )*  
  The extension shall use Chrome Manifest V3 and request optional host access only when needed. **Pass when:** Website access is opt-in and can be revoked through Chrome settings.
- **FR-EXT-002 — In-page image detection** *( P1 · Implemented with coverage limits )*  
  The extension shall scan supported webpage images manually or through opt-in automatic scanning. **Pass when:** The size threshold is configurable; unsupported elements are not reported as scanned.
- **FR-EXT-003 — Manual image analysis and batch review** *( P1 · Implemented )*  
  The extension shall support image URL/file review and bounded batch analysis. **Pass when:** Results show progress; batch processing supports cancellation and CSV export.
- **FR-EXT-004 — Provider configuration and testing** *( P1 · Partial )*  
  The extension shall configure, select and test BitMind, ZeroTrue, MML and custom providers. **Pass when:** Provider readiness and errors are shown; credentials stay in trusted extension storage.
- **FR-EXT-005 — Video review and evidence report** *( P1 · Implemented with provider-dependent scope )*  
  The extension shall analyse supported video files and direct media URLs. **Pass when:** The report identifies evidence scope; only verified timestamps enable preview seeking.
- **FR-EXT-006 — Tab audio capture and audio file analysis** *( P1 · Implemented / External )*  
  The extension shall capture tab audio for up to 30 seconds and accept audio uploads. **Pass when:** Capture requires user action, preserves playback and identifies the selected engine.
- **FR-EXT-007 — Extension history and cache** *( P2 · Implemented )*  
  The extension shall keep separate media histories and provider-version-specific caches. **Pass when:** Changing provider/configuration invalidates the relevant cache; users can clear history.
- **FR-EXT-008 — C2PA provenance verification** *( P1 · Implemented with documented limitations )*  
  The extension shall verify C2PA credentials in supported JPEG, PNG and WebP images. **Pass when:** All six verification states remain distinct; unknown status fails closed; limitations are shown.
- **FR-EXT-009 — Provider confidence normalisation** *( P1 · Implemented )*  
  The extension shall normalise supported provider scores and labels without inventing a verdict. **Pass when:** Unknown or missing verdicts remain inconclusive; low-confidence results remain uncertain.

### Telegram bot
- **FR-TG-001 — Bot commands and user guidance** *( P2 · Implemented )*  
  The Telegram bot shall provide `/start`, `/help`, `/status` and `/privacy`. **Pass when:** Help and privacy responses reflect the configured scoring mode and limits.
- **FR-TG-002 — Telegram media analysis** *( P1 · Implemented with mode distinction )*  
  The Telegram bot shall accept image, audio and video messages for analysis. **Pass when:** File and user rate limits apply; progress and failures are reported.
- **FR-TG-003 — Explicit scoring mode identity** *( P0 · Partial )*  
  The Telegram bot shall identify whether each result came from local, stub or shared-backend mode. **Pass when:** Every result identifies its mode and model; stub output is never presented as a real detection.
- **FR-TG-004 — Telegram report download** *( P2 · Implemented in backend mode )*  
  The Telegram bot shall provide JSON downloads for retained shared-backend results. **Pass when:** Only the originating direct-chat user can download; reports exclude media and credentials.

### Stakeholder workflows
- **FR-JOU-001 — Journalist advanced forensic review** *( P1 · Partial )*  
  The system shall provide entitled journalists access to heatmaps, model scores and provenance results. **Pass when:** Journalist permissions are checked by the API; public users cannot retrieve restricted data.
- **FR-JOU-002 — Journalist evidence dossier export** *( P1 · Target / Gap )*  
  The system shall generate an analysis PDF dossier with scores, model versions, provenance, hashes and limitations. **Pass when:** Only authorised roles can export; each export is audited and contains no unsupported certification claim.
- **FR-ENT-001 — Platform moderation telemetry** *( P1 · Target / Gap )*  
  The system shall retrieve permitted platform/account telemetry through an approved connector. **Pass when:** Connector scope and organization access are checked; each retrieval is audited.
- **FR-ENT-002 — Moderation queue and batch scans** *( P1 · UI prototype / Target )*  
  The system shall provide a persistent moderation queue and batch-analysis API. **Pass when:** Each item has an independent status and result; `enterprise:batch_scan` is enforced.
- **FR-ENT-003 — Warning and government escalation actions** *( P1 · UI prototype )*  
  The system shall issue moderation warnings and government escalations through approved integrations. **Pass when:** Dispatch is recorded only after external confirmation; actor, target, reason and response are logged.
- **FR-GOV-001 — Government threat review** *( P1 · Target / Gap )*  
  The system shall show government users threat alerts from approved sources. **Pass when:** Each alert identifies source, time, severity and analysis; model alerts are distinct from confirmed intelligence.
- **FR-GOV-002 — Government case management** *( P1 · UI prototype / Target )*  
  The system shall provide persistent government cases linked to analyses and evidence. **Pass when:** Cases support create, assign, update, close and search; every change is audited.
- **FR-GOV-003 — Statutory classification and takedown workflow** *( P0 · UI prototype / Target )*  
  The system shall support legally reviewed statutory classification and takedown workflows. **Pass when:** Draft, approved and dispatched states are separate; approvals and dispatch confirmations are recorded.
- **FR-GOV-004 — Court-evidence export and chain of custody** *( P0 · Target / Gap )*  
  The system shall export tamper-evident evidence packages with a verifiable chain of custody. **Pass when:** Packages include hashes, acquisition details, processing history, actors and custody events.

### Operations
- **FR-OPS-001 — Operational health and readiness** *( P1 · Implemented )*  
  The system shall expose API, database, storage, Redis and worker readiness. **Pass when:** Readiness reports unavailable dependencies without exposing secrets.
- **FR-OPS-002 — Queue and job operations** *( P1 · Implemented )*  
  The system shall enforce queue limits and support job progress, safe retries and cancellation. **Pass when:** Queue overload is controlled; user errors are not retried; cancellation reaches a terminal state.
- **FR-OPS-003 — Retention and cleanup** *( P1 · Implemented )*  
  The system shall delete uploads after processing and expire results/jobs on schedule. **Pass when:** Cleanup removes expired records, explanations and stale uploads.
- **FR-OPS-004 — Metrics and request traceability** *( P2 · Implemented )*  
  The backend shall provide request IDs, health metrics and processing metrics. **Pass when:** Requests can be correlated without logging raw media, API keys or raw client IPs.

## 5. Non-functional requirements
Each requirement is testable. “Current status” is based on source and the repository regression report; performance targets still require benchmark confirmation.

- **NFR-SEC-001 — Authentication:** All privileged endpoints shall require a valid, unexpired and unrevoked session. *(Status: Partial.)*
- **NFR-SEC-002 — Authorization:** Every protected operation shall enforce permissions and user/organization ownership server-side. *(Status: Gap · P0.)*
- **NFR-SEC-003 — OAuth:** OAuth callbacks shall validate state, token signature, issuer, audience and expiry. *(Status: Partial.)*
- **NFR-SEC-004 — Credentials:** Passwords shall be salted and hashed; secrets shall not appear in logs or results. *(Status: Implemented with storage caveat.)*
- **NFR-SEC-005 — Upload security:** Uploads shall be signature-validated and constrained by size, duration, resolution and parser timeouts. *(Status: Implemented.)*
- **NFR-SEC-006 — Network security:** Remote provider calls shall use HTTPS and reject unsafe URLs, headers and redirects. *(Status: Implemented with DNS limitation.)*
- **NFR-SEC-007 — Browser isolation:** CORS shall allow only approved origins; webpage scripts shall not access extension secrets. *(Status: Implemented · verify deployment.)*
- **NFR-PRV-001 — Data minimisation:** Raw media shall be deleted after processing; logs and result records shall omit unnecessary personal data. *(Status: Implemented.)*
- **NFR-PRV-002 — Retention:** Analysis retention shall default to seven days; job TTL and local-history controls shall be explicit. *(Status: Implemented · verify deployment.)*
- **NFR-PRV-003 — Local privacy:** Browser-only forensic utilities shall not upload selected file bytes. *(Status: Implemented.)*
- **NFR-PRV-004 — Exports:** Exports shall omit credentials and raw media and include only validated, necessary fields. *(Status: Partial.)*
- **NFR-PERF-001 — Image/audio performance:** Image and audio tasks shall complete within configured worker timeouts at supported file limits. *(Status: Benchmark required.)*
- **NFR-PERF-002 — Video performance:** Video jobs shall run asynchronously and finish within configured processing limits. *(Status: Implemented · benchmark required.)*
- **NFR-PERF-003 — Resource control:** The service shall enforce queue, upload, CPU and memory limits. *(Status: Implemented / configurable.)*
- **NFR-PERF-004 — Browser performance:** Large-file utilities shall use bounded reads and chunked processing. *(Status: Implemented.)*
- **NFR-REL-001 — Fault handling:** Input errors shall not retry; transient infrastructure failures shall use bounded retries. *(Status: Implemented.)*
- **NFR-REL-002 — Job consistency:** Video jobs shall expose durable status, progress, terminal state and cancellation. *(Status: Implemented.)*
- **NFR-REL-003 — Storage cleanup:** Uploads shall be deleted on completion or final failure; an hourly sweep shall remove orphans. *(Status: Implemented.)*
- **NFR-REL-004 — Provider resilience:** Provider failures shall be explicit and shall never default to an authentic verdict. *(Status: Implemented.)*
- **NFR-OBS-001 — Observability:** Requests and jobs shall be traceable by request, analysis and job identifiers. *(Status: Implemented.)*
- **NFR-OBS-002 — Logging privacy:** Logs shall exclude media, credentials, bot-token URLs and unnecessary personal identifiers. *(Status: Implemented · verify deployment.)*
- **NFR-UX-001 — Result clarity:** Results shall show verdict band, model/provider, evidence coverage and limitations. *(Status: Partial · align clients.)*
- **NFR-UX-002 — Accessibility:** Core workflows shall support keyboard navigation, semantic controls and announced errors/progress. *(Status: QA required.)*
- **NFR-COMP-001 — Browser support:** The extension shall support Chrome Manifest V3 and its required Side Panel/Offscreen APIs. *(Status: Implemented.)*
- **NFR-COMP-002 — Contract parity:** Frontend types, backend schemas, limits and verdict bands shall remain aligned. *(Status: CI parity check.)*
- **NFR-MAINT-001 — Modularity:** Detectors and providers shall be replaceable without rewriting analysis UI. *(Status: Partial · profiles gap.)*
- **NFR-MAINT-002 — Reproducibility:** Results shall record model IDs and available revisions, checksums and configuration versions. *(Status: Partial.)*
- **NFR-TEST-001 — Automated testing:** CI shall run backend, frontend, extension and Telegram tests plus static checks. *(Status: Partial · Telegram not run in report.)*
- **NFR-TEST-002 — Type checking:** Backend type checking shall pass or use documented, approved exceptions. *(Status: Gap · mypy errors reported.)*
- **NFR-LIC-001 — Licensing:** Release shall comply with each model, dataset, SDK and dependency license. *(Status: Review required.)*
- **NFR-EVID-001 — Evidence integrity:** Institutional exports shall be tamper-evident and auditable or labelled as analytical reports only. *(Status: Gap · P0 for legal evidence.)*

## 6. User stories

### Guest / Public

- **US-PUB-01 - Quick image verification** — As a public visitor, I want to upload an image and receive a likely-authentic, uncertain or likely-manipulated estimate without creating an account. **Acceptance:** upload supports the configured formats/10 MB cap; result gives score band, individual checks and disclaimer.
- **US-PUB-02 - Audio review** — As a public visitor, I want to upload an audio file and inspect its synthetic-speech score across time windows. **Acceptance:** duration and segment intervals are shown; too-short/invalid audio is rejected.
- **US-PUB-03 - Video review** — As a public visitor, I want to submit a video and see its processing progress and final evidence coverage. **Acceptance:** job progress is visible; cancel is available.
- **US-PUB-04 - Duplicate comparison** — As a public visitor, I want to compare a batch of images for exact and near-duplicates. **Acceptance:** 2-20 files; per-file and batch limits enforced.
- **US-PUB-05 - Local integrity check** — As a public visitor, I want to generate and compare SHA-256 hashes locally. **Acceptance:** file hashes and pasted hashes can be compared; outputs are copyable/exportable.
- **US-PUB-06 - Metadata inspection** — As a public visitor, I want to inspect EXIF/GPS and editing metadata locally. **Acceptance:** tags, warnings and GPS validity are shown; raw metadata can be copied/exported.
- **US-PUB-07 - File structure review** — As a public visitor, I want to inspect file signatures and bytes. **Acceptance:** signature analyzer identifies type/mismatch; opening in Hex Viewer highlights evidence bytes.

### Investigative Journalist

- **US-JOU-01 - Face explanation** — As an investigative journalist, I want to inspect Grad-CAM overlays for detected faces. **Acceptance:** requires `analyze:heatmap`; heatmap is linked to exact analysis/face/frame.
- **US-JOU-02 - Provenance review** — As an investigative journalist, I want to verify C2PA credentials and read any AI-origin declarations. **Acceptance:** all six provenance states are visible; SDK validation determines status.
- **US-JOU-03 - Evidence dossier** — As an investigative journalist, I want to export a structured PDF dossier for an analysis. **Acceptance:** authorization is checked; dossier includes score/checks/model versions/provenance/metadata/coverage/disclaimer/hash.
- **US-JOU-04 - Revisit an analysis** — As an investigative journalist, I want to retrieve a previous analysis while it remains retained. **Acceptance:** result is available within retention; original media is not implied to be stored.

### Social Media Platform / Enterprise

- **US-ENT-01 - View moderation telemetry** — As a platform moderator, I want to view authorized account/post telemetry for a flagged item. **Acceptance:** connector and organization authorization are verified; telemetry provenance and scope are shown.
- **US-ENT-02 - Manage moderation queue** — As a platform moderator, I want to review a durable queue of flagged content. **Acceptance:** queue items persist; owner/status/priority/reason are editable under permission.
- **US-ENT-03 - Batch scan content** — As a platform moderator, I want to submit a batch of content for analysis. **Acceptance:** batch endpoint accepts a bounded set; each item has an independent result.
- **US-ENT-04 - Issue a moderation warning** — As a platform moderator, I want to issue a warning through the connected platform workflow. **Acceptance:** the external platform confirms dispatch; the notice details and response are persisted.
- **US-ENT-05 - Escalate to government** — As a platform moderator, I want to escalate a qualifying case to an approved government contact. **Acceptance:** `action:escalate_govt` is enforced; recipient is verified.

### Government Official

- **US-GOV-01 - View threats** — As a Government Official, I want to view verified-source threat alerts and associated MML analysis. **Acceptance:** only approved threat feeds are queried; model output is separated from confirmed intelligence.
- **US-GOV-02 - Create and manage a case** — As a Government Official, I want to create a case and attach one or more analysis records. **Acceptance:** case record persists; unique case ID is generated.
- **US-GOV-03 - Prepare a statutory action** — As a Government Official, I want to select a reviewed statutory basis and prepare a formal action. **Acceptance:** statutory basis is drawn from a maintained catalogue; approval and legal review are recorded.
- **US-GOV-04 - Issue and track a takedown** — As a Government Official, I want to send an authorized takedown/restriction notice and track its response. **Acceptance:** `gov:issue_takedown` is enforced; dispatch is confirmed.
- **US-GOV-05 - Export court evidence** — As a Government Official, I want to export an integrity-checked evidence package. **Acceptance:** package includes source digest, custody events, analysis IDs, model/provider versions, provenance results and caveats; any subsequent modification is detectable.

### Extension users

- **US-EXT-01 - Scan webpage images** — As an extension user, I want to scan supported webpage images automatically or manually. **Acceptance:** automatic scanning is opt-in; size threshold is configurable.
- **US-EXT-02 - Configure more than one provider** — As an extension user, I want to save multiple named provider profiles and select one per scan. **Acceptance:** profiles have independent credentials/configuration; each scan uses an immutable profile version.
- **US-EXT-03 - Inspect video evidence** — As an extension user, I want to inspect a provider's video/frame results and seek to supported timestamps. **Acceptance:** timestamp source is explicit; only matching fresh preview evidence enables seek.
- **US-EXT-04 - Analyse tab audio** — As an extension user, I want to capture a short audio sample from the active tab. **Acceptance:** capture starts by explicit action; playback remains audible.

### Telegram users and operators

- **US-TG-01 - Submit media in Telegram** — As a Telegram user, I want to send a photo, voice/audio clip or video to the bot. **Acceptance:** size/rate limits are shown; progress is visible.
- **US-TG-02 - Download a scan report** — As a Telegram user, I want to download a JSON report for a completed backend-mode scan. **Acceptance:** only the originating direct-chat user can download; report expires with server result.
- **US-OPS-01 - Monitor service readiness** — As an operator, I want to see API/database/storage/Redis/worker/model readiness. **Acceptance:** readiness endpoint distinguishes dependencies; alert is actionable.
- **US-OPS-02 - Maintain models/providers** — As an operator, I want to configure, test, version and disable detector/provider profiles. **Acceptance:** registry records profile status/version; failed health check prevents selection.

## 7. Use cases
Use cases describe the target user flow. A target flow is not proof that every integration is implemented.

- **UC-01 — Guest image analysis** *(Actor: Guest/Public)*: Upload image → validate → run image and face checks → show verdict and scores. **Exceptions:** Invalid file, no face, unavailable model or timeout.
- **UC-02 — Guest audio analysis** *(Actor: Guest/Public)*: Upload audio → decode → score 4-second windows → show segments and verdict. **Exceptions:** Unsupported, corrupt or too-short audio; timeout/provider failure.
- **UC-03 — Guest video analysis** *(Actor: Guest/Public)*: Submit video → queue job → poll progress → score frames/audio → show coverage. **Exceptions:** Queue full, cancellation, no face, audio failure or timeout.
- **UC-04 — Journalist heatmap and dossier** *(Actor: Journalist)*: Open analysis → verify permission → view heatmap/provenance → export authorised dossier. **Exceptions:** No heatmap, expired result, denied access or export failure.
- **UC-05 — Duplicate image comparison** *(Actor: Guest/Public)*: Select 2–20 images → validate → calculate SHA-256/pHash → show duplicate groups. **Exceptions:** Invalid file, file/batch limit exceeded or corrupt image.
- **UC-06 — SHA-256 manifest verification** *(Actor: Guest/Public)*: Hash files → export manifest → reload manifest → verify candidate files. **Exceptions:** Invalid JSON/hash, duplicate names or unreadable file.
- **UC-07 — EXIF/GPS inspection** *(Actor: Guest/Public)*: Select image → parse locally → display metadata/GPS → export JSON. **Exceptions:** Unsupported image, absent metadata or invalid GPS.
- **UC-08 — Signature and hex inspection** *(Actor: Guest/Public)*: Inspect file signature → compare extension/MIME → open matching byte range in Hex Viewer. **Exceptions:** Unknown type, insufficient bytes or malformed header.
- **UC-09 — Webpage image scan** *(Actor: Extension user)*: Enable scanning → detect supported image → call selected provider → show overlay/history. **Exceptions:** Permission denied, provider unavailable, unsupported page element or rate limit.
- **UC-10 — Extension video evidence** *(Actor: Extension user)*: Select video/URL → analyse with provider → inspect coverage → export redacted JSON. **Exceptions:** Player page instead of direct media, missing frames or provider summary only.
- **UC-11 — Tab audio capture** *(Actor: Extension user)*: Start capture → record up to 30 seconds → analyse → display engine and result. **Exceptions:** No audio, capture denied, local service unavailable or provider error.
- **UC-12 — Platform moderation action** *(Actor: Enterprise moderator)*: Review queue item → inspect telemetry → issue warning/escalation → record confirmation. **Exceptions:** Insufficient permission, connector failure or unconfirmed dispatch.
- **UC-13 — Government case and notice** *(Actor: Government Official)*: Review alert → create case → attach analysis → approve legal notice → track dispatch. **Exceptions:** No authority, approval denied, invalid recipient or delivery failure.
- **UC-14 — Telegram analysis/report** *(Actor: Telegram user)*: Send media → apply limits → analyse in configured mode → download backend JSON report. **Exceptions:** Oversize file, rate limit, timeout, unavailable API or expired report.
- **UC-15 — Service recovery** *(Actor: System operator)*: Check readiness → inspect dependencies/log IDs → restore service → run smoke test. **Exceptions:** Database, Redis, storage, worker or model remains unavailable.

## 8. Priority gaps
### P0 — resolve before institutional or production use
1. Enforce role permissions and resource ownership on analysis, result, explanation and all institutional endpoints.
2. Validate OAuth state/nonce/PKCE and prevent client-selected role escalation.
3. Implement approved provisioning, suspension and revocation for Government and Enterprise users.
4. Implement refresh-token lifecycle and safe session handling.
5. Identify Telegram scoring mode on every result.
6. Do not claim legal chain of custody until immutable evidence and custody events are implemented.

### P1 — complete target product workflows
1. Add journalist eligibility and complete PDF analysis dossier export.
2. Add multiple named model/provider profiles per modality.
3. Implement enterprise telemetry, moderation queue, batch scan, warning and escalation integrations.
4. Implement government threat feeds, persistent cases, legally reviewed notices and evidence export.
5. Add audio-only/no-face video handling and verify result ownership.

## 9. Verification evidence and limitations
- Repository regression report records **106 backend tests passed**, **93 frontend tests passed** and **148 extension tests passed with 5 skipped**.
- The same report records Telegram tests and Docker verification as **not executed**.
- Backend mypy had **nine reported errors in four files** in that report.
- These are repository-reported results, not a fresh test run for this document.
- Source audit covered text/source files, configurations, workflows, tests and architecture documents. Binary model weights, fonts, images and vendor bundles were inventoried, not reviewed line-by-line.

## 10. Key technical references
- **Backend:** `backend/app/core/auth.py`, `api/auth_routes.py`, `api/routes.py`, `services/pipelines.py`.
- **Clients:** `frontend/src/components/StakeholderModal.tsx`, `StakeholderWorkspace.tsx`, `Browser_Extension/manifest.json`, `Browser_Extension/backend/background.js`.
- **Other evidence:** `telegram-bot/mml_bot/`, `docs/regression_testing/main_regression_testing_report.md`, `functional-ui-models-backend/TESTING_REPORT_RBAC_OAUTH.txt`.

## 11. Open decisions
- Which Government jurisdictions, agencies and identity authorities are in scope?
- Who approves Journalist and Enterprise accounts?
- Which social platforms and government systems will be integrated?
- Which legal review and approval process governs statutory notices?
- What are the target p95 performance and concurrency limits?
- Is the release intended for non-commercial research or commercial deployment? Model licences must be checked.
