# Mutation test commands

The [baseline](baseline-results.md) was measured on commit `1473604952a9f5e39b3b81560503111f5fb8e613`. The commands below run the baseline test selection with the configurations in this branch. Exact historical reproduction requires the measured source revision, these configurations, and the recorded dependency versions.

## Python

The recorded run used Linux, Python 3.12, and lightweight dependencies. FFmpeg and FFprobe support the existing media tests. The dependency list excludes model weights and Torch.

```bash
python -m venv .venv-mutation
.venv-mutation/bin/pip install -r docs/06-testing/mutation-testing/requirements-light.txt socksio
cd functional-ui-models-backend/backend
../../.venv-mutation/bin/mutmut run --max-children 4
../../.venv-mutation/bin/mutmut results
```

## JavaScript and TypeScript

The recorded runs used Node 24 and StrykerJS 10.1.1. The commands below run from the repository root after returning from the backend directory.

```bash
npm --prefix functional-ui-models-backend/frontend ci
npm install --prefix ../mutation-tools --no-audit --no-fund @stryker-mutator/core@10.1.1 @stryker-mutator/tap-runner@10.1.1
ln -s ../mutation-tools/node_modules node_modules
node_modules/.bin/stryker run docs/06-testing/mutation-testing/stryker.audio.config.json
node_modules/.bin/stryker run docs/06-testing/mutation-testing/stryker.provider.config.json --concurrency 2
node_modules/.bin/stryker run docs/06-testing/mutation-testing/stryker.provenance.config.json --concurrency 2
node_modules/.bin/stryker run docs/06-testing/mutation-testing/stryker.forensic.config.json --concurrency 2
```

The focused configurations match the four measured JavaScript and TypeScript batches. The historical follow-up required additional tests outside this branch.
