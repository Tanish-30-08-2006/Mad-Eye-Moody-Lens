# Exact survivor changes

Every baseline survivor/not-covered mutant and any new final survivor is listed. Categories are human triage judgments; tool statuses are raw measurements. Equivalence is limited to the stated input/runtime contract. No score denominator was adjusted for triage.

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁNoFaceFoundǁ__init____mutmut_2

**Equivalent**. Baseline: Survived; final: Killed. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("No face was detected, so the face-manipulation check could not run.", 422)
+    super().__init__("No face was detected, so the face-manipulation check could not run.", None)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁNoFaceFoundǁ__init____mutmut_4

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("No face was detected, so the face-manipulation check could not run.", 422)
+    super().__init__("No face was detected, so the face-manipulation check could not run.", )
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁNoFaceFoundǁ__init____mutmut_8

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("No face was detected, so the face-manipulation check could not run.", 422)
+    super().__init__("No face was detected, so the face-manipulation check could not run.", 423)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁFileTooLargeǁ__init____mutmut_6

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,3 +1,3 @@
 def __init__(self, max_mb: int) -> None:
     super().__init__(f"File is larger than {max_mb} MB.", 413)
-    self.max_mb = max_mb
+    self.max_mb = None
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁUnsupportedFormatǁ__init____mutmut_6

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,3 +1,3 @@
 def __init__(self, kind: str) -> None:
     super().__init__(f"Unsupported {kind} format.", 415)
-    self.kind = kind
+    self.kind = None
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁRateLimitedǁ__init____mutmut_9

**Equivalent**. Baseline: Survived; final: Killed. HTTP header names are case-insensitive. This is equivalence at the HTTP contract, not literal Python dict spelling.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -2,5 +2,5 @@
     super().__init__(
         f"Too many requests. Try again in {retry_after_s} seconds.",
         429,
-        {"Retry-After": str(retry_after_s)},
+        {"retry-after": str(retry_after_s)},
     )
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁRateLimitedǁ__init____mutmut_10

**Equivalent**. Baseline: Survived; final: Killed. HTTP header names are case-insensitive. This is equivalence at the HTTP contract, not literal Python dict spelling.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -2,5 +2,5 @@
     super().__init__(
         f"Too many requests. Try again in {retry_after_s} seconds.",
         429,
-        {"Retry-After": str(retry_after_s)},
+        {"RETRY-AFTER": str(retry_after_s)},
     )
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁNotReadyǁ__init____mutmut_5

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The detectors are still loading. Try again shortly.", 503)
+    super().__init__("XXThe detectors are still loading. Try again shortly.XX", 503)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁNotReadyǁ__init____mutmut_6

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The detectors are still loading. Try again shortly.", 503)
+    super().__init__("the detectors are still loading. try again shortly.", 503)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁQueueFullǁ__init____mutmut_1

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The server is busy. Try again in a minute.", 503, {"Retry-After": "60"})
+    super().__init__(None, 503, {"Retry-After": "60"})
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁQueueFullǁ__init____mutmut_7

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The server is busy. Try again in a minute.", 503, {"Retry-After": "60"})
+    super().__init__("XXThe server is busy. Try again in a minute.XX", 503, {"Retry-After": "60"})
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁQueueFullǁ__init____mutmut_8

**Equivalent**. Baseline: Survived; final: Survived. HTTP header names are case-insensitive. This is equivalence at the HTTP contract, not literal Python dict spelling.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The server is busy. Try again in a minute.", 503, {"Retry-After": "60"})
+    super().__init__("the server is busy. try again in a minute.", 503, {"Retry-After": "60"})
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁQueueFullǁ__init____mutmut_9

**Equivalent**. Baseline: Survived; final: Survived. HTTP header names are case-insensitive. This is equivalence at the HTTP contract, not literal Python dict spelling.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The server is busy. Try again in a minute.", 503, {"Retry-After": "60"})
+    super().__init__("THE SERVER IS BUSY. TRY AGAIN IN A MINUTE.", 503, {"Retry-After": "60"})
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁQueueFullǁ__init____mutmut_12

**Equivalent**. Baseline: Survived; final: Survived. HTTP header names are case-insensitive. This is equivalence at the HTTP contract, not literal Python dict spelling.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The server is busy. Try again in a minute.", 503, {"Retry-After": "60"})
+    super().__init__("The server is busy. Try again in a minute.", 503, {"retry-after": "60"})
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁQueueFullǁ__init____mutmut_13

**Equivalent**. Baseline: Survived; final: Survived. HTTP header names are case-insensitive. This is equivalence at the HTTP contract, not literal Python dict spelling.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The server is busy. Try again in a minute.", 503, {"Retry-After": "60"})
+    super().__init__("The server is busy. Try again in a minute.", 503, {"RETRY-AFTER": "60"})
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁAnalysisTimeoutǁ__init____mutmut_1

**Real gap**. Baseline: NoCoverage; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The analysis took too long. Try a smaller file.", 504)
+    super().__init__(None, 504)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁAnalysisTimeoutǁ__init____mutmut_2

**Real gap**. Baseline: NoCoverage; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The analysis took too long. Try a smaller file.", 504)
+    super().__init__("The analysis took too long. Try a smaller file.", None)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁAnalysisTimeoutǁ__init____mutmut_3

**Real gap**. Baseline: NoCoverage; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The analysis took too long. Try a smaller file.", 504)
+    super().__init__(504)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁAnalysisTimeoutǁ__init____mutmut_4

**Real gap**. Baseline: NoCoverage; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The analysis took too long. Try a smaller file.", 504)
+    super().__init__("The analysis took too long. Try a smaller file.", )
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁAnalysisTimeoutǁ__init____mutmut_5

**Low value**. Baseline: NoCoverage; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The analysis took too long. Try a smaller file.", 504)
+    super().__init__("XXThe analysis took too long. Try a smaller file.XX", 504)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁAnalysisTimeoutǁ__init____mutmut_6

**Low value**. Baseline: NoCoverage; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The analysis took too long. Try a smaller file.", 504)
+    super().__init__("the analysis took too long. try a smaller file.", 504)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁAnalysisTimeoutǁ__init____mutmut_7

**Low value**. Baseline: NoCoverage; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The analysis took too long. Try a smaller file.", 504)
+    super().__init__("THE ANALYSIS TOOK TOO LONG. TRY A SMALLER FILE.", 504)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁAnalysisTimeoutǁ__init____mutmut_8

**Real gap**. Baseline: NoCoverage; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("The analysis took too long. Try a smaller file.", 504)
+    super().__init__("The analysis took too long. Try a smaller file.", 505)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁCancelledǁ__init____mutmut_1

**Real gap**. Baseline: NoCoverage; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("Cancelled.", 409)
+    super().__init__(None, 409)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁCancelledǁ__init____mutmut_2

**Real gap**. Baseline: NoCoverage; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("Cancelled.", 409)
+    super().__init__("Cancelled.", None)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁCancelledǁ__init____mutmut_3

**Real gap**. Baseline: NoCoverage; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("Cancelled.", 409)
+    super().__init__(409)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁCancelledǁ__init____mutmut_4

**Real gap**. Baseline: NoCoverage; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("Cancelled.", 409)
+    super().__init__("Cancelled.", )
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁCancelledǁ__init____mutmut_5

**Low value**. Baseline: NoCoverage; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("Cancelled.", 409)
+    super().__init__("XXCancelled.XX", 409)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁCancelledǁ__init____mutmut_6

**Low value**. Baseline: NoCoverage; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("Cancelled.", 409)
+    super().__init__("cancelled.", 409)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁCancelledǁ__init____mutmut_7

**Low value**. Baseline: NoCoverage; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("Cancelled.", 409)
+    super().__init__("CANCELLED.", 409)
```

## functional-ui-models-backend/backend/app/core/errors.py — app.core.errors.xǁCancelledǁ__init____mutmut_8

**Real gap**. Baseline: NoCoverage; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/errors.py
+++ app/core/errors.py
@@ -1,2 +1,2 @@
 def __init__(self) -> None:
-    super().__init__("Cancelled.", 409)
+    super().__init__("Cancelled.", 410)
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x__limits__mutmut_4

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -1,6 +1,6 @@
 def _limits() -> dict[str, Limit]:
     return {
-        "fast": Limit(settings.rl_fast_per_min, settings.rl_fast_per_min_key, 60),
+        "fast": Limit(settings.rl_fast_per_min, None, 60),
         "video": Limit(settings.rl_video_per_10min, settings.rl_video_per_10min_key, 600),
         "poll": Limit(settings.rl_poll_per_min, settings.rl_poll_per_min_key, 60),
     }
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x__limits__mutmut_9

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -1,6 +1,6 @@
 def _limits() -> dict[str, Limit]:
     return {
-        "fast": Limit(settings.rl_fast_per_min, settings.rl_fast_per_min_key, 60),
+        "fast": Limit(settings.rl_fast_per_min, settings.rl_fast_per_min_key, 61),
         "video": Limit(settings.rl_video_per_10min, settings.rl_video_per_10min_key, 600),
         "poll": Limit(settings.rl_poll_per_min, settings.rl_poll_per_min_key, 60),
     }
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x__limits__mutmut_13

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -1,6 +1,6 @@
 def _limits() -> dict[str, Limit]:
     return {
         "fast": Limit(settings.rl_fast_per_min, settings.rl_fast_per_min_key, 60),
-        "video": Limit(settings.rl_video_per_10min, settings.rl_video_per_10min_key, 600),
+        "video": Limit(settings.rl_video_per_10min, None, 600),
         "poll": Limit(settings.rl_poll_per_min, settings.rl_poll_per_min_key, 60),
     }
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x__limits__mutmut_18

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -1,6 +1,6 @@
 def _limits() -> dict[str, Limit]:
     return {
         "fast": Limit(settings.rl_fast_per_min, settings.rl_fast_per_min_key, 60),
-        "video": Limit(settings.rl_video_per_10min, settings.rl_video_per_10min_key, 600),
+        "video": Limit(settings.rl_video_per_10min, settings.rl_video_per_10min_key, 601),
         "poll": Limit(settings.rl_poll_per_min, settings.rl_poll_per_min_key, 60),
     }
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x__limits__mutmut_22

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -2,5 +2,5 @@
     return {
         "fast": Limit(settings.rl_fast_per_min, settings.rl_fast_per_min_key, 60),
         "video": Limit(settings.rl_video_per_10min, settings.rl_video_per_10min_key, 600),
-        "poll": Limit(settings.rl_poll_per_min, settings.rl_poll_per_min_key, 60),
+        "poll": Limit(settings.rl_poll_per_min, None, 60),
     }
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x__limits__mutmut_27

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -2,5 +2,5 @@
     return {
         "fast": Limit(settings.rl_fast_per_min, settings.rl_fast_per_min_key, 60),
         "video": Limit(settings.rl_video_per_10min, settings.rl_video_per_10min_key, 600),
-        "poll": Limit(settings.rl_poll_per_min, settings.rl_poll_per_min_key, 60),
+        "poll": Limit(settings.rl_poll_per_min, settings.rl_poll_per_min_key, 61),
     }
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x__digest__mutmut_2

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -1,2 +1,2 @@
 def _digest(value: str) -> str:
-    return hmac.new(settings.client_hash_secret.encode(), value.encode(), hashlib.sha256).hexdigest()[:24]
+    return hmac.new(settings.client_hash_secret.encode(), None, hashlib.sha256).hexdigest()[:24]
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x__digest__mutmut_7

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -1,2 +1,2 @@
 def _digest(value: str) -> str:
-    return hmac.new(settings.client_hash_secret.encode(), value.encode(), hashlib.sha256).hexdigest()[:24]
+    return hmac.new(settings.client_hash_secret.encode(), value.encode(), hashlib.sha256).hexdigest()[:25]
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_1

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -1,6 +1,6 @@
 def client_identity(request: Request) -> tuple[str, bool]:
     """Return (hashed client id, has_valid_api_key)."""
-    key = request.headers.get("x-api-key")
+    key = None
     if key and key in settings.api_keys:
         return "k:" + _digest(key), True
 
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_3

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -1,6 +1,6 @@
 def client_identity(request: Request) -> tuple[str, bool]:
     """Return (hashed client id, has_valid_api_key)."""
-    key = request.headers.get("x-api-key")
+    key = request.headers.get("XXx-api-keyXX")
     if key and key in settings.api_keys:
         return "k:" + _digest(key), True
 
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_4

**Equivalent**. Baseline: Killed; final: Survived. HTTP header names are case-insensitive. This is equivalence at the HTTP contract, not literal Python dict spelling.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -1,6 +1,6 @@
 def client_identity(request: Request) -> tuple[str, bool]:
     """Return (hashed client id, has_valid_api_key)."""
-    key = request.headers.get("x-api-key")
+    key = request.headers.get("X-API-KEY")
     if key and key in settings.api_keys:
         return "k:" + _digest(key), True
 
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_5

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -1,7 +1,7 @@
 def client_identity(request: Request) -> tuple[str, bool]:
     """Return (hashed client id, has_valid_api_key)."""
     key = request.headers.get("x-api-key")
-    if key and key in settings.api_keys:
+    if key or key in settings.api_keys:
         return "k:" + _digest(key), True
 
     # Cloudflare / Render proxy client IP
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_6

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -1,7 +1,7 @@
 def client_identity(request: Request) -> tuple[str, bool]:
     """Return (hashed client id, has_valid_api_key)."""
     key = request.headers.get("x-api-key")
-    if key and key in settings.api_keys:
+    if key and key not in settings.api_keys:
         return "k:" + _digest(key), True
 
     # Cloudflare / Render proxy client IP
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_7

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -2,7 +2,7 @@
     """Return (hashed client id, has_valid_api_key)."""
     key = request.headers.get("x-api-key")
     if key and key in settings.api_keys:
-        return "k:" + _digest(key), True
+        return "k:" - _digest(key), True
 
     # Cloudflare / Render proxy client IP
     cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_8

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -2,7 +2,7 @@
     """Return (hashed client id, has_valid_api_key)."""
     key = request.headers.get("x-api-key")
     if key and key in settings.api_keys:
-        return "k:" + _digest(key), True
+        return "XXk:XX" + _digest(key), True
 
     # Cloudflare / Render proxy client IP
     cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_9

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -2,7 +2,7 @@
     """Return (hashed client id, has_valid_api_key)."""
     key = request.headers.get("x-api-key")
     if key and key in settings.api_keys:
-        return "k:" + _digest(key), True
+        return "K:" + _digest(key), True
 
     # Cloudflare / Render proxy client IP
     cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_10

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -2,7 +2,7 @@
     """Return (hashed client id, has_valid_api_key)."""
     key = request.headers.get("x-api-key")
     if key and key in settings.api_keys:
-        return "k:" + _digest(key), True
+        return "k:" + _digest(None), True
 
     # Cloudflare / Render proxy client IP
     cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_11

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -2,7 +2,7 @@
     """Return (hashed client id, has_valid_api_key)."""
     key = request.headers.get("x-api-key")
     if key and key in settings.api_keys:
-        return "k:" + _digest(key), True
+        return "k:" + _digest(key), False
 
     # Cloudflare / Render proxy client IP
     cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_12

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -5,7 +5,7 @@
         return "k:" + _digest(key), True
 
     # Cloudflare / Render proxy client IP
-    cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
+    cf_ip = None
     if cf_ip:
         return "ip:" + _digest(cf_ip.strip()), False
 
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_13

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -5,7 +5,7 @@
         return "k:" + _digest(key), True
 
     # Cloudflare / Render proxy client IP
-    cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
+    cf_ip = request.headers.get("cf-connecting-ip") and request.headers.get("true-client-ip")
     if cf_ip:
         return "ip:" + _digest(cf_ip.strip()), False
 
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_15

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -5,7 +5,7 @@
         return "k:" + _digest(key), True
 
     # Cloudflare / Render proxy client IP
-    cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
+    cf_ip = request.headers.get("XXcf-connecting-ipXX") or request.headers.get("true-client-ip")
     if cf_ip:
         return "ip:" + _digest(cf_ip.strip()), False
 
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_16

**Equivalent**. Baseline: Survived; final: Survived. HTTP header names are case-insensitive. This is equivalence at the HTTP contract, not literal Python dict spelling.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -5,7 +5,7 @@
         return "k:" + _digest(key), True
 
     # Cloudflare / Render proxy client IP
-    cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
+    cf_ip = request.headers.get("CF-CONNECTING-IP") or request.headers.get("true-client-ip")
     if cf_ip:
         return "ip:" + _digest(cf_ip.strip()), False
 
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_18

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -5,7 +5,7 @@
         return "k:" + _digest(key), True
 
     # Cloudflare / Render proxy client IP
-    cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
+    cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("XXtrue-client-ipXX")
     if cf_ip:
         return "ip:" + _digest(cf_ip.strip()), False
 
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_19

**Equivalent**. Baseline: Survived; final: Survived. HTTP header names are case-insensitive. This is equivalence at the HTTP contract, not literal Python dict spelling.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -5,7 +5,7 @@
         return "k:" + _digest(key), True
 
     # Cloudflare / Render proxy client IP
-    cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
+    cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("TRUE-CLIENT-IP")
     if cf_ip:
         return "ip:" + _digest(cf_ip.strip()), False
 
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_20

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -7,7 +7,7 @@
     # Cloudflare / Render proxy client IP
     cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
     if cf_ip:
-        return "ip:" + _digest(cf_ip.strip()), False
+        return "ip:" - _digest(cf_ip.strip()), False
 
     forwarded = request.headers.get("x-forwarded-for", "")
     ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_21

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -7,7 +7,7 @@
     # Cloudflare / Render proxy client IP
     cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
     if cf_ip:
-        return "ip:" + _digest(cf_ip.strip()), False
+        return "XXip:XX" + _digest(cf_ip.strip()), False
 
     forwarded = request.headers.get("x-forwarded-for", "")
     ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_22

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -7,7 +7,7 @@
     # Cloudflare / Render proxy client IP
     cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
     if cf_ip:
-        return "ip:" + _digest(cf_ip.strip()), False
+        return "IP:" + _digest(cf_ip.strip()), False
 
     forwarded = request.headers.get("x-forwarded-for", "")
     ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_23

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -7,7 +7,7 @@
     # Cloudflare / Render proxy client IP
     cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
     if cf_ip:
-        return "ip:" + _digest(cf_ip.strip()), False
+        return "ip:" + _digest(None), False
 
     forwarded = request.headers.get("x-forwarded-for", "")
     ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_24

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -7,7 +7,7 @@
     # Cloudflare / Render proxy client IP
     cf_ip = request.headers.get("cf-connecting-ip") or request.headers.get("true-client-ip")
     if cf_ip:
-        return "ip:" + _digest(cf_ip.strip()), False
+        return "ip:" + _digest(cf_ip.strip()), True
 
     forwarded = request.headers.get("x-forwarded-for", "")
     ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_30

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -9,6 +9,6 @@
     if cf_ip:
         return "ip:" + _digest(cf_ip.strip()), False
 
-    forwarded = request.headers.get("x-forwarded-for", "")
+    forwarded = request.headers.get("XXx-forwarded-forXX", "")
     ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
     return "ip:" + _digest(ip), False
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_31

**Equivalent**. Baseline: Survived; final: Survived. HTTP header names are case-insensitive. This is equivalence at the HTTP contract, not literal Python dict spelling.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -9,6 +9,6 @@
     if cf_ip:
         return "ip:" + _digest(cf_ip.strip()), False
 
-    forwarded = request.headers.get("x-forwarded-for", "")
+    forwarded = request.headers.get("X-FORWARDED-FOR", "")
     ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
     return "ip:" + _digest(ip), False
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_32

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -9,6 +9,6 @@
     if cf_ip:
         return "ip:" + _digest(cf_ip.strip()), False
 
-    forwarded = request.headers.get("x-forwarded-for", "")
+    forwarded = request.headers.get("x-forwarded-for", "XXXX")
     ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
     return "ip:" + _digest(ip), False
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_34

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -10,5 +10,5 @@
         return "ip:" + _digest(cf_ip.strip()), False
 
     forwarded = request.headers.get("x-forwarded-for", "")
-    ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
+    ip = forwarded.split(",")[0].strip() and (request.client.host if request.client else "unknown")
     return "ip:" + _digest(ip), False
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_36

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -10,5 +10,5 @@
         return "ip:" + _digest(cf_ip.strip()), False
 
     forwarded = request.headers.get("x-forwarded-for", "")
-    ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
+    ip = forwarded.split("XX,XX")[0].strip() or (request.client.host if request.client else "unknown")
     return "ip:" + _digest(ip), False
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_38

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -10,5 +10,5 @@
         return "ip:" + _digest(cf_ip.strip()), False
 
     forwarded = request.headers.get("x-forwarded-for", "")
-    ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
+    ip = forwarded.split(",")[0].strip() or (request.client.host if (request.client) and False else "unknown")
     return "ip:" + _digest(ip), False
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_39

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -10,5 +10,5 @@
         return "ip:" + _digest(cf_ip.strip()), False
 
     forwarded = request.headers.get("x-forwarded-for", "")
-    ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
+    ip = forwarded.split(",")[0].strip() or (request.client.host if (request.client) or True else "unknown")
     return "ip:" + _digest(ip), False
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_40

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -10,5 +10,5 @@
         return "ip:" + _digest(cf_ip.strip()), False
 
     forwarded = request.headers.get("x-forwarded-for", "")
-    ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
+    ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "XXunknownXX")
     return "ip:" + _digest(ip), False
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_41

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -10,5 +10,5 @@
         return "ip:" + _digest(cf_ip.strip()), False
 
     forwarded = request.headers.get("x-forwarded-for", "")
-    ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
+    ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "UNKNOWN")
     return "ip:" + _digest(ip), False
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_43

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -11,4 +11,4 @@
 
     forwarded = request.headers.get("x-forwarded-for", "")
     ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
-    return "ip:" + _digest(ip), False
+    return "XXip:XX" + _digest(ip), False
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_client_identity__mutmut_44

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -11,4 +11,4 @@
 
     forwarded = request.headers.get("x-forwarded-for", "")
     ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
-    return "ip:" + _digest(ip), False
+    return "IP:" + _digest(ip), False
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_check_rate_limit__mutmut_6

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -4,7 +4,7 @@
         return
     limit = _limits()[bucket]
     client, keyed = client_identity(request)
-    allowed = limit.with_key if keyed else limit.anonymous
+    allowed = limit.with_key if (keyed) and False else limit.anonymous
     now = time.time()
     window = int(now // limit.window_s)
     redis_key = f"rl:{bucket}:{client}:{window}"
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_check_rate_limit__mutmut_11

**Equivalent**. Baseline: Survived; final: Survived. For the non-negative epoch times and positive integer windows used here, truncating the quotient gives the same bucket.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -6,7 +6,7 @@
     client, keyed = client_identity(request)
     allowed = limit.with_key if keyed else limit.anonymous
     now = time.time()
-    window = int(now // limit.window_s)
+    window = int(now / limit.window_s)
     redis_key = f"rl:{bucket}:{client}:{window}"
     r = get_redis()
     pipe = r.pipeline()
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_check_rate_limit__mutmut_20

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -11,7 +11,7 @@
     r = get_redis()
     pipe = r.pipeline()
     pipe.incr(redis_key)
-    pipe.expire(redis_key, limit.window_s + 5)
+    pipe.expire(redis_key, limit.window_s - 5)
     count, _ = pipe.execute()
     if int(count) > allowed:
         RATE_LIMITED.labels(bucket).inc()
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_check_rate_limit__mutmut_21

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -11,7 +11,7 @@
     r = get_redis()
     pipe = r.pipeline()
     pipe.incr(redis_key)
-    pipe.expire(redis_key, limit.window_s + 5)
+    pipe.expire(redis_key, limit.window_s + 6)
     count, _ = pipe.execute()
     if int(count) > allowed:
         RATE_LIMITED.labels(bucket).inc()
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_check_rate_limit__mutmut_25

**Low value**. Baseline: Survived; final: Survived. Only the metrics label changes; request acceptance and retry behavior are unchanged.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -14,6 +14,6 @@
     pipe.expire(redis_key, limit.window_s + 5)
     count, _ = pipe.execute()
     if int(count) > allowed:
-        RATE_LIMITED.labels(bucket).inc()
+        RATE_LIMITED.labels(None).inc()
         retry_after = max(1, math.ceil((window + 1) * limit.window_s - now))
         raise RateLimited(retry_after)
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_check_rate_limit__mutmut_31

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -15,5 +15,5 @@
     count, _ = pipe.execute()
     if int(count) > allowed:
         RATE_LIMITED.labels(bucket).inc()
-        retry_after = max(1, math.ceil((window + 1) * limit.window_s - now))
+        retry_after = max(2, math.ceil((window + 1) * limit.window_s - now))
         raise RateLimited(retry_after)
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_check_rate_limit__mutmut_33

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -15,5 +15,5 @@
     count, _ = pipe.execute()
     if int(count) > allowed:
         RATE_LIMITED.labels(bucket).inc()
-        retry_after = max(1, math.ceil((window + 1) * limit.window_s - now))
+        retry_after = max(1, math.ceil((window + 1) * limit.window_s + now))
         raise RateLimited(retry_after)
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_check_rate_limit__mutmut_34

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -15,5 +15,5 @@
     count, _ = pipe.execute()
     if int(count) > allowed:
         RATE_LIMITED.labels(bucket).inc()
-        retry_after = max(1, math.ceil((window + 1) * limit.window_s - now))
+        retry_after = max(1, math.ceil((window + 1) / limit.window_s - now))
         raise RateLimited(retry_after)
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_check_rate_limit__mutmut_35

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -15,5 +15,5 @@
     count, _ = pipe.execute()
     if int(count) > allowed:
         RATE_LIMITED.labels(bucket).inc()
-        retry_after = max(1, math.ceil((window + 1) * limit.window_s - now))
+        retry_after = max(1, math.ceil((window - 1) * limit.window_s - now))
         raise RateLimited(retry_after)
```

## functional-ui-models-backend/backend/app/core/ratelimit.py — app.core.ratelimit.x_check_rate_limit__mutmut_36

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/ratelimit.py
+++ app/core/ratelimit.py
@@ -15,5 +15,5 @@
     count, _ = pipe.execute()
     if int(count) > allowed:
         RATE_LIMITED.labels(bucket).inc()
-        retry_after = max(1, math.ceil((window + 1) * limit.window_s - now))
+        retry_after = max(1, math.ceil((window + 2) * limit.window_s - now))
         raise RateLimited(retry_after)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_save_upload__mutmut_11

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -2,7 +2,7 @@
     """Stream, size-limit, sniff and deep-validate an upload; return its temp path."""
     max_mb = settings.max_mb(kind)
     os.makedirs(settings.tmp_dir, exist_ok=True)
-    path = os.path.join(settings.tmp_dir, uuid.uuid4().hex)
+    path = os.path.join(uuid.uuid4().hex)
     limit, size = max_mb * CHUNK, 0
     try:
         with open(path, "wb") as out:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_save_upload__mutmut_22

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -6,7 +6,7 @@
     limit, size = max_mb * CHUNK, 0
     try:
         with open(path, "wb") as out:
-            while chunk := await file.read(CHUNK):
+            while chunk := await file.read(None):
                 size += len(chunk)
                 if size > limit:
                     raise FileTooLarge(max_mb)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_save_upload__mutmut_23

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -7,7 +7,7 @@
     try:
         with open(path, "wb") as out:
             while chunk := await file.read(CHUNK):
-                size += len(chunk)
+                size = len(chunk)
                 if size > limit:
                     raise FileTooLarge(max_mb)
                 out.write(chunk)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_save_upload__mutmut_25

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -8,7 +8,7 @@
         with open(path, "wb") as out:
             while chunk := await file.read(CHUNK):
                 size += len(chunk)
-                if size > limit:
+                if size >= limit:
                     raise FileTooLarge(max_mb)
                 out.write(chunk)
         if size == 0:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_save_upload__mutmut_30

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -12,7 +12,7 @@
                     raise FileTooLarge(max_mb)
                 out.write(chunk)
         if size == 0:
-            raise AnalysisError(f"The {kind} file is empty.", 422)
+            raise AnalysisError(None, 422)
 
         guess = filetype.guess(path)
         mime = guess.mime if guess else ""
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_save_upload__mutmut_31

**Equivalent**. Baseline: Survived; final: Killed. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -12,7 +12,7 @@
                     raise FileTooLarge(max_mb)
                 out.write(chunk)
         if size == 0:
-            raise AnalysisError(f"The {kind} file is empty.", 422)
+            raise AnalysisError(f"The {kind} file is empty.", None)
 
         guess = filetype.guess(path)
         mime = guess.mime if guess else ""
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_save_upload__mutmut_32

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -12,7 +12,7 @@
                     raise FileTooLarge(max_mb)
                 out.write(chunk)
         if size == 0:
