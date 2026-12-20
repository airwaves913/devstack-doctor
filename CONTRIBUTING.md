# Contributing

Thank you for helping! This early prototype needs careful testing and review. Work on one focused issue at a time.

## Quick start

1. Install Node.js 20.19 or newer and npm.
2. Clone your fork and run `npm ci --ignore-scripts`.
3. Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run format:check`.
4. Add a focused check in an appropriate `src/checks/` module, register it in `src/checks/index.ts`, and add positive, negative, and inapplicable cases in `tests/`. Use `npm run format` before opening a pull request.
5. Explain the problem, false-positive risks, and tests in your pull request. Never paste secrets into tests or issues.

Dependency lifecycle scripts are disabled by the repository's `.npmrc`; review any future dependency that requires installation scripts before changing this policy.

See [Writing checks](docs/writing-checks.md) for the interface. Please discuss large changes before investing in them. Participation is governed by the [code of conduct](CODE_OF_CONDUCT.md). Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
