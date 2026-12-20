# Local security review

This is a maintainer-side review of the early prototype, not an independent audit or a claim that scanning an actively hostile filesystem is safe. It records the trust boundaries and known limitations as of 2026-12-20. Reassess after code, dependency or workflow changes.

## Boundaries and assets

Project files, directory entries and `.devstack-doctor.json` can be controlled by the project being scanned. Their contents may include credentials, and scanning must not execute them or expose their values. The user controls whether to invoke the read-only scanner or request a fix; trusted application code can add custom checks, which execute with full process privileges and are not sandboxed. The tool's own source, installed dependencies, operating system and temporary directory must be trusted.

## Controls and evidence

- The scanner checks path containment and file types, rejects observed symlinks, bounds individual reads at 1 MiB and directory listings at 128 entries, and uses nonblocking file opens on POSIX. Tests cover traversal, symlinks, missing and inaccessible paths, oversized inputs and a FIFO. Parser-specific limits and skip reasons are documented in the README.
- Findings use static metadata and selected validated relative source locations. End-to-end tests exercise synthetic secrets across text, JSON, Markdown, SARIF and configuration-error output. SARIF with locations includes an absolute project-root URI; review reports before sharing them.
- `fix` and `init` only act on explicit request. They prepare fixed content in a trusted temporary directory and use a no-replacement hard link; existing target entries are not opened or overwritten. A different filesystem or unsupported hard links cause a safe failure. Tests cover existing targets, symlinks, dry runs and cross-device behavior where available.
- Repository installation uses the committed npm lockfile and blocks lifecycle scripts through `.npmrc` and explicit CI flags. An offline test verifies both that a synthetic dependency install script can run when explicitly enabled and that the project policy blocks it. `npm audit --omit=dev` reported no known advisories when checked; absence of advisories does not establish dependency trustworthiness.
- Checks and scan reports are local. Optional GitHub metrics and explicitly requested npm and CI workflows use network access; they are not invoked by scanning. The first-release workflow has a separate no-publication rehearsal and a protected staging job; see [releasing](releasing.md).

## Residual risks

- Checking path components and opening them are separate operations. A process able to replace directories concurrently can race the checks; Windows lacks some POSIX open flags. Do not scan or fix a project while an untrusted process can change its paths. [Issue #1](https://github.com/airwaves913/devstack-doctor/issues/1) tracks containment improvements.
- Size and parser-specific limits reduce resource use but do not establish a universal time or memory bound. Rules are heuristics, skip ambiguous inputs and can miss issues or produce false positives. Health scores and passing checks are not a security certification.
- Trustworthy temporary storage on the same filesystem is required for safe file creation. Checks using root `.gitignore` do not incorporate Git global excludes, `.git/info/exclude` or nested ignore files. The list of detected credential formats is intentionally incomplete.
- An independent security review and a manual screen-reader review are still outstanding. Publishing authorization and npm account setup are separate from this review; creating an npm staging placeholder is public and requires explicit user authorization.
