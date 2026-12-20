import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scan, checks } from "../dist/core.js";
const selected = checks.filter((c) =>
  ["DOCKER-002", "DOCKER-004"].includes(c.id),
);
test("Docker user checks evaluate the final stage and last USER instruction", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-dockerfile-"));
  try {
    const run = (text) => {
      writeFileSync(join(p, "Dockerfile"), text);
      return scan(p, { checks: selected });
    };
    for (const text of [
      "FROM node:22 AS build\nUSER root\nFROM node:22\nUSER node\n",
      "FROM node:22\nUSER root\nUSER node\n",
      "FROM node:22\nUSER ROOT\n",
    ]) {
      const r = run(text);
      assert.equal(r.findings.length, 0);
      assert.equal(r.passed, 2);
    }
    for (const text of [
      "FROM node:22\nUSER node\nUSER root\n",
      "FROM node:22\nUSER \\\n  0:0\n",
    ]) {
      const r = run(text);
      assert(r.findings.some((f) => f.id === "DOCKER-004"));
      assert(!r.findings.some((f) => f.id === "DOCKER-002"));
    }
    const noUser = run("FROM node:22 AS build\nUSER node\nFROM node:22\n");
    assert(noUser.findings.some((f) => f.id === "DOCKER-002"));
    assert(!noUser.findings.some((f) => f.id === "DOCKER-004"));
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
test("Docker user checks skip ambiguous syntax instead of guessing", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-dockerfile-"));
  try {
    for (const text of [
      "FROM node:22\nUSER ${USER}\n",
      "FROM node:22\nRUN <<EOF\nUSER root\nEOF\nUSER node\n",
      "# escape=`\nFROM node:22\nUSER root\n",
      "USER root\n",
    ]) {
      writeFileSync(join(p, "Dockerfile"), text);
      const r = scan(p, { checks: selected });
      assert.equal(r.skipped, 2);
      assert.equal(r.findings.length, 0);
    }
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("Docker root finding identifies the final USER source line", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-docker-location-"));
  try {
    writeFileSync(
      join(p, "Dockerfile"),
      "FROM node:22 AS build\nUSER node\nFROM node:22\nUSER \\\n  0:0\n",
    );
    const result = scan(p, { checks: selected });
    const finding = result.findings.find((f) => f.id === "DOCKER-004");
    assert.deepEqual(finding.location, { path: "Dockerfile", line: 4 });
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
