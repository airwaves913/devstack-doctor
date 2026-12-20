# Contributor backlog

These are proposed, unimplemented tasks. Three security and precision tasks are tracked as GitHub issues #1–#3; other entries remain proposals until reviewed. Difficulty is an estimate; labels can be combined.

## 1. Recognize additional project documentation conventions

- Labels: `good first issue`, `documentation`
- Problem: The README check recognizes common filenames but cannot discover less common documentation entry points such as a package-specific docs index.
- Expected result: Support a documented, conservative set of additional entry points without recursively traversing arbitrary project content.
- Modules: `src/checks/index.ts, tests, README.md`
- Acceptance criteria: Existing README variants continue to pass, and unrelated or inaccessible files do not create misleading results.
- Difficulty: easy
- Tests: Fixtures for each supported entry point, missing documents, symlinks, and ambiguous layouts.

## 2. Add opt-in context for skipped checks

- Labels: `help wanted`, `developer experience`
- Problem: Skip hints identify a category but do not indicate which input needs attention when several files are relevant.
- Expected result: Offer an explicit local-only diagnostic mode that identifies safe, known input paths where this is useful.
- Modules: `src/core, src/cli.ts, tests, README.md`
- Acceptance criteria: Default reports retain their current privacy properties; opt-in context cannot emit file contents, terminal controls, or arbitrary untrusted paths.
- Difficulty: hard
- Tests: Cover multiple inputs, unsafe filenames, control characters, disabled opt-in, and secret-redaction cases.

## 3. Expand JavaScript project signals

- Labels: `good first issue`
- Problem: JavaScript detection recognizes `jsconfig.json` and selected `index` files, but misses projects with other entry-point names.
- Expected result: Add conservative, documented signals for static JavaScript entry points in package metadata.
- Modules: `src/core/technology.ts`
- Acceptance criteria: Avoid executing or resolving arbitrary manifest values and avoid inferring JavaScript from a TypeScript-only project.
- Difficulty: easy
- Tests: Valid JavaScript entry points, TypeScript-only, ambiguous or dynamic metadata, symlinks, and empty project fixtures.

## 4. Document exit codes in a reference table

- Labels: `good first issue`
- Problem: Users must infer behavior from prose.
- Expected result: Provide a complete command and exit-code table matching the CLI.
- Modules: `README.md`
- Acceptance criteria: Provide a complete command and exit-code table matching the CLI. Preserve existing behavior outside the change.
- Difficulty: easy
- Tests: Compare every documented invocation with CLI integration tests.

## 5. Introduce structured file-read status

- Labels: `help wanted`
- Problem: `status` distinguishes missing from unavailable paths and skipped checks have coarse hints, but `read` still returns `undefined` for several failure types and does not expose a typed per-read result.
- Expected result: Offer typed read outcomes without exposing path contents and migrate checks that need finer distinctions.
- Modules: `src/core/scan.ts, src/core/types.ts`
- Acceptance criteria: Preserve existing safe skip behavior while distinguishing missing, inaccessible, oversized and unsafe files for callers; document compatibility changes.
- Difficulty: medium
- Tests: Tests for each status including inaccessible files and symlinks.

## 6. Extend source locations to more checks

- Labels: `help wanted`
- Problem: SARIF has locations for selected secret, Supabase, TypeScript, Vercel, Wrangler, Docker and Compose checks, but most other findings have no source location.
- Expected result: Add precise locations to additional checks when a real source line can be established.
- Modules: `src/core/types.ts, src/checks, src/reporters.ts`
- Acceptance criteria: Report only verified file and line locations, preserve location-free results where no source exists, and avoid exposing values.
- Difficulty: hard
- Tests: SARIF schema and consumer tests with and without locations.

## 7. Add Git-aware ignore evaluation

