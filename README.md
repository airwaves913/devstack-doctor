# DevStack Doctor

**Diagnose your stack before your stack breaks.**

DevStack Doctor is an early local CLI that inspects selected project configuration files, reports potential problems, and suggests next steps. It does not run project scripts, upload project data, or call a paid API. It is not a complete security audit or production-ready release.

## Run locally

Requires Node.js 20.19 or newer and npm. From this source directory:

```sh
npm ci --ignore-scripts
npm test
npm run build
```

The repository's `.npmrc` disables dependency lifecycle scripts during installation; the explicit `--ignore-scripts` flag also applies when that configuration is absent. Explicit commands such as `npm test` and `npm run build` still run their named scripts.

In the project to inspect, run `node /absolute/path/to/devstack-doctor/dist/cli.js scan`. On Windows use the appropriate absolute path. The npm package is not published; `npx devstack-doctor` should only be used after a verified release.

Example output from a project with an absent ignore file:

```text
DevStack Doctor — health 95/100
48 checks: 3 executed, 2 passed, 1 finding, 45 skipped, 0 failed
Findings: 0 errors, 1 warning, 0 recommendations
Technologies: none detected

WARNING GIT-001: .gitignore is missing
  Why: Without ignore rules, generated files and local configuration can be added to version control accidentally.
  Add a .gitignore.
```

Counts vary with the project. Checks are heuristic and can miss problems or produce false positives.

## Commands

| Command                                     | Behavior                                                                                                                   |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `devstack-doctor` or `devstack-doctor scan` | Scan the current directory.                                                                                                |
| `scan --json` or `scan --format json`       | JSON report.                                                                                                               |
| `scan --format markdown`                    | Markdown report.                                                                                                           |
| `scan --format sarif`                       | SARIF 2.1.0 report; selected checks include source locations.                                                              |
| `scan --strict`                             | Fail on warnings as well as errors.                                                                                        |
| `scan --verbose`                            | Include passed IDs and skip hints in text output.                                                                          |
| `scan --framework nextjs`                   | Run general checks and force Next.js applicability when a package manifest is available, omitting the Vite-specific check. |
| `fix --dry-run`                             | Preview the currently supported fix.                                                                                       |
| `fix`                                       | Explicitly apply that fix.                                                                                                 |
| `init`                                      | Create a configuration file without overwriting an existing one.                                                           |
| `list-checks --verbose`                     | List checks with their reasons and suggested remedies.                                                                     |
| `list-checks`, `--help`, `--version`        | List rules or show CLI information.                                                                                        |

Exit code 0 means no error findings; 1 means an error finding or, with `--strict`, a warning; 2 means invalid input or a check execution failure. Redirect standard output to a file to save a report. Text output uses color only in interactive terminals; set `NO_COLOR` to disable it. A `failed` check was not successfully evaluated; do not treat it as a pass.

The only fix creates a missing `.gitignore` with `node_modules/`, `.env`, `.env.local` and `.env.*.local`. Both `fix` and `init` prepare content in the system temporary directory and atomically create the target as a hard link, so an existing final path, including a symlink introduced concurrently, is not replaced or followed. The temporary directory must be trusted, reside on the same filesystem as the project, and permit hard links; otherwise the operation fails without creating the target. Configure a trusted user-owned `TMPDIR` (Unix) or `TEMP` (Windows) on the project filesystem if needed. Dry-run does not verify hard-link availability. An attacker able to replace parent directories concurrently can still race these operations; do not run them while an untrusted process can alter the relevant paths. The fix does not remove already tracked files from Git or guarantee all secret files are ignored. Review the file and your Git status afterwards.

The executed count includes checks that passed or produced a finding; skipped checks and checks that failed to execute are counted separately. The health score starts at 100 and subtracts 15 per error, 5 per warning and 1 per recommendation, with a minimum of 0. Skipped and failed checks do not change the score; inspect their counts. The score is a rough indicator, not a security rating.

Reports include one non-sensitive hint per skipped check: `missing_input`, `unavailable_input`, `limit_exceeded`, `invalid_input`, `unsupported_input`, or `not_applicable_or_unknown`. A hint records an observed condition; it is not necessarily the only reason a check was skipped. When several conditions occur, the engine prioritizes limits, unavailable inputs, invalid inputs, unsupported inputs, then missing inputs. Skipped checks do not cause `--strict` to fail, so review them separately.

## Configuration

`devstack-doctor init` creates `.devstack-doctor.json` with `{"version": 1, "exclude": []}`. Add built-in check IDs to `exclude` to suppress them intentionally. Excluded IDs are included in every report and printed in text output; an invalid, unknown, symlinked or unreadable configuration stops the scan with exit code 2. A project can contain this file, so review exclusions when scanning untrusted input.

## Scope and security

