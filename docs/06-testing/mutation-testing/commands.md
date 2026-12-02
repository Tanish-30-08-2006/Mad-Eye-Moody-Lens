# Executed commands and reproduction

Original parent directory: `/workspace/scratch/a68a8f271ec0`; repository is its `Mad-Eye-Moody-Lens` child. The delivery's evidence directory preserves stdout/stderr, dependency freeze, configurations embedded in Stryker reports, raw mutation reports and witness commands. Commands below are the executed commands relevant to reproducing the measurements; ordinary source-reading commands are omitted. Replace the absolute virtualenv path with yours.

## Checkout and inventory

```bash
# Parent
git clone --branch main --single-branch https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens.git
# Repository
cat CLAUDE.md
git log -10 --date=iso-strict --format='%h %ad %s'
git rev-parse HEAD
find . -maxdepth 3 -type d -not -path './.git*'
git ls-tree -d -r --name-only HEAD
rg --files -g AGENTS.md -g '*test*' -g '*spec*' -g 'pyproject.toml' -g '*requirements*' -g package.json -g '*pytest*'
rg --files -g 'test_*.py' -g '*.test.*' -g '*.spec.*'
cat /etc/os-release
uname -srm
python --version
node --version
npm --version
```

## Dependencies

```bash
# Parent
python -m venv .venv-mutation
.venv-mutation/bin/pip install 'mutmut>=3,<4' pytest fakeredis fastapi uvicorn gunicorn python-multipart pydantic pydantic-settings pyjwt cryptography httpx structlog prometheus-client filetype requests sqlalchemy 'psycopg[binary]' alembic 'celery[redis]' redis pillow imagehash numpy soundfile boto3 'python-telegram-bot>=21.4,<22' python-dotenv
.venv-mutation/bin/pip install -r mutation-evidence/requirements-light.txt
.venv-mutation/bin/pip install socksio
.venv-mutation/bin/python -m pip freeze
mkdir -p mutation-tools
npm install --prefix mutation-tools --no-audit --no-fund @stryker-mutator/core @stryker-mutator/tap-runner
# Frontend
npm ci
```

The initial broad Python installation was constrained to the repository's actual dependency bounds before successful baselines were recorded. `requirements-light.txt` was generated from backend requirements, dropping `librosa`, `opencv-python-headless`, `transformers`, `huggingface-hub` and `torchvision`, then adding Telegram requirements, pytest, fakeredis and `mutmut==3.9.0`. The generated file and full installed `python-freeze.txt` are supplied. For an exact rerun, install that freeze in a fresh Python 3.12 virtualenv and pin both Stryker packages to `10.1.1` in the npm prefix command. A Python setup script created an ignored root `node_modules` symlink to `../mutation-tools/node_modules` (equivalent to `ln -s ../mutation-tools/node_modules node_modules`). No Stryker dependency changes were made to project manifests.

## Existing suites, before adding tests

```bash
# Python backend
/workspace/scratch/a68a8f271ec0/.venv-mutation/bin/python -m pytest
# Extension backend
npm test
# Repository: separate existing provider suite
node --test Browser_Extension/tests/*.test.cjs
# Frontend
npm test
# Telegram
/workspace/scratch/a68a8f271ec0/.venv-mutation/bin/python -m pytest
# Telegram also passed with proxy variables removed:
env -u ALL_PROXY -u all_proxy -u HTTP_PROXY -u http_proxy -u HTTPS_PROXY -u https_proxy /workspace/scratch/a68a8f271ec0/.venv-mutation/bin/python -m pytest
```

Initial frontend/Python attempts overlapped dependency installation and failed with missing modules. Telegram initially had 21 failures because the server's SOCKS proxy required `socksio`; it passed after installation. These setup failures are preserved, not hidden or counted as successful baselines.

## Baseline mutation commands

```bash
# Python backend, with supplied [tool.mutmut]
/workspace/scratch/a68a8f271ec0/.venv-mutation/bin/mutmut run --max-children 4
/workspace/scratch/a68a8f271ec0/.venv-mutation/bin/python /workspace/scratch/a68a8f271ec0/mutation-evidence/export-python.py /workspace/scratch/a68a8f271ec0/mutation-evidence/python-baseline.json
# Repository root
../mutation-tools/node_modules/.bin/stryker run stryker.audio.config.json
../mutation-tools/node_modules/.bin/stryker run stryker.provider.config.json --concurrency 2
../mutation-tools/node_modules/.bin/stryker run stryker.provenance.config.json --concurrency 2
../mutation-tools/node_modules/.bin/stryker run stryker.forensic.config.json --concurrency 2
```

