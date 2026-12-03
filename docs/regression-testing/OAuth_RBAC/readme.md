# Regression Testing

## Overview
**Regression testing** is the practice of re-running functional and non-functional tests after code, configuration, or environment changes to verify that existing software features still work as expected. Any previously working functionality broken by an update is referred to as a **regression**.

---

## When to Run Regression Tests
* After **bug fixes** or **new feature** additions
* Following **configuration updates**, server/environment changes, or feature flag toggles
* During **CI/CD** pipeline builds or prior to a production release

---

## Testing Approaches
* **Retest-All:** Executes every test case in the suite. Thorough, though slower and more resource-intensive for large applications.
* **Selective / Partial:** Runs a targeted subset of tests covering areas directly impacted by recent changes.
* **Risk-Based / Prioritized:** Orders or selects tests based on business criticality and likelihood of failure.
* **Progressive:** Introduces new test cases when software specifications or requirements change.
* **Corrective:** Reuses existing test cases when no specification changes have occurred.

---

## Regression Testing vs. Retesting

| Aspect | Regression Testing | Retesting |
| :--- | :--- | :--- |
| **Purpose** | Ensures recent changes did not unintentionally break existing functionality. | Confirms that a specific, previously reported bug has been fixed. |
| **Scope** | Broad; covers unchanged areas and core user journeys. | Narrow; focuses strictly on the failed test cases tied to the bug. |
| **Automation** | Heavily automated for speed and repeatability. | Often performed manually or triggered once for verification. |

---

## Best Practices
* **Automate in CI/CD:** Automate repetitive, high-value tests and trigger them automatically on pull requests or builds.
* **Prioritize Core Flows:** Run critical user journeys and high-risk modules first to catch major issues early.
* **Maintain Suite Health:** Regularly audit, update, and prune obsolete or flaky tests to keep execution fast and reliable.

---

## References
* [GeeksforGeeks — Regression Testing](https://geeksforgeeks.org)
* [Wikipedia — Regression Testing](https://wikipedia.org)
