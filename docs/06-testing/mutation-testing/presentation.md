# Five-minute presentation

The follow-up measurements refer to the historical run with 19 additional tests. The configurations in this branch run against the existing suites.

| Time | Slide | What to say |
|---|---|---|
| 0:00–0:45 | What mutation testing means | We deliberately change one small behavior and check whether a passing test fails. Coverage says a line ran; mutation testing asks whether tests notice a fault. |
| 0:45–1:30 | Why this project needs it | A wrong API-key check, upload boundary or speech alert rule can be more consequential than an untested display detail. Show the freshly measured commit and baseline suite results. |
| 1:30–2:20 | One real example | Show `key in settings.api_keys` changed to `key not in settings.api_keys`. Explain that the original suite let this mutant survive; the new valid/invalid-key test catches it. |
| 2:20–3:15 | Results | Use the measured per-file table. Highlight the previously untested audio-risk engine. Explain generated, ignored, killed, survived, not covered and timed out. |
| 3:15–4:00 | Survivor judgment | Show an equivalent typed-array write and an error-message-only change. Explain why we keep them in the denominator rather than forcing a perfect score. |
| 4:00–5:00 | Limits and team workflow | Tests use stubs, not model weights. This study does not establish model accuracy. Mutation runs cost more than unit tests, so industry often scopes them to changed code. The team reviews a PR; no automated push was made. |

## A simple slide example

Original:

```python
if key and key in settings.api_keys:
    return "k:" + _digest(key), True
```

Actual mutant:

```python
if key and key not in settings.api_keys:
    return "k:" + _digest(key), True
```

Test idea: a configured key must return authenticated=True; an invalid key must return authenticated=False and use the anonymous identity. This mutant was in the saved baseline and has an individually replayed new-test kill witness.

## Likely questions

| Question | Short answer |
|---|---|
| How does this differ from coverage? | Coverage measures execution. Mutation testing checks whether assertions detect changed behavior. |
| Why not 100%? | Some mutants are equivalent, some only alter text, and some need contract decisions. A perfect score is not a security certificate. |
| Did you test the neural-network models? | No. We tested decision/security logic with lightweight dependencies and stubs. Real model tests were outside mutation scope. |
| Why mutmut and Stryker? | They work with the project's Python/JavaScript ecosystems and its existing pytest/node:test tests. |
| Why the TAP runner? | Node's built-in test runner can produce TAP. The Stryker plugin uses that output and counts each test file as one runner test. |
| Why could you mutate TypeScript? | The tests imported it through Node 24's native erasable-type loader; normal and instrumented dry runs passed. |
| Are timeouts assertion kills? | No. Stryker includes timeout detections in its score, but our tables show them separately. |
| Why skip vendor code and React components? | Vendor integrity and component behavior need different checks; this study focuses on owned unit-testable logic. |
| Does a survivor always mean a bug? | No. It may reveal a test gap, an equivalent change, or a low-value text change. A surviving mutant is not automatically a production bug. |
| How do you know new tests catch faults? | Each new test passes on original code and has a saved exact-mutant replay that fails. |
| Did production behavior change? | Production implementation files were kept unchanged. Tests, configurations and documentation were added. |
| Why did a few previously killed mutants survive later? | Test selection/timing and implementation-equivalent variants can affect tool results. The ledger explicitly includes new final survivors instead of assuming all transitions are monotonic. |
| How would the team use it in CI? | Keep ordinary tests on every change; run targeted mutation batches on changed consequential logic or scheduled reviews. Avoid a blanket 100% gate. |

## Industry references

- Google's published system mutates changed code during review, filters unhelpful mutants and uses historical operator usefulness: https://research.google/pubs/practical-mutation-testing-at-scale-a-view-from-google/
- Facebook/Meta's Mutation Monkey study learned error-inducing patterns from fixes: https://arxiv.org/abs/2010.13464
- PIT (Java/JVM): https://pitest.org/
- Stryker TAP runner: https://stryker-mutator.io/docs/stryker-js/tap-runner/
- mutmut: https://mutmut.readthedocs.io/en/latest/
