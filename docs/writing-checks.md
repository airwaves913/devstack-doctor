# Writing checks

Checks are synchronous, deterministic functions. Each has a unique ID, description, severity (`error`, `warning`, or `recommendation`), remediation, and a `run` function. Built-in checks also require an entry in `src/checks/rationales.ts` explaining why the finding matters; trusted custom checks can provide an optional `rationale` property. Return `true` for a finding, `false` for a pass, and `null` for inapplicable or unavailable input. For an exact location, return `{ path, line }` with a forward-slash relative path and a one-based line number. The engine rejects paths outside the project, unreadable files, and invalid line numbers; never include contents or values in the location. The read-only context offers `status` to distinguish present, missing, and unavailable paths, `has`, bounded `read`, bounded directory `list`, and the parsed `pkg` object. Prefer `status` when diagnosing a missing file, and skip on unavailable paths. `list` returns undefined for unavailable or excessively large directories. File operations record non-sensitive observations for skipped checks. A check may call `context.noteSkip("limit_exceeded" | "invalid_input" | "unsupported_input")` before returning `null` when it detects a parser limit or unsupported input; never pass user content as a reason. Never include project file contents or secrets in messages. Keep assumptions explicit and make rules conservative.

For built-in checks, add a definition in the appropriate `src/checks/` module, register it in `src/checks/index.ts`, and add tests under `tests/`, including a realistic finding, a safe configuration, and missing/unreadable inputs. Run `npm test`, `npm run lint`, and `npm run typecheck`.

The programmatic API accepts trusted application-supplied checks. It does not discover or execute project plugins automatically. For example:

```js
import { scan } from "devstack-doctor/core";
const check = {
  id: "EXAMPLE-001",
  description: "Example file is missing",
  severity: "recommendation",
  remedy: "Add example.txt if your project needs it.",
  run: (context) => !context.has("example.txt"),
};
const report = scan(process.cwd(), { checks: [check] });
console.log(report.findings);
```

Only run checks from trusted code: JavaScript check functions are not sandboxed. Check exceptions are contained and their IDs are reported in `failed`; exception text is not emitted. A failed check is not a pass. Duplicate IDs are rejected. The CLI currently runs built-ins only.

A complete runnable example is available in [`examples/example-check.mjs`](../examples/example-check.mjs), with a test in [`tests/example.test.mjs`](../tests/example.test.mjs). After `npm run build`, run `node examples/example-check.mjs /path/to/project` to execute just that example rule.
