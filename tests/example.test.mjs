import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { scan } from "../dist/core.js";
import { exampleCheck } from "../examples/example-check.mjs";
test("example check reports absent files, passes for files and skips unsafe types", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-example-"));
  try {
    const run = () => scan(p, { checks: [exampleCheck] });
    assert.equal(run().findings[0].id, "EXAMPLE-001");
    writeFileSync(join(p, "example.txt"), "example");
    assert.equal(run().passed, 1);
    rmSync(join(p, "example.txt"));
    mkdirSync(join(p, "example.txt"));
    assert.deepEqual(run().skippedIds, ["EXAMPLE-001"]);
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
test("example program runs its custom rule against the supplied directory", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-example-cli-"));
  try {
    const script = resolve("examples/example-check.mjs");
    const r = spawnSync(process.execPath, [script, p], { encoding: "utf8" });
    assert.equal(r.status, 0);
    assert.equal(JSON.parse(r.stdout).findings[0].id, "EXAMPLE-001");
    const missing = spawnSync(process.execPath, [script, join(p, "missing")], {
      encoding: "utf8",
    });
    assert.equal(missing.status, 2);
    assert.equal(missing.stdout, "");
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