- Labels: `help wanted`
- Problem: The root ignore evaluator does not incorporate Git global excludes, .git/info/exclude, or nested files.
- Expected result: Respect documented Git ignore semantics without running project scripts.
- Modules: `src/checks/index.ts`
- Acceptance criteria: Respect documented Git ignore semantics without running project scripts. Preserve existing behavior outside the change.
- Difficulty: hard
- Tests: Nested patterns, negation, escapes, CRLF and absent Git fixtures.

## 8. Add Windows, macOS and Linux installation guide

- Labels: `documentation`
- Problem: Local path examples assume familiarity with shell differences.
- Expected result: Provide verified shell-specific commands and troubleshooting.
- Modules: `README.md, docs`
- Acceptance criteria: Provide verified shell-specific commands and troubleshooting. Preserve existing behavior outside the change.
- Difficulty: easy
- Tests: Run all examples on supported platforms or CI.

## 9. Explain the limitations of health scores

- Labels: `documentation`
- Problem: A single score may be mistaken for an audit.
- Expected result: Document examples of skips and missing coverage and explain tradeoffs.
- Modules: `README.md`
- Acceptance criteria: Document examples of skips and missing coverage and explain tradeoffs. Preserve existing behavior outside the change.
- Difficulty: easy
- Tests: Check examples against deterministic fixtures.

## 10. Create a rule catalogue

- Labels: `documentation`
- Problem: Contributors cannot browse applicability and false-positive risks in one place.
- Expected result: Document all rule IDs, triggers, severity and remediation.
- Modules: `docs, src/checks`
- Acceptance criteria: Document all rule IDs, triggers, severity and remediation. Preserve existing behavior outside the change.
- Difficulty: medium
- Tests: Automated test ensures every registered ID is represented.

## 11. Expand inapplicable and boundary-case coverage

- Labels: `testing`
- Problem: Positive and negative matrices cover each registered check, but do not exhaust ambiguous, malformed or unavailable input combinations.
- Expected result: Add targeted inapplicable and boundary fixtures for checks where inputs admit ambiguous states.
- Modules: `tests/negative.test.mjs, tests/checks.test.mjs`
- Acceptance criteria: Each added case asserts skip, pass or finding explicitly and exercises a distinct documented input condition.
- Difficulty: medium
- Tests: Include inaccessible paths, unsupported variants and parser limits where applicable.

## 12. Test SARIF with an independent consumer

- Labels: `testing`
- Problem: Schema-valid SARIF may still be interpreted differently by code-scanning consumers. A representative report passed a manual Microsoft SARIF Multitool 5.10.0 validation, but this is not automated and does not prove GitHub ingestion.
- Expected result: Automate representative reports with a maintained independent SARIF consumer.
- Modules: `tests, src/reporters.ts`
- Acceptance criteria: Verify results with and without locations and document any consumer-specific limitations; preserve offline scans.
- Difficulty: medium
- Tests: Consumer integration with representative findings, levels and locations.

## 13. Harden against concurrent directory replacement

- Labels: `security`
- Problem: Path checks and opens can race with untrusted writers.
- Expected result: Design and document cross-platform containment that rejects races where possible.
- Modules: `src/core/scan.ts, src/fix.ts`
- Acceptance criteria: Design and document cross-platform containment that rejects races where possible. Preserve existing behavior outside the change.
- Difficulty: hard
- Tests: Adversarial symlink and directory replacement tests on supported OSes.

## 14. Limit malicious input resource consumption

- Labels: `security`
- Problem: The current file limit does not cover every future parser or report.
- Expected result: Define memory, time and result-count budgets for untrusted projects.
- Modules: `src/core`
- Acceptance criteria: Define memory, time and result-count budgets for untrusted projects. Preserve existing behavior outside the change.
- Difficulty: hard
- Tests: Boundary tests for large, malformed and changing inputs.

## 15. Expand secret redaction regression tests

