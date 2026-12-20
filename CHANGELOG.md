# Changelog

## Unreleased

- Verify npm staging sends the unchanged tarball to a local test registry without publishing externally.

- Skip GitHub Actions checks when YAML has an invalid workflow, job or steps shape instead of reporting a pass.

- Detect JavaScript from selected regular-file entry points and add a contributor quick start.

- Disable dependency lifecycle scripts during repository installation and CI, with an offline regression test.

- Prepare first npm publication through explicitly authorized staging, with an owner-reviewed GitHub environment and separate npm 2FA approval.

- Record a successful no-publication GitHub release rehearsal and the resulting artifact checksum.

- Prepare and verify one release tarball before the protected publishing job, with a no-publication rehearsal mode.

- Use singular and plural finding counts in human-readable reports and test severity ordering without color.

- Exercise report and error-path redaction end to end using synthetic project data.

- Avoid excessive Dockerfile scan time on long sequences of blank lines and keep instruction matching within a line.

- Clear generated build output before compiling and verify the packed CLI and TypeScript API from an offline installation.

- Include metadata for custom findings in SARIF, even when a custom rule reuses a built-in ID.

- Validate representative SARIF reports against the pinned OASIS 2.1.0 schema in offline tests.

- Allow CLI output to flush before exiting, including when output is piped.

- Count attributed external commit contributors separately from merged pull-request authors in optional community metrics.

- Summarize completed checks and finding counts by severity separately from skips and failed checks.

- Report bounded, non-sensitive skip hints across JSON, Markdown, SARIF and verbose text output.

- Include `.env.*.local` in newly generated ignore rules while keeping `.env.example` visible.

- Create fix and initialization targets through an atomic no-replacement hard link; fail closed when the temporary and target filesystems differ.

- Evaluate Docker user instructions in the final build stage and report the precise root-user line when known.
- Recognize common README filename variants.

- Initial local diagnostic engine, 48 checks, JSON/Markdown/SARIF reports, and a conservative opt-in `.gitignore` creation fix.
- Programmatic interface for trusted custom checks, technology detection, and CI configuration.

No public release has been made.
