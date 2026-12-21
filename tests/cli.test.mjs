import { fixtureSnapshot } from "./fixtures/project-snapshot.mjs";
import ignore from "ignore";
import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fix } from "../dist/fix.js";
import { checks } from "../dist/core.js";
import { markdown, sarif } from "../dist/reporters.js";
const cli = resolve("dist/cli.js");
function fixture(fn) {
  const p = mkdtempSync(join(tmpdir(), "doctor-cli-"));
  try {
    return fn(p);
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
}
function run(p, ...args) {
  return spawnSync(
    process.execPath,
    [cli, ...args, ...(args[0] === "scan" ? ["--snapshot"] : [])],
    {
      cwd: p,
      input:
        args[0] === "scan" ? JSON.stringify(fixtureSnapshot(p)) : undefined,
      encoding: "utf8",
    },
  );
}
test("verbose rule listing is complete when stdout is consumed slowly", async () => {
  const child = spawn(process.execPath, [cli, "list-checks", "--verbose"], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "",
    errors = "";
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.pause();
  child.stdout.on("data", (part) => {
    output += part;
  });
  child.stderr.on("data", (part) => {
    errors += part;
  });
  const closed = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) => resolve({ code, signal }));
  });
  await new Promise((resolve) => setTimeout(resolve, 100));
  child.stdout.resume();
  assert.deepEqual(await closed, { code: 0, signal: null });
  assert.equal(errors, "");
  const expected = checks
    .map(
      (c) =>
        `${c.id} [${c.severity}] ${c.description}\n  Why: ${c.rationale}\n  Remedy: ${c.remedy}\n`,
    )
    .join("");
  assert.equal(output.replace(/\r\n/g, "\n"), expected);
});
test("live scan and writes refuse access and dry run only prints instructions", () =>
  fixture((p) => {
    const file = join(p, ".gitignore");
    const refused = spawnSync(process.execPath, [cli, "scan"], {
      cwd: p,
      encoding: "utf8",
    });
    assert.equal(refused.status, 2);
    assert.match(refused.stderr, /Live project scans are disabled/);
    const preview = run(p, "fix", "--dry-run");
    assert.equal(preview.status, 0);
    assert.match(preview.stdout, /Suggested/);
    assert.match(preview.stdout, /node_modules\//);
    assert.equal(run(p, "fix").status, 2);
    assert.equal(run(p, "init").status, 2);
    assert(!existsSync(file));
    assert(!existsSync(join(p, ".devstack-doctor.json")));
    writeFileSync(file, "custom");
    assert.equal(run(p, "fix").status, 2);
    assert.equal(readFileSync(file, "utf8"), "custom");
  }));
test("fix refuses an existing dangling symlink", (t) =>
  fixture((p) => {
    try {
      symlinkSync(join(p, "missing"), join(p, ".gitignore"));
    } catch (e) {
      if (e.code === "EPERM" || e.code === "EACCES") {
        t.skip("symlink creation not permitted");
        return;
      }
      throw e;
    }
    assert.equal(fix(false).status, "error");
    assert(!existsSync(join(p, "missing")));
  }));
test("CLI rejects invalid arguments", () =>
  fixture((p) => {
    assert.equal(fix(false).status, "error");
    assert.equal(run(p, "fix", "--unknown").status, 2);
    assert.equal(run(p, "scan", "--format", "invalid").status, 2);
    assert.equal(run(p, "scan", "--json", "--format", "sarif").status, 2);
  }));
test("report formats preserve findings and map severity", () =>
  fixture((p) => {
    writeFileSync(join(p, "package.json"), "{");
    let r = run(p, "scan", "--format", "sarif");
    assert.equal(r.status, 1);
    const s = JSON.parse(r.stdout);
    assert.equal(s.version, "2.1.0");
    assert.equal(s.runs[0].tool.driver.rules.length, 48);
    assert(
      s.runs[0].results.some(
        (x) => x.ruleId === "NODE-001" && x.level === "error",
      ),
    );
    const packageError = s.runs[0].results.find((x) => x.ruleId === "NODE-001");
    assert.equal(
      packageError.locations[0].physicalLocation.artifactLocation.uri,
      "package.json",
    );
    assert.equal(
      packageError.locations[0].physicalLocation.region.startLine,
      1,
    );
    r = run(p, "scan", "--format", "markdown");
    assert.equal(r.status, 1);
    assert.match(r.stdout, /# DevStack Doctor report/);
    assert.match(r.stdout, /NODE-001/);
    r = run(p, "scan", "--json");
    assert.equal(JSON.parse(r.stdout).checks, 48);
    assert.equal(run(p, "scan", "--format", "json").stdout, r.stdout);
  }));
test("report rendering escapes markdown and does not invent locations", () => {
  const r = {
    version: "0.1.0",
    checks: 1,
    executed: 1,
    counts: { errors: 0, warnings: 0, recommendations: 1 },
    passed: 0,
    skipped: 0,
    score: 99,
    technologies: [],
    excludedIds: [],
    failed: [],
    findings: [
      {
        id: "X",
        severity: "recommendation",
        description: "<tag> | *bad*",
        remedy: "Use `safe`",
      },
    ],
  };
  assert.match(markdown(r), /\\<tag\\> \\|/);
  const s = sarif(r);
  assert.equal(s.runs[0].results[0].level, "note");
  assert(!("locations" in s.runs[0].results[0]));
  assert.match(markdown({ ...r, findings: [] }), /No findings/);
});
test("strict exit code includes warnings, ordinary scan does not", () =>
  fixture((p) => {
    writeFileSync(join(p, "README.md"), "ok");
    const regular = run(p, "scan");
    const strict = run(p, "scan", "--strict");
    assert.equal(regular.status, 0);
    assert.equal(strict.status, 1);
  }));
test("redirected reports identify severity without color and prioritize errors", () =>
  fixture((p) => {
    writeFileSync(join(p, "package.json"), "{");
    const text = run(p, "scan");
    assert.equal(text.status, 1);
    assert.equal(
      (text.stdout + text.stderr).includes(String.fromCharCode(27)),
      false,
    );
    assert.match(text.stdout, /Findings: 1 error, 1 warning, 1 recommendation/);
    const positions = [
      "ERROR NODE-001",
      "WARNING GIT-001",
      "RECOMMENDATION DOC-001",
    ].map((s) => text.stdout.indexOf(s));
    assert(positions.every((p) => p >= 0));
    assert(positions[0] < positions[1] && positions[1] < positions[2]);
    const report = run(p, "scan", "--format", "markdown");
    assert.equal(report.status, 1);
    assert.match(
      report.stdout,
      /Findings: 1 error · 1 warning · 1 recommendation/,
    );
    assert.equal(
      (report.stdout + report.stderr).includes(String.fromCharCode(27)),
      false,
    );
  }));
test("help, version and check listing work", () =>
  fixture((p) => {
    assert.match(run(p, "--help").stdout, /--format/);
    assert.match(run(p, "--version").stdout, /0\.1\.0/);
    assert.match(run(p, "list-checks").stdout, /NODE-001/);
  }));

test("technology detection and Next.js filter are reflected in reports", () =>
  fixture((p) => {
    writeFileSync(
      join(p, "package.json"),
      JSON.stringify({
        dependencies: { next: "1", react: "1" },
        devDependencies: { vite: "1" },
      }),
    );
    const all = JSON.parse(run(p, "scan", "--json").stdout);
    assert(all.technologies.includes("Next.js"));
    assert(all.technologies.includes("React"));
    assert(all.technologies.includes("Vite"));
    assert(all.findings.some((f) => f.id === "WEB-001"));
    const filtered = JSON.parse(
      run(p, "scan", "--framework", "nextjs", "--json").stdout,
    );
    assert(!filtered.findings.some((f) => f.id === "WEB-001"));
    assert(filtered.findings.some((f) => f.id === "WEB-002"));
    assert.equal(filtered.checks, all.checks - 1);
    assert.match(run(p, "scan", "--verbose").stdout, /Passed:/);
    assert.equal(run(p, "scan", "--framework", "unknown").status, 2);
  }));

test("manual configuration controls exclusions and init leaves it intact", () =>
  fixture((p) => {
    const first = run(p, "init");
    assert.equal(first.status, 2);
    const config = join(p, ".devstack-doctor.json");
    assert(!existsSync(config));
    writeFileSync(config, JSON.stringify({ version: 1, exclude: ["GIT-001"] }));
    const out = run(p, "scan", "--json");
    assert.equal(out.status, 0);
    const report = JSON.parse(out.stdout);
    assert.deepEqual(report.excludedIds, ["GIT-001"]);
    assert(!report.findings.some((f) => f.id === "GIT-001"));
    assert.match(run(p, "scan").stdout, /Excluded: GIT-001/);
    assert.match(
      run(p, "scan", "--format", "markdown").stdout,
      /Excluded rules: GIT-001/,
    );
    assert.deepEqual(
      JSON.parse(run(p, "scan", "--format", "sarif").stdout).runs[0].properties
        .excludedIds,
      ["GIT-001"],
    );
    assert.equal(run(p, "init").status, 2);
    assert.deepEqual(JSON.parse(readFileSync(config, "utf8")).exclude, [
      "GIT-001",
    ]);
  }));
test("invalid, oversized, and symlinked configuration fails closed without leaking contents", (t) =>
  fixture((p) => {
    const config = join(p, ".devstack-doctor.json");
    for (const data of [
      "secret not json",
      JSON.stringify({ version: 1, exclude: ["UNKNOWN"] }),
      JSON.stringify({ version: 1, exclude: ["GIT-001", "GIT-001"] }),
      "x".repeat(1048577),
    ]) {
      writeFileSync(config, data);
      const r = run(p, "scan", "--json");
      assert.equal(r.status, 2);
      assert.equal(r.stdout, "");
      assert(!r.stderr.includes("secret not json"));
    }
    rmSync(config);
    try {
      symlinkSync(join(p, "missing"), config);
    } catch (e) {
      if (e.code === "EPERM" || e.code === "EACCES") {
        t.skip("symlink creation not permitted");
        return;
      }
      throw e;
    }
    assert.equal(run(p, "scan", "--json").status, 2);
    assert.equal(run(p, "init").status, 2);
  }));

test("explicit Next.js framework selection enables the Next.js rule without a detected dependency", () =>
  fixture((p) => {
    writeFileSync(join(p, "package.json"), "{}");
    const normal = JSON.parse(run(p, "scan", "--json").stdout);
    assert(normal.skippedIds.includes("WEB-002"));
    const forced = run(p, "scan", "--framework", "nextjs", "--json");
    const report = JSON.parse(forced.stdout);
    assert(report.findings.some((f) => f.id === "WEB-002"));
    assert.equal(report.framework, "nextjs");
    assert(!report.technologies.includes("Next.js"));
  }));

test("secret findings include real SARIF line locations without values", () =>
  fixture((p) => {
    const token = "ghp_" + "a".repeat(36);
    writeFileSync(
      join(p, ".env.example"),
      `# safe\n# second\nTOKEN=${token}\n`,
    );
    const json = JSON.parse(run(p, "scan", "--json").stdout);
    const finding = json.findings.find((f) => f.id === "SEC-003");
    assert.deepEqual(finding.location, { path: ".env.example", line: 3 });
    assert(!JSON.stringify(json).includes(token));
    const output = run(p, "scan", "--format", "sarif");
    const sarifReport = JSON.parse(output.stdout);
    const item = sarifReport.runs[0].results.find(
      (f) => f.ruleId === "SEC-003",
    );
    assert.deepEqual(item.locations[0].physicalLocation, {
      artifactLocation: { uri: ".env.example" },
      region: { startLine: 3 },
    });
    assert.equal(sarifReport.runs[0].originalUriBaseIds, undefined);
    assert(!output.stdout.includes(token));
    const md = run(p, "scan", "--format", "markdown").stdout;
    assert.match(md, /\.env\.example:3/);
    assert(!md.includes(token));
    assert.match(run(p, "scan").stdout, /\.env\.example:3/);
  }));

test("SARIF includes accurate TypeScript and Supabase source lines without input values", () =>
  fixture((p) => {
    writeFileSync(
      join(p, "tsconfig.json"),
      '{\n "compilerOptions": {\n  "private-value":\n }\n}',
    );
    writeFileSync(
      join(p, ".env.example"),
      "# example\nVITE_SUPABASE_SERVICE_ROLE_KEY=secret-value\n",
    );
    const output = run(p, "scan", "--format", "sarif");
    assert.equal(output.status, 1);
    const report = JSON.parse(output.stdout);
    const find = (id) =>
      report.runs[0].results.find((f) => f.ruleId === id).locations[0]
        .physicalLocation;
    assert.equal(find("TS-002").artifactLocation.uri, "tsconfig.json");
    assert.equal(find("TS-002").region.startLine, 4);
    assert.equal(find("SUPABASE-001").artifactLocation.uri, ".env.example");
    assert.equal(find("SUPABASE-001").region.startLine, 2);
    assert(!output.stdout.includes("private-value"));
    assert(!output.stdout.includes("secret-value"));
  }));

test("SARIF Compose locations point to service configuration lines", () =>
  fixture((p) => {
    writeFileSync(
      join(p, "compose.yaml"),
      "services:\n  db:\n    image: postgres:16\n    privileged: true\n    environment:\n      POSTGRES_HOST_AUTH_METHOD: trust\n      PASSWORD: secret-value\n",
    );
    const output = run(p, "scan", "--format", "sarif");
    const report = JSON.parse(output.stdout);
    const pos = (id) =>
      report.runs[0].results.find((f) => f.ruleId === id).locations[0]
        .physicalLocation;
    assert.equal(pos("DOCKER-006").artifactLocation.uri, "compose.yaml");
    assert.equal(pos("DOCKER-006").region.startLine, 4);
    assert.equal(pos("POSTGRES-001").region.startLine, 6);
    assert(!output.stdout.includes("secret-value"));
  }));

test("verbose check list and reports include built-in rationales", () =>
  fixture((p) => {
    const listed = run(p, "list-checks", "--verbose");
    assert.equal(listed.status, 0);
    assert.match(listed.stdout, /GIT-001 \[warning\]/);
    assert.match(listed.stdout, /Why: Without ignore rules/);
    assert.match(listed.stdout, /Remedy: Add a \.gitignore/);
    const json = JSON.parse(run(p, "scan", "--json").stdout);
    const finding = json.findings.find((f) => f.id === "GIT-001");
    assert.match(finding.rationale, /Without ignore rules/);
    const markdownText = run(p, "scan", "--format", "markdown").stdout;
    assert.match(markdownText, /\*\*Why:\*\* Without ignore rules/);
    const report = JSON.parse(run(p, "scan", "--format", "sarif").stdout);
    const rule = report.runs[0].tool.driver.rules.find(
      (r) => r.id === "GIT-001",
    );
    assert.equal(rule.fullDescription.text, finding.rationale);
  }));

test("suggested ignore rules protect local environment variants without hiding the example", () =>
  fixture((p) => {
    const result = run(p, "fix", "--dry-run");
    assert.equal(result.status, 0);
    const content = result.stdout
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((line) => line.trim())
      .join("\n");
    const ignored = ignore().add(content);
    for (const path of [
      ".env",
      ".env.local",
      ".env.production.local",
      "node_modules/",
    ])
      assert(ignored.ignores(path), path);
    assert.equal(ignored.ignores(".env.example"), false);
  }));
