import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scan } from "../dist/core.js";
test("invalid package is reported without exposing contents", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-"));
  try {
    writeFileSync(join(p, "package.json"), "{ secret-contents");
    const r = scan(p);
    assert(r.findings.some((f) => f.id === "NODE-001"));
    assert(!JSON.stringify(r).includes("secret-contents"));
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
test("recognizes ignored dependencies and scripts", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-"));
  try {
    writeFileSync(
      join(p, "package.json"),
      JSON.stringify({ scripts: { test: "x", build: "x" } }),
    );
    writeFileSync(join(p, ".gitignore"), "node_modules/\n");
    const ids = scan(p).findings.map((f) => f.id);
    assert(!ids.includes("GIT-002"));
    assert(!ids.includes("NODE-002"));
    assert(!ids.includes("NODE-003"));
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
