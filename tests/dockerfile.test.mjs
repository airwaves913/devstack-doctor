import {
  fixtureSnapshot,
  scanFixture as scan,
} from "./fixtures/project-snapshot.mjs";
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { checks } from "../dist/core.js";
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

test("Docker text checks respect instruction line boundaries", () => {
  const root = mkdtempSync(join(tmpdir(), "doctor-docker-lines-"));
  const selected = checks.filter((c) =>
    ["DOCKER-003", "DOCKER-005"].includes(c.id),
  );
  try {
    writeFileSync(
      join(root, "Dockerfile"),
      "FROM\nnode:latest\nCOPY\n.env /app\n",
    );
    assert.equal(scan(root, { checks: selected }).findings.length, 0);
    writeFileSync(
      join(root, "Dockerfile"),
      "\tFROM\tnode:latest\n\tCOPY\t.env /app\n",
    );
    assert.deepEqual(
      new Set(scan(root, { checks: selected }).findings.map((f) => f.id)),
      new Set(["DOCKER-003", "DOCKER-005"]),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("long blank Dockerfiles do not stall the scanner", () => {
  const root = mkdtempSync(join(tmpdir(), "doctor-docker-blank-"));
  try {
    writeFileSync(join(root, "Dockerfile"), "\n".repeat(150000));
    const moduleUrl = pathToFileURL(resolve("dist/core.js")).href;
    const code = `import { readFileSync } from "node:fs"; import { scan, checks } from ${JSON.stringify(moduleUrl)};
      const selected = checks.filter(c => ["DOCKER-002", "DOCKER-003", "DOCKER-004", "DOCKER-005"].includes(c.id));
      const result = scan(JSON.parse(readFileSync(0, "utf8")), { checks: selected });
      if (result.findings.length || result.failed.length || result.passed !== 2 || result.skipped !== 2) process.exitCode = 1;`;
    const child = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", code],
      {
        encoding: "utf8",
        timeout: 10000,
        input: JSON.stringify(fixtureSnapshot(root)),
      },
    );
    assert.equal(child.error, undefined, child.error?.message);
    assert.equal(child.status, 0, child.stderr);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