-            raise AnalysisError(f"The {kind} file is empty.", 422)
+            raise AnalysisError(422)
 
         guess = filetype.guess(path)
         mime = guess.mime if guess else ""
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_save_upload__mutmut_33

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -12,7 +12,7 @@
                     raise FileTooLarge(max_mb)
                 out.write(chunk)
         if size == 0:
-            raise AnalysisError(f"The {kind} file is empty.", 422)
+            raise AnalysisError(f"The {kind} file is empty.", )
 
         guess = filetype.guess(path)
         mime = guess.mime if guess else ""
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_save_upload__mutmut_39

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -15,7 +15,7 @@
             raise AnalysisError(f"The {kind} file is empty.", 422)
 
         guess = filetype.guess(path)
-        mime = guess.mime if guess else ""
+        mime = guess.mime if (guess) or True else ""
         if mime not in ALLOWED[kind]:
             raise UnsupportedFormat(kind)
 
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_save_upload__mutmut_40

**Equivalent**. Baseline: Survived; final: Survived. The replacement is still not an allowed MIME type.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -15,7 +15,7 @@
             raise AnalysisError(f"The {kind} file is empty.", 422)
 
         guess = filetype.guess(path)
-        mime = guess.mime if guess else ""
+        mime = guess.mime if guess else "XXXX"
         if mime not in ALLOWED[kind]:
             raise UnsupportedFormat(kind)
 
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_save_upload__mutmut_49

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -20,7 +20,7 @@
             raise UnsupportedFormat(kind)
 
         deep_validate(path, kind)
-        return SavedUpload(path=path, kind=kind, mime=mime, size=size)
+        return SavedUpload(path=path, kind=kind, mime=None, size=size)
     except BaseException:
         if os.path.exists(path):
             os.remove(path)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_save_upload__mutmut_50

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -20,7 +20,7 @@
             raise UnsupportedFormat(kind)
 
         deep_validate(path, kind)
-        return SavedUpload(path=path, kind=kind, mime=mime, size=size)
+        return SavedUpload(path=path, kind=kind, mime=mime, size=None)
     except BaseException:
         if os.path.exists(path):
             os.remove(path)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_6

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -3,7 +3,7 @@
     if kind == "image":
         try:
             with Image.open(path) as im:
-                if im.width * im.height > settings.max_image_pixels:
+                if im.width * im.height >= settings.max_image_pixels:
                     raise AnalysisError("Image resolution is too large.", 422)
                 im.verify()  # structural check without decoding all pixels
         except AnalysisError:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_8

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -4,7 +4,7 @@
         try:
             with Image.open(path) as im:
                 if im.width * im.height > settings.max_image_pixels:
-                    raise AnalysisError("Image resolution is too large.", 422)
+                    raise AnalysisError("Image resolution is too large.", None)
                 im.verify()  # structural check without decoding all pixels
         except AnalysisError:
             raise
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_9

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -4,7 +4,7 @@
         try:
             with Image.open(path) as im:
                 if im.width * im.height > settings.max_image_pixels:
-                    raise AnalysisError("Image resolution is too large.", 422)
+                    raise AnalysisError(422)
                 im.verify()  # structural check without decoding all pixels
         except AnalysisError:
             raise
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_10

**Equivalent**. Baseline: Killed; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -4,7 +4,7 @@
         try:
             with Image.open(path) as im:
                 if im.width * im.height > settings.max_image_pixels:
-                    raise AnalysisError("Image resolution is too large.", 422)
+                    raise AnalysisError("Image resolution is too large.", )
                 im.verify()  # structural check without decoding all pixels
         except AnalysisError:
             raise
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_11

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -4,7 +4,7 @@
         try:
             with Image.open(path) as im:
                 if im.width * im.height > settings.max_image_pixels:
-                    raise AnalysisError("Image resolution is too large.", 422)
+                    raise AnalysisError("XXImage resolution is too large.XX", 422)
                 im.verify()  # structural check without decoding all pixels
         except AnalysisError:
             raise
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_12

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -4,7 +4,7 @@
         try:
             with Image.open(path) as im:
                 if im.width * im.height > settings.max_image_pixels:
-                    raise AnalysisError("Image resolution is too large.", 422)
+                    raise AnalysisError("image resolution is too large.", 422)
                 im.verify()  # structural check without decoding all pixels
         except AnalysisError:
             raise
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_13

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -4,7 +4,7 @@
         try:
             with Image.open(path) as im:
                 if im.width * im.height > settings.max_image_pixels:
-                    raise AnalysisError("Image resolution is too large.", 422)
+                    raise AnalysisError("IMAGE RESOLUTION IS TOO LARGE.", 422)
                 im.verify()  # structural check without decoding all pixels
         except AnalysisError:
             raise
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_15

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -9,7 +9,7 @@
         except AnalysisError:
             raise
         except Exception as exc:  # noqa: BLE001 – Pillow raises many types
-            raise AnalysisError("Could not decode the image.", 422) from exc
+            raise AnalysisError(None, 422) from exc
         return
 
     info = probe(path)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_16

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -9,7 +9,7 @@
         except AnalysisError:
             raise
         except Exception as exc:  # noqa: BLE001 – Pillow raises many types
-            raise AnalysisError("Could not decode the image.", 422) from exc
+            raise AnalysisError("Could not decode the image.", None) from exc
         return
 
     info = probe(path)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_17

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -9,7 +9,7 @@
         except AnalysisError:
             raise
         except Exception as exc:  # noqa: BLE001 – Pillow raises many types
-            raise AnalysisError("Could not decode the image.", 422) from exc
+            raise AnalysisError(422) from exc
         return
 
     info = probe(path)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_18

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -9,7 +9,7 @@
         except AnalysisError:
             raise
         except Exception as exc:  # noqa: BLE001 – Pillow raises many types
-            raise AnalysisError("Could not decode the image.", 422) from exc
+            raise AnalysisError("Could not decode the image.", ) from exc
         return
 
     info = probe(path)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_19

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -9,7 +9,7 @@
         except AnalysisError:
             raise
         except Exception as exc:  # noqa: BLE001 – Pillow raises many types
-            raise AnalysisError("Could not decode the image.", 422) from exc
+            raise AnalysisError("XXCould not decode the image.XX", 422) from exc
         return
 
     info = probe(path)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_20

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -9,7 +9,7 @@
         except AnalysisError:
             raise
         except Exception as exc:  # noqa: BLE001 – Pillow raises many types
-            raise AnalysisError("Could not decode the image.", 422) from exc
+            raise AnalysisError("could not decode the image.", 422) from exc
         return
 
     info = probe(path)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_21

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -9,7 +9,7 @@
         except AnalysisError:
             raise
         except Exception as exc:  # noqa: BLE001 – Pillow raises many types
-            raise AnalysisError("Could not decode the image.", 422) from exc
+            raise AnalysisError("COULD NOT DECODE THE IMAGE.", 422) from exc
         return
 
     info = probe(path)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_22

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -9,7 +9,7 @@
         except AnalysisError:
             raise
         except Exception as exc:  # noqa: BLE001 – Pillow raises many types
-            raise AnalysisError("Could not decode the image.", 422) from exc
+            raise AnalysisError("Could not decode the image.", 423) from exc
         return
 
     info = probe(path)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_26

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -14,7 +14,7 @@
 
     info = probe(path)
     if info is None:
-        raise AnalysisError(f"Could not decode the {kind} file.", 422)
+        raise AnalysisError(None, 422)
     if kind == "audio":
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_27

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -14,7 +14,7 @@
 
     info = probe(path)
     if info is None:
-        raise AnalysisError(f"Could not decode the {kind} file.", 422)
+        raise AnalysisError(f"Could not decode the {kind} file.", None)
     if kind == "audio":
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_28

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -14,7 +14,7 @@
 
     info = probe(path)
     if info is None:
-        raise AnalysisError(f"Could not decode the {kind} file.", 422)
+        raise AnalysisError(422)
     if kind == "audio":
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_29

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -14,7 +14,7 @@
 
     info = probe(path)
     if info is None:
-        raise AnalysisError(f"Could not decode the {kind} file.", 422)
+        raise AnalysisError(f"Could not decode the {kind} file.", )
     if kind == "audio":
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_30

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -14,7 +14,7 @@
 
     info = probe(path)
     if info is None:
-        raise AnalysisError(f"Could not decode the {kind} file.", 422)
+        raise AnalysisError(f"Could not decode the {kind} file.", 423)
     if kind == "audio":
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_32

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -15,7 +15,7 @@
     info = probe(path)
     if info is None:
         raise AnalysisError(f"Could not decode the {kind} file.", 422)
-    if kind == "audio":
+    if kind == "XXaudioXX":
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_33

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -15,7 +15,7 @@
     info = probe(path)
     if info is None:
         raise AnalysisError(f"Could not decode the {kind} file.", 422)
-    if kind == "audio":
+    if kind == "AUDIO":
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_35

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -17,7 +17,7 @@
         raise AnalysisError(f"Could not decode the {kind} file.", 422)
     if kind == "audio":
         if not info.has_audio:
