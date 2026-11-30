# Contributing to Mad-Eye-Moody-Lens

Thank you for considering contributing to Mad-Eye-Moody-Lens.

## Project structure

The project contains multiple components, including:

- Backend API and model integration
- Frontend application
- Browser extension
- Model assets and inference utilities
- Automated tests and deployment configuration

Please inspect the existing architecture before modifying shared components.

## Development setup

1. Fork or clone the repository.
2. Create a dedicated feature branch.
3. Follow the setup instructions in the root and component-specific README files.
4. Configure environment variables using the supplied example files.
5. Never commit credentials, API keys, tokens, or private data.

## Branch naming

Use descriptive branch names:

- `feature/description`
- `fix/description`
- `docs/description`
- `chore/description`
- `test/description`

## Code quality

Before submitting a pull request:

- Run the relevant backend or frontend tests.
- Run the configured linters and type checks.
- Verify backend/frontend contract compatibility when changing API schemas.
- Update documentation when behaviour or setup changes.
- Avoid unrelated changes in the same pull request.

## Model and dataset files

- Do not commit large model files without checking the repository's Git LFS policy.
- Preserve existing model assets unless their removal is explicitly justified.
- Do not include private datasets or personally identifiable information.
- Document changes to model paths, formats, or loading behaviour.

## Pull requests

Every pull request should:

1. Explain the reason for the change.
2. Summarize the implementation.
3. Describe tests performed and their results.
4. Identify known limitations.
5. Reference related issues when applicable.

Do not claim that tests passed unless they were actually executed.

## Commit messages

Use clear conventional-style messages, for example:

- `feat: add image analysis capability`
- `fix: handle invalid media uploads`
- `docs: update backend setup guide`
- `test: add metadata validation cases`
- `chore: clean up repository configuration`

## Security

Never publish secrets or credentials in source code, issues, pull requests, logs, or screenshots.

Report security vulnerabilities privately using the repository's security reporting process.
