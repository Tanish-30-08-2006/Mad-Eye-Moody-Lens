# Findings

These four issues reproduced during the audit. The suite recorded them as expected failures.

| ID | Severity | Finding | Suggested fix |
| --- | --- | --- | --- |
| WB-01 | Medium | A staged upload remains on disk if publishing the task to the broker fails. | Clean up uploads after a definite publish failure and handle ambiguous delivery safely. [Dispatch code](../../functional-ui-models-backend/backend/app/services/dispatch.py#L50) |
| WB-02 | Medium | A JSON list in a gateway error response raises an exception before the Telegram client can show a friendly message. | Check that the decoded response is an object before reading its error field. [Telegram client](../../telegram-bot/mml_bot/client.py#L32) |
| WB-03 | Low | A ZeroTrue audio score of exactly 0.35 is labeled `uncertain` on the web while the backend default classifies it as `likely_real`. | Use the same lower threshold rule in both places. [Web adapter](../../functional-ui-models-backend/frontend/src/services/zerotrueAudio.ts#L22) |
| WB-04 | Low | The web client drops a provider's plain-text error message after it tries to parse the response as JSON. | Read the response once and use a short, sanitized text fallback. [Web provider client](../../functional-ui-models-backend/frontend/src/services/externalProvider.ts#L368) |

The dependency scan also flagged Vite, its esbuild dependency, Pillow, and Transformers. Update the affected versions and rerun the build, media tests, and dependency scans.