-            raise AnalysisError("The file has no audio stream.", 422)
+            raise AnalysisError(None, 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_36

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -17,7 +17,7 @@
         raise AnalysisError(f"Could not decode the {kind} file.", 422)
     if kind == "audio":
         if not info.has_audio:
-            raise AnalysisError("The file has no audio stream.", 422)
+            raise AnalysisError("The file has no audio stream.", None)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_37

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -17,7 +17,7 @@
         raise AnalysisError(f"Could not decode the {kind} file.", 422)
     if kind == "audio":
         if not info.has_audio:
-            raise AnalysisError("The file has no audio stream.", 422)
+            raise AnalysisError(422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_38

**Equivalent**. Baseline: Survived; final: Killed. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -17,7 +17,7 @@
         raise AnalysisError(f"Could not decode the {kind} file.", 422)
     if kind == "audio":
         if not info.has_audio:
-            raise AnalysisError("The file has no audio stream.", 422)
+            raise AnalysisError("The file has no audio stream.", )
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_39

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -17,7 +17,7 @@
         raise AnalysisError(f"Could not decode the {kind} file.", 422)
     if kind == "audio":
         if not info.has_audio:
-            raise AnalysisError("The file has no audio stream.", 422)
+            raise AnalysisError("XXThe file has no audio stream.XX", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_40

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -17,7 +17,7 @@
         raise AnalysisError(f"Could not decode the {kind} file.", 422)
     if kind == "audio":
         if not info.has_audio:
-            raise AnalysisError("The file has no audio stream.", 422)
+            raise AnalysisError("the file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_41

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -17,7 +17,7 @@
         raise AnalysisError(f"Could not decode the {kind} file.", 422)
     if kind == "audio":
         if not info.has_audio:
-            raise AnalysisError("The file has no audio stream.", 422)
+            raise AnalysisError("THE FILE HAS NO AUDIO STREAM.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_42

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -17,7 +17,7 @@
         raise AnalysisError(f"Could not decode the {kind} file.", 422)
     if kind == "audio":
         if not info.has_audio:
-            raise AnalysisError("The file has no audio stream.", 422)
+            raise AnalysisError("The file has no audio stream.", 423)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_44

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -18,7 +18,7 @@
     if kind == "audio":
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
-        if info.duration_s is not None and info.duration_s > settings.max_audio_s:
+        if info.duration_s is None and info.duration_s > settings.max_audio_s:
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
         if not info.has_video:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_45

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -18,7 +18,7 @@
     if kind == "audio":
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
-        if info.duration_s is not None and info.duration_s > settings.max_audio_s:
+        if info.duration_s is not None and info.duration_s >= settings.max_audio_s:
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
         if not info.has_video:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_46

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -19,7 +19,7 @@
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
-            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
+            raise AnalysisError(None, 422)
     elif kind == "video":
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_47

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -19,7 +19,7 @@
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
-            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
+            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", None)
     elif kind == "video":
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_48

**Low value**. Baseline: Survived; final: Killed. Only formatting/arithmetic inside the user-facing size/duration explanation changes.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -19,7 +19,7 @@
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
-            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
+            raise AnalysisError(422)
     elif kind == "video":
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_49

**Equivalent**. Baseline: Survived; final: Killed. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -19,7 +19,7 @@
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
-            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
+            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", )
     elif kind == "video":
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_50

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -19,7 +19,7 @@
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
-            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
+            raise AnalysisError(f"Audio is longer than {int(None)} minutes.", 422)
     elif kind == "video":
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_51

**Low value**. Baseline: Survived; final: Survived. The remaining observable difference is failure-message detail; validation still rejects the input. Numeric status changes were tested separately.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -19,7 +19,7 @@
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
-            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
+            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s / 60)} minutes.", 422)
     elif kind == "video":
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_52

**Low value**. Baseline: Survived; final: Survived. The remaining observable difference is failure-message detail; validation still rejects the input. Numeric status changes were tested separately.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -19,7 +19,7 @@
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
-            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
+            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 61)} minutes.", 422)
     elif kind == "video":
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_53

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -19,7 +19,7 @@
         if not info.has_audio:
             raise AnalysisError("The file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
-            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
+            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 423)
     elif kind == "video":
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_54

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -20,7 +20,7 @@
             raise AnalysisError("The file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
-    elif kind == "video":
+    elif kind != "video":
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_55

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -20,7 +20,7 @@
             raise AnalysisError("The file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
-    elif kind == "video":
+    elif kind == "XXvideoXX":
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_56

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -20,7 +20,7 @@
             raise AnalysisError("The file has no audio stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_audio_s:
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
-    elif kind == "video":
+    elif kind == "VIDEO":
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_58

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -22,7 +22,7 @@
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
         if not info.has_video:
-            raise AnalysisError("The file has no video stream.", 422)
+            raise AnalysisError(None, 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_59

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -22,7 +22,7 @@
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
         if not info.has_video:
-            raise AnalysisError("The file has no video stream.", 422)
+            raise AnalysisError("The file has no video stream.", None)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_60

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -22,7 +22,7 @@
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
         if not info.has_video:
-            raise AnalysisError("The file has no video stream.", 422)
+            raise AnalysisError(422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_61

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -22,7 +22,7 @@
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
         if not info.has_video:
-            raise AnalysisError("The file has no video stream.", 422)
+            raise AnalysisError("The file has no video stream.", )
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_62

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -22,7 +22,7 @@
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
         if not info.has_video:
-            raise AnalysisError("The file has no video stream.", 422)
+            raise AnalysisError("XXThe file has no video stream.XX", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_63

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -22,7 +22,7 @@
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
         if not info.has_video:
-            raise AnalysisError("The file has no video stream.", 422)
+            raise AnalysisError("the file has no video stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_64

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -22,7 +22,7 @@
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
         if not info.has_video:
-            raise AnalysisError("The file has no video stream.", 422)
+            raise AnalysisError("THE FILE HAS NO VIDEO STREAM.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_65

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -22,7 +22,7 @@
             raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
     elif kind == "video":
         if not info.has_video:
-            raise AnalysisError("The file has no video stream.", 422)
+            raise AnalysisError("The file has no video stream.", 423)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_67

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -23,7 +23,7 @@
     elif kind == "video":
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
-        if info.duration_s is not None and info.duration_s > settings.max_video_s:
+        if info.duration_s is None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
             raise AnalysisError("Video resolution above 4K is not supported.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_68

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -23,7 +23,7 @@
     elif kind == "video":
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
-        if info.duration_s is not None and info.duration_s > settings.max_video_s:
+        if info.duration_s is not None and info.duration_s >= settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
             raise AnalysisError("Video resolution above 4K is not supported.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_69

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -24,6 +24,6 @@
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
-            raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
+            raise AnalysisError(None, 422)
         if info.height and info.height > settings.max_video_height:
             raise AnalysisError("Video resolution above 4K is not supported.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_70

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -24,6 +24,6 @@
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
-            raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
+            raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", None)
         if info.height and info.height > settings.max_video_height:
             raise AnalysisError("Video resolution above 4K is not supported.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_71

**Low value**. Baseline: Survived; final: Killed. Only formatting/arithmetic inside the user-facing size/duration explanation changes.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -24,6 +24,6 @@
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
-            raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
+            raise AnalysisError(422)
         if info.height and info.height > settings.max_video_height:
             raise AnalysisError("Video resolution above 4K is not supported.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_72

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -24,6 +24,6 @@
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
-            raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
+            raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", )
         if info.height and info.height > settings.max_video_height:
             raise AnalysisError("Video resolution above 4K is not supported.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_73

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -24,6 +24,6 @@
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
-            raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
+            raise AnalysisError(f"Video is longer than {int(None)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
             raise AnalysisError("Video resolution above 4K is not supported.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_74

**Low value**. Baseline: Survived; final: Survived. The remaining observable difference is failure-message detail; validation still rejects the input. Numeric status changes were tested separately.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -24,6 +24,6 @@
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
-            raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
+            raise AnalysisError(f"Video is longer than {int(settings.max_video_s / 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
             raise AnalysisError("Video resolution above 4K is not supported.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_75

**Low value**. Baseline: Survived; final: Survived. The remaining observable difference is failure-message detail; validation still rejects the input. Numeric status changes were tested separately.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -24,6 +24,6 @@
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
-            raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
+            raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 61)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
             raise AnalysisError("Video resolution above 4K is not supported.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_76

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -24,6 +24,6 @@
         if not info.has_video:
             raise AnalysisError("The file has no video stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
-            raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
+            raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 423)
         if info.height and info.height > settings.max_video_height:
             raise AnalysisError("Video resolution above 4K is not supported.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_78

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -25,5 +25,5 @@
             raise AnalysisError("The file has no video stream.", 422)
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
-        if info.height and info.height > settings.max_video_height:
+        if info.height and info.height >= settings.max_video_height:
             raise AnalysisError("Video resolution above 4K is not supported.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_79

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -26,4 +26,4 @@
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
-            raise AnalysisError("Video resolution above 4K is not supported.", 422)
+            raise AnalysisError(None, 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_80

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -26,4 +26,4 @@
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
-            raise AnalysisError("Video resolution above 4K is not supported.", 422)
+            raise AnalysisError("Video resolution above 4K is not supported.", None)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_81

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -26,4 +26,4 @@
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
-            raise AnalysisError("Video resolution above 4K is not supported.", 422)
+            raise AnalysisError(422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_82

**Equivalent**. Baseline: Survived; final: Survived. AnalysisError already defaults to HTTP 422; omitting that explicit status preserves the HTTP result.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -26,4 +26,4 @@
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
-            raise AnalysisError("Video resolution above 4K is not supported.", 422)
+            raise AnalysisError("Video resolution above 4K is not supported.", )
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_83

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -26,4 +26,4 @@
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
-            raise AnalysisError("Video resolution above 4K is not supported.", 422)
+            raise AnalysisError("XXVideo resolution above 4K is not supported.XX", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_84

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -26,4 +26,4 @@
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
-            raise AnalysisError("Video resolution above 4K is not supported.", 422)
+            raise AnalysisError("video resolution above 4k is not supported.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_85

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -26,4 +26,4 @@
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
-            raise AnalysisError("Video resolution above 4K is not supported.", 422)
+            raise AnalysisError("VIDEO RESOLUTION ABOVE 4K IS NOT SUPPORTED.", 422)
```

## functional-ui-models-backend/backend/app/core/uploads.py — app.core.uploads.x_deep_validate__mutmut_86

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/core/uploads.py
+++ app/core/uploads.py
@@ -26,4 +26,4 @@
         if info.duration_s is not None and info.duration_s > settings.max_video_s:
             raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
         if info.height and info.height > settings.max_video_height:
-            raise AnalysisError("Video resolution above 4K is not supported.", 422)
+            raise AnalysisError("Video resolution above 4K is not supported.", 423)
```

## functional-ui-models-backend/backend/app/services/verdict.py — app.services.verdict.x_aggregate__mutmut_2

**Low value**. Baseline: Survived; final: Survived. It still raises ValueError; only the explanatory message disappears.

```diff
--- app/services/verdict.py
+++ app/services/verdict.py
@@ -1,6 +1,6 @@
 def aggregate(scores: list[ModelScore]) -> float:
     if not scores:
-        raise ValueError("aggregate() needs at least one score")
+        raise ValueError(None)
     if settings.aggregation == "weighted":
         w = settings.aggregation_weights
         total = sum(w.get(s.task, 1.0) for s in scores)
```

## functional-ui-models-backend/backend/app/services/verdict.py — app.services.verdict.x_aggregate__mutmut_3

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/verdict.py
+++ app/services/verdict.py
@@ -1,6 +1,6 @@
 def aggregate(scores: list[ModelScore]) -> float:
     if not scores:
-        raise ValueError("aggregate() needs at least one score")
+        raise ValueError("XXaggregate() needs at least one scoreXX")
     if settings.aggregation == "weighted":
         w = settings.aggregation_weights
         total = sum(w.get(s.task, 1.0) for s in scores)
```

## functional-ui-models-backend/backend/app/services/verdict.py — app.services.verdict.x_aggregate__mutmut_4

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/verdict.py
+++ app/services/verdict.py
@@ -1,6 +1,6 @@
 def aggregate(scores: list[ModelScore]) -> float:
     if not scores:
-        raise ValueError("aggregate() needs at least one score")
+        raise ValueError("AGGREGATE() NEEDS AT LEAST ONE SCORE")
     if settings.aggregation == "weighted":
         w = settings.aggregation_weights
         total = sum(w.get(s.task, 1.0) for s in scores)
```

## functional-ui-models-backend/backend/app/services/verdict.py — app.services.verdict.x_aggregate__mutmut_12

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/verdict.py
+++ app/services/verdict.py
@@ -3,7 +3,7 @@
         raise ValueError("aggregate() needs at least one score")
     if settings.aggregation == "weighted":
         w = settings.aggregation_weights
-        total = sum(w.get(s.task, 1.0) for s in scores)
+        total = sum(w.get(s.task, None) for s in scores)
         value = sum(w.get(s.task, 1.0) * s.fake_probability for s in scores) / total
     else:
         value = max(s.fake_probability for s in scores)
```

## functional-ui-models-backend/backend/app/services/verdict.py — app.services.verdict.x_aggregate__mutmut_14

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/verdict.py
+++ app/services/verdict.py
@@ -3,7 +3,7 @@
         raise ValueError("aggregate() needs at least one score")
     if settings.aggregation == "weighted":
         w = settings.aggregation_weights
-        total = sum(w.get(s.task, 1.0) for s in scores)
+        total = sum(w.get(s.task, ) for s in scores)
         value = sum(w.get(s.task, 1.0) * s.fake_probability for s in scores) / total
     else:
         value = max(s.fake_probability for s in scores)
```

## functional-ui-models-backend/backend/app/services/verdict.py — app.services.verdict.x_aggregate__mutmut_15

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/verdict.py
+++ app/services/verdict.py
@@ -3,7 +3,7 @@
         raise ValueError("aggregate() needs at least one score")
     if settings.aggregation == "weighted":
         w = settings.aggregation_weights
-        total = sum(w.get(s.task, 1.0) for s in scores)
+        total = sum(w.get(s.task, 2.0) for s in scores)
         value = sum(w.get(s.task, 1.0) * s.fake_probability for s in scores) / total
     else:
         value = max(s.fake_probability for s in scores)
```

## functional-ui-models-backend/backend/app/services/verdict.py — app.services.verdict.x_aggregate__mutmut_21

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/verdict.py
+++ app/services/verdict.py
@@ -4,7 +4,7 @@
     if settings.aggregation == "weighted":
         w = settings.aggregation_weights
         total = sum(w.get(s.task, 1.0) for s in scores)
-        value = sum(w.get(s.task, 1.0) * s.fake_probability for s in scores) / total
+        value = sum(w.get(s.task, None) * s.fake_probability for s in scores) / total
     else:
         value = max(s.fake_probability for s in scores)
     return round(min(max(value, 0.0), 1.0), 4)
```

## functional-ui-models-backend/backend/app/services/verdict.py — app.services.verdict.x_aggregate__mutmut_23

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/verdict.py
+++ app/services/verdict.py
@@ -4,7 +4,7 @@
     if settings.aggregation == "weighted":
         w = settings.aggregation_weights
         total = sum(w.get(s.task, 1.0) for s in scores)
-        value = sum(w.get(s.task, 1.0) * s.fake_probability for s in scores) / total
+        value = sum(w.get(s.task, ) * s.fake_probability for s in scores) / total
     else:
         value = max(s.fake_probability for s in scores)
     return round(min(max(value, 0.0), 1.0), 4)
```

## functional-ui-models-backend/backend/app/services/verdict.py — app.services.verdict.x_aggregate__mutmut_24

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/verdict.py
+++ app/services/verdict.py
@@ -4,7 +4,7 @@
     if settings.aggregation == "weighted":
         w = settings.aggregation_weights
         total = sum(w.get(s.task, 1.0) for s in scores)
-        value = sum(w.get(s.task, 1.0) * s.fake_probability for s in scores) / total
+        value = sum(w.get(s.task, 2.0) * s.fake_probability for s in scores) / total
     else:
         value = max(s.fake_probability for s in scores)
     return round(min(max(value, 0.0), 1.0), 4)
```

## functional-ui-models-backend/backend/app/services/verdict.py — app.services.verdict.x_aggregate__mutmut_40

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/verdict.py
+++ app/services/verdict.py
@@ -7,4 +7,4 @@
         value = sum(w.get(s.task, 1.0) * s.fake_probability for s in scores) / total
     else:
         value = max(s.fake_probability for s in scores)
-    return round(min(max(value, 0.0), 1.0), 4)
+    return round(min(max(value, 0.0), 2.0), 4)
```

## functional-ui-models-backend/backend/app/services/verdict.py — app.services.verdict.x_aggregate__mutmut_41

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/verdict.py
+++ app/services/verdict.py
@@ -7,4 +7,4 @@
         value = sum(w.get(s.task, 1.0) * s.fake_probability for s in scores) / total
     else:
         value = max(s.fake_probability for s in scores)
-    return round(min(max(value, 0.0), 1.0), 4)
+    return round(min(max(value, 0.0), 1.0), 5)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_sanitize_filename__mutmut_11

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -1,7 +1,7 @@
 def sanitize_filename(filename: str | None, index: int, seen: set[str]) -> str:
     """Sanitize filename to prevent path traversal and disambiguate collisions."""
     raw = filename or f"image_{index + 1}.jpg"
-    name = os.path.basename(raw.replace("\\", "/")).strip()
+    name = os.path.basename(raw.replace("XX\\XX", "/")).strip()
     if not name:
         name = f"image_{index + 1}.jpg"
     final_name = name
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_sanitize_filename__mutmut_12

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -1,7 +1,7 @@
 def sanitize_filename(filename: str | None, index: int, seen: set[str]) -> str:
     """Sanitize filename to prevent path traversal and disambiguate collisions."""
     raw = filename or f"image_{index + 1}.jpg"
-    name = os.path.basename(raw.replace("\\", "/")).strip()
+    name = os.path.basename(raw.replace("\\", "XX/XX")).strip()
     if not name:
         name = f"image_{index + 1}.jpg"
     final_name = name
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_sanitize_filename__mutmut_14

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -3,7 +3,7 @@
     raw = filename or f"image_{index + 1}.jpg"
     name = os.path.basename(raw.replace("\\", "/")).strip()
     if not name:
-        name = f"image_{index + 1}.jpg"
+        name = None
     final_name = name
     counter = 1
     while final_name in seen:
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_sanitize_filename__mutmut_15

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -3,7 +3,7 @@
     raw = filename or f"image_{index + 1}.jpg"
     name = os.path.basename(raw.replace("\\", "/")).strip()
     if not name:
-        name = f"image_{index + 1}.jpg"
+        name = f"image_{index - 1}.jpg"
     final_name = name
     counter = 1
     while final_name in seen:
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_sanitize_filename__mutmut_16

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -3,7 +3,7 @@
     raw = filename or f"image_{index + 1}.jpg"
     name = os.path.basename(raw.replace("\\", "/")).strip()
     if not name:
-        name = f"image_{index + 1}.jpg"
+        name = f"image_{index + 2}.jpg"
     final_name = name
     counter = 1
     while final_name in seen:
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_sanitize_filename__mutmut_24

**Real gap**. Baseline: Survived; final: Timeout. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -9,6 +9,6 @@
     while final_name in seen:
         base, ext = os.path.splitext(name)
         final_name = f"{base}_{counter}{ext}"
-        counter += 1
+        counter = 1
     seen.add(final_name)
     return final_name
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_sanitize_filename__mutmut_25

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -9,6 +9,6 @@
     while final_name in seen:
         base, ext = os.path.splitext(name)
         final_name = f"{base}_{counter}{ext}"
-        counter += 1
+        counter -= 1
     seen.add(final_name)
     return final_name
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_sanitize_filename__mutmut_26

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -9,6 +9,6 @@
     while final_name in seen:
         base, ext = os.path.splitext(name)
         final_name = f"{base}_{counter}{ext}"
-        counter += 1
+        counter += 2
     seen.add(final_name)
     return final_name
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_1

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -1,6 +1,6 @@
 def compare_batch(files: list[UploadFile]) -> DuplicateCompareResponse:
     """Validate, fingerprint, and compare a batch of images for exact and visual duplicates."""
-    if not files or len(files) < MIN_IMAGES:
+    if not files and len(files) < MIN_IMAGES:
         raise AnalysisError(f"At least {MIN_IMAGES} images are required for duplicate comparison.", 400)
     if len(files) > MAX_IMAGES:
         raise AnalysisError(f"A maximum of {MAX_IMAGES} images can be compared in a single batch.", 400)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_4

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -1,7 +1,7 @@
 def compare_batch(files: list[UploadFile]) -> DuplicateCompareResponse:
     """Validate, fingerprint, and compare a batch of images for exact and visual duplicates."""
     if not files or len(files) < MIN_IMAGES:
-        raise AnalysisError(f"At least {MIN_IMAGES} images are required for duplicate comparison.", 400)
+        raise AnalysisError(None, 400)
     if len(files) > MAX_IMAGES:
         raise AnalysisError(f"A maximum of {MAX_IMAGES} images can be compared in a single batch.", 400)
 
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_10

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -3,7 +3,7 @@
     if not files or len(files) < MIN_IMAGES:
         raise AnalysisError(f"At least {MIN_IMAGES} images are required for duplicate comparison.", 400)
     if len(files) > MAX_IMAGES:
-        raise AnalysisError(f"A maximum of {MAX_IMAGES} images can be compared in a single batch.", 400)
+        raise AnalysisError(None, 400)
 
     total_bytes = 0
     seen_names: set[str] = set()
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_16

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -5,7 +5,7 @@
     if len(files) > MAX_IMAGES:
         raise AnalysisError(f"A maximum of {MAX_IMAGES} images can be compared in a single batch.", 400)
 
-    total_bytes = 0
+    total_bytes = 1
     seen_names: set[str] = set()
     valid_images: list[ValidatedImage] = []
     failed_files: list[FailedFile] = []
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_23

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -11,7 +11,7 @@
     failed_files: list[FailedFile] = []
 
     for idx, upload in enumerate(files):
-        fname = sanitize_filename(upload.filename, idx, seen_names)
+        fname = sanitize_filename(upload.filename, None, seen_names)
         try:
             # Read content safely in memory
             content = upload.file.read()
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_29

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -16,7 +16,7 @@
             # Read content safely in memory
             content = upload.file.read()
         except Exception:
-            failed_files.append(FailedFile(filename=fname, error="Failed to read uploaded file bytes."))
+            failed_files.append(None)
             continue
 
         file_len = len(content)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_30

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -16,7 +16,7 @@
             # Read content safely in memory
             content = upload.file.read()
         except Exception:
-            failed_files.append(FailedFile(filename=fname, error="Failed to read uploaded file bytes."))
+            failed_files.append(FailedFile(filename=None, error="Failed to read uploaded file bytes."))
             continue
 
         file_len = len(content)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_31

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -16,7 +16,7 @@
             # Read content safely in memory
             content = upload.file.read()
         except Exception:
-            failed_files.append(FailedFile(filename=fname, error="Failed to read uploaded file bytes."))
+            failed_files.append(FailedFile(filename=fname, error=None))
             continue
 
         file_len = len(content)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_32

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -16,7 +16,7 @@
             # Read content safely in memory
             content = upload.file.read()
         except Exception:
-            failed_files.append(FailedFile(filename=fname, error="Failed to read uploaded file bytes."))
+            failed_files.append(FailedFile(error="Failed to read uploaded file bytes."))
             continue
 
         file_len = len(content)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_33

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -16,7 +16,7 @@
             # Read content safely in memory
             content = upload.file.read()
         except Exception:
-            failed_files.append(FailedFile(filename=fname, error="Failed to read uploaded file bytes."))
+            failed_files.append(FailedFile(filename=fname, ))
             continue
 
         file_len = len(content)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_34

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -16,7 +16,7 @@
             # Read content safely in memory
             content = upload.file.read()
         except Exception:
-            failed_files.append(FailedFile(filename=fname, error="Failed to read uploaded file bytes."))
+            failed_files.append(FailedFile(filename=fname, error="XXFailed to read uploaded file bytes.XX"))
             continue
 
         file_len = len(content)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_35

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -16,7 +16,7 @@
             # Read content safely in memory
             content = upload.file.read()
         except Exception:
-            failed_files.append(FailedFile(filename=fname, error="Failed to read uploaded file bytes."))
+            failed_files.append(FailedFile(filename=fname, error="failed to read uploaded file bytes."))
             continue
 
         file_len = len(content)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_36

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -16,7 +16,7 @@
             # Read content safely in memory
             content = upload.file.read()
         except Exception:
-            failed_files.append(FailedFile(filename=fname, error="Failed to read uploaded file bytes."))
+            failed_files.append(FailedFile(filename=fname, error="FAILED TO READ UPLOADED FILE BYTES."))
             continue
 
         file_len = len(content)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_37

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -17,7 +17,7 @@
             content = upload.file.read()
         except Exception:
             failed_files.append(FailedFile(filename=fname, error="Failed to read uploaded file bytes."))
-            continue
+            break
 
         file_len = len(content)
         total_bytes += file_len
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_39

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -20,7 +20,7 @@
             continue
 
         file_len = len(content)
-        total_bytes += file_len
+        total_bytes = file_len
 
         if total_bytes > MAX_TOTAL_BYTES:
             raise FileTooLarge(200)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_40

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -20,7 +20,7 @@
             continue
 
         file_len = len(content)
-        total_bytes += file_len
+        total_bytes -= file_len
 
         if total_bytes > MAX_TOTAL_BYTES:
             raise FileTooLarge(200)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_41

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -22,7 +22,7 @@
         file_len = len(content)
         total_bytes += file_len
 
-        if total_bytes > MAX_TOTAL_BYTES:
+        if total_bytes >= MAX_TOTAL_BYTES:
             raise FileTooLarge(200)
 
         if file_len == 0:
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_42

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -23,7 +23,7 @@
         total_bytes += file_len
 
         if total_bytes > MAX_TOTAL_BYTES:
-            raise FileTooLarge(200)
+            raise FileTooLarge(None)
 
         if file_len == 0:
             failed_files.append(FailedFile(filename=fname, error="File is empty."))
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_43

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -23,7 +23,7 @@
         total_bytes += file_len
 
         if total_bytes > MAX_TOTAL_BYTES:
-            raise FileTooLarge(200)
+            raise FileTooLarge(201)
 
         if file_len == 0:
             failed_files.append(FailedFile(filename=fname, error="File is empty."))
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_45

**Low value**. Baseline: Survived; final: Survived. Empty/one-byte inputs cannot be valid supported images; both are rejected later. The validation explanation changes.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -25,7 +25,7 @@
         if total_bytes > MAX_TOTAL_BYTES:
             raise FileTooLarge(200)
 
-        if file_len == 0:
+        if file_len == 1:
             failed_files.append(FailedFile(filename=fname, error="File is empty."))
             continue
 
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_51

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -26,7 +26,7 @@
             raise FileTooLarge(200)
 
         if file_len == 0:
-            failed_files.append(FailedFile(filename=fname, error="File is empty."))
+            failed_files.append(FailedFile(filename=fname, error="XXFile is empty.XX"))
             continue
 
         if file_len > MAX_FILE_BYTES:
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_52

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -26,7 +26,7 @@
             raise FileTooLarge(200)
 
         if file_len == 0:
-            failed_files.append(FailedFile(filename=fname, error="File is empty."))
+            failed_files.append(FailedFile(filename=fname, error="file is empty."))
             continue
 
         if file_len > MAX_FILE_BYTES:
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_53

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -26,7 +26,7 @@
             raise FileTooLarge(200)
 
         if file_len == 0:
-            failed_files.append(FailedFile(filename=fname, error="File is empty."))
+            failed_files.append(FailedFile(filename=fname, error="FILE IS EMPTY."))
             continue
 
         if file_len > MAX_FILE_BYTES:
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_55

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -29,7 +29,7 @@
             failed_files.append(FailedFile(filename=fname, error="File is empty."))
             continue
 
-        if file_len > MAX_FILE_BYTES:
+        if file_len >= MAX_FILE_BYTES:
             failed_files.append(
                 FailedFile(
                     filename=fname,
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_56

**Low value**. Baseline: Survived; final: Killed. Only formatting/arithmetic inside the user-facing size/duration explanation changes.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -31,10 +31,7 @@
 
         if file_len > MAX_FILE_BYTES:
             failed_files.append(
-                FailedFile(
-                    filename=fname,
-                    error=f"File size ({file_len / (1024 * 1024):.1f} MB) exceeds 10 MB limit.",
-                )
+                None
             )
             continue
 
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_57

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -32,7 +32,7 @@
         if file_len > MAX_FILE_BYTES:
             failed_files.append(
                 FailedFile(
-                    filename=fname,
+                    filename=None,
                     error=f"File size ({file_len / (1024 * 1024):.1f} MB) exceeds 10 MB limit.",
                 )
             )
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_58

**Low value**. Baseline: Survived; final: Killed. Only formatting/arithmetic inside the user-facing size/duration explanation changes.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -33,7 +33,7 @@
             failed_files.append(
                 FailedFile(
                     filename=fname,
-                    error=f"File size ({file_len / (1024 * 1024):.1f} MB) exceeds 10 MB limit.",
+                    error=None,
                 )
             )
             continue
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_59

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -32,7 +32,6 @@
         if file_len > MAX_FILE_BYTES:
             failed_files.append(
                 FailedFile(
-                    filename=fname,
                     error=f"File size ({file_len / (1024 * 1024):.1f} MB) exceeds 10 MB limit.",
                 )
             )
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_60

**Low value**. Baseline: Survived; final: Killed. Only formatting/arithmetic inside the user-facing size/duration explanation changes.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -33,8 +33,7 @@
             failed_files.append(
                 FailedFile(
                     filename=fname,
-                    error=f"File size ({file_len / (1024 * 1024):.1f} MB) exceeds 10 MB limit.",
-                )
+                    )
             )
             continue
 
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_61

**Low value**. Baseline: Survived; final: Survived. Only formatting/arithmetic inside the user-facing size/duration explanation changes.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -33,7 +33,7 @@
             failed_files.append(
                 FailedFile(
                     filename=fname,
-                    error=f"File size ({file_len / (1024 * 1024):.1f} MB) exceeds 10 MB limit.",
+                    error=f"File size ({file_len * (1024 * 1024):.1f} MB) exceeds 10 MB limit.",
                 )
             )
             continue
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_62

**Low value**. Baseline: Survived; final: Survived. Only formatting/arithmetic inside the user-facing size/duration explanation changes.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -33,7 +33,7 @@
             failed_files.append(
                 FailedFile(
                     filename=fname,
-                    error=f"File size ({file_len / (1024 * 1024):.1f} MB) exceeds 10 MB limit.",
+                    error=f"File size ({file_len / (1024 / 1024):.1f} MB) exceeds 10 MB limit.",
                 )
             )
             continue
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_63

**Low value**. Baseline: Survived; final: Survived. Only formatting/arithmetic inside the user-facing size/duration explanation changes.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -33,7 +33,7 @@
             failed_files.append(
                 FailedFile(
                     filename=fname,
-                    error=f"File size ({file_len / (1024 * 1024):.1f} MB) exceeds 10 MB limit.",
+                    error=f"File size ({file_len / (1025 * 1024):.1f} MB) exceeds 10 MB limit.",
                 )
             )
             continue
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_64

**Low value**. Baseline: Survived; final: Survived. Only formatting/arithmetic inside the user-facing size/duration explanation changes.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -33,7 +33,7 @@
             failed_files.append(
                 FailedFile(
                     filename=fname,
-                    error=f"File size ({file_len / (1024 * 1024):.1f} MB) exceeds 10 MB limit.",
+                    error=f"File size ({file_len / (1024 * 1025):.1f} MB) exceeds 10 MB limit.",
                 )
             )
             continue
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_65

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -36,7 +36,7 @@
                     error=f"File size ({file_len / (1024 * 1024):.1f} MB) exceeds 10 MB limit.",
                 )
             )
-            continue
+            break
 
         guess = filetype.guess(content)
         mime = guess.mime if guess else ""
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_71

**Equivalent**. Baseline: Survived; final: Survived. Both empty string and XXXX are outside the allowed MIME set, so unknown types are still rejected.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -39,7 +39,7 @@
             continue
 
         guess = filetype.guess(content)
-        mime = guess.mime if guess else ""
+        mime = guess.mime if guess else "XXXX"
         if mime not in ALLOWED_MIMES:
             failed_files.append(
                 FailedFile(
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_78

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -44,7 +44,7 @@
             failed_files.append(
                 FailedFile(
                     filename=fname,
-                    error="Unsupported file format. Only JPG, PNG, and WEBP images are supported.",
+                    error="XXUnsupported file format. Only JPG, PNG, and WEBP images are supported.XX",
                 )
             )
             continue
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_79

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -44,7 +44,7 @@
             failed_files.append(
                 FailedFile(
                     filename=fname,
-                    error="Unsupported file format. Only JPG, PNG, and WEBP images are supported.",
+                    error="unsupported file format. only jpg, png, and webp images are supported.",
                 )
             )
             continue
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_80

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -44,7 +44,7 @@
             failed_files.append(
                 FailedFile(
                     filename=fname,
-                    error="Unsupported file format. Only JPG, PNG, and WEBP images are supported.",
+                    error="UNSUPPORTED FILE FORMAT. ONLY JPG, PNG, AND WEBP IMAGES ARE SUPPORTED.",
                 )
             )
             continue
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_81

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -47,7 +47,7 @@
                     error="Unsupported file format. Only JPG, PNG, and WEBP images are supported.",
                 )
             )
-            continue
+            break
 
         # Safe Pillow validation and perceptual hash computation
         try:
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_84

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -52,7 +52,7 @@
         # Safe Pillow validation and perceptual hash computation
         try:
             with Image.open(io.BytesIO(content)) as img:
-                if img.width * img.height > settings.max_image_pixels:
+                if img.width / img.height > settings.max_image_pixels:
                     failed_files.append(
                         FailedFile(
                             filename=fname,
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_85

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -52,7 +52,7 @@
         # Safe Pillow validation and perceptual hash computation
         try:
             with Image.open(io.BytesIO(content)) as img:
-                if img.width * img.height > settings.max_image_pixels:
+                if img.width * img.height >= settings.max_image_pixels:
                     failed_files.append(
                         FailedFile(
                             filename=fname,
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_86

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -54,10 +54,7 @@
             with Image.open(io.BytesIO(content)) as img:
                 if img.width * img.height > settings.max_image_pixels:
                     failed_files.append(
-                        FailedFile(
-                            filename=fname,
-                            error=f"Image resolution ({img.width}x{img.height}) exceeds max allowed pixels.",
-                        )
+                        None
                     )
                     continue
                 img.verify()
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_87

**Low value**. Baseline: Survived; final: Survived. Invalid FailedFile construction is caught by the existing broad image-validation handler; the same filename remains rejected, with a generic corruption message instead of the pixel-limit message.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -55,7 +55,7 @@
                 if img.width * img.height > settings.max_image_pixels:
                     failed_files.append(
                         FailedFile(
-                            filename=fname,
+                            filename=None,
                             error=f"Image resolution ({img.width}x{img.height}) exceeds max allowed pixels.",
                         )
                     )
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_88

**Low value**. Baseline: Survived; final: Survived. The remaining observable difference is failure-message detail; validation still rejects the input. Numeric status changes were tested separately.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -56,7 +56,7 @@
                     failed_files.append(
                         FailedFile(
                             filename=fname,
-                            error=f"Image resolution ({img.width}x{img.height}) exceeds max allowed pixels.",
+                            error=None,
                         )
                     )
                     continue
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_89

**Low value**. Baseline: Survived; final: Survived. Invalid FailedFile construction is caught by the existing broad image-validation handler; the same filename remains rejected, with a generic corruption message instead of the pixel-limit message.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -55,7 +55,6 @@
                 if img.width * img.height > settings.max_image_pixels:
                     failed_files.append(
                         FailedFile(
-                            filename=fname,
                             error=f"Image resolution ({img.width}x{img.height}) exceeds max allowed pixels.",
                         )
                     )
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_90

**Low value**. Baseline: Survived; final: Survived. The remaining observable difference is failure-message detail; validation still rejects the input. Numeric status changes were tested separately.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -56,8 +56,7 @@
                     failed_files.append(
                         FailedFile(
                             filename=fname,
-                            error=f"Image resolution ({img.width}x{img.height}) exceeds max allowed pixels.",
-                        )
+                            )
                     )
                     continue
                 img.verify()
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_91

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -59,7 +59,7 @@
                             error=f"Image resolution ({img.width}x{img.height}) exceeds max allowed pixels.",
                         )
                     )
-                    continue
+                    break
                 img.verify()
 
             # Second decode for pHash generation
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_95

**Equivalent**. Baseline: Survived; final: Survived. For the supported image modes, pHash performs its own luminance conversion; preliminary RGB normalization does not change the compared luminance/hash.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -64,7 +64,7 @@
 
             # Second decode for pHash generation
             with Image.open(io.BytesIO(content)) as img:
-                rgb = img.convert("RGB")
+                rgb = img.convert(None)
                 phash_val = imagehash.phash(rgb)
         except Exception:
             failed_files.append(
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_105

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -70,7 +70,7 @@
             failed_files.append(
                 FailedFile(
                     filename=fname,
-                    error="Corrupted or malformed image could not be decoded safely.",
+                    error="XXCorrupted or malformed image could not be decoded safely.XX",
                 )
             )
             continue
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_106

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -70,7 +70,7 @@
             failed_files.append(
                 FailedFile(
                     filename=fname,
-                    error="Corrupted or malformed image could not be decoded safely.",
+                    error="corrupted or malformed image could not be decoded safely.",
                 )
             )
             continue
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_107

**Low value**. Baseline: Survived; final: Survived. Only diagnostic text/capitalization changes; the failure status and decision are preserved.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -70,7 +70,7 @@
             failed_files.append(
                 FailedFile(
                     filename=fname,
-                    error="Corrupted or malformed image could not be decoded safely.",
+                    error="CORRUPTED OR MALFORMED IMAGE COULD NOT BE DECODED SAFELY.",
                 )
             )
             continue
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_119

**Low value**. Baseline: Survived; final: Survived. The remaining observable difference is failure-message detail; validation still rejects the input. Numeric status changes were tested separately.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -79,7 +79,7 @@
         valid_images.append(ValidatedImage(filename=fname, sha256=sha256_val, phash=phash_val))
 
     if len(valid_images) < MIN_IMAGES:
-        fail_msg = f"{len(failed_files)} file(s) failed validation." if failed_files else ""
+        fail_msg = None
         raise AnalysisError(
             f"At least {MIN_IMAGES} valid images are required to perform comparison. {fail_msg}".strip(),
             400,
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_120

**Low value**. Baseline: Survived; final: Survived. The remaining observable difference is failure-message detail; validation still rejects the input. Numeric status changes were tested separately.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -79,7 +79,7 @@
         valid_images.append(ValidatedImage(filename=fname, sha256=sha256_val, phash=phash_val))
 
     if len(valid_images) < MIN_IMAGES:
-        fail_msg = f"{len(failed_files)} file(s) failed validation." if failed_files else ""
+        fail_msg = f"{len(failed_files)} file(s) failed validation." if (failed_files) and False else ""
         raise AnalysisError(
             f"At least {MIN_IMAGES} valid images are required to perform comparison. {fail_msg}".strip(),
             400,
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_121

**Equivalent**. Baseline: Survived; final: Survived. At least two files were supplied; fewer than two valid images necessarily means failed_files is nonempty. The other branch is unreachable.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -79,7 +79,7 @@
         valid_images.append(ValidatedImage(filename=fname, sha256=sha256_val, phash=phash_val))
 
     if len(valid_images) < MIN_IMAGES:
-        fail_msg = f"{len(failed_files)} file(s) failed validation." if failed_files else ""
+        fail_msg = f"{len(failed_files)} file(s) failed validation." if (failed_files) or True else ""
         raise AnalysisError(
             f"At least {MIN_IMAGES} valid images are required to perform comparison. {fail_msg}".strip(),
             400,
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_122

**Equivalent**. Baseline: Survived; final: Survived. At least two files were supplied; fewer than two valid images necessarily means failed_files is nonempty. The other branch is unreachable.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -79,7 +79,7 @@
         valid_images.append(ValidatedImage(filename=fname, sha256=sha256_val, phash=phash_val))
 
     if len(valid_images) < MIN_IMAGES:
-        fail_msg = f"{len(failed_files)} file(s) failed validation." if failed_files else ""
+        fail_msg = f"{len(failed_files)} file(s) failed validation." if failed_files else "XXXX"
         raise AnalysisError(
             f"At least {MIN_IMAGES} valid images are required to perform comparison. {fail_msg}".strip(),
             400,
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_123

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -81,7 +81,7 @@
     if len(valid_images) < MIN_IMAGES:
         fail_msg = f"{len(failed_files)} file(s) failed validation." if failed_files else ""
         raise AnalysisError(
-            f"At least {MIN_IMAGES} valid images are required to perform comparison. {fail_msg}".strip(),
+            None,
             400,
         )
 
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_124

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -82,7 +82,7 @@
         fail_msg = f"{len(failed_files)} file(s) failed validation." if failed_files else ""
         raise AnalysisError(
             f"At least {MIN_IMAGES} valid images are required to perform comparison. {fail_msg}".strip(),
-            400,
+            None,
         )
 
     # 1. Group exact duplicates by SHA-256
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_125

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -81,7 +81,6 @@
     if len(valid_images) < MIN_IMAGES:
         fail_msg = f"{len(failed_files)} file(s) failed validation." if failed_files else ""
         raise AnalysisError(
-            f"At least {MIN_IMAGES} valid images are required to perform comparison. {fail_msg}".strip(),
             400,
         )
 
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_126

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -82,8 +82,7 @@
         fail_msg = f"{len(failed_files)} file(s) failed validation." if failed_files else ""
         raise AnalysisError(
             f"At least {MIN_IMAGES} valid images are required to perform comparison. {fail_msg}".strip(),
-            400,
-        )
+            )
 
     # 1. Group exact duplicates by SHA-256
     hash_to_files: dict[str, list[str]] = defaultdict(list)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_127

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -82,7 +82,7 @@
         fail_msg = f"{len(failed_files)} file(s) failed validation." if failed_files else ""
         raise AnalysisError(
             f"At least {MIN_IMAGES} valid images are required to perform comparison. {fail_msg}".strip(),
-            400,
+            401,
         )
 
     # 1. Group exact duplicates by SHA-256
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_134

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -92,7 +92,7 @@
 
     exact_groups: list[DuplicateGroup] = []
     exact_pairs_set: set[tuple[str, str]] = set()
-    group_counter = 1
+    group_counter = 2
     exact_duplicate_pairs = 0
 
     for sha, fnames in hash_to_files.items():
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_148

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -105,7 +105,7 @@
                     count=len(fnames),
                 )
             )
-            group_counter += 1
+            group_counter = 1
             pairs_in_group = len(fnames) * (len(fnames) - 1) // 2
             exact_duplicate_pairs += pairs_in_group
             for i in range(len(fnames)):
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_149

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -105,7 +105,7 @@
                     count=len(fnames),
                 )
             )
-            group_counter += 1
+            group_counter -= 1
             pairs_in_group = len(fnames) * (len(fnames) - 1) // 2
             exact_duplicate_pairs += pairs_in_group
             for i in range(len(fnames)):
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_150

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -105,7 +105,7 @@
                     count=len(fnames),
                 )
             )
-            group_counter += 1
+            group_counter += 2
             pairs_in_group = len(fnames) * (len(fnames) - 1) // 2
             exact_duplicate_pairs += pairs_in_group
             for i in range(len(fnames)):
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_152

**Equivalent**. Baseline: Survived; final: Survived. n(n-1) is even; with at most 20 images the float is exact and Pydantic converts the whole-valued count to the same integer.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -106,7 +106,7 @@
                 )
             )
             group_counter += 1
-            pairs_in_group = len(fnames) * (len(fnames) - 1) // 2
+            pairs_in_group = len(fnames) * (len(fnames) - 1) / 2
             exact_duplicate_pairs += pairs_in_group
             for i in range(len(fnames)):
                 for j in range(i + 1, len(fnames)):
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_157

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -107,7 +107,7 @@
             )
             group_counter += 1
             pairs_in_group = len(fnames) * (len(fnames) - 1) // 2
-            exact_duplicate_pairs += pairs_in_group
+            exact_duplicate_pairs = pairs_in_group
             for i in range(len(fnames)):
                 for j in range(i + 1, len(fnames)):
                     name_a, name_b = fnames[i], fnames[j]
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_162

**Equivalent**. Baseline: Survived; final: Survived. The changed inner loop still inserts every unordered exact pair into a set; extra self/reversed entries are never queried by the outer i<j comparison.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -109,7 +109,7 @@
             pairs_in_group = len(fnames) * (len(fnames) - 1) // 2
             exact_duplicate_pairs += pairs_in_group
             for i in range(len(fnames)):
-                for j in range(i + 1, len(fnames)):
+                for j in range(len(fnames)):
                     name_a, name_b = fnames[i], fnames[j]
                     pair: tuple[str, str] = (name_a, name_b) if name_a < name_b else (name_b, name_a)
                     exact_pairs_set.add(pair)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_163

**Equivalent**. Baseline: Survived; final: Survived. The changed inner loop still inserts every unordered exact pair into a set; extra self/reversed entries are never queried by the outer i<j comparison.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -109,7 +109,7 @@
             pairs_in_group = len(fnames) * (len(fnames) - 1) // 2
             exact_duplicate_pairs += pairs_in_group
             for i in range(len(fnames)):
-                for j in range(i + 1, len(fnames)):
+                for j in range(i + 1, ):
                     name_a, name_b = fnames[i], fnames[j]
                     pair: tuple[str, str] = (name_a, name_b) if name_a < name_b else (name_b, name_a)
                     exact_pairs_set.add(pair)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_164

**Equivalent**. Baseline: Survived; final: Survived. The changed inner loop still inserts every unordered exact pair into a set; extra self/reversed entries are never queried by the outer i<j comparison.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -109,7 +109,7 @@
             pairs_in_group = len(fnames) * (len(fnames) - 1) // 2
             exact_duplicate_pairs += pairs_in_group
             for i in range(len(fnames)):
-                for j in range(i + 1, len(fnames)):
+                for j in range(i - 1, len(fnames)):
                     name_a, name_b = fnames[i], fnames[j]
                     pair: tuple[str, str] = (name_a, name_b) if name_a < name_b else (name_b, name_a)
                     exact_pairs_set.add(pair)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_170

**Equivalent**. Baseline: Survived; final: Survived. Sanitization makes filenames distinct; even equality would swap an identical tuple.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -111,7 +111,7 @@
             for i in range(len(fnames)):
                 for j in range(i + 1, len(fnames)):
                     name_a, name_b = fnames[i], fnames[j]
-                    pair: tuple[str, str] = (name_a, name_b) if name_a < name_b else (name_b, name_a)
+                    pair: tuple[str, str] = (name_a, name_b) if name_a <= name_b else (name_b, name_a)
                     exact_pairs_set.add(pair)
 
     # 2. Pairwise comparison engine (reuses fingerprints, excludes exact matches)
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_176

**Equivalent**. Baseline: Survived; final: Survived. n(n-1) is even; with at most 20 images the float is exact and Pydantic converts the whole-valued count to the same integer.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -119,7 +119,7 @@
     no_strong_matches: list[NoStrongMatch] = []
 
     n = len(valid_images)
-    total_comparisons = n * (n - 1) // 2
+    total_comparisons = n * (n - 1) / 2
 
     for i in range(n):
         for j in range(i + 1, n):
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_193

**Equivalent**. Baseline: Survived; final: Survived. Sanitization makes filenames distinct; even equality would swap an identical tuple.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -127,7 +127,7 @@
             img_b = valid_images[j]
             pair_key: tuple[str, str] = (
                 (img_a.filename, img_b.filename)
-                if img_a.filename < img_b.filename
+                if img_a.filename <= img_b.filename
                 else (img_b.filename, img_a.filename)
             )
 
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_254

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -170,7 +170,7 @@
                 )
 
     very_similar_pairs = sum(1 for m in similar_matches if m.classification == "very_similar")
-    potentially_similar_pairs = sum(1 for m in similar_matches if m.classification == "potentially_similar")
+    potentially_similar_pairs = sum(2 for m in similar_matches if m.classification == "potentially_similar")
     no_match_pairs = len(no_strong_matches)
 
     summary = DuplicateSummary(
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_256

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -170,7 +170,7 @@
                 )
 
     very_similar_pairs = sum(1 for m in similar_matches if m.classification == "very_similar")
-    potentially_similar_pairs = sum(1 for m in similar_matches if m.classification == "potentially_similar")
+    potentially_similar_pairs = sum(1 for m in similar_matches if m.classification == "XXpotentially_similarXX")
     no_match_pairs = len(no_strong_matches)
 
     summary = DuplicateSummary(
```

## functional-ui-models-backend/backend/app/services/duplicate_detector.py — app.services.duplicate_detector.x_compare_batch__mutmut_257

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/services/duplicate_detector.py
+++ app/services/duplicate_detector.py
@@ -170,7 +170,7 @@
                 )
 
     very_similar_pairs = sum(1 for m in similar_matches if m.classification == "very_similar")
-    potentially_similar_pairs = sum(1 for m in similar_matches if m.classification == "potentially_similar")
+    potentially_similar_pairs = sum(1 for m in similar_matches if m.classification == "POTENTIALLY_SIMILAR")
     no_match_pairs = len(no_strong_matches)
 
     summary = DuplicateSummary(
```

## functional-ui-models-backend/backend/app/detectors/base.py — app.detectors.base.x_label_is_fake__mutmut_15

**Low value**. Baseline: Survived; final: Survived. It still raises ValueError; only the explanatory message disappears.

```diff
--- app/detectors/base.py
+++ app/detectors/base.py
@@ -5,4 +5,4 @@
         return False
     if tokens & FAKE_TOKENS:
         return True
-    raise ValueError(f"Cannot map label {label!r} to real/fake; add it to FAKE_TOKENS or REAL_TOKENS.")
+    raise ValueError(None)
```

## functional-ui-models-backend/backend/app/detectors/base.py — app.detectors.base.x_fake_prob_from_scores__mutmut_20

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/detectors/base.py
+++ app/detectors/base.py
@@ -1,4 +1,4 @@
 def fake_prob_from_scores(scores: list[dict[str, Any]]) -> float:
     """scores: [{'label': ..., 'score': ...}, ...] from a HF pipeline (all classes)."""
     p = sum(float(s["score"]) for s in scores if label_is_fake(str(s["label"])))
-    return float(min(max(p, 0.0), 1.0))
+    return float(min(max(p, 0.0), 2.0))
```

## functional-ui-models-backend/backend/app/detectors/base.py — app.detectors.base.x_check_label_map__mutmut_7

**Low value**. Baseline: Survived; final: Survived. It still raises ValueError; only the explanatory message disappears.

```diff
--- app/detectors/base.py
+++ app/detectors/base.py
@@ -6,4 +6,4 @@
     """
     mapped = [label_is_fake(lbl) for lbl in id2label.values()]
     if not any(mapped) or all(mapped):
-        raise ValueError(f"Label map {id2label} must contain both a fake and a real class.")
+        raise ValueError(None)
```

## functional-ui-models-backend/backend/app/detectors/base.py — app.detectors.base.xǁDetectorǁ__init____mutmut_1

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/detectors/base.py
+++ app/detectors/base.py
@@ -1,3 +1,3 @@
 def __init__(self) -> None:
-    self._loaded = False
+    self._loaded = None
     self._lock = threading.Lock()
```

## functional-ui-models-backend/backend/app/detectors/base.py — app.detectors.base.xǁDetectorǁ__init____mutmut_2

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/detectors/base.py
+++ app/detectors/base.py
@@ -1,3 +1,3 @@
 def __init__(self) -> None:
-    self._loaded = False
+    self._loaded = True
     self._lock = threading.Lock()
```

## functional-ui-models-backend/backend/app/detectors/base.py — app.detectors.base.xǁDetectorǁ__init____mutmut_3

**Real gap**. Baseline: Survived; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/detectors/base.py
+++ app/detectors/base.py
@@ -1,3 +1,3 @@
 def __init__(self) -> None:
     self._loaded = False
-    self._lock = threading.Lock()
+    self._lock = None
```

## functional-ui-models-backend/backend/app/detectors/base.py — app.detectors.base.xǁDetectorǁensure_loaded__mutmut_1

**Real gap**. Baseline: NoCoverage; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/detectors/base.py
+++ app/detectors/base.py
@@ -3,6 +3,6 @@
     if self._loaded:
         return
     with self._lock:
-        if not self._loaded:
+        if self._loaded:
             self.load()
             self._loaded = True
```

## functional-ui-models-backend/backend/app/detectors/base.py — app.detectors.base.xǁDetectorǁensure_loaded__mutmut_2

**Real gap**. Baseline: NoCoverage; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/detectors/base.py
+++ app/detectors/base.py
@@ -5,4 +5,4 @@
     with self._lock:
         if not self._loaded:
             self.load()
-            self._loaded = True
+            self._loaded = None
```

## functional-ui-models-backend/backend/app/detectors/base.py — app.detectors.base.xǁDetectorǁensure_loaded__mutmut_3

**Real gap**. Baseline: NoCoverage; final: Killed. Behavior or contract shape was not sufficiently asserted by the baseline; the exact change below is now detected. A timeout is labelled separately from an assertion kill.

```diff
--- app/detectors/base.py
+++ app/detectors/base.py
@@ -5,4 +5,4 @@
     with self._lock:
         if not self._loaded:
             self.load()
-            self._loaded = True
+            self._loaded = False
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 2

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    if (!result) {
      return this._buildOutcome(false, "LOW", "No result data");
    }

    const cat = result.category || "UNKNOWN";
    const pSpoof = typeof result.p_spoof === "number" ? Math.max(0, Math.min(1, result.p_spoof)) : 0.0;
    const pBonafide = typeof result.p_bonafide === "number" ? Math.max(0, Math.min(1, result.p_bonafide)) : 1.0;

    // 1. Handle detector offline
    if (cat === "DETECTOR_UNAVAILABLE") {
      return this._buildOutcome(false, "LOW", "Detector unavailable");
    }

    // 2. Handle silence / pause (do not falsely trigger; gently decay EMA)
    if (cat === "INSUFFICIENT_AUDIO_QUALITY") {
      if (this._emaSpoof !== null) {
        // Slow decay towards 0 during extended silence
        this._emaSpoof = 0.90 * this._emaSpoof;
      }
      return this._buildOutcome(false, "LOW", "Speech pause or low audio energy");
    }

    // 3. Update Exponential Moving Average (EMA) of P(spoof)
    if (this._emaSpoof === null) {
      this._emaSpoof = pSpoof;
    } else {
      this._emaSpoof = EMA_ALPHA * pSpoof + (1 - EMA_ALPHA) * this._emaSpoof;
    }

    // 4. Update sliding window history
    this._history.push({
      timestamp: Date.now(),
      category:  cat,
      p_spoof:   pSpoof,
      p_bonafide: pBonafide,
      cm_score:  result.cm_score ?? 0,
    });
    if (this._history.length > WINDOW_SIZE) {
      this._history.shift();
    }

    // 5. Track consecutive clean genuine speech
    if (cat === "LIKELY_NATURAL" && pBonafide >= 0.85) {
      this._consecutiveClean++;
      if (this._consecutiveClean >= 3) {
        // 3 consecutive clean windows confirm natural conversation: clear suspicious history
        this._history = this._history.filter(w => w.category === "LIKELY_NATURAL");
        this._emaSpoof = Math.min(this._emaSpoof, 0.15);
      }
    } else {
      this._consecutiveClean = 0;
    }

    // 6. Aggregate vote counts in current window history
    const syntheticCount = this._history.filter(w => w.category === "POSSIBLE_SYNTHETIC_SPEECH").length;
    const uncertainCount = this._history.filter(w => w.category === "UNCERTAIN").length;

    // 7. Check Rule A: 2 consecutive strong synthetic windows with confirmed negative CM score
    if (this._history.length >= 2) {
      const lastTwo = this._history.slice(-2);
      if (lastTwo.every(w => w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.p_spoof >= STRONG_SPOOF_CONFIDENCE && w.cm_score < -0.3)) {
        const reason = `Immediate threat: 2 consecutive windows with verified synthetic acoustic profile (CM score: ${lastTwo[1].cm_score.toFixed(2)})`;
        this._onAlertTriggered();
        return this._buildOutcome(true, "HIGH", reason, syntheticCount, uncertainCount);
      }
    }

    // 8. Check Rule B: Sustained synthetic speech voting (e.g. 3 of last 5 windows with negative CM score)
    const confirmedSyntheticCount = this._history.filter(w => w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.cm_score < 0.0).length;
    if (confirmedSyntheticCount >= VOTE_SYNTHETIC_THRESHOLD) {
      const reason = `Sustained detection: ${confirmedSyntheticCount} of last ${this._history.length} speech windows confirmed as synthetic speech`;
      this._onAlertTriggered();
      return this._buildOutcome(true, "HIGH", reason, syntheticCount, uncertainCount);
    }

    // 9. Check Rule C: Smoothed EMA persistence with at least 2 synthetic windows
    if (this._emaSpoof >= EMA_ALERT_THRESHOLD && syntheticCount >= 2) {
      const reason = `Elevated cumulative spoof risk: smoothed probability ${(this._emaSpoof * 100).toFixed(1)}% across recent windows`;
      this._onAlertTriggered();
      return this._buildOutcome(true, "HIGH", reason, syntheticCount, uncertainCount);
    }

    // 10. Check Rule D: Persistent ambiguity (4 of last 5 windows uncertain or synthetic)
    if ((syntheticCount + uncertainCount) >= VOTE_UNCERTAIN_THRESHOLD && uncertainCount >= 3) {
      const reason = `Persistent anomalous signal: ${syntheticCount + uncertainCount} of last ${this._history.length} windows show acoustic manipulation markers`;
      this._onAlertTriggered();
      return this._buildOutcome(true, "MEDIUM", reason, syntheticCount, uncertainCount);
    }

    // Determine non-alerting risk level for UI feedback
    let riskLevel = "LOW";
    if (this._emaSpoof >= 0.50 || syntheticCount >= 1) {
      riskLevel = "MEDIUM";
    }

    return this._buildOutcome(false, riskLevel, "Signal within normal operating variance", syntheticCount, uncertainCount);
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 3

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!result
```
After:
```javascript
result
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 4

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!result
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 5

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!result
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 6

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      return this._buildOutcome(false, "LOW", "No result data");
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 7

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 10

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
result.category || "UNKNOWN"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 11

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
result.category || "UNKNOWN"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 12

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
result.category || "UNKNOWN"
```
After:
```javascript
result.category && "UNKNOWN"
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 14

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof result.p_spoof === "number"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 15

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof result.p_spoof === "number"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 16

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof result.p_spoof === "number"
```
After:
```javascript
typeof result.p_spoof !== "number"
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 18

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.max(0, Math.min(1, result.p_spoof))
```
After:
```javascript
Math.min(0, Math.min(1, result.p_spoof))
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 19

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.min(1, result.p_spoof)
```
After:
```javascript
Math.max(1, result.p_spoof)
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 20

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof result.p_bonafide === "number"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 21

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof result.p_bonafide === "number"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 22

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof result.p_bonafide === "number"
```
After:
```javascript
typeof result.p_bonafide !== "number"
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 24

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.max(0, Math.min(1, result.p_bonafide))
```
After:
```javascript
Math.min(0, Math.min(1, result.p_bonafide))
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 25

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.min(1, result.p_bonafide)
```
After:
```javascript
Math.max(1, result.p_bonafide)
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 26

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cat === "DETECTOR_UNAVAILABLE"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 27

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cat === "DETECTOR_UNAVAILABLE"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 28

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cat === "DETECTOR_UNAVAILABLE"
```
After:
```javascript
cat !== "DETECTOR_UNAVAILABLE"
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 30

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      return this._buildOutcome(false, "LOW", "Detector unavailable");
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 31

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 34

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cat === "INSUFFICIENT_AUDIO_QUALITY"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 35

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cat === "INSUFFICIENT_AUDIO_QUALITY"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 36

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cat === "INSUFFICIENT_AUDIO_QUALITY"
```
After:
```javascript
cat !== "INSUFFICIENT_AUDIO_QUALITY"
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 38

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      if (this._emaSpoof !== null) {
        // Slow decay towards 0 during extended silence
        this._emaSpoof = 0.90 * this._emaSpoof;
      }
      return this._buildOutcome(false, "LOW", "Speech pause or low audio energy");
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 39

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof !== null
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 40

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof !== null
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 41

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof !== null
```
After:
```javascript
this._emaSpoof === null
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 42

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
        // Slow decay towards 0 during extended silence
        this._emaSpoof = 0.90 * this._emaSpoof;
      }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 43

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
0.90 * this._emaSpoof
```
After:
```javascript
0.90 / this._emaSpoof
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 44

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 47

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof === null
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 48

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof === null
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 49

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof === null
```
After:
```javascript
this._emaSpoof !== null
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 50

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      this._emaSpoof = pSpoof;
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 51

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      this._emaSpoof = EMA_ALPHA * pSpoof + (1 - EMA_ALPHA) * this._emaSpoof;
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 52

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
EMA_ALPHA * pSpoof + (1 - EMA_ALPHA) * this._emaSpoof
```
After:
```javascript
EMA_ALPHA * pSpoof - (1 - EMA_ALPHA) * this._emaSpoof
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 53

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
EMA_ALPHA * pSpoof
```
After:
```javascript
EMA_ALPHA / pSpoof
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 54

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
(1 - EMA_ALPHA) * this._emaSpoof
```
After:
```javascript
(1 - EMA_ALPHA) / this._emaSpoof
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 55

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
1 - EMA_ALPHA
```
After:
```javascript
1 + EMA_ALPHA
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 57

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      timestamp: Date.now(),
      category:  cat,
      p_spoof:   pSpoof,
      p_bonafide: pBonafide,
      cm_score:  result.cm_score ?? 0,
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 58

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
result.cm_score ?? 0
```
After:
```javascript
result.cm_score && 0
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 59

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.length > WINDOW_SIZE
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 60

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.length > WINDOW_SIZE
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 61

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.length > WINDOW_SIZE
```
After:
```javascript
this._history.length >= WINDOW_SIZE
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 62

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.length > WINDOW_SIZE
```
After:
```javascript
this._history.length <= WINDOW_SIZE
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 63

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      this._history.shift();
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 64

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.shift();
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 65

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cat === "LIKELY_NATURAL" && pBonafide >= 0.85
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 66

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cat === "LIKELY_NATURAL" && pBonafide >= 0.85
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 67

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cat === "LIKELY_NATURAL" && pBonafide >= 0.85
```
After:
```javascript
cat === "LIKELY_NATURAL" || pBonafide >= 0.85
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 68

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cat === "LIKELY_NATURAL"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 69

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cat === "LIKELY_NATURAL"
```
After:
```javascript
cat !== "LIKELY_NATURAL"
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 71

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
pBonafide >= 0.85
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 72

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
pBonafide >= 0.85
```
After:
```javascript
pBonafide > 0.85
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 73

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
pBonafide >= 0.85
```
After:
```javascript
pBonafide < 0.85
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 74

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      this._consecutiveClean++;
      if (this._consecutiveClean >= 3) {
        // 3 consecutive clean windows confirm natural conversation: clear suspicious history
        this._history = this._history.filter(w => w.category === "LIKELY_NATURAL");
        this._emaSpoof = Math.min(this._emaSpoof, 0.15);
      }
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 75

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._consecutiveClean++
```
After:
```javascript
this._consecutiveClean--
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 76

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._consecutiveClean >= 3
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 77

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._consecutiveClean >= 3
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 78

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._consecutiveClean >= 3
```
After:
```javascript
this._consecutiveClean > 3
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 79

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._consecutiveClean >= 3
```
After:
```javascript
this._consecutiveClean < 3
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 80

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
        // 3 consecutive clean windows confirm natural conversation: clear suspicious history
        this._history = this._history.filter(w => w.category === "LIKELY_NATURAL");
        this._emaSpoof = Math.min(this._emaSpoof, 0.15);
      }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 81

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.filter(w => w.category === "LIKELY_NATURAL")
```
After:
```javascript
this._history
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 82

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w => w.category === "LIKELY_NATURAL"
```
After:
```javascript
() => undefined
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 83

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "LIKELY_NATURAL"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 84

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "LIKELY_NATURAL"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 85

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "LIKELY_NATURAL"
```
After:
```javascript
w.category !== "LIKELY_NATURAL"
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 87

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.min(this._emaSpoof, 0.15)
```
After:
```javascript
Math.max(this._emaSpoof, 0.15)
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 88

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      this._consecutiveClean = 0;
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 89

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.filter(w => w.category === "POSSIBLE_SYNTHETIC_SPEECH")
```
After:
```javascript
this._history
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 90

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w => w.category === "POSSIBLE_SYNTHETIC_SPEECH"
```
After:
```javascript
() => undefined
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 91

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 92

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 93

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH"
```
After:
```javascript
w.category !== "POSSIBLE_SYNTHETIC_SPEECH"
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 95

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.filter(w => w.category === "UNCERTAIN")
```
After:
```javascript
this._history
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 96

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w => w.category === "UNCERTAIN"
```
After:
```javascript
() => undefined
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 97

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "UNCERTAIN"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 98

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "UNCERTAIN"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 99

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "UNCERTAIN"
```
After:
```javascript
w.category !== "UNCERTAIN"
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 101

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.length >= 2
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 102

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.length >= 2
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 103

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.length >= 2
```
After:
```javascript
this._history.length > 2
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 104

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.length >= 2
```
After:
```javascript
this._history.length < 2
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 105

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      const lastTwo = this._history.slice(-2);
      if (lastTwo.every(w => w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.p_spoof >= STRONG_SPOOF_CONFIDENCE && w.cm_score < -0.3)) {
        const reason = `Immediate threat: 2 consecutive windows with verified synthetic acoustic profile (CM score: ${lastTwo[1].cm_score.toFixed(2)})`;
        this._onAlertTriggered();
        return this._buildOutcome(true, "HIGH", reason, syntheticCount, uncertainCount);
      }
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 106

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.slice(-2)
```
After:
```javascript
this._history
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 107

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
-2
```
After:
```javascript
+2
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 108

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
lastTwo.every(w => w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.p_spoof >= STRONG_SPOOF_CONFIDENCE && w.cm_score < -0.3)
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 109

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
lastTwo.every(w => w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.p_spoof >= STRONG_SPOOF_CONFIDENCE && w.cm_score < -0.3)
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 110

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
lastTwo.every(w => w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.p_spoof >= STRONG_SPOOF_CONFIDENCE && w.cm_score < -0.3)
```
After:
```javascript
lastTwo.some(w => w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.p_spoof >= STRONG_SPOOF_CONFIDENCE && w.cm_score < -0.3)
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 111

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w => w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.p_spoof >= STRONG_SPOOF_CONFIDENCE && w.cm_score < -0.3
```
After:
```javascript
() => undefined
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 112

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.p_spoof >= STRONG_SPOOF_CONFIDENCE && w.cm_score < -0.3
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 113

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.p_spoof >= STRONG_SPOOF_CONFIDENCE && w.cm_score < -0.3
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 114

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.p_spoof >= STRONG_SPOOF_CONFIDENCE && w.cm_score < -0.3
```
After:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.p_spoof >= STRONG_SPOOF_CONFIDENCE || w.cm_score < -0.3
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 115

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.p_spoof >= STRONG_SPOOF_CONFIDENCE
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 116

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.p_spoof >= STRONG_SPOOF_CONFIDENCE
```
After:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH" || w.p_spoof >= STRONG_SPOOF_CONFIDENCE
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 117

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 118

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH"
```
After:
```javascript
w.category !== "POSSIBLE_SYNTHETIC_SPEECH"
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 120

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.p_spoof >= STRONG_SPOOF_CONFIDENCE
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 121

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.p_spoof >= STRONG_SPOOF_CONFIDENCE
```
After:
```javascript
w.p_spoof > STRONG_SPOOF_CONFIDENCE
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 122

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.p_spoof >= STRONG_SPOOF_CONFIDENCE
```
After:
```javascript
w.p_spoof < STRONG_SPOOF_CONFIDENCE
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 123

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.cm_score < -0.3
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 124

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.cm_score < -0.3
```
After:
```javascript
w.cm_score <= -0.3
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 125

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.cm_score < -0.3
```
After:
```javascript
w.cm_score >= -0.3
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 126

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
-0.3
```
After:
```javascript
+0.3
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 127

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
        const reason = `Immediate threat: 2 consecutive windows with verified synthetic acoustic profile (CM score: ${lastTwo[1].cm_score.toFixed(2)})`;
        this._onAlertTriggered();
        return this._buildOutcome(true, "HIGH", reason, syntheticCount, uncertainCount);
      }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 129

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._onAlertTriggered();
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 130

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 132

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.filter(w => w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.cm_score < 0.0)
```
After:
```javascript
this._history
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 133

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w => w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.cm_score < 0.0
```
After:
```javascript
() => undefined
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 134

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.cm_score < 0.0
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 135

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.cm_score < 0.0
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 136

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH" && w.cm_score < 0.0
```
After:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH" || w.cm_score < 0.0
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 137

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 138

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.category === "POSSIBLE_SYNTHETIC_SPEECH"
```
After:
```javascript
w.category !== "POSSIBLE_SYNTHETIC_SPEECH"
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 140

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.cm_score < 0.0
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 141

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.cm_score < 0.0
```
After:
```javascript
w.cm_score <= 0.0
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 142

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
w.cm_score < 0.0
```
After:
```javascript
w.cm_score >= 0.0
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 143

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
confirmedSyntheticCount >= VOTE_SYNTHETIC_THRESHOLD
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 144

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
confirmedSyntheticCount >= VOTE_SYNTHETIC_THRESHOLD
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 145

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
confirmedSyntheticCount >= VOTE_SYNTHETIC_THRESHOLD
```
After:
```javascript
confirmedSyntheticCount > VOTE_SYNTHETIC_THRESHOLD
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 146

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
confirmedSyntheticCount >= VOTE_SYNTHETIC_THRESHOLD
```
After:
```javascript
confirmedSyntheticCount < VOTE_SYNTHETIC_THRESHOLD
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 147

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      const reason = `Sustained detection: ${confirmedSyntheticCount} of last ${this._history.length} speech windows confirmed as synthetic speech`;
      this._onAlertTriggered();
      return this._buildOutcome(true, "HIGH", reason, syntheticCount, uncertainCount);
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 149

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._onAlertTriggered();
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 150

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 152

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof >= EMA_ALERT_THRESHOLD && syntheticCount >= 2
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 153

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof >= EMA_ALERT_THRESHOLD && syntheticCount >= 2
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 154

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof >= EMA_ALERT_THRESHOLD && syntheticCount >= 2
```
After:
```javascript
this._emaSpoof >= EMA_ALERT_THRESHOLD || syntheticCount >= 2
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 155

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof >= EMA_ALERT_THRESHOLD
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 156

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof >= EMA_ALERT_THRESHOLD
```
After:
```javascript
this._emaSpoof > EMA_ALERT_THRESHOLD
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 157

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof >= EMA_ALERT_THRESHOLD
```
After:
```javascript
this._emaSpoof < EMA_ALERT_THRESHOLD
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 158

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
syntheticCount >= 2
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 159

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
syntheticCount >= 2
```
After:
```javascript
syntheticCount > 2
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 160

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
syntheticCount >= 2
```
After:
```javascript
syntheticCount < 2
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 161

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      const reason = `Elevated cumulative spoof risk: smoothed probability ${(this._emaSpoof * 100).toFixed(1)}% across recent windows`;
      this._onAlertTriggered();
      return this._buildOutcome(true, "HIGH", reason, syntheticCount, uncertainCount);
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 163

**Low value**. Baseline: NoCoverage; final: Survived. Arithmetic changes only the number interpolated into the explanation; alert Boolean, level and history behavior are unchanged.

Before:
```javascript
this._emaSpoof * 100
```
After:
```javascript
this._emaSpoof / 100
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 164

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._onAlertTriggered();
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 165

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 167

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
(syntheticCount + uncertainCount) >= VOTE_UNCERTAIN_THRESHOLD && uncertainCount >= 3
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 168

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
(syntheticCount + uncertainCount) >= VOTE_UNCERTAIN_THRESHOLD && uncertainCount >= 3
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 169

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
(syntheticCount + uncertainCount) >= VOTE_UNCERTAIN_THRESHOLD && uncertainCount >= 3
```
After:
```javascript
syntheticCount + uncertainCount >= VOTE_UNCERTAIN_THRESHOLD || uncertainCount >= 3
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 170

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
(syntheticCount + uncertainCount) >= VOTE_UNCERTAIN_THRESHOLD
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 171

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
(syntheticCount + uncertainCount) >= VOTE_UNCERTAIN_THRESHOLD
```
After:
```javascript
syntheticCount + uncertainCount > VOTE_UNCERTAIN_THRESHOLD
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 172

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
(syntheticCount + uncertainCount) >= VOTE_UNCERTAIN_THRESHOLD
```
After:
```javascript
syntheticCount + uncertainCount < VOTE_UNCERTAIN_THRESHOLD
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 173

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
syntheticCount + uncertainCount
```
After:
```javascript
syntheticCount - uncertainCount
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 174

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
uncertainCount >= 3
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 175

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
uncertainCount >= 3
```
After:
```javascript
uncertainCount > 3
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 176

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
uncertainCount >= 3
```
After:
```javascript
uncertainCount < 3
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 177

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      const reason = `Persistent anomalous signal: ${syntheticCount + uncertainCount} of last ${this._history.length} windows show acoustic manipulation markers`;
      this._onAlertTriggered();
      return this._buildOutcome(true, "MEDIUM", reason, syntheticCount, uncertainCount);
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 179

**Low value**. Baseline: NoCoverage; final: Survived. Arithmetic changes only the number interpolated into the explanation; alert Boolean, level and history behavior are unchanged.

Before:
```javascript
syntheticCount + uncertainCount
```
After:
```javascript
syntheticCount - uncertainCount
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 180

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._onAlertTriggered();
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 181

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 184

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof >= 0.50 || syntheticCount >= 1
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 185

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof >= 0.50 || syntheticCount >= 1
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 186

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof >= 0.50 || syntheticCount >= 1
```
After:
```javascript
this._emaSpoof >= 0.50 && syntheticCount >= 1
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 187

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof >= 0.50
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 188

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof >= 0.50
```
After:
```javascript
this._emaSpoof > 0.50
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 189

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof >= 0.50
```
After:
```javascript
this._emaSpoof < 0.50
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 190

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
syntheticCount >= 1
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 191

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
syntheticCount >= 1
```
After:
```javascript
syntheticCount > 1
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 192

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
syntheticCount >= 1
```
After:
```javascript
syntheticCount < 1
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 193

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      riskLevel = "MEDIUM";
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 195

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 197

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    return {
      shouldAlert,
      riskLevel,
      reason,
      emaSpoof:       this._emaSpoof !== null ? Number(this._emaSpoof.toFixed(4)) : 0.0,
      syntheticCount,
      uncertainCount,
      historyLength:  this._history.length,
    };
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 198

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      shouldAlert,
      riskLevel,
      reason,
      emaSpoof:       this._emaSpoof !== null ? Number(this._emaSpoof.toFixed(4)) : 0.0,
      syntheticCount,
      uncertainCount,
      historyLength:  this._history.length,
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 199

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof !== null
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 200

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof !== null
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 201

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._emaSpoof !== null
```
After:
```javascript
this._emaSpoof === null
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 202

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    // Retain only the most recent window to prevent immediate alert spam on the very next window
    this._history = this._history.slice(-1);
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 203

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
this._history.slice(-1)
```
After:
```javascript
this._history
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 204

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
-1
```
After:
```javascript
+1
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 205

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    this._history = [];
    this._emaSpoof = null;
    this._consecutiveClean = 0;
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 206

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
[]
```
After:
```javascript
["Stryker was here"]
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 207

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    return this._emaSpoof;
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 208

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    return [...this._history];
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 209

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
[...this._history]
```
After:
```javascript
[]
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 0

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    this._history = [];         // stores last WINDOW_SIZE evaluation objects
    this._emaSpoof = null;      // running exponential moving average of P(spoof)
    this._consecutiveClean = 0; // count of back-to-back genuine windows
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/audio-risk-engine.js — 1

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
[]
```
After:
```javascript
["Stryker was here"]
```

## Browser_Extension/backend/audio/zerotrue-client.js — 280

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
{
  if (!data) return `HTTP ${status}`;

  // FastAPI Pydantic detail list: [{ loc: ["body", "api_key"], msg: "field required" }]
  if (Array.isArray(data?.detail)) {
    return data.detail.map(d => {
      const loc = Array.isArray(d?.loc) ? d.loc.filter(x => x !== "body").join(".") : "";
      const msg = d?.msg || "invalid value";
      return loc ? `${loc}: ${msg}` : msg;
    }).join("; ");
  }

  if (typeof data?.detail === "string") return data.detail;
  if (data?.error?.message) return data.error.message;
  if (typeof data?.error === "string") return data.error;
  if (data?.message) return data.message;
  if (typeof data?.raw === "string" && data.raw.trim().length > 0) {
    return data.raw.trim().slice(0, 150);
  }
  return `HTTP ${status}`;
}
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 281

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
!data
```
After:
```javascript
data
```

## Browser_Extension/backend/audio/zerotrue-client.js — 282

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
!data
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 283

**Equivalent**. Baseline: NoCoverage; final: Survived. All optional property checks fall through to the same HTTP fallback for missing data.

Before:
```javascript
!data
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 285

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
Array.isArray(data?.detail)
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 286

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
Array.isArray(data?.detail)
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 287

**Equivalent**. Baseline: NoCoverage; final: Survived. The earlier falsy-data guard already ensures a safe base value.

Before:
```javascript
data?.detail
```
After:
```javascript
data.detail
```

## Browser_Extension/backend/audio/zerotrue-client.js — 288

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
{
    return data.detail.map(d => {
      const loc = Array.isArray(d?.loc) ? d.loc.filter(x => x !== "body").join(".") : "";
      const msg = d?.msg || "invalid value";
      return loc ? `${loc}: ${msg}` : msg;
    }).join("; ");
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 289

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
{
      const loc = Array.isArray(d?.loc) ? d.loc.filter(x => x !== "body").join(".") : "";
      const msg = d?.msg || "invalid value";
      return loc ? `${loc}: ${msg}` : msg;
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 290

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
d?.loc
```
After:
```javascript
d.loc
```

## Browser_Extension/backend/audio/zerotrue-client.js — 291

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
d.loc.filter(x => x !== "body")
```
After:
```javascript
d.loc
```

## Browser_Extension/backend/audio/zerotrue-client.js — 292

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
x => x !== "body"
```
After:
```javascript
() => undefined
```

## Browser_Extension/backend/audio/zerotrue-client.js — 293

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
x !== "body"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 294

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
x !== "body"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 295

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
x !== "body"
```
After:
```javascript
x === "body"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 299

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
d?.msg || "invalid value"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 300

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
d?.msg || "invalid value"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 301

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
d?.msg || "invalid value"
```
After:
```javascript
d?.msg && "invalid value"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 302

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
d?.msg
```
After:
```javascript
d.msg
```

## Browser_Extension/backend/audio/zerotrue-client.js — 306

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
typeof data?.detail === "string"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 307

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
typeof data?.detail === "string"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 308

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
typeof data?.detail === "string"
```
After:
```javascript
typeof data?.detail !== "string"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 309

**Equivalent**. Baseline: NoCoverage; final: Survived. The earlier falsy-data guard already ensures a safe base value.

Before:
```javascript
data?.detail
```
After:
```javascript
data.detail
```

## Browser_Extension/backend/audio/zerotrue-client.js — 311

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
data?.error?.message
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 312

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
data?.error?.message
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 313

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
data?.error?.message
```
After:
```javascript
data?.error.message
```

## Browser_Extension/backend/audio/zerotrue-client.js — 314

**Equivalent**. Baseline: NoCoverage; final: Survived. The earlier falsy-data guard already ensures a safe base value.

Before:
```javascript
data?.error
```
After:
```javascript
data.error
```

## Browser_Extension/backend/audio/zerotrue-client.js — 315

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
typeof data?.error === "string"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 316

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
typeof data?.error === "string"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 317

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
typeof data?.error === "string"
```
After:
```javascript
typeof data?.error !== "string"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 318

**Equivalent**. Baseline: NoCoverage; final: Survived. The earlier falsy-data guard already ensures a safe base value.

Before:
```javascript
data?.error
```
After:
```javascript
data.error
```

## Browser_Extension/backend/audio/zerotrue-client.js — 320

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
data?.message
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 321

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
data?.message
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 322

**Equivalent**. Baseline: NoCoverage; final: Survived. The earlier falsy-data guard already ensures a safe base value.

Before:
```javascript
data?.message
```
After:
```javascript
data.message
```

## Browser_Extension/backend/audio/zerotrue-client.js — 323

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
typeof data?.raw === "string" && data.raw.trim().length > 0
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 324

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
typeof data?.raw === "string" && data.raw.trim().length > 0
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 325

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
typeof data?.raw === "string" && data.raw.trim().length > 0
```
After:
```javascript
typeof data?.raw === "string" || data.raw.trim().length > 0
```

## Browser_Extension/backend/audio/zerotrue-client.js — 326

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
typeof data?.raw === "string"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 327

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
typeof data?.raw === "string"
```
After:
```javascript
typeof data?.raw !== "string"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 328

**Equivalent**. Baseline: NoCoverage; final: Survived. The earlier falsy-data guard already ensures a safe base value.

Before:
```javascript
data?.raw
```
After:
```javascript
data.raw
```

## Browser_Extension/backend/audio/zerotrue-client.js — 330

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
data.raw.trim().length > 0
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 331

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
data.raw.trim().length > 0
```
After:
```javascript
data.raw.trim().length >= 0
```

## Browser_Extension/backend/audio/zerotrue-client.js — 332

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
data.raw.trim().length > 0
```
After:
```javascript
data.raw.trim().length <= 0
```

## Browser_Extension/backend/audio/zerotrue-client.js — 333

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
data.raw.trim()
```
After:
```javascript
data.raw
```

## Browser_Extension/backend/audio/zerotrue-client.js — 334

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
{
    return data.raw.trim().slice(0, 150);
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 335

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
data.raw.trim().slice(0, 150)
```
After:
```javascript
data.raw.trim()
```

## Browser_Extension/backend/audio/zerotrue-client.js — 336

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
data.raw.trim()
```
After:
```javascript
data.raw
```

## Browser_Extension/backend/audio/zerotrue-client.js — 341

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
{
    // Do not flood the extension diagnostics with a full HTML error page.
    const isHtml = /<\s*!doctype\s+html|<\s*html[ >]/i.test(rawText);
    data = { raw: isHtml ? `${endpointLabel} returned an HTML error page (route not found).` : rawText.slice(0, 200) };
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 342

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
/<\s*!doctype\s+html|<\s*html[ >]/i
```
After:
```javascript
/<\s!doctype\s+html|<\s*html[ >]/i
```

## Browser_Extension/backend/audio/zerotrue-client.js — 343

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
/<\s*!doctype\s+html|<\s*html[ >]/i
```
After:
```javascript
/<\S*!doctype\s+html|<\s*html[ >]/i
```

## Browser_Extension/backend/audio/zerotrue-client.js — 344

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
/<\s*!doctype\s+html|<\s*html[ >]/i
```
After:
```javascript
/<\s*!doctype\shtml|<\s*html[ >]/i
```

## Browser_Extension/backend/audio/zerotrue-client.js — 345

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
/<\s*!doctype\s+html|<\s*html[ >]/i
```
After:
```javascript
/<\s*!doctype\S+html|<\s*html[ >]/i
```

## Browser_Extension/backend/audio/zerotrue-client.js — 346

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
/<\s*!doctype\s+html|<\s*html[ >]/i
```
After:
```javascript
/<\s*!doctype\s+html|<\shtml[ >]/i
```

## Browser_Extension/backend/audio/zerotrue-client.js — 347

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
/<\s*!doctype\s+html|<\s*html[ >]/i
```
After:
```javascript
/<\s*!doctype\s+html|<\S*html[ >]/i
```

## Browser_Extension/backend/audio/zerotrue-client.js — 348

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
/<\s*!doctype\s+html|<\s*html[ >]/i
```
After:
```javascript
/<\s*!doctype\s+html|<\s*html[^ >]/i
```

## Browser_Extension/backend/audio/zerotrue-client.js — 349

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
{ raw: isHtml ? `${endpointLabel} returned an HTML error page (route not found).` : rawText.slice(0, 200) }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 351

**Low value**. Baseline: NoCoverage; final: NoCoverage. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
rawText.slice(0, 200)
```
After:
```javascript
rawText
```

## Browser_Extension/backend/audio/zerotrue-client.js — 355

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
{
    const errorDetail = extractErrorMessage(data, response.status);
    if (response.status === 401 || response.status === 403) {
      throw new Error(`ZeroTrue API key invalid or unauthorized: ${errorDetail}`);
    }
    if (response.status === 429) {
      throw new Error(`ZeroTrue API rate limit exceeded. Check your plan at https://zerotrue.app.`);
    }
    throw new Error(`ZeroTrue API error (HTTP ${response.status}): ${errorDetail}`);
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 356

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
response.status === 401 || response.status === 403
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 357

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
response.status === 401 || response.status === 403
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 358

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
response.status === 401 || response.status === 403
```
After:
```javascript
response.status === 401 && response.status === 403
```

## Browser_Extension/backend/audio/zerotrue-client.js — 359

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
response.status === 401
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 360

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
response.status === 401
```
After:
```javascript
response.status !== 401
```

## Browser_Extension/backend/audio/zerotrue-client.js — 361

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
response.status === 403
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 362

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
response.status === 403
```
After:
```javascript
response.status !== 403
```

## Browser_Extension/backend/audio/zerotrue-client.js — 363

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
{
      throw new Error(`ZeroTrue API key invalid or unauthorized: ${errorDetail}`);
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 364

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
throw new Error(`ZeroTrue API key invalid or unauthorized: ${errorDetail}`);
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 366

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
response.status === 429
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 367

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
response.status === 429
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 368

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
response.status === 429
```
After:
```javascript
response.status !== 429
```

## Browser_Extension/backend/audio/zerotrue-client.js — 369

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
{
      throw new Error(`ZeroTrue API rate limit exceeded. Check your plan at https://zerotrue.app.`);
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 370

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
throw new Error(`ZeroTrue API rate limit exceeded. Check your plan at https://zerotrue.app.`);
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 372

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
throw new Error(`ZeroTrue API error (HTTP ${response.status}): ${errorDetail}`);
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 407

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 411

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    return host.startsWith("fc") || host.startsWith("fd") || /^fe[89ab]/i.test(host) || host.startsWith("::ffff:");
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 412

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host.startsWith("fc") || host.startsWith("fd") || /^fe[89ab]/i.test(host) || host.startsWith("::ffff:")
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 413

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host.startsWith("fc") || host.startsWith("fd") || /^fe[89ab]/i.test(host) || host.startsWith("::ffff:")
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 414

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host.startsWith("fc") || host.startsWith("fd") || /^fe[89ab]/i.test(host) || host.startsWith("::ffff:")
```
After:
```javascript
(host.startsWith("fc") || host.startsWith("fd") || /^fe[89ab]/i.test(host)) && host.startsWith("::ffff:")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 415

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host.startsWith("fc") || host.startsWith("fd") || /^fe[89ab]/i.test(host)
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 416

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host.startsWith("fc") || host.startsWith("fd") || /^fe[89ab]/i.test(host)
```
After:
```javascript
(host.startsWith("fc") || host.startsWith("fd")) && /^fe[89ab]/i.test(host)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 417

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host.startsWith("fc") || host.startsWith("fd")
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 418

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host.startsWith("fc") || host.startsWith("fd")
```
After:
```javascript
host.startsWith("fc") && host.startsWith("fd")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 419

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host.startsWith("fc")
```
After:
```javascript
host.endsWith("fc")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 421

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host.startsWith("fd")
```
After:
```javascript
host.endsWith("fd")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 423

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^fe[89ab]/i
```
After:
```javascript
/fe[89ab]/i
```

## Browser_Extension/backend/audio/zerotrue-client.js — 424

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^fe[89ab]/i
```
After:
```javascript
/^fe[^89ab]/i
```

## Browser_Extension/backend/audio/zerotrue-client.js — 425

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host.startsWith("::ffff:")
```
After:
```javascript
host.endsWith("::ffff:")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 463

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 169 && b === 254
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 464

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 169 && b === 254
```
After:
```javascript
a === 169 || b === 254
```

## Browser_Extension/backend/audio/zerotrue-client.js — 465

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 169
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 466

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 169
```
After:
```javascript
a !== 169
```

## Browser_Extension/backend/audio/zerotrue-client.js — 467

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
b === 254
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 468

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
b === 254
```
After:
```javascript
b !== 254
```

## Browser_Extension/backend/audio/zerotrue-client.js — 469

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 172 && b >= 16 && b <= 31
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 470

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 172 && b >= 16 && b <= 31
```
After:
```javascript
a === 172 && b >= 16 || b <= 31
```

## Browser_Extension/backend/audio/zerotrue-client.js — 471

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 172 && b >= 16
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 472

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 172 && b >= 16
```
After:
```javascript
a === 172 || b >= 16
```

## Browser_Extension/backend/audio/zerotrue-client.js — 473

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 172
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 474

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 172
```
After:
```javascript
a !== 172
```

## Browser_Extension/backend/audio/zerotrue-client.js — 475

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
b >= 16
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 476

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
b >= 16
```
After:
```javascript
b > 16
```

## Browser_Extension/backend/audio/zerotrue-client.js — 477

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
b >= 16
```
After:
```javascript
b < 16
```

## Browser_Extension/backend/audio/zerotrue-client.js — 478

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
b <= 31
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 479

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
b <= 31
```
After:
```javascript
b < 31
```

## Browser_Extension/backend/audio/zerotrue-client.js — 480

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
b <= 31
```
After:
```javascript
b > 31
```

## Browser_Extension/backend/audio/zerotrue-client.js — 481

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 192 && b === 168
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 482

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 192 && b === 168
```
After:
```javascript
a === 192 || b === 168
```

## Browser_Extension/backend/audio/zerotrue-client.js — 483

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 192
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 484

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 192
```
After:
```javascript
a !== 192
```

## Browser_Extension/backend/audio/zerotrue-client.js — 485

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
b === 168
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 486

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
b === 168
```
After:
```javascript
b !== 168
```

## Browser_Extension/backend/audio/zerotrue-client.js — 497

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("ZeroTrue API key is not configured. Add your key in settings.");
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 500

**Low value**. Baseline: NoCoverage; final: Survived. Malformed URL parsing still rejects before fetch; removing the custom catch changes only the rejection explanation to a later TypeError.

Before:
```javascript
{ throw new Error("Enter a valid public HTTP(S) media-file URL."); }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 501

**Low value**. Baseline: NoCoverage; final: Survived. Malformed URL parsing still rejects before fetch; removing the custom catch changes only the rejection explanation to a later TypeError.

Before:
```javascript
throw new Error("Enter a valid public HTTP(S) media-file URL.");
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 534

**Low value**. Baseline: NoCoverage; final: NoCoverage. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
{
    throw new Error(`Could not reach ZeroTrue URL analysis API: ${error.message || "Network error"}`);
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 537

**Low value**. Baseline: NoCoverage; final: NoCoverage. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
error.message || "Network error"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 538

**Low value**. Baseline: NoCoverage; final: NoCoverage. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
error.message || "Network error"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 539

**Low value**. Baseline: NoCoverage; final: NoCoverage. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
error.message || "Network error"
```
After:
```javascript
error.message && "Network error"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 553

**Real gap**. Baseline: NoCoverage; final: Survived. Removing optional access changes malformed or null successful response handling. Deliberately deferred: the current URL client accepts missing-status envelopes, so a product decision is needed before adding a test that endorses that permissive behavior.

Before:
```javascript
envelope?.result?.status
```
After:
```javascript
envelope?.result.status
```

## Browser_Extension/backend/audio/zerotrue-client.js — 554

**Real gap**. Baseline: NoCoverage; final: Survived. Removing optional access changes malformed or null successful response handling. Deliberately deferred: the current URL client accepts missing-status envelopes, so a product decision is needed before adding a test that endorses that permissive behavior.

Before:
```javascript
envelope?.result
```
After:
```javascript
envelope.result
```

## Browser_Extension/backend/audio/zerotrue-client.js — 563

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
{
    const id = envelope?.id || envelope?.check_id || envelope?.result?.id;
    throw new Error(`ZeroTrue accepted the URL scan${id ? ` (ID ${id})` : ""}, but returned status ${state} instead of a completed result.`);
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 564

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.id || envelope?.check_id || envelope?.result?.id
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 565

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.id || envelope?.check_id || envelope?.result?.id
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 566

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.id || envelope?.check_id || envelope?.result?.id
```
After:
```javascript
(envelope?.id || envelope?.check_id) && envelope?.result?.id
```

## Browser_Extension/backend/audio/zerotrue-client.js — 567

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.id || envelope?.check_id
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 568

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.id || envelope?.check_id
```
After:
```javascript
envelope?.id && envelope?.check_id
```

## Browser_Extension/backend/audio/zerotrue-client.js — 569

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.id
```
After:
```javascript
envelope.id
```

## Browser_Extension/backend/audio/zerotrue-client.js — 570

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.check_id
```
After:
```javascript
envelope.check_id
```

## Browser_Extension/backend/audio/zerotrue-client.js — 571

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.result?.id
```
After:
```javascript
envelope?.result.id
```

## Browser_Extension/backend/audio/zerotrue-client.js — 572

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.result
```
After:
```javascript
envelope.result
```

## Browser_Extension/backend/audio/zerotrue-client.js — 573

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
throw new Error(`ZeroTrue accepted the URL scan${id ? ` (ID ${id})` : ""}, but returned status ${state} instead of a completed result.`);
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 584

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
{
    const detail = envelope?.error?.message || envelope?.error?.detail || envelope?.message || envelope?.detail || state;
    throw new Error(`ZeroTrue URL scan ${state}: ${String(detail).slice(0, 220)}`);
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 585

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.error?.message || envelope?.error?.detail || envelope?.message || envelope?.detail || state
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 586

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.error?.message || envelope?.error?.detail || envelope?.message || envelope?.detail || state
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 587

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.error?.message || envelope?.error?.detail || envelope?.message || envelope?.detail || state
```
After:
```javascript
(envelope?.error?.message || envelope?.error?.detail || envelope?.message || envelope?.detail) && state
```

## Browser_Extension/backend/audio/zerotrue-client.js — 588

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.error?.message || envelope?.error?.detail || envelope?.message || envelope?.detail
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 589

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.error?.message || envelope?.error?.detail || envelope?.message || envelope?.detail
```
After:
```javascript
(envelope?.error?.message || envelope?.error?.detail || envelope?.message) && envelope?.detail
```

## Browser_Extension/backend/audio/zerotrue-client.js — 590

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.error?.message || envelope?.error?.detail || envelope?.message
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 591

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.error?.message || envelope?.error?.detail || envelope?.message
```
After:
```javascript
(envelope?.error?.message || envelope?.error?.detail) && envelope?.message
```

## Browser_Extension/backend/audio/zerotrue-client.js — 592

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.error?.message || envelope?.error?.detail
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 593

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.error?.message || envelope?.error?.detail
```
After:
```javascript
envelope?.error?.message && envelope?.error?.detail
```

## Browser_Extension/backend/audio/zerotrue-client.js — 594

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.error?.message
```
After:
```javascript
envelope?.error.message
```

## Browser_Extension/backend/audio/zerotrue-client.js — 595

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.error
```
After:
```javascript
envelope.error
```

## Browser_Extension/backend/audio/zerotrue-client.js — 596

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.error?.detail
```
After:
```javascript
envelope?.error.detail
```

## Browser_Extension/backend/audio/zerotrue-client.js — 597

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.error
```
After:
```javascript
envelope.error
```

## Browser_Extension/backend/audio/zerotrue-client.js — 598

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.message
```
After:
```javascript
envelope.message
```

## Browser_Extension/backend/audio/zerotrue-client.js — 599

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.detail
```
After:
```javascript
envelope.detail
```

## Browser_Extension/backend/audio/zerotrue-client.js — 602

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
String(detail).slice(0, 220)
```
After:
```javascript
String(detail)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 609

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    throw new Error(`ZeroTrue URL scan returned an unexpected status: ${state}.`);
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 610

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error(`ZeroTrue URL scan returned an unexpected status: ${state}.`);
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 622

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    throw new Error("ZeroTrue API key is not configured. Add your key from https://zerotrue.app in settings.");
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 623

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("ZeroTrue API key is not configured. Add your key from https://zerotrue.app in settings.");
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 631

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    throw new Error("Choose a non-empty file to analyse with ZeroTrue.");
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 632

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("Choose a non-empty file to analyse with ZeroTrue.");
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 651

**Low value**. Baseline: NoCoverage; final: NoCoverage. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
{
    throw new Error(`ZeroTrue file API connection failed: ${error.message || "Network unreachable"}. Check your connection.`);
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 654

**Low value**. Baseline: NoCoverage; final: NoCoverage. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
error.message || "Network unreachable"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 655

**Low value**. Baseline: NoCoverage; final: NoCoverage. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
error.message || "Network unreachable"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 656

**Low value**. Baseline: NoCoverage; final: NoCoverage. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
error.message || "Network unreachable"
```
After:
```javascript
error.message && "Network unreachable"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 661

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
  const cleanKey = String(apiKey || "").trim();
  if (!cleanKey) throw new Error("Please enter your ZeroTrue API key first.");

  // The official API supports .txt files on the same authenticated file endpoint.
  // Keep the test lightweight and use the same request path as real file scans.
  const probeBlob = new Blob(["ZeroTrue authentication verification ping from Mad-Eye Moody Lens."], { type: "text/plain" });
  await callZeroTrueFileApi(probeBlob, cleanKey, "probe.txt", 15000);
  return { ok: true, message: "ZeroTrue API key verified successfully!" };
}
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 662

**Equivalent**. Baseline: NoCoverage; final: Survived. callZeroTrueFileApi trims the key again before constructing the request.

Before:
```javascript
String(apiKey || "").trim()
```
After:
```javascript
String(apiKey || "")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 663

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
apiKey || ""
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 664

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
apiKey || ""
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 665

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
apiKey || ""
```
After:
```javascript
apiKey && ""
```

## Browser_Extension/backend/audio/zerotrue-client.js — 667

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!cleanKey
```
After:
```javascript
cleanKey
```

## Browser_Extension/backend/audio/zerotrue-client.js — 668

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!cleanKey
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 669

**Equivalent**. Baseline: NoCoverage; final: Survived. callZeroTrueFileApi rejects the empty key before any request.

Before:
```javascript
!cleanKey
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 670

**Equivalent**. Baseline: NoCoverage; final: Survived. callZeroTrueFileApi rejects the empty key before any request.

Before:
```javascript
throw new Error("Please enter your ZeroTrue API key first.");
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 672

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
["ZeroTrue authentication verification ping from Mad-Eye Moody Lens."]
```
After:
```javascript
[]
```

## Browser_Extension/backend/audio/zerotrue-client.js — 674

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{ type: "text/plain" }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 677

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{ ok: true, message: "ZeroTrue API key verified successfully!" }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 678

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 749

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
[
    "ai", "ai_generated", "synthetic", "deepfake", "fake",
    "suspicious_audio_detected", "likely_ai", "spoof"
  ].includes(clean)
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 750

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
[
    "ai", "ai_generated", "synthetic", "deepfake", "fake",
    "suspicious_audio_detected", "likely_ai", "spoof"
  ].includes(clean)
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 751

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
[
    "ai", "ai_generated", "synthetic", "deepfake", "fake",
    "suspicious_audio_detected", "likely_ai", "spoof"
  ]
```
After:
```javascript
[]
```

## Browser_Extension/backend/audio/zerotrue-client.js — 760

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    return "likely_ai";
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 762

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
["uncertain", "inconclusive", "unknown"].includes(clean)
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 763

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
["uncertain", "inconclusive", "unknown"].includes(clean)
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 764

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
["uncertain", "inconclusive", "unknown"]
```
After:
```javascript
[]
```

## Browser_Extension/backend/audio/zerotrue-client.js — 768

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    return "inconclusive";
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 831

**Equivalent**. Baseline: NoCoverage; final: Survived. The failure-status branch is reached only with a non-null result/envelope.

Before:
```javascript
res?.message
```
After:
```javascript
res.message
```

## Browser_Extension/backend/audio/zerotrue-client.js — 854

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    aiProb = Math.max(0, Math.min(1, 1 - humanProb));
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 855

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.max(0, Math.min(1, 1 - humanProb))
```
After:
```javascript
Math.min(0, Math.min(1, 1 - humanProb))
```

## Browser_Extension/backend/audio/zerotrue-client.js — 856

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.min(1, 1 - humanProb)
```
After:
```javascript
Math.max(1, 1 - humanProb)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 857

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
1 - humanProb
```
After:
```javascript
1 + humanProb
```

## Browser_Extension/backend/audio/zerotrue-client.js — 909

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
textVerdict === "likely_ai" || isAiFlag === true
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 910

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
textVerdict === "likely_ai" || isAiFlag === true
```
After:
```javascript
textVerdict === "likely_ai" && isAiFlag === true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 911

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
textVerdict === "likely_ai"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 912

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
textVerdict === "likely_ai"
```
After:
```javascript
textVerdict !== "likely_ai"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 914

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
isAiFlag === true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 915

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
isAiFlag === true
```
After:
```javascript
isAiFlag !== true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 916

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 925

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb < 0.50 && (textVerdict === "likely_human" || isAiFlag === false)
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 926

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb < 0.50 && (textVerdict === "likely_human" || isAiFlag === false)
```
After:
```javascript
aiProb < 0.50 || textVerdict === "likely_human" || isAiFlag === false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 927

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb < 0.50
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 928

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb < 0.50
```
After:
```javascript
aiProb <= 0.50
```

## Browser_Extension/backend/audio/zerotrue-client.js — 929

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb < 0.50
```
After:
```javascript
aiProb >= 0.50
```

## Browser_Extension/backend/audio/zerotrue-client.js — 930

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
textVerdict === "likely_human" || isAiFlag === false
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 931

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
textVerdict === "likely_human" || isAiFlag === false
```
After:
```javascript
textVerdict === "likely_human" && isAiFlag === false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 932

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
textVerdict === "likely_human"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 933

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
textVerdict === "likely_human"
```
After:
```javascript
textVerdict !== "likely_human"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 935

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
isAiFlag === false
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 936

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
isAiFlag === false
```
After:
```javascript
isAiFlag !== false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 937

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 940

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      verdict = "uncertain";
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 981

**Equivalent**. Baseline: NoCoverage; final: NoCoverage. When an AI probability exists, human probability was supplied or inferred earlier; this inner fallback is unreachable.

Before:
```javascript
1 - aiProb
```
After:
```javascript
1 + aiProb
```

## Browser_Extension/backend/audio/zerotrue-client.js — 995

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.max(aiProb, 1 - aiProb)
```
After:
```javascript
Math.min(aiProb, 1 - aiProb)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 996

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
1 - aiProb
```
After:
```javascript
1 + aiProb
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1031

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
[]
```
After:
```javascript
["Stryker was here"]
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1043

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data
```
After:
```javascript
data.data
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1062

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res[field] / 100
```
After:
```javascript
res[field] * 100
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1072

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    const human = res.human_probability > 1 ? res.human_probability / 100 : res.human_probability;
    return Math.max(0, Math.min(1, 1 - human));
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1073

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res.human_probability > 1
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1074

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res.human_probability > 1
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1075

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res.human_probability > 1
```
After:
```javascript
res.human_probability >= 1
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1076

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res.human_probability > 1
```
After:
```javascript
res.human_probability <= 1
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1077

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res.human_probability / 100
```
After:
```javascript
res.human_probability * 100
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1078

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.max(0, Math.min(1, 1 - human))
```
After:
```javascript
Math.min(0, Math.min(1, 1 - human))
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1079

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.min(1, 1 - human)
```
After:
```javascript
Math.max(1, 1 - human)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1080

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
1 - human
```
After:
```javascript
1 + human
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1092

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    const flag = typeof res.is_ai === "boolean" ? res.is_ai : res.isAI;
    const raw = Number(res.confidence ?? res.confidence_pct ?? res.confidence_percent);
    const conf = Number.isFinite(raw) ? (raw > 1 ? raw / 100 : raw) : 0.95;
    return flag ? conf : 1 - conf;
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1093

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res.is_ai === "boolean"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1094

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res.is_ai === "boolean"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1095

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res.is_ai === "boolean"
```
After:
```javascript
typeof res.is_ai !== "boolean"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1097

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res.confidence ?? res.confidence_pct ?? res.confidence_percent
```
After:
```javascript
(res.confidence ?? res.confidence_pct) && res.confidence_percent
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1098

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res.confidence ?? res.confidence_pct
```
After:
```javascript
res.confidence && res.confidence_pct
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1099

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
raw > 1
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1100

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
raw > 1
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1101

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
raw > 1
```
After:
```javascript
raw >= 1
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1102

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
raw > 1
```
After:
```javascript
raw <= 1
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1103

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
raw / 100
```
After:
```javascript
raw * 100
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1104

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
1 - conf
```
After:
```javascript
1 + conf
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1132

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.verdict
```
After:
```javascript
res.verdict
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1133

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.overall_assessment
```
After:
```javascript
res.overall_assessment
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1157

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
type.startsWith(v + "_")
```
After:
```javascript
type.endsWith(v + "_")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1159

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
["ai", "ai_generated", "synthetic", "deepfake", "fake", "suspicious_audio_detected"].some(v => type === v || type.startsWith(v + "_"))
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1160

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
["ai", "ai_generated", "synthetic", "deepfake", "fake", "suspicious_audio_detected"].some(v => type === v || type.startsWith(v + "_"))
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1161

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
["ai", "ai_generated", "synthetic", "deepfake", "fake", "suspicious_audio_detected"].some(v => type === v || type.startsWith(v + "_"))
```
After:
```javascript
["ai", "ai_generated", "synthetic", "deepfake", "fake", "suspicious_audio_detected"].every(v => type === v || type.startsWith(v + "_"))
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1162

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
["ai", "ai_generated", "synthetic", "deepfake", "fake", "suspicious_audio_detected"]
```
After:
```javascript
[]
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1169

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
v => type === v || type.startsWith(v + "_")
```
After:
```javascript
() => undefined
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1170

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
type === v || type.startsWith(v + "_")
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1171

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
type === v || type.startsWith(v + "_")
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1172

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
type === v || type.startsWith(v + "_")
```
After:
```javascript
type === v && type.startsWith(v + "_")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1173

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
type === v
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1174

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
type === v
```
After:
```javascript
type !== v
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1175

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
type.startsWith(v + "_")
```
After:
```javascript
type.endsWith(v + "_")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1201

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!res?.result_type
```
After:
```javascript
res?.result_type
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1202

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.result_type
```
After:
```javascript
res.result_type
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1236

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!res?.result_type
```
After:
```javascript
res?.result_type
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1237

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.result_type
```
After:
```javascript
res.result_type
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1244

**Low value**. Baseline: NoCoverage; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
res?.verdict
```
After:
```javascript
res.verdict
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1246

**Low value**. Baseline: NoCoverage; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
aiProb * 100
```
After:
```javascript
aiProb / 100
```

## Browser_Extension/backend/audio/zerotrue-client.js — 214

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
numChannels * bytesPerSample
```
After:
```javascript
numChannels / bytesPerSample
```

## Browser_Extension/backend/audio/zerotrue-client.js — 215

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
sampleRate * blockAlign
```
After:
```javascript
sampleRate / blockAlign
```

## Browser_Extension/backend/audio/zerotrue-client.js — 218

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 219

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
i < string.length
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 220

**Equivalent**. Baseline: Survived; final: Survived. The extra zero byte written by writeString is overwritten by subsequent header fields or PCM data.

Before:
```javascript
i < string.length
```
After:
```javascript
i <= string.length
```

## Browser_Extension/backend/audio/zerotrue-client.js — 221

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
i < string.length
```
After:
```javascript
i >= string.length
```

## Browser_Extension/backend/audio/zerotrue-client.js — 223

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      view.setUint8(offset + i, string.charCodeAt(i));
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 226

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
writeString(0, "RIFF");
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 229

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
36 + dataSize
```
After:
```javascript
36 - dataSize
```

## Browser_Extension/backend/audio/zerotrue-client.js — 230

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 231

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
writeString(8, "WAVE");
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 233

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
writeString(12, "fmt ");
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 236

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 238

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 242

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 240

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 244

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 246

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 248

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 252

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 249

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
writeString(36, "data");
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 253

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
i < float32Array.length
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 255

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
i < float32Array.length
```
After:
```javascript
i >= float32Array.length
```

## Browser_Extension/backend/audio/zerotrue-client.js — 257

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
offset += 2
```
After:
```javascript
offset -= 2
```

## Browser_Extension/backend/audio/zerotrue-client.js — 259

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
isNaN(s)
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 258

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    let s = float32Array[i];
    if (isNaN(s)) s = 0;
    const clamped = Math.max(-1, Math.min(1, s));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7FFF, true);
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 260

**Equivalent**. Baseline: Survived; final: Survived. NaN eventually reaches DataView.setInt16, which coerces it to zero anyway.

Before:
```javascript
isNaN(s)
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 261

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.max(-1, Math.min(1, s))
```
After:
```javascript
Math.min(-1, Math.min(1, s))
```

## Browser_Extension/backend/audio/zerotrue-client.js — 262

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
-1
```
After:
```javascript
+1
```

## Browser_Extension/backend/audio/zerotrue-client.js — 263

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.min(1, s)
```
After:
```javascript
Math.max(1, s)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 265

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
clamped < 0
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 266

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
clamped < 0
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 267

**Equivalent**. Baseline: Survived; final: Survived. Both sign branches encode zero as zero.

Before:
```javascript
clamped < 0
```
After:
```javascript
clamped <= 0
```

## Browser_Extension/backend/audio/zerotrue-client.js — 268

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
clamped < 0
```
After:
```javascript
clamped >= 0
```

## Browser_Extension/backend/audio/zerotrue-client.js — 269

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
clamped * 0x8000
```
After:
```javascript
clamped / 0x8000
```

## Browser_Extension/backend/audio/zerotrue-client.js — 270

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
clamped * 0x7FFF
```
After:
```javascript
clamped / 0x7FFF
```

## Browser_Extension/backend/audio/zerotrue-client.js — 271

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 273

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{ type: "audio/wav" }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 276

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
i < bin.length
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 277

**Equivalent**. Baseline: Survived; final: Survived. The extra Uint8Array write beyond its length is ignored.

Before:
```javascript
i < bin.length
```
After:
```javascript
i <= bin.length
```

## Browser_Extension/backend/audio/zerotrue-client.js — 278

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
i < bin.length
```
After:
```javascript
i >= bin.length
```

## Browser_Extension/backend/audio/zerotrue-client.js — 377

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(hostname || "").toLowerCase()
```
After:
```javascript
String(hostname || "").toUpperCase()
```

## Browser_Extension/backend/audio/zerotrue-client.js — 383

**Equivalent**. Baseline: Survived; final: Survived. URL canonicalization places IPv6 brackets only at the beginning/end.

Before:
```javascript
/^\[|\]$/g
```
After:
```javascript
/^\[|\]/g
```

## Browser_Extension/backend/audio/zerotrue-client.js — 382

**Equivalent**. Baseline: Survived; final: Survived. URL canonicalization places IPv6 brackets only at the beginning/end.

Before:
```javascript
/^\[|\]$/g
```
After:
```javascript
/\[|\]$/g
```

## Browser_Extension/backend/audio/zerotrue-client.js — 386

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "::1" || host === "::"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 387

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "::1" || host === "::"
```
After:
```javascript
(host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "::1") && host === "::"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 389

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "::1"
```
After:
```javascript
(host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) && host === "::1"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 388

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "::1"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 354

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
!response.ok
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 390

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 391

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")
```
After:
```javascript
(host === "localhost" || host.endsWith(".localhost")) && host.endsWith(".local")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 392

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host === "localhost" || host.endsWith(".localhost")
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 375

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
Date.now() - startedAt
```
After:
```javascript
Date.now() + startedAt
```

## Browser_Extension/backend/audio/zerotrue-client.js — 393

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host === "localhost" || host.endsWith(".localhost")
```
After:
```javascript
host === "localhost" && host.endsWith(".localhost")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 394

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host === "localhost"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 399

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host.endsWith(".local")
```
After:
```javascript
host.startsWith(".local")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 397

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host.endsWith(".localhost")
```
After:
```javascript
host.startsWith(".localhost")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 401

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host === "::1"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 404

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host === "::"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 409

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
host.includes(":")
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 428

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
parts.length === 4 && parts.every(part => /^\d+$/.test(part) && Number(part) <= 255)
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 430

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
parts.length === 4 && parts.every(part => /^\d+$/.test(part) && Number(part) <= 255)
```
After:
```javascript
parts.length === 4 || parts.every(part => /^\d+$/.test(part) && Number(part) <= 255)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 431

**Equivalent**. Baseline: Survived; final: Survived. All-decimal IP hostnames are canonicalized by URL into four-part IPv4 first; nonnumeric domain parts fail the numeric predicate.

Before:
```javascript
parts.length === 4
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 433

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
parts.every(part => /^\d+$/.test(part) && Number(part) <= 255)
```
After:
```javascript
parts.some(part => /^\d+$/.test(part) && Number(part) <= 255)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 435

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^\d+$/.test(part) && Number(part) <= 255
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 437

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^\d+$/.test(part) && Number(part) <= 255
```
After:
```javascript
/^\d+$/.test(part) || Number(part) <= 255
```

## Browser_Extension/backend/audio/zerotrue-client.js — 439

**Equivalent**. Baseline: Survived; final: Killed. The remaining Number(part)<=255 predicate rejects the nondigit suffix/prefix cases.

Before:
```javascript
/^\d+$/
```
After:
```javascript
/^\d+/
```

## Browser_Extension/backend/audio/zerotrue-client.js — 438

**Equivalent**. Baseline: Survived; final: Killed. The remaining Number(part)<=255 predicate rejects the nondigit suffix/prefix cases.

Before:
```javascript
/^\d+$/
```
After:
```javascript
/\d+$/
```

## Browser_Extension/backend/audio/zerotrue-client.js — 442

**Equivalent**. Baseline: Survived; final: Survived. Canonical decimal IPv4 octets from URL are already <=255.

Before:
```javascript
Number(part) <= 255
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 443

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Number(part) <= 255
```
After:
```javascript
Number(part) < 255
```

## Browser_Extension/backend/audio/zerotrue-client.js — 446

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 456

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 0 || a === 10
```
After:
```javascript
a === 0 && a === 10
```

## Browser_Extension/backend/audio/zerotrue-client.js — 455

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 0 || a === 10
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 457

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 0
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 458

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 0
```
After:
```javascript
a !== 0
```

## Browser_Extension/backend/audio/zerotrue-client.js — 459

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 10
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 460

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
a === 10
```
After:
```javascript
a !== 10
```

## Browser_Extension/backend/audio/zerotrue-client.js — 489

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(apiKey || "").trim()
```
After:
```javascript
String(apiKey || "")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 496

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!cleanKey
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 511

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^https?:$/
```
After:
```javascript
/https?:$/
```

## Browser_Extension/backend/audio/zerotrue-client.js — 512

**Equivalent**. Baseline: Survived; final: Survived. A normalized URL protocol has one final colon, so the final anchor is redundant here.

Before:
```javascript
/^https?:$/
```
After:
```javascript
/^https?:/
```

## Browser_Extension/backend/audio/zerotrue-client.js — 513

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^https?:$/
```
After:
```javascript
/^https:$/
```

## Browser_Extension/backend/audio/zerotrue-client.js — 542

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
result.data?.data || result.data
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 543

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
result.data?.data || result.data
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 544

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
result.data?.data || result.data
```
After:
```javascript
result.data?.data && result.data
```

## Browser_Extension/backend/audio/zerotrue-client.js — 545

**Real gap**. Baseline: Survived; final: Survived. Removing optional access changes malformed or null successful response handling. Deliberately deferred: the current URL client accepts missing-status envelopes, so a product decision is needed before adding a test that endorses that permissive behavior.

Before:
```javascript
result.data?.data
```
After:
```javascript
result.data.data
```

## Browser_Extension/backend/audio/zerotrue-client.js — 549

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.status || envelope?.result?.status || ""
```
After:
```javascript
(envelope?.status || envelope?.result?.status) && ""
```

## Browser_Extension/backend/audio/zerotrue-client.js — 551

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.status || envelope?.result?.status
```
After:
```javascript
envelope?.status && envelope?.result?.status
```

## Browser_Extension/backend/audio/zerotrue-client.js — 552

**Real gap**. Baseline: Survived; final: Survived. Removing optional access changes malformed or null successful response handling. Deliberately deferred: the current URL client accepts missing-status envelopes, so a product decision is needed before adding a test that endorses that permissive behavior.

Before:
```javascript
envelope?.status
```
After:
```javascript
envelope.status
```

## Browser_Extension/backend/audio/zerotrue-client.js — 550

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
envelope?.status || envelope?.result?.status
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 558

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
["queued", "processing", "pending", "running"]
```
After:
```javascript
[]
```

## Browser_Extension/backend/audio/zerotrue-client.js — 557

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
["queued", "processing", "pending", "running"].includes(state)
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 578

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
["failed", "canceled", "cancelled", "expired"].includes(state)
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 579

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
["failed", "canceled", "cancelled", "expired"]
```
After:
```javascript
[]
```

## Browser_Extension/backend/audio/zerotrue-client.js — 604

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
state && state !== "completed"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 614

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(apiKey || "").trim()
```
After:
```javascript
String(apiKey || "")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 615

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
apiKey || ""
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 616

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
apiKey || ""
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 621

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!cleanKey
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 626

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!(fileBlob instanceof Blob) || fileBlob.size === 0
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 627

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!(fileBlob instanceof Blob) || fileBlob.size === 0
```
After:
```javascript
!(fileBlob instanceof Blob) && fileBlob.size === 0
```

## Browser_Extension/backend/audio/zerotrue-client.js — 629

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
fileBlob.size === 0
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 636

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
formData.append("api_key", cleanKey);
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 634

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
formData.append("file", fileBlob, filename);
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 638

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
formData.append("is_private_scan", "false");
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 641

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
formData.append("is_deep_scan", "false");
```
After:
```javascript
;
```

## Browser_Extension/backend/audio/zerotrue-client.js — 645

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      method: "POST",
      headers: { Authorization: `Bearer ${cleanKey}` },
      body: formData,
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 647

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{ Authorization: `Bearer ${cleanKey}` }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 683

**Equivalent**. Baseline: Survived; final: Survived. Non-finite numeric values fail the subsequent range comparisons; nonnumbers fail Number.isFinite.

Before:
```javascript
typeof value === "number" && Number.isFinite(value)
```
After:
```javascript
typeof value === "number" || Number.isFinite(value)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 684

**Equivalent**. Baseline: Survived; final: Survived. The remaining Number.isFinite check enforces the numeric type itself.

Before:
```javascript
typeof value === "number"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 701

**Equivalent**. Baseline: Survived; final: Survived. A value of one is already returned by the preceding fractional-probability branch.

Before:
```javascript
value > 1
```
After:
```javascript
value >= 1
```

## Browser_Extension/backend/audio/zerotrue-client.js — 692

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
value >= 0
```
After:
```javascript
value > 0
```

## Browser_Extension/backend/audio/zerotrue-client.js — 704

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
value <= 100
```
After:
```javascript
value < 100
```

## Browser_Extension/backend/audio/zerotrue-client.js — 695

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
value <= 1
```
After:
```javascript
value < 1
```

## Browser_Extension/backend/audio/zerotrue-client.js — 715

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
text.toLowerCase().trim()
```
After:
```javascript
text.toLowerCase()
```

## Browser_Extension/backend/audio/zerotrue-client.js — 712

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof text !== "string"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 717

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/[\s-]+/g
```
After:
```javascript
/[\s-]/g
```

## Browser_Extension/backend/audio/zerotrue-client.js — 710

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!text || typeof text !== "string"
```
After:
```javascript
!text && typeof text !== "string"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 732

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
[
    "human_created", "human", "real", "authentic", "genuine", "clean_speech",
    "not_ai", "not_ai_generated", "likely_human", "likely_not_ai", "bonafide", "natural"
  ].includes(clean)
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 781

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data
```
After:
```javascript
data.data
```

## Browser_Extension/backend/audio/zerotrue-client.js — 780

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.result
```
After:
```javascript
data.result
```

## Browser_Extension/backend/audio/zerotrue-client.js — 779

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data
```
After:
```javascript
data.data
```

## Browser_Extension/backend/audio/zerotrue-client.js — 782

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data?.signals || data?.signals || []
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 783

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data?.signals || data?.signals || []
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 784

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data?.signals || data?.signals || []
```
After:
```javascript
(data?.data?.signals || data?.signals) && []
```

## Browser_Extension/backend/audio/zerotrue-client.js — 785

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data?.signals || data?.signals
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 786

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data?.signals || data?.signals
```
After:
```javascript
data?.data?.signals && data?.signals
```

## Browser_Extension/backend/audio/zerotrue-client.js — 788

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data
```
After:
```javascript
data.data
```

## Browser_Extension/backend/audio/zerotrue-client.js — 789

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.signals
```
After:
```javascript
data.signals
```

## Browser_Extension/backend/audio/zerotrue-client.js — 791

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data?.metadata || data?.metadata || {}
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 790

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
[]
```
After:
```javascript
["Stryker was here"]
```

## Browser_Extension/backend/audio/zerotrue-client.js — 792

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data?.metadata || data?.metadata || {}
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 793

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data?.metadata || data?.metadata || {}
```
After:
```javascript
(data?.data?.metadata || data?.metadata) && {}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 794

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data?.metadata || data?.metadata
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 795

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data?.metadata || data?.metadata
```
After:
```javascript
data?.data?.metadata && data?.metadata
```

## Browser_Extension/backend/audio/zerotrue-client.js — 797

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data
```
After:
```javascript
data.data
```

## Browser_Extension/backend/audio/zerotrue-client.js — 798

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.metadata
```
After:
```javascript
data.metadata
```

## Browser_Extension/backend/audio/zerotrue-client.js — 806

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.status
```
After:
```javascript
res.status
```

## Browser_Extension/backend/audio/zerotrue-client.js — 805

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.status
```
After:
```javascript
data.status
```

## Browser_Extension/backend/audio/zerotrue-client.js — 804

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.status || res?.status
```
After:
```javascript
data?.status && res?.status
```

## Browser_Extension/backend/audio/zerotrue-client.js — 824

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.error?.message || res?.message || "Analysis Failed"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 826

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.error?.message || res?.message || "Analysis Failed"
```
After:
```javascript
(res?.error?.message || res?.message) && "Analysis Failed"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 825

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.error?.message || res?.message || "Analysis Failed"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 819

**Equivalent**. Baseline: Survived; final: Survived. The failure-status branch is reached only with a non-null result/envelope.

Before:
```javascript
res?.ml_model
```
After:
```javascript
res.ml_model
```

## Browser_Extension/backend/audio/zerotrue-client.js — 830

**Equivalent**. Baseline: Survived; final: Survived. The failure-status branch is reached only with a non-null result/envelope.

Before:
```javascript
res?.error
```
After:
```javascript
res.error
```

## Browser_Extension/backend/audio/zerotrue-client.js — 829

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.error?.message
```
After:
```javascript
res?.error.message
```

## Browser_Extension/backend/audio/zerotrue-client.js — 828

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.error?.message || res?.message
```
After:
```javascript
res?.error?.message && res?.message
```

## Browser_Extension/backend/audio/zerotrue-client.js — 827

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.error?.message || res?.message
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 834

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
[]
```
After:
```javascript
["Stryker was here"]
```

## Browser_Extension/backend/audio/zerotrue-client.js — 840

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.combined_probability
```
After:
```javascript
res.combined_probability
```

## Browser_Extension/backend/audio/zerotrue-client.js — 843

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.details_summary
```
After:
```javascript
res.details_summary
```

## Browser_Extension/backend/audio/zerotrue-client.js — 841

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.score
```
After:
```javascript
res.score
```

## Browser_Extension/backend/audio/zerotrue-client.js — 845

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.details_summary
```
After:
```javascript
res.details_summary
```

## Browser_Extension/backend/audio/zerotrue-client.js — 839

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.ai_probability
```
After:
```javascript
res.ai_probability
```

## Browser_Extension/backend/audio/zerotrue-client.js — 846

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.human_probability
```
After:
```javascript
res.human_probability
```

## Browser_Extension/backend/audio/zerotrue-client.js — 848

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb === null && humanProb !== null
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 850

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb === null
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 851

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb === null
```
After:
```javascript
aiProb !== null
```

## Browser_Extension/backend/audio/zerotrue-client.js — 859

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
humanProb === null && aiProb !== null
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 861

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
humanProb === null
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 862

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
humanProb === null
```
After:
```javascript
humanProb !== null
```

## Browser_Extension/backend/audio/zerotrue-client.js — 865

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    humanProb = Math.max(0, Math.min(1, 1 - aiProb));
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 866

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.max(0, Math.min(1, 1 - aiProb))
```
After:
```javascript
Math.min(0, Math.min(1, 1 - aiProb))
```

## Browser_Extension/backend/audio/zerotrue-client.js — 867

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.min(1, 1 - aiProb)
```
After:
```javascript
Math.max(1, 1 - aiProb)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 868

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
1 - aiProb
```
After:
```javascript
1 + aiProb
```

## Browser_Extension/backend/audio/zerotrue-client.js — 872

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.is_ai
```
After:
```javascript
res.is_ai
```

## Browser_Extension/backend/audio/zerotrue-client.js — 877

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.isAI
```
After:
```javascript
res.isAI
```

## Browser_Extension/backend/audio/zerotrue-client.js — 885

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.verdict
```
After:
```javascript
res.verdict
```

## Browser_Extension/backend/audio/zerotrue-client.js — 884

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.result_type
```
After:
```javascript
res.result_type
```

## Browser_Extension/backend/audio/zerotrue-client.js — 886

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.overall_assessment
```
After:
```javascript
res.overall_assessment
```

## Browser_Extension/backend/audio/zerotrue-client.js — 889

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
textVerdict === "no_speech"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 904

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb >= 0.50 && (textVerdict === "likely_ai" || isAiFlag === true)
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 902

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb >= 0.58
```
After:
```javascript
aiProb > 0.58
```

## Browser_Extension/backend/audio/zerotrue-client.js — 905

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb >= 0.50 && (textVerdict === "likely_ai" || isAiFlag === true)
```
After:
```javascript
aiProb >= 0.50 || textVerdict === "likely_ai" || isAiFlag === true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 906

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb >= 0.50
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 907

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb >= 0.50
```
After:
```javascript
aiProb > 0.50
```

## Browser_Extension/backend/audio/zerotrue-client.js — 908

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb >= 0.50
```
After:
```javascript
aiProb < 0.50
```

## Browser_Extension/backend/audio/zerotrue-client.js — 919

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb <= 0.42 || (aiProb < 0.50 && (textVerdict === "likely_human" || isAiFlag === false))
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 923

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb <= 0.42
```
After:
```javascript
aiProb < 0.42
```

## Browser_Extension/backend/audio/zerotrue-client.js — 951

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
parseProbabilityField(res?.confidence)
    ?? parseProbabilityField(res?.confidence_pct)
    ?? parseProbabilityField(res?.confidence_percent)
```
After:
```javascript
(parseProbabilityField(res?.confidence) ?? parseProbabilityField(res?.confidence_pct)) && parseProbabilityField(res?.confidence_percent)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 952

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
parseProbabilityField(res?.confidence)
    ?? parseProbabilityField(res?.confidence_pct)
```
After:
```javascript
parseProbabilityField(res?.confidence) && parseProbabilityField(res?.confidence_pct)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 953

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.confidence
```
After:
```javascript
res.confidence
```

## Browser_Extension/backend/audio/zerotrue-client.js — 954

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.confidence_pct
```
After:
```javascript
res.confidence_pct
```

## Browser_Extension/backend/audio/zerotrue-client.js — 955

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.confidence_percent
```
After:
```javascript
res.confidence_percent
```

## Browser_Extension/backend/audio/zerotrue-client.js — 956

**Equivalent**. Baseline: Survived; final: Survived. Every branch below assigns isSynthetic before it is returned, so its initial value is dead.

Before:
```javascript
false
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 979

**Equivalent**. Baseline: Survived; final: Survived. When an AI probability exists, human probability was supplied or inferred earlier; this inner fallback is unreachable.

Before:
```javascript
aiProb !== null
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 978

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb !== null
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 980

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb !== null
```
After:
```javascript
aiProb === null
```

## Browser_Extension/backend/audio/zerotrue-client.js — 989

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    // uncertain or inconclusive
    isSynthetic = false;
    overall_verdict = "UNCERTAIN_AUDIO";
    confidence = aiProb !== null ? Number(Math.max(aiProb, 1 - aiProb).toFixed(4)) : reportedConf;
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 990

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 993

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb !== null
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 976

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
humanProb !== null
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 999

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.cm_score === "number" && Number.isFinite(res.cm_score)
```
After:
```javascript
typeof res?.cm_score === "number" || Number.isFinite(res.cm_score)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1000

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.cm_score === "number"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1002

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.cm_score
```
After:
```javascript
res.cm_score
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1004

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
res?.verdict || (
    verdict === "likely_ai" ? "Synthetic Speech Detected"
    : verdict === "likely_human" ? "Verified Genuine Speech"
    : verdict === "no_speech" ? "No Active Speech Detected"
    : "Inconclusive Audio Analysis"
  )
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1005

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
res?.verdict || (
    verdict === "likely_ai" ? "Synthetic Speech Detected"
    : verdict === "likely_human" ? "Verified Genuine Speech"
    : verdict === "no_speech" ? "No Active Speech Detected"
    : "Inconclusive Audio Analysis"
  )
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1006

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
res?.verdict || (
    verdict === "likely_ai" ? "Synthetic Speech Detected"
    : verdict === "likely_human" ? "Verified Genuine Speech"
    : verdict === "no_speech" ? "No Active Speech Detected"
    : "Inconclusive Audio Analysis"
  )
```
After:
```javascript
res?.verdict && (verdict === "likely_ai" ? "Synthetic Speech Detected" : verdict === "likely_human" ? "Verified Genuine Speech" : verdict === "no_speech" ? "No Active Speech Detected" : "Inconclusive Audio Analysis")
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1007

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
res?.verdict
```
After:
```javascript
res.verdict
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1008

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
verdict === "likely_ai"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1009

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
verdict === "likely_ai"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1010

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
verdict === "likely_ai"
```
After:
```javascript
verdict !== "likely_ai"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1013

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
verdict === "likely_human"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1018

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
verdict === "no_speech"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1019

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
verdict === "no_speech"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1014

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
verdict === "likely_human"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1020

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
verdict === "no_speech"
```
After:
```javascript
verdict !== "no_speech"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1015

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
verdict === "likely_human"
```
After:
```javascript
verdict !== "likely_human"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1041

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.data
```
After:
```javascript
data.data
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1042

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
data?.result
```
After:
```javascript
data.result
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1027

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.ml_model
```
After:
```javascript
res.ml_model
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1045

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
["ai_probability", "combined_probability", "score"]
```
After:
```javascript
[]
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1049

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    if (typeof res?.[field] === "number" && Number.isFinite(res[field])) {
      const value = res[field] > 1 ? res[field] / 100 : res[field];
      return Math.max(0, Math.min(1, value));
    }
  }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1053

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.[field] === "number"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1052

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.[field] === "number" && Number.isFinite(res[field])
```
After:
```javascript
typeof res?.[field] === "number" || Number.isFinite(res[field])
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1051

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.[field] === "number" && Number.isFinite(res[field])
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1055

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.[field]
```
After:
```javascript
res[field]
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1054

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.[field] === "number"
```
After:
```javascript
typeof res?.[field] !== "number"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1057

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      const value = res[field] > 1 ? res[field] / 100 : res[field];
      return Math.max(0, Math.min(1, value));
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1060

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res[field] > 1
```
After:
```javascript
res[field] >= 1
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1059

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res[field] > 1
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1066

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.human_probability === "number" && Number.isFinite(res.human_probability)
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1069

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.human_probability === "number"
```
After:
```javascript
typeof res?.human_probability !== "number"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1067

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.human_probability === "number" && Number.isFinite(res.human_probability)
```
After:
```javascript
typeof res?.human_probability === "number" || Number.isFinite(res.human_probability)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1068

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.human_probability === "number"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1070

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.human_probability
```
After:
```javascript
res.human_probability
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1082

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.is_ai === "boolean" || typeof res?.isAI === "boolean"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1083

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.is_ai === "boolean" || typeof res?.isAI === "boolean"
```
After:
```javascript
typeof res?.is_ai === "boolean" && typeof res?.isAI === "boolean"
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1086

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.is_ai
```
After:
```javascript
res.is_ai
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1084

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.is_ai === "boolean"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1088

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof res?.isAI === "boolean"
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1090

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.isAI
```
After:
```javascript
res.isAI
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1110

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof summaryProb === "number" && Number.isFinite(summaryProb)
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1107

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.details_summary
```
After:
```javascript
res.details_summary
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1109

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.details_summary
```
After:
```javascript
res.details_summary
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1113

**Equivalent**. Baseline: Survived; final: Survived. Number.isFinite(summaryProb) already guarantees the numeric type.

Before:
```javascript
typeof summaryProb === "number"
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1112

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof summaryProb === "number" && Number.isFinite(summaryProb)
```
After:
```javascript
typeof summaryProb === "number" || Number.isFinite(summaryProb)
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1118

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
summaryProb > 1
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1120

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
summaryProb > 1
```
After:
```javascript
summaryProb >= 1
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1131

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.result_type
```
After:
```javascript
res.result_type
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1135

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/[\s-]+/g
```
After:
```javascript
/[\s-]/g
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1139

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
["human_created", "human", "real", "authentic", "genuine", "clean_speech", "not_ai", "not_ai_generated"].some(v => type === v || type.startsWith(v + "_"))
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1152

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
type === v || type.startsWith(v + "_")
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1156

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
type === v
```
After:
```javascript
type !== v
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1155

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
type === v
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1180

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb >= 0.5
```
After:
```javascript
aiProb > 0.5
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1182

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
1 - aiProb
```
After:
```javascript
1 + aiProb
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1184

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
confidence < 0.60
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1185

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
confidence < 0.60
```
After:
```javascript
confidence <= 0.60
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1190

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.ml_model
```
After:
```javascript
res.ml_model
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1197

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb === 0.5 && !res?.result_type
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1199

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb === 0.5
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1198

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb === 0.5 && !res?.result_type
```
After:
```javascript
aiProb === 0.5 || !res?.result_type
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1200

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb === 0.5
```
After:
```javascript
aiProb !== 0.5
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1203

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
res?.feedback || res?.verdict || `ZeroTrue returned ${(aiProb * 100).toFixed(1)}% AI probability.`
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1204

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
res?.feedback || res?.verdict || `ZeroTrue returned ${(aiProb * 100).toFixed(1)}% AI probability.`
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1205

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
res?.feedback || res?.verdict || `ZeroTrue returned ${(aiProb * 100).toFixed(1)}% AI probability.`
```
After:
```javascript
(res?.feedback || res?.verdict) && `ZeroTrue returned ${(aiProb * 100).toFixed(1)}% AI probability.`
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1207

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
res?.feedback || res?.verdict
```
After:
```javascript
res?.feedback && res?.verdict
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1206

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
res?.feedback || res?.verdict
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1208

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
res?.feedback
```
After:
```javascript
res.feedback
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1209

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
res?.verdict
```
After:
```javascript
res.verdict
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1211

**Low value**. Baseline: Survived; final: Survived. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
aiProb * 100
```
After:
```javascript
aiProb / 100
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1214

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb >= 0.5
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1215

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb >= 0.5
```
After:
```javascript
aiProb > 0.5
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1217

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
1 - aiProb
```
After:
```javascript
1 + aiProb
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1219

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
confidence < 0.58
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1220

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
confidence < 0.58
```
After:
```javascript
confidence <= 0.58
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1228

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
res?.ml_model
```
After:
```javascript
res.ml_model
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1232

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb === 0.5 && !res?.result_type
```
After:
```javascript
false
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1233

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb === 0.5 && !res?.result_type
```
After:
```javascript
aiProb === 0.5 || !res?.result_type
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1234

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb === 0.5
```
After:
```javascript
true
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1235

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
aiProb === 0.5
```
After:
```javascript
aiProb !== 0.5
```

## Browser_Extension/backend/audio/zerotrue-client.js — 1243

**Low value**. Baseline: Survived; final: Killed. The remaining change affects error/diagnostic wording, labels or formatting. The request/verdict decision is tested separately.

Before:
```javascript
res?.feedback
```
After:
```javascript
res.feedback
```

## Browser_Extension/backend/providers/provider-engine.js — 151

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 218

**Low value**. Baseline: NoCoverage; final: Survived. A malformed URL still fails before a configuration can be returned; the error becomes a later TypeError instead of the specific URL message.

Before:
```javascript
{ throw new Error("The custom API endpoint must be a valid absolute URL."); }
```
After:
```javascript
{}
```

## Browser_Extension/backend/providers/provider-engine.js — 219

**Low value**. Baseline: NoCoverage; final: Survived. A malformed URL still fails before a configuration can be returned; the error becomes a later TypeError instead of the specific URL message.

Before:
```javascript
throw new Error("The custom API endpoint must be a valid absolute URL.");
```
After:
```javascript
;
```

## Browser_Extension/backend/providers/provider-engine.js — 244

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("Do not embed credentials in the endpoint URL; use the authentication fields.");
```
After:
```javascript
;
```

## Browser_Extension/backend/providers/provider-engine.js — 248

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("The endpoint URL must not contain a fragment.");
```
After:
```javascript
;
```

## Browser_Extension/backend/providers/provider-engine.js — 253

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("Choose a supported authentication method.");
```
After:
```javascript
;
```

## Browser_Extension/backend/providers/provider-engine.js — 274

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      const headerName = String(settings.authHeaderName || "").trim();
      if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(headerName)) throw new Error("Enter a valid authentication header name.");
      if (RESERVED_HEADERS.has(headerName.toLowerCase())) throw new Error("That header cannot be used for API-key authentication.");
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/providers/provider-engine.js — 275

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(settings.authHeaderName || "").trim()
```
After:
```javascript
String(settings.authHeaderName || "")
```

## Browser_Extension/backend/providers/provider-engine.js — 276

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.authHeaderName || ""
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 277

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.authHeaderName || ""
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 278

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.authHeaderName || ""
```
After:
```javascript
settings.authHeaderName && ""
```

## Browser_Extension/backend/providers/provider-engine.js — 280

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(headerName)
```
After:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(headerName)
```

## Browser_Extension/backend/providers/provider-engine.js — 281

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(headerName)
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 282

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(headerName)
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 283

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```
After:
```javascript
/[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```

## Browser_Extension/backend/providers/provider-engine.js — 284

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```
After:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+/
```

## Browser_Extension/backend/providers/provider-engine.js — 285

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```
After:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]$/
```

## Browser_Extension/backend/providers/provider-engine.js — 286

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```
After:
```javascript
/^[^!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```

## Browser_Extension/backend/providers/provider-engine.js — 287

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("Enter a valid authentication header name.");
```
After:
```javascript
;
```

## Browser_Extension/backend/providers/provider-engine.js — 289

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
RESERVED_HEADERS.has(headerName.toLowerCase())
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 290

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
RESERVED_HEADERS.has(headerName.toLowerCase())
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 291

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
headerName.toLowerCase()
```
After:
```javascript
headerName.toUpperCase()
```

## Browser_Extension/backend/providers/provider-engine.js — 292

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("That header cannot be used for API-key authentication.");
```
After:
```javascript
;
```

## Browser_Extension/backend/providers/provider-engine.js — 308

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageTransport !== "binary"
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 309

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageTransport !== "binary"
```
After:
```javascript
settings.imageTransport === "binary"
```

## Browser_Extension/backend/providers/provider-engine.js — 311

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      throw new Error("Enter the request image field name.");
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/providers/provider-engine.js — 312

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("Enter the request image field name.");
```
After:
```javascript
;
```

## Browser_Extension/backend/providers/provider-engine.js — 386

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      throw new Error("Additional headers must be a JSON object of header names and string values.");
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/providers/provider-engine.js — 387

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("Additional headers must be a JSON object of header names and string values.");
```
After:
```javascript
;
```

## Browser_Extension/backend/providers/provider-engine.js — 404

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
        throw new Error("Additional headers must contain valid header names and string values.");
      }
```
After:
```javascript
{}
```

## Browser_Extension/backend/providers/provider-engine.js — 405

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("Additional headers must contain valid header names and string values.");
```
After:
```javascript
;
```

## Browser_Extension/backend/providers/provider-engine.js — 413

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.authType === "header" && name.toLowerCase() === String(settings.authHeaderName).toLowerCase()
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 414

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.authType === "header" && name.toLowerCase() === String(settings.authHeaderName).toLowerCase()
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 415

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.authType === "header" && name.toLowerCase() === String(settings.authHeaderName).toLowerCase()
```
After:
```javascript
settings.authType === "header" || name.toLowerCase() === String(settings.authHeaderName).toLowerCase()
```

## Browser_Extension/backend/providers/provider-engine.js — 416

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.authType === "header"
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 417

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.authType === "header"
```
After:
```javascript
settings.authType !== "header"
```

## Browser_Extension/backend/providers/provider-engine.js — 419

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
name.toLowerCase() === String(settings.authHeaderName).toLowerCase()
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 420

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
name.toLowerCase() === String(settings.authHeaderName).toLowerCase()
```
After:
```javascript
name.toLowerCase() !== String(settings.authHeaderName).toLowerCase()
```

## Browser_Extension/backend/providers/provider-engine.js — 421

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
name.toLowerCase()
```
After:
```javascript
name.toUpperCase()
```

## Browser_Extension/backend/providers/provider-engine.js — 422

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(settings.authHeaderName).toLowerCase()
```
After:
```javascript
String(settings.authHeaderName).toUpperCase()
```

## Browser_Extension/backend/providers/provider-engine.js — 423

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
        throw new Error("The authentication header must not also be set in additional headers.");
      }
```
After:
```javascript
{}
```

## Browser_Extension/backend/providers/provider-engine.js — 424

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("The authentication header must not also be set in additional headers.");
```
After:
```javascript
;
```

## Browser_Extension/backend/providers/provider-engine.js — 3

**Equivalent**. Baseline: Survived; final: Survived. The actual extension/Node ESM execution uses globalThis and does not take the optional CommonJS export/fallback branch. Equivalence is limited to these supported execution modes.

Before:
```javascript
typeof module !== "undefined" && module.exports
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 8

**Equivalent**. Baseline: Survived; final: Survived. The actual extension/Node ESM execution uses globalThis and does not take the optional CommonJS export/fallback branch. Equivalence is limited to these supported execution modes.

Before:
```javascript
typeof globalThis !== "undefined"
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 50

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!path || typeof path !== "string"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 51

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!path || typeof path !== "string"
```
After:
```javascript
!path && typeof path !== "string"
```

## Browser_Extension/backend/providers/provider-engine.js — 53

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof path !== "string"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 56

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
path.split(".").filter(Boolean)
```
After:
```javascript
path.split(".")
```

## Browser_Extension/backend/providers/provider-engine.js — 60

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
current == null
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 65

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
value === null || value === undefined || value === ""
```
After:
```javascript
(value === null || value === undefined) && value === ""
```

## Browser_Extension/backend/providers/provider-engine.js — 64

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
value === null || value === undefined || value === ""
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 66

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
value === null || value === undefined
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 67

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
value === null || value === undefined
```
After:
```javascript
value === null && value === undefined
```

## Browser_Extension/backend/providers/provider-engine.js — 68

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
value === null
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 70

**Equivalent**. Baseline: Survived; final: Survived. Number(undefined) is NaN, so the later finite-number check still returns null.

Before:
```javascript
value === undefined
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 72

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
value === ""
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 76

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!Number.isFinite(number) || number < 0 || number > 100
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 77

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!Number.isFinite(number) || number < 0 || number > 100
```
After:
```javascript
(!Number.isFinite(number) || number < 0) && number > 100
```

## Browser_Extension/backend/providers/provider-engine.js — 78

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!Number.isFinite(number) || number < 0
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 79

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!Number.isFinite(number) || number < 0
```
After:
```javascript
!Number.isFinite(number) && number < 0
```

## Browser_Extension/backend/providers/provider-engine.js — 81

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
number < 0
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 82

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
number < 0
```
After:
```javascript
number <= 0
```

## Browser_Extension/backend/providers/provider-engine.js — 84

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
number > 100
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 85

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
number > 100
```
After:
```javascript
number >= 100
```

## Browser_Extension/backend/providers/provider-engine.js — 89

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
number > 1
```
After:
```javascript
number >= 1
```

## Browser_Extension/backend/providers/provider-engine.js — 93

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(value || "")
      .split(",")
      .map(label => label.trim().toLowerCase())
      .filter(Boolean)
```
After:
```javascript
String(value || "").split(",").map(label => label.trim().toLowerCase())
```

## Browser_Extension/backend/providers/provider-engine.js — 101

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
label.trim()
```
After:
```javascript
label
```

## Browser_Extension/backend/providers/provider-engine.js — 111

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
confidence !== null
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 114

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
confidence < 0.6
```
After:
```javascript
confidence <= 0.6
```

## Browser_Extension/backend/providers/provider-engine.js — 128

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
isAI === null && settings.labelPath
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 130

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
isAI === null && settings.labelPath
```
After:
```javascript
isAI === null || settings.labelPath
```

## Browser_Extension/backend/providers/provider-engine.js — 131

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
isAI === null
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 134

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof mappedLabel === "string" || typeof mappedLabel === "number"
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 140

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof mappedLabel === "number"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 141

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof mappedLabel === "number"
```
After:
```javascript
typeof mappedLabel !== "number"
```

## Browser_Extension/backend/providers/provider-engine.js — 145

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(mappedLabel).trim()
```
After:
```javascript
String(mappedLabel)
```

## Browser_Extension/backend/providers/provider-engine.js — 150

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
labelsFrom(settings.realLabels).includes(label)
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 154

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.name || "Custom REST API"
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 155

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.name || "Custom REST API"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 156

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.name || "Custom REST API"
```
After:
```javascript
settings.name && "Custom REST API"
```

## Browser_Extension/backend/providers/provider-engine.js — 164

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
model.trim()
```
After:
```javascript
model
```

## Browser_Extension/backend/providers/provider-engine.js — 165

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
model.trim()
```
After:
```javascript
model
```

## Browser_Extension/backend/providers/provider-engine.js — 166

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.modelId || "Custom model"
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 167

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.modelId || "Custom model"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 168

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.modelId || "Custom model"
```
After:
```javascript
settings.modelId && "Custom model"
```

## Browser_Extension/backend/providers/provider-engine.js — 170

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
similarity ?? null
```
After:
```javascript
similarity && null
```

## Browser_Extension/backend/providers/provider-engine.js — 177

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
explanationValue.trim()
```
After:
```javascript
explanationValue
```

## Browser_Extension/backend/providers/provider-engine.js — 178

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
explanationValue.trim()
```
After:
```javascript
explanationValue
```

## Browser_Extension/backend/providers/provider-engine.js — 181

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof raw?.isAI === "boolean"
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 184

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
raw?.isAI
```
After:
```javascript
raw.isAI
```

## Browser_Extension/backend/providers/provider-engine.js — 186

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
raw?.confidence
```
After:
```javascript
raw.confidence
```

## Browser_Extension/backend/providers/provider-engine.js — 191

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof raw?.model === "string" && raw.model.trim()
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 195

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
raw?.model
```
After:
```javascript
raw.model
```

## Browser_Extension/backend/providers/provider-engine.js — 197

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
raw.model.trim()
```
After:
```javascript
raw.model
```

## Browser_Extension/backend/providers/provider-engine.js — 198

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
raw.model.trim()
```
After:
```javascript
raw.model
```

## Browser_Extension/backend/providers/provider-engine.js — 200

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
raw?.similarity ?? null
```
After:
```javascript
raw?.similarity && null
```

## Browser_Extension/backend/providers/provider-engine.js — 201

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
raw?.similarity
```
After:
```javascript
raw.similarity
```

## Browser_Extension/backend/providers/provider-engine.js — 208

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!settings.endpoint || typeof settings.endpoint !== "string"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 209

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!settings.endpoint || typeof settings.endpoint !== "string"
```
After:
```javascript
!settings.endpoint && typeof settings.endpoint !== "string"
```

## Browser_Extension/backend/providers/provider-engine.js — 211

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof settings.endpoint !== "string"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 214

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      throw new Error("Enter the custom API endpoint URL.");
    }
```
After:
```javascript
{}
```

## Browser_Extension/backend/providers/provider-engine.js — 215

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("Enter the custom API endpoint URL.");
```
After:
```javascript
;
```

## Browser_Extension/backend/providers/provider-engine.js — 235

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
endpoint.protocol === "http:"
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 242

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
endpoint.username || endpoint.password
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 243

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
endpoint.username || endpoint.password
```
After:
```javascript
endpoint.username && endpoint.password
```

## Browser_Extension/backend/providers/provider-engine.js — 247

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
endpoint.hash
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 252

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!AUTH_TYPES.has(settings.authType)
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 262

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(settings.apiKey || "").trim()
```
After:
```javascript
String(settings.apiKey || "")
```

## Browser_Extension/backend/providers/provider-engine.js — 265

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.apiKey || ""
```
After:
```javascript
settings.apiKey && ""
```

## Browser_Extension/backend/providers/provider-engine.js — 270

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.authType === "header"
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 272

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.authType === "header"
```
After:
```javascript
settings.authType !== "header"
```

## Browser_Extension/backend/providers/provider-engine.js — 271

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.authType === "header"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 300

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!String(settings.imageField || "").trim() && settings.imageTransport !== "binary"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 303

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(settings.imageField || "").trim()
```
After:
```javascript
String(settings.imageField || "")
```

## Browser_Extension/backend/providers/provider-engine.js — 304

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageField || ""
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 305

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageField || ""
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 314

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageTransport === "binary" && settings.modelId && settings.modelHeaderName
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 316

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageTransport === "binary" && settings.modelId && settings.modelHeaderName
```
After:
```javascript
settings.imageTransport === "binary" && settings.modelId || settings.modelHeaderName
```

## Browser_Extension/backend/providers/provider-engine.js — 317

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageTransport === "binary" && settings.modelId
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 318

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageTransport === "binary" && settings.modelId
```
After:
```javascript
settings.imageTransport === "binary" || settings.modelId
```

## Browser_Extension/backend/providers/provider-engine.js — 319

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageTransport === "binary"
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 323

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(settings.modelHeaderName).trim()
```
After:
```javascript
String(settings.modelHeaderName)
```

## Browser_Extension/backend/providers/provider-engine.js — 324

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(modelHeader) || RESERVED_HEADERS.has(modelHeader.toLowerCase())
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 327

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(modelHeader)
```
After:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(modelHeader)
```

## Browser_Extension/backend/providers/provider-engine.js — 328

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```
After:
```javascript
/[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```

## Browser_Extension/backend/providers/provider-engine.js — 329

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```
After:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+/
```

## Browser_Extension/backend/providers/provider-engine.js — 330

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```
After:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]$/
```

## Browser_Extension/backend/providers/provider-engine.js — 331

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```
After:
```javascript
/^[^!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```

## Browser_Extension/backend/providers/provider-engine.js — 338

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageTransport !== "binary" && settings.modelId && settings.modelField && settings.imageField === settings.modelField
```
After:
```javascript
settings.imageTransport !== "binary" && settings.modelId && settings.modelField || settings.imageField === settings.modelField
```

## Browser_Extension/backend/providers/provider-engine.js — 339

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageTransport !== "binary" && settings.modelId && settings.modelField
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 340

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageTransport !== "binary" && settings.modelId && settings.modelField
```
After:
```javascript
settings.imageTransport !== "binary" && settings.modelId || settings.modelField
```

## Browser_Extension/backend/providers/provider-engine.js — 341

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageTransport !== "binary" && settings.modelId
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 342

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageTransport !== "binary" && settings.modelId
```
After:
```javascript
settings.imageTransport !== "binary" || settings.modelId
```

## Browser_Extension/backend/providers/provider-engine.js — 343

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageTransport !== "binary"
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 346

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.imageField === settings.modelField
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 353

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!String(settings.isAIPath || "").trim() && !String(settings.labelPath || "").trim()
```
After:
```javascript
!String(settings.isAIPath || "").trim() || !String(settings.labelPath || "").trim()
```

## Browser_Extension/backend/providers/provider-engine.js — 355

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(settings.isAIPath || "").trim()
```
After:
```javascript
String(settings.isAIPath || "")
```

## Browser_Extension/backend/providers/provider-engine.js — 358

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.isAIPath || ""
```
After:
```javascript
settings.isAIPath && ""
```

## Browser_Extension/backend/providers/provider-engine.js — 361

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(settings.labelPath || "").trim()
```
After:
```javascript
String(settings.labelPath || "")
```

## Browser_Extension/backend/providers/provider-engine.js — 364

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.labelPath || ""
```
After:
```javascript
settings.labelPath && ""
```

## Browser_Extension/backend/providers/provider-engine.js — 378

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!extraHeaders || Array.isArray(extraHeaders) || typeof extraHeaders !== "object"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 379

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!extraHeaders || Array.isArray(extraHeaders) || typeof extraHeaders !== "object"
```
After:
```javascript
(!extraHeaders || Array.isArray(extraHeaders)) && typeof extraHeaders !== "object"
```

## Browser_Extension/backend/providers/provider-engine.js — 380

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!extraHeaders || Array.isArray(extraHeaders)
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 381

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!extraHeaders || Array.isArray(extraHeaders)
```
After:
```javascript
!extraHeaders && Array.isArray(extraHeaders)
```

## Browser_Extension/backend/providers/provider-engine.js — 383

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof extraHeaders !== "object"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 391

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) || typeof value !== "string" || /[\r\n]/.test(value)
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 392

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) || typeof value !== "string" || /[\r\n]/.test(value)
```
After:
```javascript
(!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) || typeof value !== "string") && /[\r\n]/.test(value)
```

## Browser_Extension/backend/providers/provider-engine.js — 393

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) || typeof value !== "string"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 394

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) || typeof value !== "string"
```
After:
```javascript
!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) && typeof value !== "string"
```

## Browser_Extension/backend/providers/provider-engine.js — 397

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```
After:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+/
```

## Browser_Extension/backend/providers/provider-engine.js — 396

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```
After:
```javascript
/[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
```

## Browser_Extension/backend/providers/provider-engine.js — 400

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof value !== "string"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 407

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
RESERVED_HEADERS.has(name.toLowerCase())
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 427

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(settings.name || "Custom REST API").trim().slice(0, 60)
```
After:
```javascript
String(settings.name || "Custom REST API").trim()
```

## Browser_Extension/backend/providers/provider-engine.js — 428

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
String(settings.name || "Custom REST API").trim()
```
After:
```javascript
String(settings.name || "Custom REST API")
```

## Browser_Extension/backend/providers/provider-engine.js — 430

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.name || "Custom REST API"
```
After:
```javascript
false
```

## Browser_Extension/backend/providers/provider-engine.js — 429

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.name || "Custom REST API"
```
After:
```javascript
true
```

## Browser_Extension/backend/providers/provider-engine.js — 431

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
settings.name || "Custom REST API"
```
After:
```javascript
settings.name && "Custom REST API"
```

## Browser_Extension/frontend/provenance/provenance-core.js — 117

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    reasons.push(...codeList(delta.validationDeltas?.success), ...codeList(delta.validationDeltas?.informational), ...codeList(delta.validationDeltas?.failure));
  }
```
After:
```javascript
{}
```

## Browser_Extension/frontend/provenance/provenance-core.js — 119

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
delta.validationDeltas?.success
```
After:
```javascript
delta.validationDeltas.success
```

## Browser_Extension/frontend/provenance/provenance-core.js — 120

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
delta.validationDeltas?.informational
```
After:
```javascript
delta.validationDeltas.informational
```

## Browser_Extension/frontend/provenance/provenance-core.js — 121

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
delta.validationDeltas?.failure
```
After:
```javascript
delta.validationDeltas.failure
```

## Browser_Extension/frontend/provenance/provenance-core.js — 42

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
status === 'invalid'
```
After:
```javascript
false
```

## Browser_Extension/frontend/provenance/provenance-core.js — 46

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
status === 'no_credentials'
```
After:
```javascript
true
```

## Browser_Extension/frontend/provenance/provenance-core.js — 52

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
status === 'verified'
```
After:
```javascript
true
```

## Browser_Extension/frontend/provenance/provenance-core.js — 53

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
status === 'verified'
```
After:
```javascript
false
```

## Browser_Extension/frontend/provenance/provenance-core.js — 54

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
status === 'verified'
```
After:
```javascript
status !== 'verified'
```

## Browser_Extension/frontend/provenance/provenance-core.js — 57

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
status === 'untrusted_signer'
```
After:
```javascript
true
```

## Browser_Extension/frontend/provenance/provenance-core.js — 58

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
status === 'untrusted_signer'
```
After:
```javascript
false
```

## Browser_Extension/frontend/provenance/provenance-core.js — 59

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
status === 'untrusted_signer'
```
After:
```javascript
status !== 'untrusted_signer'
```

## Browser_Extension/frontend/provenance/provenance-core.js — 66

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## Browser_Extension/frontend/provenance/provenance-core.js — 69

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## Browser_Extension/frontend/provenance/provenance-core.js — 71

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
items.map(x => x?.code).filter(x => typeof x === 'string')
```
After:
```javascript
items.map(x => x?.code)
```

## Browser_Extension/frontend/provenance/provenance-core.js — 73

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
x?.code
```
After:
```javascript
x.code
```

## Browser_Extension/frontend/provenance/provenance-core.js — 75

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof x === 'string'
```
After:
```javascript
true
```

## Browser_Extension/frontend/provenance/provenance-core.js — 79

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
[]
```
After:
```javascript
["Stryker was here"]
```

## Browser_Extension/frontend/provenance/provenance-core.js — 84

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
outcome?.kind
```
After:
```javascript
outcome.kind
```

## Browser_Extension/frontend/provenance/provenance-core.js — 90

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
outcome?.kind
```
After:
```javascript
outcome.kind
```

## Browser_Extension/frontend/provenance/provenance-core.js — 91

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
outcome?.diagnosticCode
```
After:
```javascript
outcome.diagnosticCode
```

## Browser_Extension/frontend/provenance/provenance-core.js — 92

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof store?.active_manifest === 'string' && store.manifests && Object.hasOwn(store.manifests, store.active_manifest) && store.manifests[store.active_manifest]
```
After:
```javascript
true
```

## Browser_Extension/frontend/provenance/provenance-core.js — 98

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof store?.active_manifest === 'string' && store.manifests
```
After:
```javascript
typeof store?.active_manifest === 'string' || store.manifests
```

## Browser_Extension/frontend/provenance/provenance-core.js — 99

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof store?.active_manifest === 'string'
```
After:
```javascript
true
```

## Browser_Extension/frontend/provenance/provenance-core.js — 101

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
store?.active_manifest
```
After:
```javascript
store.active_manifest
```

## Browser_Extension/frontend/provenance/provenance-core.js — 104

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
store?.validation_results
```
After:
```javascript
store.validation_results
```

## Browser_Extension/frontend/provenance/provenance-core.js — 107

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!active || !validation
```
After:
```javascript
!active && !validation
```

## Browser_Extension/frontend/provenance/provenance-core.js — 112

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
(store.validation_results.ingredientDeltas || []).slice(0, 64)
```
After:
```javascript
store.validation_results.ingredientDeltas || []
```

## Browser_Extension/frontend/provenance/provenance-core.js — 116

**Equivalent**. Baseline: Survived; final: Survived. The extra fallback string has no validationDeltas; codeList returns empty lists, adding no reason.

Before:
```javascript
[]
```
After:
```javascript
["Stryker was here"]
```

## Browser_Extension/frontend/provenance/provenance-core.js — 128

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
store.validation_state === 'Invalid'
```
After:
```javascript
false
```

## Browser_Extension/frontend/provenance/provenance-core.js — 147

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
store.validation_state === 'Trusted'
```
After:
```javascript
true
```

## Browser_Extension/frontend/provenance/provenance-core.js — 155

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cryptoValid && bindingValid && store.validation_state === 'Valid' && failures.includes('signingCredential.untrusted')
```
After:
```javascript
cryptoValid && bindingValid && store.validation_state === 'Valid' || failures.includes('signingCredential.untrusted')
```

## Browser_Extension/frontend/provenance/provenance-core.js — 156

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cryptoValid && bindingValid && store.validation_state === 'Valid'
```
After:
```javascript
true
```

## Browser_Extension/frontend/provenance/provenance-core.js — 157

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cryptoValid && bindingValid && store.validation_state === 'Valid'
```
After:
```javascript
cryptoValid && bindingValid || store.validation_state === 'Valid'
```

## Browser_Extension/frontend/provenance/provenance-core.js — 158

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cryptoValid && bindingValid
```
After:
```javascript
true
```

## Browser_Extension/frontend/provenance/provenance-core.js — 159

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cryptoValid && bindingValid
```
After:
```javascript
cryptoValid || bindingValid
```

## Browser_Extension/frontend/provenance/provenance-core.js — 160

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
store.validation_state === 'Valid'
```
After:
```javascript
true
```

## Browser_Extension/frontend/provenance/provenance-core.js — 166

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
status === 'unavailable'
```
After:
```javascript
false
```

## Browser_Extension/frontend/provenance/provenance-core.js — 171

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
[...new Set(reasons)].slice(0, 128)
```
After:
```javascript
[...new Set(reasons)]
```

## Browser_Extension/frontend/provenance/provenance-core.js — 174

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
code.slice(0, 160)
```
After:
```javascript
code
```

## Browser_Extension/frontend/provenance/provenance-core.js — 178

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{ signal }
```
After:
```javascript
{}
```

## Browser_Extension/frontend/provenance/provenance-core.js — 189

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{ signal }
```
After:
```javascript
{}
```

## Browser_Extension/frontend/provenance/provenance-core.js — 192

**Low value**. Baseline: Survived; final: Survived. A verification-stage failure still returns unavailable. Only the diagnostic code/message may be taken from the caught error instead of the stage.

Before:
```javascript
stage === 'bytes_unavailable'
```
After:
```javascript
true
```

## Browser_Extension/frontend/provenance/provenance-core.js — 193

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
stage === 'bytes_unavailable'
```
After:
```javascript
false
```

## Browser_Extension/frontend/provenance/provenance-core.js — 194

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
stage === 'bytes_unavailable'
```
After:
```javascript
stage !== 'bytes_unavailable'
```

## Browser_Extension/frontend/provenance/provenance-core.js — 196

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
error?.code
```
After:
```javascript
error.code
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 97

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    return {
      valid: false,
      error: "The supplied object does not support File.slice() binary reads.",
    };
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 98

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      valid: false,
      error: "The supplied object does not support File.slice() binary reads.",
    }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 99

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 105

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    return {
      valid: false,
      error: `File size (${formatFileSize(candidate.size)}) exceeds the ${formatFileSize(maxBytes)} hex inspection limit.`,
    };
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 106

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      valid: false,
      error: `File size (${formatFileSize(candidate.size)}) exceeds the ${formatFileSize(maxBytes)} hex inspection limit.`,
    }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 107

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 121

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    throw new Error(validation.error);
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 122

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error(validation.error);
```
After:
```javascript
;
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 174

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error(validation.error);
```
After:
```javascript
;
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 190

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    throw new Error("Invalid byte selection range.");
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 191

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("Invalid byte selection range.");
```
After:
```javascript
;
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 201

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    throw new Error("Selection range falls outside the file.");
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 202

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("Selection range falls outside the file.");
```
After:
```javascript
;
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 68

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof file !== "object"
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 76

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof candidate.name !== "string" ||
    typeof candidate.size !== "number" ||
    !Number.isFinite(candidate.size) ||
    candidate.size < 0 ||
    typeof candidate.slice !== "function"
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 77

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof candidate.name !== "string" ||
    typeof candidate.size !== "number" ||
    !Number.isFinite(candidate.size) ||
    candidate.size < 0 ||
    typeof candidate.slice !== "function"
```
After:
```javascript
(typeof candidate.name !== "string" || typeof candidate.size !== "number" || !Number.isFinite(candidate.size) || candidate.size < 0) && typeof candidate.slice !== "function"
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 79

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof candidate.name !== "string" ||
    typeof candidate.size !== "number" ||
    !Number.isFinite(candidate.size) ||
    candidate.size < 0
```
After:
```javascript
(typeof candidate.name !== "string" || typeof candidate.size !== "number" || !Number.isFinite(candidate.size)) && candidate.size < 0
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 78

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof candidate.name !== "string" ||
    typeof candidate.size !== "number" ||
    !Number.isFinite(candidate.size) ||
    candidate.size < 0
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 80

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof candidate.name !== "string" ||
    typeof candidate.size !== "number" ||
    !Number.isFinite(candidate.size)
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 81

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof candidate.name !== "string" ||
    typeof candidate.size !== "number" ||
    !Number.isFinite(candidate.size)
```
After:
```javascript
(typeof candidate.name !== "string" || typeof candidate.size !== "number") && !Number.isFinite(candidate.size)
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 82

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof candidate.name !== "string" ||
    typeof candidate.size !== "number"
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 83

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof candidate.name !== "string" ||
    typeof candidate.size !== "number"
```
After:
```javascript
typeof candidate.name !== "string" && typeof candidate.size !== "number"
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 84

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof candidate.name !== "string"
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 87

**Equivalent**. Baseline: Survived; final: Survived. Number.isFinite already rejects every non-number size.

Before:
```javascript
typeof candidate.size !== "number"
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 91

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
candidate.size < 0
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 94

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof candidate.slice !== "function"
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 102

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
candidate.size > maxBytes
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 103

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
candidate.size > maxBytes
```
After:
```javascript
candidate.size >= maxBytes
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 113

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.type || ""
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 114

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.type || ""
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 115

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.type || ""
```
After:
```javascript
file.type && ""
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 120

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!validation.valid
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 137

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!Number.isInteger(windowSize) || windowSize <= 0
```
After:
```javascript
!Number.isInteger(windowSize) && windowSize <= 0
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 136

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!Number.isInteger(windowSize) || windowSize <= 0
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 139

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
windowSize <= 0
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 140

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
windowSize <= 0
```
After:
```javascript
windowSize < 0
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 143

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
windowSize > MAX_WINDOW_BYTES
```
After:
```javascript
windowSize >= MAX_WINDOW_BYTES
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 173

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!validation.valid
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 177

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!Number.isInteger(startInclusive) || !Number.isInteger(endInclusive) || startInclusive < 0 || endInclusive < startInclusive
```
After:
```javascript
(!Number.isInteger(startInclusive) || !Number.isInteger(endInclusive) || startInclusive < 0) && endInclusive < startInclusive
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 176

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!Number.isInteger(startInclusive) || !Number.isInteger(endInclusive) || startInclusive < 0 || endInclusive < startInclusive
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 178

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!Number.isInteger(startInclusive) || !Number.isInteger(endInclusive) || startInclusive < 0
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 179

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!Number.isInteger(startInclusive) || !Number.isInteger(endInclusive) || startInclusive < 0
```
After:
```javascript
(!Number.isInteger(startInclusive) || !Number.isInteger(endInclusive)) && startInclusive < 0
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 180

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!Number.isInteger(startInclusive) || !Number.isInteger(endInclusive)
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 181

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!Number.isInteger(startInclusive) || !Number.isInteger(endInclusive)
```
After:
```javascript
!Number.isInteger(startInclusive) && !Number.isInteger(endInclusive)
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 184

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
startInclusive < 0
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 187

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
endInclusive < startInclusive
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 194

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size === 0 || startInclusive >= file.size
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 195

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size === 0 || startInclusive >= file.size
```
After:
```javascript
file.size === 0 && startInclusive >= file.size
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 196

**Equivalent**. Baseline: Survived; final: Survived. With a valid non-negative start, start>=file.size already rejects an empty file.

Before:
```javascript
file.size === 0
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 198

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
startInclusive >= file.size
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 199

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
startInclusive >= file.size
```
After:
```javascript
startInclusive > file.size
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 206

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
clampedEndExclusive - startInclusive
```
After:
```javascript
clampedEndExclusive + startInclusive
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts — 209

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
requestedLen > maxBytes
```
After:
```javascript
requestedLen >= maxBytes
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 235

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
token.slice(2)
```
After:
```javascript
token
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 239

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      return { valid: false, error: "Incomplete '0x' byte token in hexadecimal search query." };
    }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 240

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{ valid: false, error: "Incomplete '0x' byte token in hexadecimal search query." }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 241

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 296

**Equivalent**. Baseline: NoCoverage; final: NoCoverage. This branch cannot execute after a nonempty string has been encoded with TextEncoder.

Before:
```javascript
{
    return { valid: false, error: "Enter ASCII text to search." };
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 297

**Equivalent**. Baseline: NoCoverage; final: NoCoverage. This branch cannot execute after a nonempty string has been encoded with TextEncoder.

Before:
```javascript
{ valid: false, error: "Enter ASCII text to search." }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 298

**Equivalent**. Baseline: NoCoverage; final: NoCoverage. This branch cannot execute after a nonempty string has been encoded with TextEncoder.

Before:
```javascript
false
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 304

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    return {
      valid: false,
      error: `Search query exceeds the ${MAX_SEARCH_QUERY_BYTES}-byte limit.`,
    };
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 305

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      valid: false,
      error: `Search query exceeds the ${MAX_SEARCH_QUERY_BYTES}-byte limit.`,
    }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 306

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 328

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    throw new Error(validation.error);
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 329

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error(validation.error);
```
After:
```javascript
;
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 337

**Low value**. Baseline: NoCoverage; final: Survived. Invalid/empty queries still fail; the specific validation message or rejection point changes.

Before:
```javascript
{
    throw new Error(parsed.error);
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 338

**Low value**. Baseline: NoCoverage; final: Survived. Invalid/empty queries still fail; the specific validation message or rejection point changes.

Before:
```javascript
throw new Error(parsed.error);
```
After:
```javascript
;
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 366

**Real gap**. Baseline: NoCoverage; final: Killed. The returned matches can be unchanged, but early exit or extra file reads/work differ. Left as an explicit performance/IO edge gap rather than claiming global equivalence.

Before:
```javascript
{
    return {
      matches: [],
      truncated: file.size > scanLimit,
      searchedBytes: scanLimit,
    };
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 367

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      matches: [],
      truncated: file.size > scanLimit,
      searchedBytes: scanLimit,
    }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 368

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
[]
```
After:
```javascript
["Stryker was here"]
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 369

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > scanLimit
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 370

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > scanLimit
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 371

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > scanLimit
```
After:
```javascript
file.size >= scanLimit
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 372

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > scanLimit
```
After:
```javascript
file.size <= scanLimit
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 382

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      throw createAbortError();
    }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 389

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      throw createAbortError();
    }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 423

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
          truncated = true;
          return {
            matches,
            truncated,
            searchedBytes: cursor + i + pattern.length,
          };
        }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 424

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 425

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
            matches,
            truncated,
            searchedBytes: cursor + i + pattern.length,
          }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 426

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cursor + i + pattern.length
```
After:
```javascript
cursor + i - pattern.length
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 427

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
cursor + i
```
After:
```javascript
cursor - i
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 442

**Equivalent**. Baseline: NoCoverage; final: Survived. setTimeout is a function in the supported Node/browser execution environment.

Before:
```javascript
typeof setTimeout === "function"
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 443

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof setTimeout === "function"
```
After:
```javascript
typeof setTimeout !== "function"
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 445

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 446

**Real gap**. Baseline: NoCoverage; final: Timeout. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
(resolve) => setTimeout(resolve, 0)
```
After:
```javascript
() => undefined
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 451

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    truncated = true;
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 452

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
true
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 215

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
256 * 1024 * 1024
```
After:
```javascript
256 * 1024 / 1024
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 216

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
256 * 1024
```
After:
```javascript
256 / 1024
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 218

**Equivalent**. Baseline: Survived; final: Survived. Later split/filter removes surrounding whitespace; valid bytes are unchanged (also independently replayed).

Before:
```javascript
String(rawQuery ?? "").trim()
```
After:
```javascript
String(rawQuery ?? "")
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 223

**Low value**. Baseline: Survived; final: Survived. Invalid/empty queries still fail; the specific validation message or rejection point changes.

Before:
```javascript
!trimmed
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 224

**Low value**. Baseline: Survived; final: Survived. Invalid/empty queries still fail; the specific validation message or rejection point changes.

Before:
```javascript
{
    return { valid: false, error: "Enter one or more hexadecimal bytes (e.g. FF D8 FF)." };
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 228

**Equivalent**. Baseline: Survived; final: Survived. The input is already trimmed and a + quantifier consumes consecutive delimiters, so the tokens are nonempty.

Before:
```javascript
trimmed.split(/[\s,]+/).filter(Boolean)
```
After:
```javascript
trimmed.split(/[\s,]+/)
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 229

**Low value**. Baseline: Survived; final: Survived. Invalid/empty queries still fail; the specific validation message or rejection point changes.

Before:
```javascript
/[\s,]+/
```
After:
```javascript
/[\s,]/
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 234

**Equivalent**. Baseline: Survived; final: Survived. An internal 0x cannot become valid hex merely by stripping the first two characters; only the valid leading prefix can be accepted.

Before:
```javascript
/^0x/i
```
After:
```javascript
/0x/i
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 238

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!clean
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 247

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^[0-9a-f]+$/i
```
After:
```javascript
/[0-9a-f]+$/i
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 248

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
/^[0-9a-f]+$/i
```
After:
```javascript
/^[0-9a-f]+/i
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 266

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
byteLen > MAX_SEARCH_QUERY_BYTES
```
After:
```javascript
byteLen >= MAX_SEARCH_QUERY_BYTES
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 273

**Equivalent**. Baseline: Survived; final: Survived. The extra Uint8Array write is out of bounds and ignored.

Before:
```javascript
i < byteLen
```
After:
```javascript
i <= byteLen
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 278

**Equivalent**. Baseline: Survived; final: Survived. parseInt consumes more leading hex digits, but the unchanged end index retains the same last byte; Uint8Array truncates high bits.

Before:
```javascript
i * 2
```
After:
```javascript
i / 2
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 288

**Low value**. Baseline: Survived; final: Survived. Invalid/empty queries still fail; the specific validation message or rejection point changes.

Before:
```javascript
!query
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 289

**Low value**. Baseline: Survived; final: Survived. Invalid/empty queries still fail; the specific validation message or rejection point changes.

Before:
```javascript
{
    return { valid: false, error: "Enter ASCII text to search." };
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 294

**Equivalent**. Baseline: Survived; final: Survived. Every nonempty string has a nonempty UTF-8 encoding; the earlier empty-query guard handles the zero-length case.

Before:
```javascript
encoded.length === 0
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 301

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
encoded.length > MAX_SEARCH_QUERY_BYTES
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 302

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
encoded.length > MAX_SEARCH_QUERY_BYTES
```
After:
```javascript
encoded.length >= MAX_SEARCH_QUERY_BYTES
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 314

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
byte >= 0x41
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 315

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
byte >= 0x41
```
After:
```javascript
byte > 0x41
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 318

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
byte <= 0x5a
```
After:
```javascript
byte < 0x5a
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 327

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!validation.valid
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 336

**Low value**. Baseline: Survived; final: Survived. Invalid/empty queries still fail; the specific validation message or rejection point changes.

Before:
```javascript
!parsed.valid
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 339

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
mode === "ascii"
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 345

**Equivalent**. Baseline: Survived; final: Survived. The extra normalization/write is at an out-of-bounds typed-array index and has no effect.

Before:
```javascript
i < pattern.length
```
After:
```javascript
i <= pattern.length
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 350

**Equivalent**. Baseline: Survived; final: Survived. The loop checks the same already-aborted signal before its first read.

Before:
```javascript
signal?.aborted
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 352

**Equivalent**. Baseline: Survived; final: Survived. The loop checks the same already-aborted signal before its first read.

Before:
```javascript
{
    throw createAbortError();
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 355

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options.maxMatches ?? MAX_SEARCH_MATCHES
```
After:
```javascript
options.maxMatches && MAX_SEARCH_MATCHES
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 356

**Real gap**. Baseline: Survived; final: Timeout. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.max(pattern.length, options.chunkSize ?? SEARCH_CHUNK_BYTES)
```
After:
```javascript
Math.min(pattern.length, options.chunkSize ?? SEARCH_CHUNK_BYTES)
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 357

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options.chunkSize ?? SEARCH_CHUNK_BYTES
```
After:
```javascript
options.chunkSize && SEARCH_CHUNK_BYTES
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 359

**Real gap**. Baseline: Survived; final: Killed. The returned matches can be unchanged, but early exit or extra file reads/work differ. Left as an explicit performance/IO edge gap rather than claiming global equivalence.

Before:
```javascript
file.size === 0 || pattern.length > scanLimit
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 360

**Real gap**. Baseline: Survived; final: Killed. The returned matches can be unchanged, but early exit or extra file reads/work differ. Left as an explicit performance/IO edge gap rather than claiming global equivalence.

Before:
```javascript
file.size === 0 || pattern.length > scanLimit
```
After:
```javascript
file.size === 0 && pattern.length > scanLimit
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 361

**Equivalent**. Baseline: Survived; final: Survived. For an empty file the nonempty pattern is already longer than scanLimit, so the other side of the OR still triggers the same early return.

Before:
```javascript
file.size === 0
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 363

**Real gap**. Baseline: Survived; final: Killed. The returned matches can be unchanged, but early exit or extra file reads/work differ. Left as an explicit performance/IO edge gap rather than claiming global equivalence.

Before:
```javascript
pattern.length > scanLimit
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 364

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
pattern.length > scanLimit
```
After:
```javascript
pattern.length >= scanLimit
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 374

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 376

**Equivalent**. Baseline: Survived; final: Survived. The sliceEnd>=scanLimit break exits before cursor can equal scanLimit at another loop check; the extra equality case is unreachable.

Before:
```javascript
cursor < scanLimit
```
After:
```javascript
cursor <= scanLimit
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 380

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
signal?.aborted
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 383

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
Math.min(scanLimit, cursor + chunkSize)
```
After:
```javascript
Math.max(scanLimit, cursor + chunkSize)
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 387

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
signal?.aborted
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 390

**Equivalent**. Baseline: Survived; final: Survived. Extra candidate starts read undefined past the chunk end and cannot match a nonempty byte pattern; only redundant comparison work is added.

Before:
```javascript
chunk.length - pattern.length
```
After:
```javascript
chunk.length + pattern.length
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 392

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
i <= maxStart
```
After:
```javascript
i < maxStart
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 402

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
mode === "ascii"
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 420

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
matches.length >= maxMatches
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 421

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
matches.length >= maxMatches
```
After:
```javascript
matches.length > maxMatches
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 434

**Real gap**. Baseline: Survived; final: Timeout. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
pattern.length - 1
```
After:
```javascript
pattern.length + 1
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 435

**Equivalent**. Baseline: Survived; final: Survived. Multiples of four occur at the same iterations for a positive or negative counter, so yielding is unchanged.

Before:
```javascript
chunksRead++
```
After:
```javascript
chunksRead--
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 436

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
chunksRead % 4 === 0 && typeof setTimeout === "function"
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 437

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
chunksRead % 4 === 0 && typeof setTimeout === "function"
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 438

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
chunksRead % 4 === 0 && typeof setTimeout === "function"
```
After:
```javascript
chunksRead % 4 === 0 || typeof setTimeout === "function"
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 439

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
chunksRead % 4 === 0
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 440

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
chunksRead % 4 === 0
```
After:
```javascript
chunksRead % 4 !== 0
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 441

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
chunksRead % 4
```
After:
```javascript
chunksRead * 4
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 448

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > scanLimit
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 447

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > scanLimit
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 449

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > scanLimit
```
After:
```javascript
file.size >= scanLimit
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts — 450

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > scanLimit
```
After:
```javascript
file.size <= scanLimit
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 475

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    throw new Error("Web Crypto API (crypto.subtle) is not supported in this environment.");
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 476

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new Error("Web Crypto API (crypto.subtle) is not supported in this environment.");
```
After:
```javascript
;
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 480

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
  if (options?.signal?.aborted) {
    throw new DOMException("Hashing operation was cancelled.", "AbortError");
  }

  // Handle empty file explicitly
  if (file.size === 0) {
    options?.onProgress?.(1);
    return "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
  }

  // Safety check on file size
  if (file.size > MAX_BROWSER_FILE_SIZE) {
    throw new Error(
      `File exceeds the 1 GB client-side browser memory limit (${(file.size / (1024 * 1024 * 1024)).toFixed(2)} GB).`
    );
  }

  // If reading in chunks to provide visual progress on medium/large files
  const chunkSize = 2 * 1024 * 1024; // 2 MB progress slices
  if (options?.onProgress && file.size > chunkSize) {
    const totalChunks = Math.ceil(file.size / chunkSize);
    for (let c = 0; c < totalChunks; c++) {
      if (options.signal?.aborted) {
        throw new DOMException("Hashing operation was cancelled.", "AbortError");
      }
      options.onProgress(c / totalChunks);
      // Yield to allow UI redraw
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const arrayBuffer = await file.arrayBuffer();
  if (options?.signal?.aborted) {
    throw new DOMException("Hashing operation was cancelled.", "AbortError");
  }

  const hash = await computeBufferHash(arrayBuffer);
  options?.onProgress?.(1);
  return hash;
}
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 481

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.signal?.aborted
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 482

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.signal?.aborted
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 483

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.signal?.aborted
```
After:
```javascript
options?.signal.aborted
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 484

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.signal
```
After:
```javascript
options.signal
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 485

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    throw new DOMException("Hashing operation was cancelled.", "AbortError");
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 486

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new DOMException("Hashing operation was cancelled.", "AbortError");
```
After:
```javascript
;
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 489

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size === 0
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 490

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size === 0
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 491

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size === 0
```
After:
```javascript
file.size !== 0
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 492

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    options?.onProgress?.(1);
    return "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 493

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.onProgress?.(1)
```
After:
```javascript
options?.onProgress(1)
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 494

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.onProgress
```
After:
```javascript
options.onProgress
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 496

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > MAX_BROWSER_FILE_SIZE
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 497

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > MAX_BROWSER_FILE_SIZE
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 498

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > MAX_BROWSER_FILE_SIZE
```
After:
```javascript
file.size >= MAX_BROWSER_FILE_SIZE
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 499

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > MAX_BROWSER_FILE_SIZE
```
After:
```javascript
file.size <= MAX_BROWSER_FILE_SIZE
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 500

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    throw new Error(
      `File exceeds the 1 GB client-side browser memory limit (${(file.size / (1024 * 1024 * 1024)).toFixed(2)} GB).`
    );
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 503

**Low value**. Baseline: NoCoverage; final: Survived. Only the size number in the rejection message changes; oversize files are still rejected before reading.

Before:
```javascript
file.size / (1024 * 1024 * 1024)
```
After:
```javascript
file.size * (1024 * 1024 * 1024)
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 504

**Low value**. Baseline: NoCoverage; final: Survived. Only the size number in the rejection message changes; oversize files are still rejected before reading.

Before:
```javascript
1024 * 1024 * 1024
```
After:
```javascript
1024 * 1024 / 1024
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 505

**Low value**. Baseline: NoCoverage; final: Survived. Only the size number in the rejection message changes; oversize files are still rejected before reading.

Before:
```javascript
1024 * 1024
```
After:
```javascript
1024 / 1024
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 506

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
2 * 1024 * 1024
```
After:
```javascript
2 * 1024 / 1024
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 507

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
2 * 1024
```
After:
```javascript
2 / 1024
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 508

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.onProgress && file.size > chunkSize
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 509

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.onProgress && file.size > chunkSize
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 510

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.onProgress && file.size > chunkSize
```
After:
```javascript
options?.onProgress || file.size > chunkSize
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 511

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.onProgress
```
After:
```javascript
options.onProgress
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 512

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > chunkSize
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 513

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > chunkSize
```
After:
```javascript
file.size >= chunkSize
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 514

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size > chunkSize
```
After:
```javascript
file.size <= chunkSize
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 515

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    const totalChunks = Math.ceil(file.size / chunkSize);
    for (let c = 0; c < totalChunks; c++) {
      if (options.signal?.aborted) {
        throw new DOMException("Hashing operation was cancelled.", "AbortError");
      }
      options.onProgress(c / totalChunks);
      // Yield to allow UI redraw
      await new Promise((r) => setTimeout(r, 0));
    }
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 516

**Real gap**. Baseline: NoCoverage; final: Timeout. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
file.size / chunkSize
```
After:
```javascript
file.size * chunkSize
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 517

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
c < totalChunks
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 518

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
c < totalChunks
```
After:
```javascript
c <= totalChunks
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 519

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
c < totalChunks
```
After:
```javascript
c >= totalChunks
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 520

**Real gap**. Baseline: NoCoverage; final: Timeout. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
c++
```
After:
```javascript
c--
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 521

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      if (options.signal?.aborted) {
        throw new DOMException("Hashing operation was cancelled.", "AbortError");
      }
      options.onProgress(c / totalChunks);
      // Yield to allow UI redraw
      await new Promise((r) => setTimeout(r, 0));
    }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 522

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options.signal?.aborted
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 523

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options.signal?.aborted
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 524

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options.signal?.aborted
```
After:
```javascript
options.signal.aborted
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 525

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
        throw new DOMException("Hashing operation was cancelled.", "AbortError");
      }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 526

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new DOMException("Hashing operation was cancelled.", "AbortError");
```
After:
```javascript
;
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 530

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
c / totalChunks
```
After:
```javascript
c * totalChunks
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 531

**Real gap**. Baseline: NoCoverage; final: Timeout. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
(r) => setTimeout(r, 0)
```
After:
```javascript
() => undefined
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 532

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.signal?.aborted
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 533

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.signal?.aborted
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 534

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.signal?.aborted
```
After:
```javascript
options?.signal.aborted
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 535

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.signal
```
After:
```javascript
options.signal
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 536

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
    throw new DOMException("Hashing operation was cancelled.", "AbortError");
  }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 537

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
throw new DOMException("Hashing operation was cancelled.", "AbortError");
```
After:
```javascript
;
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 540

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.onProgress?.(1)
```
After:
```javascript
options?.onProgress(1)
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 541

**Real gap**. Baseline: NoCoverage; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
options?.onProgress
```
After:
```javascript
options.onProgress
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 454

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
1024 * 1024 * 1024
```
After:
```javascript
1024 * 1024 / 1024
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 455

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
1024 * 1024
```
After:
```javascript
1024 / 1024
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 466

**Equivalent**. Baseline: Survived; final: Survived. globalThis exists in the supported Node/browser runtime, so its availability ternary chooses the same branch.

Before:
```javascript
typeof globalThis !== "undefined"
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 471

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!cryptoObj || !cryptoObj.subtle
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts — 472

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!cryptoObj || !cryptoObj.subtle
```
After:
```javascript
!cryptoObj && !cryptoObj.subtle
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 0

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "image/x-png": "image/png",
  "image/x-ms-bmp": "image/bmp",
  "image/vnd.microsoft.icon": "image/x-icon",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/x-flac": "audio/flac",
  "audio/mp3": "audio/mpeg",
  "audio/x-m4a": "audio/mp4",
  "video/avi": "video/x-msvideo",
  "video/msvideo": "video/x-msvideo",
  "application/x-zip-compressed": "application/zip",
  "application/x-rar-compressed": "application/vnd.rar",
  "application/x-gzip": "application/gzip",
  "text/xml": "application/xml",
  "application/x-dosexec": "application/x-msdownload",
}
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 20

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
typeof rawMime !== "string"
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 25

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
rawMime.split(";")[0]?.trim().toLowerCase()
```
After:
```javascript
rawMime.split(";")[0]?.trim().toUpperCase()
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 26

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
rawMime.split(";")[0]?.trim()
```
After:
```javascript
rawMime.split(";")[0]
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 27

**Equivalent**. Baseline: Survived; final: Survived. String.split always supplies element zero; optional access before trim is redundant after the input guard.

Before:
```javascript
rawMime.split(";")[0]?.trim
```
After:
```javascript
rawMime.split(";")[0].trim
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 31

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!base || !base.includes("/")
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 32

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
!base || !base.includes("/")
```
After:
```javascript
!base && !base.includes("/")
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 43

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
{
      normalizedBrowserMime: "",
      isReported: false,
      isGeneric: false,
      matchesDetected: false,
    }
```
After:
```javascript
{}
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 46

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 47

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
false
```
After:
```javascript
true
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 49

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
normalizedBrowserMime === "application/octet-stream" ||
    normalizedBrowserMime === "binary/octet-stream"
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 50

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
normalizedBrowserMime === "application/octet-stream" ||
    normalizedBrowserMime === "binary/octet-stream"
```
After:
```javascript
normalizedBrowserMime === "application/octet-stream" && normalizedBrowserMime === "binary/octet-stream"
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 51

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
normalizedBrowserMime === "application/octet-stream"
```
After:
```javascript
false
```

## functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts — 54

**Real gap**. Baseline: Survived; final: Killed. The baseline missed this decision, state transition, boundary or output-field change; the expanded tests now detect it. Timeout detection is reported separately.

Before:
```javascript
normalizedBrowserMime === "binary/octet-stream"
```
After:
```javascript
false
```