The 48 current checks cover selected README, Git, npm, Docker, Python, TypeScript, React, Tailwind CSS, Vite, Next.js, GitHub Actions, Vercel, Cloudflare, Supabase, PostgreSQL and environment-file conventions. TOML checks validate syntax only, accept TOML 1.1 syntax, and skip files over 256 KiB or nesting beyond 64 levels. Docker user checks inspect the last `USER` in the final build stage and skip heredocs, variable users, and nonstandard escape directives rather than guessing. They do not determine the base image's inherited user. GitHub Actions checks inspect at most 32 YAML workflow files of up to 256 KiB each; malformed, aliased, inaccessible or larger inputs cause those checks to be skipped. Workflow checks require a mapping of jobs and supported job and step shapes; they do not validate the full GitHub Actions schema. The pull-request check recognizes a narrow direct checkout-and-run pattern and is not a complete workflow security analysis. The React compatibility check compares only simple direct `react` and `react-dom` version declarations; complex ranges are skipped. The environment comparison reports missing example keys as recommendations because they may be optional or provided externally; it does not print names or values. Three checks recognize selected credential patterns in `.env.example`; this is not comprehensive secret scanning. Technology detection also identifies selected configuration signals for React, Tailwind, Supabase, Vercel, Cloudflare and GitHub Actions; technology detection and checks cover only selected configuration signals.

JavaScript technology detection uses a root `jsconfig.json` or an `index.js`, `index.mjs`, or `index.cjs` regular file at the project root or under `src/`. Other layouts may not be detected.

The Tailwind check detects the old `tailwindcss` PostCSS plugin with a simple Tailwind CSS 4 version declaration and one supported static PostCSS configuration. It does not execute configuration code; dynamic configurations, ambiguous alternatives, and complex version ranges are skipped. The [Tailwind upgrade guide](https://tailwindcss.com/docs/upgrade-guide) explains the plugin migration.

Files are read through a bounded interface that rejects traversal and checks path components for symlinks and regular file types. On POSIX, file opens are nonblocking so a named pipe cannot normally stall a scan. There are filesystem time-of-check/time-of-use races, particularly where `O_NOFOLLOW` is unavailable or a parent directory changes concurrently. Do not scan projects while an untrusted process can alter them. Missing-file checks skip paths whose metadata cannot be inspected, paths containing symlinks, and entries of the wrong type; skipped checks do not prove a project is safe. Ignore checks evaluate the root `.gitignore` with Git-style patterns; they do not include global excludes, `.git/info/exclude`, or nested ignore files. Rules may produce false positives. A high score is not evidence that a project is secure.

## Integration and contribution

For CI, install a reviewed local build and invoke `devstack-doctor scan --strict --format sarif > report.sarif`; the scan exit status reflects findings. Selected checks, including environment-template, secret-pattern, Supabase, package and TypeScript syntax, Vercel, Wrangler JSON, Docker and Compose checks, include file and line locations; other checks currently omit them. The repository CI has passed on Linux, macOS and Windows; check the current workflow run for the commit being used. A no-publication release rehearsal has passed; the first-release staging job and npm authorization remain unverified. See [releasing](docs/releasing.md).

### GitHub Actions example

This example scans the checked-out project using a separately checked-out and pinned version of DevStack Doctor. Replace the pinned commit only after reviewing it. The scan step fails the job on errors or, with `--strict`, warnings.

```yaml
name: Project diagnostics
on: [push, pull_request]
permissions:
  contents: read
jobs:
  diagnose:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4
        with:
          path: project
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4
        with:
          repository: airwaves913/devstack-doctor
          ref: c95dedd18016cb4f078b968f5bb8a5d078ee846c
          path: doctor-tool
      - uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4
        with:
          node-version: 24
      - run: npm ci --ignore-scripts && npm run build
        working-directory: doctor-tool
      - run: node ../doctor-tool/dist/cli.js scan --strict --format sarif > doctor.sarif
        working-directory: project
```

The report is written in the `project` directory of the runner workspace; uploading it is a separate step. The pinned snapshot includes locations for selected checks only, so other results may not appear as code-scanning alerts. When locations are present, SARIF includes the absolute project-root URI to resolve relative paths; review this metadata before sharing the report.

### Report examples

A JSON excerpt for the missing `.gitignore` example above is:

```json
{
  "checks": 48,
  "score": 95,
  "findings": [
    {
      "id": "GIT-001",
      "description": ".gitignore is missing",
      "severity": "warning",
      "remedy": "Add a .gitignore.",
      "rationale": "Without ignore rules, generated files and local configuration can be added to version control accidentally."
    }
  ]
}
```

A shortened SARIF 2.1.0 example for the same finding is:

```json
{
  "version": "2.1.0",
  "runs": [
    {
      "tool": { "driver": { "name": "DevStack Doctor" } },
      "results": [
        {
          "ruleId": "GIT-001",
          "level": "warning",
          "message": { "text": ".gitignore is missing Add a .gitignore." }
        }
      ]
    }
  ]
}
```

Trusted code can supply custom checks through the programmatic API; checks are not sandboxed or automatically discovered in scanned projects. See [writing checks](docs/writing-checks.md), [contributing](CONTRIBUTING.md), [architecture](ARCHITECTURE.md), [security policy](SECURITY.md), and the [roadmap](ROADMAP.md). The optional [community metrics](docs/community-metrics.md) script uses GitHub only when explicitly run.

### Contributor quick start

Clone the repository, run `npm ci --ignore-scripts`, and run `npm test`. Add a focused check and positive, negative, and inapplicable tests as described in [writing checks](docs/writing-checks.md); run `npm run typecheck`, `npm run lint`, and `npm run format:check` before opening a pull request. See [contributing](CONTRIBUTING.md) and the [open backlog](docs/contributor-backlog.md) for next steps.

Licensed under [MIT](LICENSE).
