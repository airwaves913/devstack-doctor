# Architecture

The CLI reads bounded UTF-8 JSON from standard input with `scan --snapshot`. The scanner copies validated entries into an in-memory map. Slash-separated project paths are virtual identifiers. Checks use bounded read and list operations, distinguish missing from unavailable entries, and report findings without echoing file contents. SARIF locations are relative to the snapshot.

The CLI refuses live scans and writes on all platforms. `fix --dry-run` prints suggested ignore entries and `init` prints a manual configuration template. Snapshot creation is outside the CLI. Trusted application code can supply custom checks through the API. The CLI runs only built-in checks. Scanning is local and makes no network requests.