- Labels: `security`
- Problem: End-to-end tests exercise all report formats with representative synthetic secrets and configuration errors, but not every parser and exceptional path.
- Expected result: Extend redaction fixtures to cover additional parser failures, oversized inputs and inaccessible paths.
- Modules: `tests, src/reporters.ts, src/cli.ts`
- Acceptance criteria: New cases verify both stdout and stderr, do not depend on real credentials, and identify the exercised failure or skip.
- Difficulty: medium
- Tests: Synthetic secrets only; test JSON, Markdown, SARIF and stderr.

## 16. Detect risky write permissions on untrusted pull request workflows

- Labels: `new check`
- Problem: Existing checks cover write-all and a narrow pull_request_target checkout-and-run pattern, but do not analyze detailed permission scopes or other data flows.
- Expected result: Detect narrowly defined unsafe combinations of pull request triggers, write permissions and untrusted checkouts.
- Modules: `src/checks/devops, tests`
- Acceptance criteria: Detect narrowly defined unsafe combinations of pull request triggers, write permissions and untrusted checkouts. Preserve existing behavior outside the change.
- Difficulty: medium
- Tests: Fixtures for trusted and untrusted events, explicit scoped permissions, reusable workflows and safe checkouts.

## 17. Check Docker Compose host networking

- Labels: `new check`
- Problem: Host network mode can bypass expected network isolation.
- Expected result: Report explicit host network configuration with context and remediation.
- Modules: `src/checks/deployment, tests`
- Acceptance criteria: Report explicit host network configuration with context and remediation. Preserve existing behavior outside the change.
- Difficulty: medium
- Tests: YAML fixtures for host, bridge, comments and quoted values.

## 18. Check insecure HTTP database URLs

- Labels: `new check`
- Problem: Plaintext database transport can leak credentials over networks.
- Expected result: Warn on clearly remote unencrypted connection settings without outputting values.
- Modules: `src/checks/security, tests`
- Acceptance criteria: Warn on clearly remote unencrypted connection settings without outputting values. Preserve existing behavior outside the change.
- Difficulty: hard
- Tests: Localhost, TLS, remote, placeholder and redaction cases.

## 19. Add Supabase configuration semantics

- Labels: `framework support`, `new check`
- Problem: The existing Supabase checks cover TOML syntax and one public credential name, but not documented configuration semantics.
- Expected result: Add a conservative, well-sourced check for a demonstrably invalid Supabase setting.
- Modules: `src/checks, tests`
- Acceptance criteria: Valid local development configurations do not trigger, and unsupported versions are skipped.
- Difficulty: hard
- Tests: Valid, invalid, version-specific, missing and secret-redaction fixtures.

## 20. Add Cloudflare Wrangler configuration semantics

- Labels: `framework support`
- Problem: Wrangler configuration checks currently cover syntax rather than invalid deployment settings.
- Expected result: Validate a stable documented setting in TOML and JSONC without making assumptions about custom configurations.
- Modules: `src/checks/deployment, tests`
- Acceptance criteria: Respect ambiguous configuration selection and avoid guessing framework defaults.
- Difficulty: hard
- Tests: TOML, JSONC, ambiguous precedence, unsupported versions and inaccessible fixtures.

## 21. Validate Vercel configuration semantics

- Labels: `framework support`
- Problem: The Vercel check verifies JSON syntax but cannot identify invalid configuration fields or values.
- Expected result: Validate a reviewed, versioned subset of the Vercel schema without network access during scans.
- Modules: `src/checks/deployment, tests`
- Acceptance criteria: Clearly invalid documented fields are reported, while valid unknown or future fields are not falsely rejected.
- Difficulty: hard
- Tests: Valid, invalid, future field and oversized configuration fixtures.

## 22. Support scan target path

- Labels: `enhancement`
- Problem: Users currently must change directory to scan another project.
- Expected result: Accept a single explicit target directory with consistent path safeguards.
- Modules: `src/cli.ts, src/core/scan.ts`
- Acceptance criteria: Accept a single explicit target directory with consistent path safeguards. Preserve existing behavior outside the change.
- Difficulty: medium
- Tests: Paths with spaces, missing paths, symlink roots and exit codes.

