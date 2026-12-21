import { test } from "node:test";
import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { scan } from "../dist/core.js";
import { MAX_SNAPSHOT_BYTES } from "../dist/core/snapshot.js";

const cli = resolve("dist/cli.js");

test("snapshot scanner accepts only virtual project paths and never includes input text in errors", () => {
  for (const path of [
    "../example",
    "/example",
    "C:/example",
    "src\\example",
    "src//example",
    "./example",
    "src/example",
  ]) {
    assert.throws(
      () => scan({ [path]: { kind: "file", text: "fixture-marker" } }),
      {
        message: "Invalid project snapshot.",
      },
    );
  }
  const report = scan({
    src: { kind: "directory" },
    "src/index.js": { kind: "file", text: "" },
    "package.json": { kind: "file", text: "{" },
  });
  assert(report.technologies.includes("JavaScript"));
  assert(report.findings.some(({ id }) => id === "NODE-001"));
});

test("snapshot CLI rejects oversized and malformed stdin without printing the input", () => {
  for (const input of [
    "fixture-marker",
    Buffer.from([0xff]),
    Buffer.alloc(MAX_SNAPSHOT_BYTES + 1, 0x20),
  ]) {
    const result = spawnSync(process.execPath, [cli, "scan", "--snapshot"], {
      input,
      encoding: "utf8",
      timeout: 10000,
    });
    assert.equal(result.status, 2, result.error?.message);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /Unable to scan/);
    assert(!result.stderr.includes("fixture-marker"));
  }
});
