import { fixtureSnapshot } from "./fixtures/project-snapshot.mjs";
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const cli = resolve("dist/cli.js");
const formats = [
  [],
  ["--verbose"],
  ["--json"],
  ["--format", "markdown"],
  ["--format", "sarif"],
];
const synthetic = [
  "SYNTHETIC_PRIVATE_KEY_NAME",
  "synthetic-private-value-481",
  "synthetic-package-value-602",
  "synthetic-workflow-value-392",
  "synthetic-service-value-813",
  "synthetic-config-value-754",
  "ghp_" + "Z".repeat(36),
];

test("all CLI reports and configuration errors redact synthetic project data", () => {
  const root = mkdtempSync(join(tmpdir(), "doctor-redaction-"));
  try {
    mkdirSync(join(root, ".github", "workflows"), { recursive: true });
    writeFileSync(
      join(root, "package.json"),
      '{"name":"synthetic-package-value-602", "scripts": {"build":"echo unused"}}',
    );
    writeFileSync(join(root, ".env"), "PRESENT=synthetic-private-value-481\n");
    writeFileSync(
      join(root, ".env.example"),
      `SYNTHETIC_PRIVATE_KEY_NAME=${synthetic[6]}\n`,
    );
    writeFileSync(
      join(root, "tsconfig.json"),
      '{"synthetic-config-value-754": }',
    );
    writeFileSync(
      join(root, "compose.yaml"),
      "services:\n  synthetic-service-value-813:\n    privileged: true\n",
    );
    writeFileSync(
      join(root, "wrangler.toml"),
      `# synthetic-config-value-754\n${" ".repeat(262145)}`,
    );
    writeFileSync(
      join(root, ".github", "workflows", "synthetic-workflow-value-392.yml"),
      "permissions: write-all\njobs: {}\n",
    );
    const run = (args) =>
      spawnSync(process.execPath, [cli, "scan", "--snapshot", ...args], {
        cwd: root,
        input: JSON.stringify(fixtureSnapshot(root)),
        encoding: "utf8",
      });
    for (const args of formats) {
      const output = run(args);
      assert.equal(output.status, 1, output.stderr);
      if (args.includes("--json")) {
        const report = JSON.parse(output.stdout);
        assert(report.findings.some((f) => f.id === "SEC-003"));
        assert(report.findings.some((f) => f.id === "DOCKER-006"));
        assert(
          report.skippedDetails.some(
            (s) => s.id === "CF-002" && s.reason === "limit_exceeded",
          ),
        );
      }
      for (const value of synthetic)
        assert.equal(
          (output.stdout + output.stderr).includes(value),
          false,
          `content leaked for ${args.join(" ")}`,
        );
    }
    writeFileSync(
      join(root, ".devstack-doctor.json"),
      '{"synthetic-config-value-754":',
    );
    for (const args of formats) {
      const output = run(args);
      assert.equal(output.status, 2);
      assert.equal(output.stdout, "");
      for (const value of synthetic)
        assert.equal(output.stderr.includes(value), false);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
