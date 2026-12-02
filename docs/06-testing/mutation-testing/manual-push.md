# Push the work yourself

These instructions cover publishing the original delivery from a fresh checkout. The measured source is commit `1473604952a9f5e39b3b81560503111f5fb8e613`. Your team's main may have advanced; preserve those newer changes and rerun tests on the branch you propose to merge.

## 1. Update and branch

On your own computer:

```bash
cd Mad-Eye-Moody-Lens
git checkout main
git pull
git checkout -b mutation-testing
```

Use Linux or WSL for reproducing the recorded fork-based Python run. Use Python 3.12 and Node 24 for closest reproduction.

## 2. Apply the files

The delivery's `changes/` folder preserves repository-relative paths. Its patch is an alternative to manually copying those files:

```bash
git apply --check /path/to/mutation-testing.patch
git apply /path/to/mutation-testing.patch
```

If `--check` reports a conflict after the team's newer merges, copy the new tests/documentation/configuration files manually and merge the small existing-file changes. Do not overwrite newer whole manifests with old snapshot copies.

| Deliverable | Destination |
|---|---|
| `test_mutation_gaps.py` | `functional-ui-models-backend/backend/tests/` |
| `audio-risk-mutation.test.mjs` | `docs/06-testing/mutation-testing/extension-tests/` |
| `zerotrue-mutation.test.mjs` | `docs/06-testing/mutation-testing/extension-tests/` |
| `provider-mutation.test.mjs` | `docs/06-testing/mutation-testing/extension-tests/` |
| `provenance-mutation.test.mjs` | `docs/06-testing/mutation-testing/extension-tests/` |
| `forensic-mutation.test.mjs` | `functional-ui-models-backend/frontend/tests/` |
| Markdown, CSV ledger, inventories | `docs/06-testing/mutation-testing/` |
| Five `stryker*.config.json` files | Repository root |
| `[tool.mutmut]` section | Append to backend `pyproject.toml` |

Add `tests/forensic-mutation.test.mjs` to the frontend `package.json` test command. This is a deliberate test-registration change; no Stryker dependency changes were made to project package manifests.

Add these lines to root `.gitignore`:

```gitignore
mutants/
.stryker-tmp/
reports/
node_modules
.venv/
.venv-mutation/
__pycache__/
.pytest_cache/
*.bak
*.backup
*~
```

`node_modules` has no trailing slash so it also ignores the symlink used for the external Stryker installation.

## 3. Verify and commit

Run the suites and mutation commands in `commands.md`/`README.md`, using your virtualenv path. Newer main code can legitimately change measured results; record its commit and update results only from the commands you actually run.

```bash
git add .gitignore
git add functional-ui-models-backend/backend/pyproject.toml
git add functional-ui-models-backend/backend/tests/test_mutation_gaps.py
git add Browser_Extension/backend/package.json
git add functional-ui-models-backend/frontend/tests/forensic-mutation.test.mjs
git add functional-ui-models-backend/frontend/package.json
git add stryker*.config.json
git add docs/06-testing/mutation-testing/
git diff --cached --stat
git diff --cached --name-only
git commit -m "test: add mutation testing and regression cases"
git push -u origin mutation-testing
```

Do not commit `mutants/`, `.stryker-tmp/`, generated `reports/`, virtual environments, `node_modules`, backup files, or the delivery's raw `evidence/` folder by accident. The curated Markdown/CSV evidence under docs is intentional documentation.

Do not commit `package.json`/`package-lock.json` changes that only result from installing Stryker unless you decide to keep Stryker as a dev dependency. Keep the deliberate frontend test-script registration. The provided approach installs Stryker outside the repository and requires no Stryker-only manifest/lock changes.

## 4. Open the pull request

On GitHub, open the repository, choose **Pull requests → New pull request**, set **base: main** and **compare: mutation-testing**, then choose **Create pull request**. Request your team leader's review.

Suggested title: `Add mutation testing for decision and security logic`.

Suggested description:

> Adds mutation configurations, pytest/node:test regression cases, and a documented before/after study for decision and security logic. Production implementations are unchanged. Measurements identify their exact source commit, distinguish assertion kills from timeouts, and retain equivalent/low-value survivors and any deferred contract gaps. See docs/06-testing/mutation-testing/ for scope, raw-count tables, triage and reproduction commands.
