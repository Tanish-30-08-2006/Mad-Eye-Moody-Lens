# Fresh checkout inventory

Measured HEAD: `1473604952a9f5e39b3b81560503111f5fb8e613`. Read CLAUDE.md before changes. These inventories were captured before test additions.

## Last ten commits

```text
1473604 2026-12-01T21:49:38+05:30 Merge pull request #216 from Tanish-30-08-2006/feat/file-signature-and-hex-viewer
3b0bc04 2026-12-01T21:33:06+05:30 Merge pull request #202 from Tanish-30-08-2006/ruturaj-extension-changes
7628e76 2026-12-01T21:24:51+05:30 fix: address forensic utilities review findings
a08b154 2026-12-01T21:17:01+05:30 docs(regression-testing): add main regression testing report (#210)
80a491f 2026-12-01T19:20:57+05:30 Resolving the issues
a859f59 2026-12-01T19:12:12+05:30 feat: add file signature analyzer and hex viewer
21ce9d6 2026-11-30T23:08:40+05:30 Merge pull request #203 from Tanish-30-08-2006/docs-tanish
4289447 2026-11-30T22:51:20+05:30 docs: resolve README merge conflict
f3a3ac0 2026-11-30T22:23:27+05:30 docs: add comprehensive project README
139bd23 2026-11-30T22:21:25+05:30 Merge pull request #181 from Tanish-30-08-2006/chore/repository-structure-cleanup
```

## All tracked folders

```text
.github
.github/workflows
Browser_Extension
Browser_Extension/assets
Browser_Extension/backend
Browser_Extension/backend/audio
Browser_Extension/backend/providers
Browser_Extension/backend/tests
Browser_Extension/backend/tests/fixtures
Browser_Extension/backend/tests/fixtures/provenance
Browser_Extension/docs
Browser_Extension/docs/provenance
Browser_Extension/frontend
Browser_Extension/frontend/audio
Browser_Extension/frontend/provenance
Browser_Extension/frontend/provenance/vendor
Browser_Extension/frontend/provenance/vendor/c2pa
Browser_Extension/tests
docs
docs/eqa-analysis
docs/gui-testing
docs/regression_testing
docs/regression_testing/OAuth_RBAC
docs/system-design
functional-ui-models-backend
functional-ui-models-backend/backend
functional-ui-models-backend/backend/app
functional-ui-models-backend/backend/app/api
functional-ui-models-backend/backend/app/core
functional-ui-models-backend/backend/app/db
functional-ui-models-backend/backend/app/detectors
functional-ui-models-backend/backend/app/preprocessing
functional-ui-models-backend/backend/app/services
functional-ui-models-backend/backend/app/worker
functional-ui-models-backend/backend/migrations
functional-ui-models-backend/backend/migrations/versions
functional-ui-models-backend/backend/scripts
functional-ui-models-backend/backend/tests
functional-ui-models-backend/frontend
functional-ui-models-backend/frontend/public
functional-ui-models-backend/frontend/src
functional-ui-models-backend/frontend/src/api
functional-ui-models-backend/frontend/src/components
functional-ui-models-backend/frontend/src/components/DuplicateDetector
functional-ui-models-backend/frontend/src/config
functional-ui-models-backend/frontend/src/features
functional-ui-models-backend/frontend/src/features/forensic-utilities
functional-ui-models-backend/frontend/src/features/forensic-utilities/exif-viewer
functional-ui-models-backend/frontend/src/features/forensic-utilities/exif-viewer/components
functional-ui-models-backend/frontend/src/features/forensic-utilities/exif-viewer/constants
functional-ui-models-backend/frontend/src/features/forensic-utilities/exif-viewer/hooks
functional-ui-models-backend/frontend/src/features/forensic-utilities/exif-viewer/services
functional-ui-models-backend/frontend/src/features/forensic-utilities/exif-viewer/types
functional-ui-models-backend/frontend/src/features/forensic-utilities/exif-viewer/utils
functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer
functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/components
functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/constants
functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/services
functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/types
functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils
functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer
functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/components
functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/hooks
functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services
functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/types
functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/utils
functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256
functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/components
functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/hooks
functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services
functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/types
functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/utils
functional-ui-models-backend/frontend/src/hooks
functional-ui-models-backend/frontend/src/services
functional-ui-models-backend/frontend/src/utils
functional-ui-models-backend/frontend/tests
reference-models
telegram-bot
telegram-bot/mml_bot
telegram-bot/tests
```

## All 44 existing test files

```text
telegram-bot/tests/test_against_host.py
telegram-bot/tests/test_units.py
functional-ui-models-backend/backend/tests/test_security_remediation.py
functional-ui-models-backend/backend/tests/test_auth.py
functional-ui-models-backend/backend/tests/test_api.py
functional-ui-models-backend/backend/tests/test_integration.py
functional-ui-models-backend/backend/tests/test_real_face_model.py
functional-ui-models-backend/backend/tests/test_units.py
functional-ui-models-backend/backend/tests/test_zerotrue_audio.py
functional-ui-models-backend/backend/tests/test_duplicate_detector.py
functional-ui-models-backend/frontend/tests/navigationSync.test.mjs
functional-ui-models-backend/frontend/tests/zerotrueAudio.test.mjs
functional-ui-models-backend/frontend/tests/exif-gps.test.mjs
functional-ui-models-backend/frontend/tests/manifest.test.mjs
functional-ui-models-backend/frontend/tests/exif-metadata.test.mjs
functional-ui-models-backend/frontend/tests/fileSignatureAnalyzer.test.mjs
functional-ui-models-backend/frontend/tests/externalProvider.test.mjs
functional-ui-models-backend/frontend/tests/hexViewer.test.mjs
functional-ui-models-backend/frontend/tests/duplicateDetector.test.mjs
functional-ui-models-backend/frontend/tests/forensicReport.test.mjs
functional-ui-models-backend/frontend/tests/comparison.test.mjs
functional-ui-models-backend/frontend/tests/sha256.test.mjs
functional-ui-models-backend/frontend/tests/exif-validation.test.mjs
Browser_Extension/backend/tests/video-banner-dedup.test.mjs
Browser_Extension/backend/tests/provenance-panel.test.mjs
Browser_Extension/backend/tests/provenance-declarations.test.mjs
Browser_Extension/backend/tests/video-sidepanel-state.test.mjs
Browser_Extension/backend/tests/background.test.mjs
Browser_Extension/backend/tests/bounded-download.test.mjs
Browser_Extension/backend/tests/provenance-bytes.test.mjs
Browser_Extension/backend/tests/video-report.test.mjs
Browser_Extension/backend/tests/zerotrue-normalizer.test.mjs
Browser_Extension/backend/tests/provider-readiness.test.mjs
Browser_Extension/backend/tests/provenance-verifier.test.mjs
Browser_Extension/backend/tests/audio-security-and-verdicts.test.mjs
Browser_Extension/backend/tests/image-batch.test.mjs
Browser_Extension/backend/tests/provenance-metadata.test.mjs
Browser_Extension/backend/tests/audio-manager.test.mjs
Browser_Extension/backend/tests/video-evidence-provider.test.mjs
Browser_Extension/backend/tests/e2e-server.test.mjs
Browser_Extension/backend/tests/zerotrue-api.test.mjs
Browser_Extension/tests/provider-engine.test.cjs
Browser_Extension/backend/tests/video-report-panel.test.mjs
Browser_Extension/backend/tests/url-privacy-and-cache.test.mjs
```

`tests/conftest.py` and JavaScript fixtures/mocks support these suites; they are not separate test suites. The provenance package.json contains only type/module metadata and has no additional test command.
