# White-box testing

We tested Mad-Eye Moody Lens at commit `281d4e3689a764bf3b8a632ab2689410ccaec68e` on December 2, 2026. We reviewed the code and checked how it handles normal inputs, edge cases, and failures.

**501 cases ran.** 497 passed and four reproduced known defects. There were zero unexpected failures and zero skipped cases. The run included 458 repository tests and 43 audit tests.

| Suite | Passed | Known failures |
| --- | ---: | ---: |
| Browser extension | 199 | 0 |
| Web frontend | 132 | 2 |
| Backend API | 111 | 1 |
| Telegram bot | 48 | 1 |
| Chromium | 7 | 0 |

Five extension integration cases also passed against PostgreSQL, Redis, and a separate Celery worker. The Docker smoke test passed using an HTTPS package mirror in a temporary build. All three pretrained detectors returned scores on synthetic inputs.

## Coverage

| Component | Files measured | Lines | Branches | Functions |
| --- | ---: | ---: | ---: | ---: |
| Extension | 18 of 27 | 81.82% | 75.33% | 73.80% |
| Web frontend | 24 of 120 | 87.56% | 72.99% | 90.91% |
| Backend | 48 of 50 | 76.84% | 56.83% | 74.70% |
| Telegram bot | 8 of 8 | 82.09% | 69.15% | 81.11% |

Node measured the source its tests loaded. Python line percentages count executable statements, and function percentages count functions with at least one covered body line. The coverage targets remain unmet across the project.

Live providers and accounts, toolbar-initiated tab capture, deployment behavior, and model accuracy on labeled media still need testing.

[How to run the tests](TESTING.md) · [Findings](FINDINGS.md)
