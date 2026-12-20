import { pathToFileURL } from "node:url";
import { scan } from "../dist/core.js";

// A trusted caller may pass this check to the public scan API. The CLI does
// not load check modules from the project it inspects.
export const exampleCheck = {
  id: "EXAMPLE-001",
  description: "Project does not have an example.txt file",
  severity: "recommendation",
  remedy: "Add example.txt if your team uses it.",
  run(context) {
    const state = context.status("example.txt", "file");
    return state === "unavailable" ? null : state === "missing";
  },
};

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const report = scan(process.argv[2] ?? process.cwd(), {
      checks: [exampleCheck],
    });
    console.log(JSON.stringify(report, null, 2));
    if (report.failed.length) process.exitCode = 2;
  } catch {
    console.error("Unable to scan the requested project.");
    process.exitCode = 2;
  }
}
