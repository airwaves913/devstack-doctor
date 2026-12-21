import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { scan } from "../../dist/core.js";

// Only for controlled local test fixtures.
export function fixtureSnapshot(root) {
  const snapshot = Object.create(null);
  function visit(directory, prefix) {
    for (const name of readdirSync(directory)) {
      const file = join(directory, name);
      const path = prefix + name;
      const stat = lstatSync(file);
      if (stat.isDirectory()) {
        snapshot[path] = { kind: "directory" };
        visit(file, path + "/");
      } else if (stat.isFile()) {
        snapshot[path] =
          stat.size > 1048576
            ? { kind: "oversized" }
            : { kind: "file", text: readFileSync(file, "utf8") };
      } else {
        snapshot[path] = { kind: "unavailable" };
      }
    }
  }
  visit(root, "");
  return snapshot;
}

export function scanFixture(root, options) {
  return scan(fixtureSnapshot(root), options);
}
