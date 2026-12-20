# Architecture

The CLI (`src/cli.ts`) parses arguments and delegates to the scanner, fix module, and reporters. `src/core/scan.ts` creates a bounded read-only context with explicit missing versus unavailable path status, parses package metadata once, executes checks independently, and summarizes outcomes. `src/checks/index.ts` registers built-in checks, including focused deployment and security modules. `src/core/technology.ts` identifies technologies using manifest and file signals. `src/reporters.ts` renders Markdown and SARIF; JSON uses the scan result. `src/fix.ts` implements the one currently supported explicit, exclusive-create fix.

Checks are static trusted code, not automatically loaded from the project being scanned. The context rejects traversal and checks for symlinks, and bounds reads, but filesystem races remain possible as documented in the README. Reporters never print raw file contents. The design is local and makes no network requests during scanning.