## 23. Add baseline support for findings

- Labels: `enhancement`
- Problem: Existing findings can block CI adoption.
- Expected result: Compare against a versioned baseline without hiding new results.
- Modules: `src/core, src/cli.ts, src/reporters.ts`
- Acceptance criteria: Compare against a versioned baseline without hiding new results. Preserve existing behavior outside the change.
- Difficulty: hard
- Tests: Added, removed, changed and invalid baseline cases.

## 24. Split checks into focused modules

- Labels: `developer experience`
- Problem: Several check groups already have focused modules, but the registry still contains many implementations in one large file.
- Expected result: Move cohesive remaining groups into focused modules with stable IDs and behavior.
- Modules: `src/checks`
- Acceptance criteria: Separate security, framework and deployment groups with stable IDs. Preserve existing behavior outside the change.
- Difficulty: medium
- Tests: Existing fixtures and listing remain unchanged.

## 25. Add a check generator

- Labels: `developer experience`
- Problem: Contributors repeat metadata and test boilerplate.
- Expected result: Generate new check and tests without overwriting existing files.
- Modules: `scripts, src/checks`
- Acceptance criteria: Generate new check and tests without overwriting existing files. Preserve existing behavior outside the change.
- Difficulty: medium
- Tests: Valid ID, invalid input and existing-file protection.

## 26. Add reproducible release verification

- Labels: `developer experience`
- Problem: The no-publication rehearsal passed on GitHub and environment approval is configured, but the revised first-release staging job and npm authorization remain untested.
- Expected result: Review and document a safe way to verify publishing controls in an isolated test repository and registry without publishing the production package.
- Modules: `.github/workflows, docs`
- Acceptance criteria: A test setup validates artifact identity, approval and staging authentication without publishing the production package; document limitations and the production prerequisites.
- Difficulty: hard
- Tests: Dry-run release on a test repository without publishing.

## 27. Improve non-color output and screen-reader ordering

- Labels: `accessibility`
- Problem: Severity labels and ordering are tested without color, but the terminal output has not had a manual screen-reader review.
- Expected result: Review the CLI with representative screen readers and improve confusing announcements or navigation.
- Modules: `src/cli.ts, src/reporters.ts`
- Acceptance criteria: Document the tested screen-reader and terminal combinations and resolve observed usability issues without relying on color.
- Difficulty: medium
- Tests: Snapshot text without ANSI; manual screen-reader review.

## 28. Document accessible contribution channels

- Labels: `accessibility`
- Problem: Contributors may need alternative formats or interaction methods.
- Expected result: Provide actionable accommodation request and accessible documentation guidance.
- Modules: `CONTRIBUTING.md, SUPPORT.md`
- Acceptance criteria: Provide actionable accommodation request and accessible documentation guidance. Preserve existing behavior outside the change.
- Difficulty: easy
- Tests: Review headings, links and keyboard navigation.

## 29. Test community metrics API pagination

- Labels: `testing`
- Problem: Existing tests cover aggregation, pagination and HTTP errors, but not every timeout, pagination limit or malformed response.
- Expected result: Add deterministic failure-path tests for incomplete or invalid API responses.
- Modules: `scripts/community-metrics.mjs, tests`
- Acceptance criteria: Timeout, pagination overflow and malformed response cannot produce partial success or disclose authorization tokens.
- Difficulty: medium
- Tests: Multiple pages, no partial counts, timeouts and secret-safe errors.

## 30. Review dependency and action supply chain

- Labels: `security`
- Problem: Pinned workflow actions and dependencies need ongoing verification.
- Expected result: Document verification and update process for SHAs and lockfile.
- Modules: `.github/workflows, docs`
- Acceptance criteria: Document verification and update process for SHAs and lockfile. Preserve existing behavior outside the change.
- Difficulty: medium
- Tests: Verify each SHA resolves to the intended upstream release.
