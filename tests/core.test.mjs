import { scanFixture as scan } from "./fixtures/project-snapshot.mjs";
import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  mkdtempSync,
  writeFileSync,
  rmSync,
  mkdirSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
test("JavaScript detection uses known regular-file signals without inferring it from TypeScript alone", (t) => {
  const root = mkdtempSync(join(tmpdir(), "doctor-js-signals-"));
  try {
    const detected = () => scan(root, { checks: [] }).technologies;
    assert(!detected().includes("JavaScript"));
    writeFileSync(
      join(root, "package.json"),
      '{"devDependencies":{"typescript":"5.0.0"}}',
    );
    writeFileSync(join(root, "tsconfig.json"), "{}");
    assert(detected().includes("TypeScript"));
    assert(!detected().includes("JavaScript"));
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "src", "index.mjs"), "export {};\n");
    assert(detected().includes("JavaScript"));
    rmSync(join(root, "src", "index.mjs"));
    mkdirSync(join(root, "index.js"));
    assert(!detected().includes("JavaScript"));
    rmSync(join(root, "index.js"), { recursive: true });
    try {
      symlinkSync(join(root, "missing"), join(root, "index.js"));
    } catch (error) {
      if (error.code === "EPERM" || error.code === "EACCES") {
        t.diagnostic("symlink creation unavailable");
        return;
      }
      throw error;
    }
    assert(!detected().includes("JavaScript"));
    rmSync(join(root, "index.js"));
    writeFileSync(join(root, "jsconfig.json"), "{}");
    assert(detected().includes("JavaScript"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
