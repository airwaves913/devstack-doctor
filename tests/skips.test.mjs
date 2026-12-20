import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { scan } from "../dist/core.js";
const check = (id, run) => ({
  id,
  description: "Example check",
  severity: "recommendation",
  remedy: "Review the configuration.",
  run,
});
test("skip observations are per check, bounded, and do not expose project paths", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-skips-"));
  try {
    mkdirSync(join(p, "private-directory"));
    writeFileSync(join(p, "private-large"), "x".repeat(1048577));
    const rules = [
      check("MISSING", (c) => {
        c.read("private-missing");
        return null;
      }),
      check("UNAVAILABLE", (c) => {
        c.read("private-directory");
        return null;
      }),
      check("LIMIT1", (c) => {
        c.read("private-large");
        return null;
      }),
      check("LIMIT2", (c) => {
        c.read("private-large");
        return null;
      }),
      check("INVALID", (c) => {
        c.noteSkip("invalid_input");
        return null;
      }),
      check("UNSUPPORTED", (c) => {
        c.noteSkip("unsupported_input");
        return null;
      }),
      check("UNKNOWN", () => null),
      check("UNTRUSTED", (c) => {
        c.noteSkip("secret-value");
        return null;
      }),
      check("PRIORITY", (c) => {
        c.read("private-missing");
        c.read("private-large");
        return null;
      }),
    ];
    const r = scan(p, { checks: rules });
    assert.deepEqual(
      r.skippedDetails.map((x) => x.reason),
      [
        "missing_input",
        "unavailable_input",
        "limit_exceeded",
        "limit_exceeded",
        "invalid_input",
        "unsupported_input",
        "not_applicable_or_unknown",
        "not_applicable_or_unknown",
        "limit_exceeded",
      ],
    );
    assert.equal(r.skipped, rules.length);
    assert(!JSON.stringify(r).includes("private-"));
    assert(!JSON.stringify(r).includes("secret-value"));
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
test("CLI reports skip reasons consistently in text, JSON, Markdown and SARIF", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-skip-cli-"));
  try {
    mkdirSync(join(p, ".github", "workflows"), { recursive: true });
    writeFileSync(join(p, ".github", "workflows", "ci.yml"), "jobs: [broken");
    writeFileSync(join(p, "compose.yaml"), "services: [broken");
    writeFileSync(join(p, "wrangler.toml"), "#".repeat(262145));
    const cli = resolve("dist/cli.js");
    const run = (...args) =>
      spawnSync(process.execPath, [cli, "scan", ...args], {
        cwd: p,
        encoding: "utf8",
      });
    const json = JSON.parse(run("--json").stdout);
    const reasons = Object.fromEntries(
      json.skippedDetails.map((x) => [x.id, x.reason]),
    );
    assert.equal(reasons["SEC-001"], "missing_input");
    assert.equal(reasons["GHA-001"], "invalid_input");
    assert.equal(reasons["DOCKER-006"], "invalid_input");
    assert.equal(reasons["CF-002"], "limit_exceeded");
    assert.match(run("--verbose").stdout, /SEC-001 \(missing_input\)/);
    const md = run("--format", "markdown").stdout;
    assert.match(md, /## Skipped checks/);
    assert.match(md, /SEC-001: missing\\_input/);
    const sarif = JSON.parse(run("--format", "sarif").stdout);
    assert.deepEqual(
      sarif.runs[0].properties.skippedDetails,
      json.skippedDetails,
    );
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("built-in checks identify unsupported versions, ambiguous configurations and syntax", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-skip-reasons-"));
  try {
    writeFileSync(
      join(p, "package.json"),
      JSON.stringify({
        dependencies: { react: ">=18.0.0", "react-dom": "^19.0.0" },
      }),
    );
    writeFileSync(join(p, "Dockerfile"), "FROM node:22\nUSER ${USER}\n");
    writeFileSync(join(p, "wrangler.json"), "{}");
    writeFileSync(join(p, "wrangler.jsonc"), "{}");
    const report = scan(p);
    const reasons = Object.fromEntries(
      report.skippedDetails.map((x) => [x.id, x.reason]),
    );
    assert.equal(reasons["REACT-001"], "unsupported_input");
    assert.equal(reasons["DOCKER-004"], "unsupported_input");
    assert.equal(reasons["CF-001"], "unsupported_input");
    assert.equal(reasons["CF-002"], "unsupported_input");
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
