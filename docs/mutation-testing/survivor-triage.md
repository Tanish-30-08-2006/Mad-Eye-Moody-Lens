# Survivor triage

The follow-up measurements refer to the historical run with 19 additional tests. The configurations in this branch run against the existing suites.

The ledger contains 1393 records: every baseline survivor/not-covered mutant and any new final survivor. See [survivor-ledger.csv](survivor-ledger.csv) and [survivor-changes.md](survivor-changes.md) for each exact code change, explanation, category and final status. This is not a sample-only audit.

| Category | All ledger entries | Still survived/not covered |
|---|---:|---:|
| Real gap | 1076 | 4 |
| Equivalent | 99 | 91 |
| Low value | 218 | 164 |

Real gaps cover API-key validation, HMAC identity, rate-limit buckets/expiry/retry boundaries, temporary upload paths and streaming limits, deep-validation caps, weighted aggregation, label clamps, duplicate grouping/partial failure, temporal speech policies, provider URL/header checks, provenance evidence, file/clipboard caps, binary search and hashing/cancellation. The new tests were added beside the existing tests and pass on original code.

Equivalent changes remain in the score. Examples: redundant type checks protected by Number.isFinite; typed-array writes beyond the end; default HTTP 422 omitted; exact even combinatorial counts using / instead of //; and early hex-query trim followed by splitting/filtering. Equivalent here is a reasoned claim under the explicitly stated contract, not a claim that every conceivable environment or performance characteristic is identical.

Low-value changes only alter error/diagnostic text, displayed explanation arithmetic or metrics labels. Missing/invalid message values were tested separately from mere capitalization.

Remaining real gaps are deliberately explicit below. They mostly concern unusual malformed-provider responses, rejection timing or redundant work rather than ordinary verdict decisions. Some need a requirements decision: for example, the URL API currently returns envelopes with no status; writing a test that demands permissive null-body success would entrench that behavior. These are not claimed fixed.

| File / mutant | Final | Deliberately left because |
|---|---|---|
| `Browser_Extension/backend/audio/zerotrue-client.js#553` | Survived | Removing optional access changes malformed or null successful response handling. Deliberately deferred: the current URL client accepts missing-status envelopes, so a product decision is needed before adding a test that endorses that permissive behavior. |
| `Browser_Extension/backend/audio/zerotrue-client.js#554` | Survived | Removing optional access changes malformed or null successful response handling. Deliberately deferred: the current URL client accepts missing-status envelopes, so a product decision is needed before adding a test that endorses that permissive behavior. |
| `Browser_Extension/backend/audio/zerotrue-client.js#545` | Survived | Removing optional access changes malformed or null successful response handling. Deliberately deferred: the current URL client accepts missing-status envelopes, so a product decision is needed before adding a test that endorses that permissive behavior. |
| `Browser_Extension/backend/audio/zerotrue-client.js#552` | Survived | Removing optional access changes malformed or null successful response handling. Deliberately deferred: the current URL client accepts missing-status envelopes, so a product decision is needed before adding a test that endorses that permissive behavior. |

The two audio-risk-engine survivors change explanation numbers only. Production implementations were not changed to suppress mutants, and no post-baseline exclusions were introduced. A timeout is a separate tool outcome, not proof that an assertion identified a fault.
