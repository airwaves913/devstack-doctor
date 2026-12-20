# Release-readiness snapshot

This is an evidence snapshot from 2026-12-20 for commit `febe2641e9dceeaca07cd666da5b1b6c685fbfca`; later changes need their own verification. It is not a claim that the project is production-ready or a security audit.

## Implemented and checked

- The public MIT-licensed [repository](https://github.com/airwaves913/devstack-doctor) contains 48 registered checks. `tests/checks.test.mjs` and `tests/negative.test.mjs` exercise findings and safe cases for every registered ID; the rules are conservative heuristics, not complete coverage of their technologies.
- The CLI supports local scanning, JSON, Markdown and SARIF, strict and verbose modes, Next.js selection, check listing, initialization and the explicit missing-`.gitignore` fix. See the [README](../README.md) for commands, exit codes, limits and scoring.
- The packaged CLI was installed into an isolated fixture with an empty npm cache and no lifecycle scripts; tests ran a real scan and compiled a TypeScript consumer against the packed API. `npm pack --dry-run` also completed. This is not an npm publication.
- On Windows, `npm test` reported 74 tests: 72 passed, two platform-specific tests skipped, zero failures. `npm run typecheck`, `npm run lint` and `npm run format:check` passed. `npm run coverage` reported 94.93% lines, 88.62% branches and 100% functions across its instrumented files; coverage is not proof of correctness.
- [CI run 50650045923](https://github.com/airwaves913/devstack-doctor/actions/runs/50650045923) passed for Node 20, 22 and 24 on Linux, macOS and Windows. [CodeQL run 50650046009](https://github.com/airwaves913/devstack-doctor/actions/runs/50650046009) succeeded. Dependency Review is configured for pull requests and is skipped for push events; this snapshot does not claim that a pull-request run was verified.
- `npm audit` reported zero known advisories for the installed dependency tree at the time checked. SARIF is tested offline against the OASIS 2.1.0 schema; a representative synthetic report also passed a manual Microsoft SARIF Multitool 5.10.0 validation. GitHub code-scanning ingestion is not verified.
- The requested contributor documents, issue templates, examples, [30-task backlog](contributor-backlog.md), [launch drafts](launch/plan.md), and optional [community metrics](community-metrics.md) are present. Open GitHub issues cover [filesystem races](https://github.com/airwaves913/devstack-doctor/issues/1), [typed read outcomes](https://github.com/airwaves913/devstack-doctor/issues/2), and [Git exclude sources](https://github.com/airwaves913/devstack-doctor/issues/3).

## Outstanding and limitations

- Filesystem checks and opens can race with a concurrent untrusted writer. Safe creation requires a trusted temporary directory on the same filesystem and working hard links. Scans and fixes must not run while an untrusted process can change relevant paths. See [README security scope](../README.md#scope-and-security).
- The current fix only creates a missing `.gitignore`; it neither alters existing ignore rules nor removes already tracked files. Checks are selective and skips do not demonstrate safety. Custom JavaScript checks run as trusted code, not in a sandbox.
- Independent security and accessibility reviews have not been completed. Broader framework semantics, additional source locations, Git exclude sources and automated SARIF consumer integration remain open; see [ROADMAP](../ROADMAP.md) and the contributor backlog.
- The manual npm publish workflow and its external npm trusted-publisher and protected-environment configuration have not been verified. A registry 404 observed on this date does not reserve the name. There is no npm package or GitHub release. Public npm publishing and external launch posts require separate explicit authorization.
- GitHub issue #2 was updated after the snapshot commit to reflect existing status and skip handling; it remains open for finer-grained read results. Long-term contributor goals depend on real voluntary activity and are not release evidence.

## Local verification and next steps

From the repository, install Node.js 20.19 or newer, run `npm ci`, then `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check`. Build using `npm run build`; from a project to inspect, run `node /absolute/path/to/devstack-doctor/dist/cli.js scan` (use a Windows absolute path in PowerShell). `npm run build` clears this repository's generated `dist` directory before compilation.

Before any release, review the current commit and fresh CI, arrange independent security and accessibility review, inspect the exact npm tarball, recheck name availability and configure and test release controls without publishing. Follow [the release procedure](releasing.md). Do not dispatch the publishing workflow without explicit release authorization.
