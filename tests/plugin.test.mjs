import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scan } from "../dist/core.js";
const base = {
  id: "CUSTOM-001",
  description: "Example",
  severity: "warning",
  remedy: "Fix it.",
};
test("custom checks run through bounded context and cannot traverse out of root", () => {
  const parent = mkdtempSync(join(tmpdir(), "doctor-plugin-"));
  const root = join(parent, "project");
  try {
    mkdirSync(root);
    writeFileSync(join(parent, "secret"), "sensitive");
    const result = scan(root, {
      checks: [
        {
          ...base,
          run: (c) => c.read("../secret") !== undefined || c.has("../secret"),
        },
      ],
    });
    assert.equal(result.passed, 1);
    assert(!JSON.stringify(result).includes("sensitive"));
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

test("failed checks are isolated without disclosing exception text", () => {
  const root = mkdtempSync(join(tmpdir(), "doctor-plugin-"));
  try {
    const result = scan(root, {
      checks: [
        {
          ...base,
          run() {
            throw Error("sensitive value");
          },
        },
        { ...base, id: "CUSTOM-002", run: () => false },
      ],
    });
    assert.deepEqual(result.failed, ["CUSTOM-001"]);
    assert.equal(result.passed, 1);
    assert(!JSON.stringify(result).includes("sensitive value"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test("duplicate check IDs and invalid project roots are rejected", () => {
  const c = { ...base, run: () => false };
  assert.throws(() => scan(".", { checks: [c, c] }), /unique/);
  assert.throws(
    () => scan(join(tmpdir(), "missing-doctor-root-1234")),
    /unavailable/,
  );
});
