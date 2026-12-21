# DevStack Doctor

Local diagnostics for project configuration. Give the CLI a JSON snapshot to get findings and suggested fixes, with text, JSON, Markdown, or SARIF output.

[Quick start](#quick-start) | [Snapshot format](#snapshot-format) | [Commands](#commands) | [Checks and limits](#checks-and-limits)

## Quick start

Requires Node.js 20.19 or newer and npm. Run this example from outside the source checkout to try the [published CLI](https://www.npmjs.com/package/devstack-doctor). The commands below work in PowerShell and Bash. They use sample data, so you do not need a project.

```sh
echo '{"README.md":{"kind":"file","text":"# Example"}}' | npm exec --yes --package=devstack-doctor@0.1.0 --call 'devstack-doctor scan --snapshot'
```

The report below comes from that snapshot. It contains a README entry and leaves out `.gitignore`.

```text
DevStack Doctor — health 95/100
48 checks: 3 executed, 2 passed, 1 finding, 45 skipped, 0 failed
Findings: 0 errors, 1 warning, 0 recommendations
Technologies: none detected

WARNING GIT-001: .gitignore is missing
  Why: Without ignore rules, generated files and local configuration can be added to version control accidentally.
  Add a .gitignore.
```

Now scan the same example with a top-level `.gitignore` that ignores `node_modules/`. The `GIT-001` warning disappears and the summary shows zero findings.

```sh
echo '{"README.md":{"kind":"file","text":"# Example"},".gitignore":{"kind":"file","text":"node_modules/\n"}}' | npm exec --yes --package=devstack-doctor@0.1.0 --call 'devstack-doctor scan --snapshot'
```

The example fetches the CLI from npm. The scanner itself runs locally, reads the supplied snapshot, and makes no network requests.

## Snapshot format

Supply a UTF-8 JSON object on standard input. Keys are project-relative paths with forward slashes. Add a directory entry for each parent directory.

```json
{
  "README.md": { "kind": "file", "text": "# Example" },
  "src": { "kind": "directory" },
  "src/index.js": { "kind": "file", "text": "export {};" }
}
```

| Entry kind    | Represents                                        |
| ------------- | ------------------------------------------------- |
| `file`        | A file whose reviewed contents are in `text`      |
| `directory`   | A directory in the snapshot                       |
| `unavailable` | A path you could not collect or chose to withhold |
| `oversized`   | A file too large to include                       |

Omitted paths count as missing. Mark withheld or unavailable inputs explicitly so checks can skip them. Supply only configuration text you intend to inspect and keep snapshots local.

The CLI accepts up to 16 MiB of JSON and 4,096 entries. Individual file entries larger than 1 MiB are treated as oversized. Snapshot creation is outside the CLI.

To configure rule exclusions, add `.devstack-doctor.json` as a file entry with the text `{"version":1,"exclude":[]}`. Put built-in check IDs in `exclude`. Reports list exclusions, and invalid or unavailable configuration stops the scan with exit code 2.

## Commands

| Scan command                         | Result                                                                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `scan --snapshot`                    | Read a snapshot from stdin and print a text report                                                                     |
| `scan --snapshot --json`             | Print JSON. Equivalent to `--format json`                                                                              |
| `scan --snapshot --format markdown`  | Print a Markdown report                                                                                                |
| `scan --snapshot --format sarif`     | Print SARIF 2.1.0 with snapshot-relative locations for supported findings                                              |
| `scan --snapshot --strict`           | Treat warnings as a failing result                                                                                     |
| `scan --snapshot --verbose`          | Show passed check IDs and skip hints in text output                                                                    |
| `scan --snapshot --framework nextjs` | Run general checks, force Next.js applicability when a package manifest is available, and omit the Vite-specific check |

Use `list-checks --verbose` to see check IDs, reasons, and remedies. Use `--help` or `--version` for CLI information. `fix --dry-run` prints suggested ignore entries. `fix` refuses live writes, and `init` prints a manual configuration template instead of creating a file.

### Read the result

| Exit code | Meaning                                                          |
| --------- | ---------------------------------------------------------------- |
| `0`       | No error findings                                                |
| `1`       | An error finding, or a warning with `--strict`                   |
| `2`       | Invalid input, a refused operation, or a check failed to execute |

The health score starts at 100 and subtracts 15 per error, 5 per warning, and 1 per recommendation, down to 0. Review skipped and failed checks separately. Neither changes the score.

Executed checks either passed or produced a finding. Reports include a hint for each skipped check, such as `missing_input`, `unavailable_input`, or `limit_exceeded`. A skipped check does not fail `--strict`. Text output uses color in interactive terminals unless you set `NO_COLOR`.

## Checks and limits

The 48 checks cover selected conventions across Git, npm, Docker, Python, TypeScript, React, Tailwind CSS, Vite, Next.js, GitHub Actions, Vercel, Cloudflare, Supabase, PostgreSQL, documentation, and environment files.

| Area                            | What to keep in mind                                                                                                                                                                    |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Git and environment files       | Ignore checks use the top-level `.gitignore`. Environment checks report selected missing keys and credential patterns without printing names or values.                                 |
| Docker and GitHub Actions       | Docker checks inspect the final build stage and do not infer the base image's user. Workflow checks inspect up to 32 YAML files of up to 256 KiB each.                                  |
| JavaScript, React, and Tailwind | JavaScript detection uses selected entry files or `jsconfig.json`. React checks compare simple direct dependency versions. Tailwind checks use supported static PostCSS configurations. |
| TOML                            | Syntax checks accept TOML 1.1 and skip input over 256 KiB or nesting beyond 64 levels.                                                                                                  |

Live project reads and writes are refused on every platform. Paths are looked up in memory, and the CLI does not execute project scripts or print raw file contents. Findings can include relative file paths and line numbers. Review reports before sharing them.

The checks are heuristic. Findings may need review, and a high score does not establish that a project is secure.

## Integration and contribution

In CI, prepare the snapshot in a trusted job and pipe it into `devstack-doctor scan --snapshot --strict --format sarif`. Redirect stdout to save the report. Trusted application code can supply custom checks through the programmatic API. See [Writing checks](docs/writing-checks.md).

To build and test from source:

```sh
npm ci --ignore-scripts
npm test
npm run build
```

Use `node dist/cli.js scan --snapshot` with the same stdin input to try your local build. Before opening a pull request, also run `npm run typecheck`, `npm run lint`, and `npm run format:check`.

[Contributing](CONTRIBUTING.md) | [Architecture](ARCHITECTURE.md) | [Security policy](SECURITY.md) | [Roadmap](ROADMAP.md) | [Release process](docs/releasing.md) | [MIT license](LICENSE)
