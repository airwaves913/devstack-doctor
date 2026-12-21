import { scanFixture as scan } from "./fixtures/project-snapshot.mjs";
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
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