The provenance command had two failed dry runs: first a vendor file was excluded from the sandbox; next automatic comments changed vendor hashes. Copying vendor files unchanged with `disableTypeChecks: false` fixed the dry run. Neither failed attempt contributes a score. The exporter reads mutmut's own metadata and `get_diff_for_mutant`, not estimated counts.

## New tests, after runs and witness verification

```bash
# Backend
/workspace/scratch/a68a8f271ec0/.venv-mutation/bin/python -m pytest tests/test_mutation_gaps.py
# Repository root
node --test docs/06-testing/mutation-testing/extension-tests/*.test.mjs
# Frontend
node --test tests/forensic-mutation.test.mjs
# All ordinary suite commands above were repeated after additions.
# Backend, before each fresh after mutation run:
mv mutants /workspace/scratch/a68a8f271ec0/mutation-evidence/mutmut-baseline-cache
/workspace/scratch/a68a8f271ec0/.venv-mutation/bin/mutmut run --max-children 4
```

Later after caches were preserved as `mutmut-final-v1-cache` and `mutmut-final-v2-cache`, and the same full mutmut command reran from fresh caches after assertion refinements. Stryker's same four commands reran after refinements; the last completed run of each batch supplies the final table. Targets, operators and per-batch concurrency stayed the same. Python uses all backend tests; JavaScript uses the relevant existing test-file selections in the supplied batch configurations plus the new tests.

```bash
# Parent, supplied isolated replay script:
.venv-mutation/bin/python mutation-evidence/replay-witnesses.py Mad-Eye-Moody-Lens mutation-evidence
# Repository/backend verification:
git diff --exit-code -- app
git status --short
```

The replay script copies source and tests to a temporary location, passes one test on original code, applies an exact saved mutant and reruns that same test, restoring the file afterwards. Each of the 19 new tests has an individual kill witness. A preliminary replay misinterpreted Stryker's one-based columns and produced syntax errors; those are invalid kill evidence and were replaced by corrected replays. An extra diagnostic replay of hex-search mutant 218 passed on both versions: later splitting/filtering makes the initial trim redundant. It is equivalence evidence, not a kill, and is not one of the 19 witnesses.

No commit, push, remote PR or repository upload was performed. Generated reports and all failed/intermediate attempts remain separate from the files proposed for the team's commit.

## Recovery and final validation

The machine disconnected during final export/packaging and was restored on 2 December. Raw files survived. The final backend cache was exported again and all ordinary suites reran. The last full Python mutation run used a fresh cache and all six files; additional final Stryker batches reused exactly the original targets/operators. The current 19 tests also had independent replay results and SHA-256 matches checked before packaging.

One additional Stryker command was accidentally invoked from the extension backend directory and failed during setup. It supplied no result; the repository-root batch command was rerun successfully.

The exact final log names are `mutmut-delivery.log`, `stryker-audio-delivery.log`, `stryker-forensic-delivery.log`, `stryker-provider-final-v3.log`, `stryker-provenance-final-v3.log`, and `witness-delivery-final.log`. Final full-suite logs end in `suite-complete.log` or `standalone-complete.log`.

At delivery, `git fetch origin main` and `git diff --name-only HEAD..origin/main` identified newer UI commits at `281d4e3689a764bf3b8a632ab2689410ccaec68e`. None of the 14 mutation target files or 44 existing test files changed. A detached worktree was used for a separate compatibility check; it does not replace the original mutation baseline.

The final recovery refinement kept 19 test cases and added no production changes. Backend `mutants/` was moved to `mutation-evidence/mutmut-final-v3-cache` and the same full mutmut command ran from scratch. Audio and forensic Stryker batches reran as `stryker-audio-delivery.log` and `stryker-forensic-delivery.log`; the final current-file replay is `witness-delivery-final.log`. The final Python export reads `mutmut-delivery.log`'s completed cache. These delivery logs supersede earlier after runs.
