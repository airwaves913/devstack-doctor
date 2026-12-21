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

export function scanExample(snapshot) {
  return scan(snapshot, { checks: [exampleCheck] });
}
