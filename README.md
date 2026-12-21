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

Supply a UTF-8 project snapshot as JSON on standard input. For example, from this source directory:

```powershell
'{"README.md":{"kind":"file","text":"# Example"}}' | node dist/cli.js scan --snapshot
```

A snapshot is a JSON object keyed by project-relative paths using forward slashes. Entries use `{"kind":"file","text":"…"}`, `{"kind":"directory"}`, `{"kind":"unavailable"}`, or `{"kind":"oversized"}`. Include each parent directory explicitly. Omitted entries are treated as absent. Supply only reviewed configuration text and mark inputs you could not collect as unavailable. Snapshot creation is outside the CLI.

The CLI accepts up to 16 MiB of UTF-8 JSON with up to 4,096 entries. Individual file entries larger than 1 MiB are treated as oversized. Live project reads and writes are refused on every platform.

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

| Command                                                     | Behavior                                                                                                                   |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `devstack-doctor scan --snapshot`                           | Scan JSON on standard input.                                                                                               |
| `scan --snapshot --json` or `scan --snapshot --format json` | JSON report.                                                                                                               |
| `scan --snapshot --format markdown`                         | Markdown report.                                                                                                           |
| `scan --snapshot --format sarif`                            | SARIF 2.1.0 report; selected checks include source locations.                                                              |
| `scan --snapshot --strict`                                  | Fail on warnings as well as errors.                                                                                        |
| `scan --snapshot --verbose`                                 | Include passed IDs and skip hints in text output.                                                                          |
| `scan --snapshot --framework nextjs`                        | Run general checks and force Next.js applicability when a package manifest is available, omitting the Vite-specific check. |
| `fix --dry-run`                                             | Print suggested .gitignore entries.                                                                                        |
| `fix`                                                       | Refuse live writes and direct the caller to the preview.                                                                   |
| `init`                                                      | Refuse live writes and print the configuration template.                                                                   |
| `list-checks --verbose`                                     | List checks with their reasons and suggested remedies.                                                                     |
| `list-checks`, `--help`, `--version`                        | List rules or show CLI information.                                                                                        |

Exit code 0 means no error findings; 1 means an error finding or, with `--strict`, a warning; 2 means invalid input or a check execution failure. Redirect standard output to a file to save a report. Text output uses color only in interactive terminals; set `NO_COLOR` to disable it. A `failed` check was not successfully evaluated; do not treat it as a pass.

Review ignore patterns before applying them yourself.

The executed count includes checks that passed or produced a finding; skipped checks and checks that failed to execute are counted separately. The health score starts at 100 and subtracts 15 per error, 5 per warning and 1 per recommendation, with a minimum of 0. Skipped and failed checks do not change the score; inspect their counts. The score is a rough indicator, not a security rating.

Reports include one non-sensitive hint per skipped check: `missing_input`, `unavailable_input`, `limit_exceeded`, `invalid_input`, `unsupported_input`, or `not_applicable_or_unknown`. A hint records an observed condition; it is not necessarily the only reason a check was skipped. When several conditions occur, the engine prioritizes limits, unavailable inputs, invalid inputs, unsupported inputs, then missing inputs. Skipped checks do not cause `--strict` to fail, so review them separately.

## Configuration

Include `.devstack-doctor.json` as a file entry with text `{"version":1,"exclude":[]}` to configure the scan. Use built-in check IDs in `exclude`. Reports list exclusions. Invalid or unavailable configuration stops the scan with exit code 2.

## Scope and security

The 48 current checks cover selected README, Git, npm, Docker, Python, TypeScript, React, Tailwind CSS, Vite, Next.js, GitHub Actions, Vercel, Cloudflare, Supabase, PostgreSQL and environment-file conventions. TOML checks validate syntax only, accept TOML 1.1 syntax, and skip files over 256 KiB or nesting beyond 64 levels. Docker user checks inspect the last `USER` in the final build stage and skip heredocs, variable users, and nonstandard escape directives rather than guessing. They do not determine the base image's inherited user. GitHub Actions checks inspect at most 32 YAML workflow files of up to 256 KiB each; malformed, aliased, inaccessible or larger inputs cause those checks to be skipped. Workflow checks require a mapping of jobs and supported job and step shapes; they do not validate the full GitHub Actions schema. The pull-request check recognizes a narrow direct checkout-and-run pattern and is not a complete workflow security analysis. The React compatibility check compares only simple direct `react` and `react-dom` version declarations; complex ranges are skipped. The environment comparison reports missing example keys as recommendations because they may be optional or provided externally; it does not print names or values. Three checks recognize selected credential patterns in `.env.example`; this is not comprehensive secret scanning. Technology detection also identifies selected configuration signals for React, Tailwind, Supabase, Vercel, Cloudflare and GitHub Actions; technology detection and checks cover only selected configuration signals.

JavaScript technology detection uses a root `jsconfig.json` or an `index.js`, `index.mjs`, or `index.cjs` regular file at the project root or under `src/`. Other layouts may not be detected.

The Tailwind check detects the old `tailwindcss` PostCSS plugin with a simple Tailwind CSS 4 version declaration and one supported static PostCSS configuration. It does not execute configuration code; dynamic configurations, ambiguous alternatives, and complex version ranges are skipped. The [Tailwind upgrade guide](https://tailwindcss.com/docs/upgrade-guide) explains the plugin migration.

The scanner validates snapshot paths as virtual identifiers and performs all lookups in memory. Those paths never cause a live file read, directory listing or write. Git ignore checks evaluate the top-level `.gitignore` in the snapshot. Skips and high scores do not establish security.

## Integration and contribution

In CI, pass a snapshot prepared by your trusted job to `devstack-doctor scan --snapshot --strict --format sarif`. SARIF locations are relative to the snapshot. See [releasing](docs/releasing.md) for package verification.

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
