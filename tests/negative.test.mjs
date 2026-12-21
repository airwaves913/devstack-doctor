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
import { join, dirname } from "node:path";
import { checks } from "../dist/core.js";
const safe = {
  "TAILWIND-001": {
    "package.json": '{"devDependencies":{"tailwindcss":"^4.0.0"}}',
    "postcss.config.mjs":
      'export default { plugins: { "@tailwindcss/postcss": {} } };',
  },
  "GHA-003": {
    ".github/workflows/test.yml":
      "on: pull_request\njobs:\n  test:\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          ref: ${{ github.event.pull_request.head.sha }}\n      - run: npm test\n",
  },
  "GIT-005": { ".gitignore": ".env.local\n", ".env.local": "TOKEN=example" },
  "REACT-001": {
    "package.json":
      '{"dependencies":{"react":"^18.2.0","react-dom":"~18.3.0"}}',
  },
  "PY-002": { "pyproject.toml": '[project]\nname = "demo"' },
  "CF-002": { "wrangler.toml": 'name = "worker"' },
  "SUPABASE-002": { "supabase/config.toml": "[api]\nport = 54321" },
  "COMPOSE-001": {
    "compose.yml": "services:\n  db:\n    image: postgres:16\n",
  },
  "POSTGRES-001": {
    "compose.yml":
      "services:\n  db:\n    image: postgres:16\n    environment:\n      POSTGRES_HOST_AUTH_METHOD: scram-sha-256\n",
  },
  "VERCEL-001": { "vercel.json": '{"version":2}' },
  "CF-001": { "wrangler.jsonc": '{ /* comment */ "name": "worker", }' },
  "SUPABASE-001": { ".env.example": "SUPABASE_SERVICE_ROLE_KEY=placeholder\n" },
  "TS-002": {
    "tsconfig.json":
      '{ /* comments */ "compilerOptions": { "strict": true, }, }',
  },
  "ENV-002": {
    ".env.example": "API_URL=placeholder\n",
    ".env": "export API_URL=example\n",
  },
  "GHA-001": {
    ".github/workflows/test.yml": "permissions: read-all\njobs: {}\n",
  },
  "GHA-002": {
    ".github/workflows/test.yml":
      "jobs:\n  test:\n    steps:\n      - uses: actions/checkout@v4\n",
  },
  "DOC-001": { "README.md": "# Example" },
  "GIT-001": { ".gitignore": "dist/" },
  "GIT-002": { "package.json": "{}", ".gitignore": "node_modules/" },
  "GIT-003": { ".env": "X=x", ".gitignore": ".env" },
  "NODE-001": { "package.json": "{}" },
  "NODE-002": { "package.json": '{"scripts":{"test":"test"}}' },
  "NODE-003": { "package.json": '{"scripts":{"build":"build"}}' },
  "NODE-004": { "package.json": "{}", "package-lock.json": "{}" },
  "NODE-005": { "package.json": '{"scripts":{}}' },
  "NODE-006": { "package.json": '{"dependencies":{}}' },
  "NODE-007": { "package.json": '{"devDependencies":{}}' },
  "NODE-008": { "package.json": '{"private":true}' },
  "NODE-009": { "package.json": '{"type":"module"}' },
  "NODE-010": { "package.json": '{"version":"1.0.0"}' },
  "NODE-011": { "package.json": '{"name":"example"}' },
  "DOCKER-001": { Dockerfile: "FROM node:22", ".dockerignore": ".env" },
  "DOCKER-002": { Dockerfile: "FROM node:22\nUSER node" },
  "DOCKER-003": { Dockerfile: "FROM node:22" },
  "DOCKER-004": { Dockerfile: "FROM node:22\nUSER node" },
  "DOCKER-005": { Dockerfile: "COPY src /app/src" },
  "ENV-001": { ".env": "X=x", ".env.example": "X=placeholder" },
  "SEC-001": { ".env.example": "KEY=placeholder" },
  "SEC-002": { ".env.example": "KEY=placeholder" },
  "SEC-003": { ".env.example": "TOKEN=placeholder" },
  "TS-001": {
    "package.json": '{"devDependencies":{"typescript":"1"}}',
    "tsconfig.json": "{}",
  },
  "PY-001": { "main.py": "pass", "requirements.txt": "requests" },
  "WEB-001": {
    "package.json":
      '{"devDependencies":{"vite":"1"},"scripts":{"build":"vite build"}}',
  },
  "WEB-002": {
    "package.json":
      '{"dependencies":{"next":"1"},"scripts":{"build":"next build"}}',
  },
  "DOC-002": { "package.json": '{"license":"MIT"}' },
  "DOC-003": { "package.json": '{"description":"Example"}' },
  "GIT-004": {},
  "DOCKER-006": {
    "compose.yaml": "services:\n  app:\n    privileged: false\n",
  },
};
test("every check has a non-triggering example", () => {
  assert.equal(Object.keys(safe).length, checks.length);
  for (const check of checks) {
    assert(Object.hasOwn(safe, check.id), check.id);
    const dir = mkdtempSync(join(tmpdir(), "doctor-safe-"));
    try {
      for (const [name, content] of Object.entries(safe[check.id])) {
        mkdirSync(dirname(join(dir, name)), { recursive: true });
        writeFileSync(join(dir, name), content);
      }
      const r = scan(dir, { checks: [check] });
      assert.equal(r.passed, 1, check.id);
      assert.equal(r.findings.length, 0, check.id);
      assert.equal(r.failed.length, 0, check.id);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});
test("content checks skip missing files rather than passing or reporting", () => {
  const ids = [
    "NODE-001",
    "DOCKER-002",
    "DOCKER-003",
    "DOCKER-004",
    "DOCKER-005",
    "SEC-001",
    "SEC-002",
    "SEC-003",
    "DOCKER-006",
  ];
  const dir = mkdtempSync(join(tmpdir(), "doctor-skips-"));
  try {
    const r = scan(dir, { checks: checks.filter((c) => ids.includes(c.id)) });
    assert.deepEqual(new Set(r.skippedIds), new Set(ids));
    assert.equal(r.findings.length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Git ignore checks honor wildcard and negation patterns in root .gitignore", () => {
  const dir = mkdtempSync(join(tmpdir(), "doctor-ignore-"));
  try {
    writeFileSync(join(dir, "package.json"), "{}");
    writeFileSync(join(dir, ".env"), "TOKEN=example");
    const detect = () => new Set(scan(dir).findings.map((f) => f.id));
    writeFileSync(join(dir, ".gitignore"), "node_*\n.env*\n");
    let ids = detect();
    assert(!ids.has("GIT-002"));
    assert(!ids.has("GIT-003"));
    writeFileSync(
      join(dir, ".gitignore"),
      "node_modules/\n!node_modules/\n.env*\n!.env\n",
    );
    ids = detect();
    assert(ids.has("GIT-002"));
    assert(ids.has("GIT-003"));
    writeFileSync(join(dir, ".gitignore"), "# node_modules\n# .env\n");
    ids = detect();
    assert(ids.has("GIT-002"));
    assert(ids.has("GIT-003"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("workflow checks skip malformed, alias-containing or too-large workflow inputs", () => {
  const dir = mkdtempSync(join(tmpdir(), "doctor-workflow-"));
  try {
    const wf = join(dir, ".github", "workflows");
    mkdirSync(wf, { recursive: true });
    const f = join(wf, "ci.yml");
    for (const body of [
      "jobs: [broken",
      "x: &x [a]\ny: *x\n",
      "x: " + "a".repeat(262145),
    ]) {
      writeFileSync(f, body);
      const r = scan(dir, {
        checks: checks.filter((c) => c.id.startsWith("GHA-")),
      });
      assert.deepEqual(
        new Set(r.skippedIds),
        new Set(["GHA-001", "GHA-002", "GHA-003"]),
      );
      assert.equal(r.findings.length, 0);
    }
    writeFileSync(
      f,
      "permissions: read-all\njobs:\n  verify:\n    permissions: write-all\n    steps:\n      - uses: actions/checkout@main\n",
    );
    const r = scan(dir, {
      checks: checks.filter((c) => c.id.startsWith("GHA-")),
    });
    assert.deepEqual(
      new Set(r.findings.map((f) => f.id)),
      new Set(["GHA-001", "GHA-002"]),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("workflow checks skip invalid YAML structures and accept reusable jobs", () => {
  const dir = mkdtempSync(join(tmpdir(), "doctor-workflow-shape-"));
  try {
    const wf = join(dir, ".github", "workflows");
    mkdirSync(wf, { recursive: true });
    const file = join(wf, "ci.yml");
    const selected = checks.filter((c) => c.id.startsWith("GHA-"));
    for (const body of [
      "[]\n",
      "on: push\n",
      "jobs: []\n",
      "jobs:\n  test: false\n",
      "jobs:\n  test:\n    steps: nope\n",
      "jobs:\n  test:\n    steps:\n      - nope\n",
      "jobs:\n  test:\n    name: missing steps and reusable workflow\n",
    ]) {
      writeFileSync(file, body);
      const report = scan(dir, { checks: selected });
      assert.equal(report.skipped, 3);
      assert.equal(report.passed, 0);
      assert(
        report.skippedDetails.every((item) => item.reason === "invalid_input"),
      );
    }
    writeFileSync(
      file,
      "on: workflow_dispatch\njobs:\n  call:\n    uses: owner/repo/.github/workflows/reusable.yml@v1\n",
    );
    const valid = scan(dir, { checks: selected });
    assert.equal(valid.passed, 3);
    assert.equal(valid.skipped, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("environment comparison avoids leaking values and skips absent files", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-env-"));
  try {
    const rule = checks.find((c) => c.id === "ENV-002");
    let r = scan(p, { checks: [rule] });
    assert.deepEqual(r.skippedIds, ["ENV-002"]);
    writeFileSync(
      join(p, ".env.example"),
      "# example\nexport REQUIRED=placeholder\nOPTIONAL=placeholder\n",
    );
    writeFileSync(join(p, ".env"), "REQUIRED=secret-value\n");
    r = scan(p, { checks: [rule] });
    assert.equal(r.findings.length, 1);
    assert(!JSON.stringify(r).includes("secret-value"));
    assert(!JSON.stringify(r).includes("OPTIONAL"));
    writeFileSync(
      join(p, ".env"),
      "REQUIRED=secret-value\nOPTIONAL=provided\n",
    );
    r = scan(p, { checks: [rule] });
    assert.equal(r.passed, 1);
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
test("findings are prioritized by severity while preserving order within each level", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-order-"));
  try {
    const mk = (id, severity) => ({
      id,
      description: id,
      severity,
      remedy: "Review.",
      run: () => true,
    });
    const r = scan(p, {
      checks: [
        mk("R1", "recommendation"),
        mk("W1", "warning"),
        mk("E1", "error"),
        mk("W2", "warning"),
      ],
    });
    assert.deepEqual(
      r.findings.map((f) => f.id),
      ["E1", "W1", "W2", "R1"],
    );
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("TypeScript configuration accepts JSONC and BOM while rejecting invalid roots without disclosure", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-ts-"));
  try {
    const rule = checks.find((c) => c.id === "TS-002");
    assert.deepEqual(scan(p, { checks: [rule] }).skippedIds, ["TS-002"]);
    for (const text of [
      '\uFEFF{ // comment\n "compilerOptions": { "strict": true, }, }',
      "{}",
    ]) {
      writeFileSync(join(p, "tsconfig.json"), text);
      assert.equal(scan(p, { checks: [rule] }).passed, 1);
    }
    for (const text of ["[]", "null", '{"secret-value":']) {
      writeFileSync(join(p, "tsconfig.json"), text);
      const report = scan(p, { checks: [rule] });
      assert.equal(report.findings.length, 1);
      assert(!JSON.stringify(report).includes("secret-value"));
    }
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("Compose checks parse services, honor file precedence, and never leak environment contents", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-compose-"));
  try {
    const selected = checks.filter((c) =>
      ["COMPOSE-001", "DOCKER-006", "POSTGRES-001"].includes(c.id),
    );
    let r = scan(p, { checks: selected });
    assert.equal(r.skipped, 3);
    writeFileSync(
      join(p, "compose.yaml"),
      "services:\n  app:\n    image: example:1\n    environment:\n      POSTGRES_HOST_AUTH_METHOD: trust\n    privileged: false\n",
    );
    writeFileSync(
      join(p, "docker-compose.yml"),
      "services:\n  db:\n    image: postgres:16\n    environment: [POSTGRES_HOST_AUTH_METHOD=trust]\n",
    );
    r = scan(p, { checks: selected });
    assert.equal(r.findings.length, 0);
    writeFileSync(
      join(p, "compose.yaml"),
      "services:\n  db:\n    image: postgres:16\n    privileged: true\n    environment: [POSTGRES_HOST_AUTH_METHOD=trust, PASSWORD=secret-value]\n",
    );
    r = scan(p, { checks: selected });
    assert.deepEqual(
      new Set(r.findings.map((f) => f.id)),
      new Set(["DOCKER-006", "POSTGRES-001"]),
    );
    assert(!JSON.stringify(r).includes("secret-value"));
    writeFileSync(join(p, "compose.yaml"), "services: [broken");
    r = scan(p, { checks: selected });
    assert(r.findings.some((f) => f.id === "COMPOSE-001"));
    assert(r.skippedIds.includes("DOCKER-006"));
    assert(r.skippedIds.includes("POSTGRES-001"));
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
test("deployment config and public Supabase key checks avoid ambiguous or commented inputs", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-deployment-"));
  try {
    const selected = checks.filter((c) =>
      ["VERCEL-001", "CF-001", "SUPABASE-001"].includes(c.id),
    );
    writeFileSync(join(p, "vercel.json"), '\uFEFF{"version":2}');
    writeFileSync(
      join(p, "wrangler.jsonc"),
      '{ // comment\n "name":"worker", }',
    );
    writeFileSync(
      join(p, ".env.example"),
      "# NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY=secret\nSUPABASE_SERVICE_ROLE_KEY=secret\n",
    );
    let r = scan(p, { checks: selected });
    assert.equal(r.passed, 3);
    writeFileSync(join(p, "wrangler.json"), "{}");
    r = scan(p, { checks: selected });
    assert(r.skippedIds.includes("CF-001"));
    writeFileSync(
      join(p, ".env.example"),
      "VITE_SUPABASE_SERVICE_ROLE_KEY=secret-value\n",
    );
    r = scan(p, { checks: selected });
    assert(r.findings.some((f) => f.id === "SUPABASE-001"));
    assert(!JSON.stringify(r).includes("secret-value"));
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("TOML checks skip limits and ambiguous Wrangler alternatives, without leaking content", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-toml-"));
  try {
    const selected = checks.filter((c) =>
      ["PY-002", "CF-002", "SUPABASE-002"].includes(c.id),
    );
    mkdirSync(join(p, "supabase"));
    writeFileSync(
      join(p, "pyproject.toml"),
      '\uFEFF[project]\nname="example"\n',
    );
    writeFileSync(join(p, "wrangler.toml"), "name = [");
    writeFileSync(join(p, "wrangler.jsonc"), "{}");
    writeFileSync(join(p, "supabase", "config.toml"), "[api\nsecret-value");
    let r = scan(p, { checks: selected });
    assert(r.passedIds.includes("PY-002"));
    assert(r.skippedIds.includes("CF-002"));
    assert(r.findings.some((f) => f.id === "SUPABASE-002"));
    assert(!JSON.stringify(r).includes("secret-value"));
    writeFileSync(
      join(p, "pyproject.toml"),
      "x = " + "[".repeat(70) + "1" + "]".repeat(70),
    );
    writeFileSync(join(p, "supabase", "config.toml"), "#".repeat(262145));
    r = scan(p, { checks: selected });
    assert.equal(r.skipped, 3);
    assert.equal(r.findings.length, 0);
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("documentation check recognizes common README variants", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-readme-"));
  try {
    const rule = checks.find((c) => c.id === "DOC-001");
    for (const name of [
      "README",
      "readme.md",
      "README.rst",
      "README.txt",
      "README.markdown",
    ]) {
      const file = join(p, name);
      writeFileSync(file, "documentation");
      const result = scan(p, { checks: [rule] });
      assert.equal(result.passed, 1, name);
      rmSync(file);
    }
    assert.equal(scan(p, { checks: [rule] }).findings[0].id, "DOC-001");
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("TypeScript syntax errors point to their real line without showing input", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-ts-location-"));
  try {
    const rule = checks.find((c) => c.id === "TS-002");
    writeFileSync(
      join(p, "tsconfig.json"),
      '{\n  "compilerOptions": {\n    "secret-value": \n  }\n}',
    );
    const result = scan(p, { checks: [rule] });
    const finding = result.findings[0];
    assert.equal(finding.id, "TS-002");
    assert.deepEqual(finding.location, { path: "tsconfig.json", line: 4 });
    assert(!JSON.stringify(result).includes("secret-value"));
    writeFileSync(join(p, "tsconfig.json"), "// header\n\n[]");
    assert.deepEqual(scan(p, { checks: [rule] }).findings[0].location, {
      path: "tsconfig.json",
      line: 3,
    });
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
test("public Supabase key finding points to the exact declaration without its value", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-supabase-location-"));
  try {
    const rule = checks.find((c) => c.id === "SUPABASE-001");
    writeFileSync(
      join(p, ".env.example"),
      "# example\r\n\r\nVITE_SUPABASE_SERVICE_ROLE_KEY=secret-value\r\n",
    );
    const result = scan(p, { checks: [rule] });
    assert.deepEqual(result.findings[0].location, {
      path: ".env.example",
      line: 3,
    });
    assert(!JSON.stringify(result).includes("secret-value"));
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("Compose findings locate the exact YAML value without exposing service data", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-compose-location-"));
  try {
    const rules = checks.filter((c) =>
      ["COMPOSE-001", "DOCKER-006", "POSTGRES-001"].includes(c.id),
    );
    writeFileSync(
      join(p, "compose.yml"),
      "services:\n  private-service-name:\n    image: postgres:16\n    privileged: true\n    environment:\n      POSTGRES_HOST_AUTH_METHOD: trust\n      PASSWORD: secret-value\n",
    );
    let result = scan(p, { checks: rules });
    assert.deepEqual(
      result.findings.find((f) => f.id === "DOCKER-006").location,
      { path: "compose.yml", line: 4 },
    );
    assert.deepEqual(
      result.findings.find((f) => f.id === "POSTGRES-001").location,
      { path: "compose.yml", line: 6 },
    );
    assert(!JSON.stringify(result).includes("secret-value"));
    assert(!JSON.stringify(result).includes("private-service-name"));
    writeFileSync(
      join(p, "compose.yml"),
      "services:\n  db:\n    image: postgres:16\n    environment:\n      - POSTGRES_HOST_AUTH_METHOD=trust\n",
    );
    result = scan(p, { checks: rules });
    assert.deepEqual(
      result.findings.find((f) => f.id === "POSTGRES-001").location,
      { path: "compose.yml", line: 5 },
    );
    writeFileSync(join(p, "compose.yml"), "services:\n  db: [\n");
    result = scan(p, { checks: rules });
    const syntax = result.findings.find((f) => f.id === "COMPOSE-001");
    assert.equal(syntax.location.path, "compose.yml");
    assert(syntax.location.line >= 2 && syntax.location.line <= 3);
    assert.equal(result.failed.length, 0);
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("deployment JSON errors have accurate source positions without leaking data", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-deployment-location-"));
  try {
    const rules = checks.filter((c) => ["VERCEL-001", "CF-001"].includes(c.id));
    writeFileSync(join(p, "vercel.json"), '{\n "secret-value":\n }');
    writeFileSync(
      join(p, "wrangler.jsonc"),
      '{\n // comment\n "private-value":\n }',
    );
    let r = scan(p, { checks: rules });
    assert.deepEqual(r.findings.find((f) => f.id === "VERCEL-001").location, {
      path: "vercel.json",
      line: 3,
    });
    assert.deepEqual(r.findings.find((f) => f.id === "CF-001").location, {
      path: "wrangler.jsonc",
      line: 4,
    });
    assert(!JSON.stringify(r).includes("secret-value"));
    assert(!JSON.stringify(r).includes("private-value"));
    writeFileSync(join(p, "vercel.json"), "\n []");
    writeFileSync(join(p, "wrangler.jsonc"), "// header\n []");
    r = scan(p, { checks: rules });
    assert.deepEqual(r.findings.find((f) => f.id === "VERCEL-001").location, {
      path: "vercel.json",
      line: 2,
    });
    assert.deepEqual(r.findings.find((f) => f.id === "CF-001").location, {
      path: "wrangler.jsonc",
      line: 2,
    });
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("package JSON accepts a UTF-8 BOM and reports malformed input on the right line", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-package-json-"));
  try {
    const rule = checks.find((c) => c.id === "NODE-001");
    writeFileSync(join(p, "package.json"), '\uFEFF{"name":"example"}');
    assert.equal(scan(p, { checks: [rule] }).passed, 1);
    writeFileSync(join(p, "package.json"), '{\n "private-value":\n }');
    let r = scan(p, { checks: [rule] });
    assert.deepEqual(r.findings[0].location, { path: "package.json", line: 3 });
    assert(!JSON.stringify(r).includes("private-value"));
    writeFileSync(
      join(p, "package.json"),
      '{\n // invalid in package JSON\n "name": "example"\n}',
    );
    r = scan(p, { checks: [rule] });
    assert.equal(r.findings[0].id, "NODE-001");
    assert.equal(r.findings[0].location.line, 2);
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("React version check only compares simple direct dependency ranges", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-react-"));
  try {
    const check = checks.find((c) => c.id === "REACT-001");
    const run = (react, dom) => {
      writeFileSync(
        join(p, "package.json"),
        JSON.stringify({ dependencies: { react, "react-dom": dom } }, null, 2),
      );
      return scan(p, { checks: [check] });
    };
    let result = run("^18.2.0", "~19.0.0");
    assert.equal(result.findings[0].id, "REACT-001");
    assert.deepEqual(result.findings[0].location, {
      path: "package.json",
      line: 4,
    });
    assert(!JSON.stringify(result).includes("19.0.0"));
    result = run("18.2.0", "^18.3.0");
    assert.equal(result.passed, 1);
    for (const [a, b] of [
      [">=18.0.0", "^19.0.0"],
      ["workspace:*", "^19.0.0"],
      ["^0.14.0", "^19.0.0"],
      ["^18.2.0", "^19.0.0-beta.1"],
    ]) {
      result = run(a, b);
      assert.equal(result.skipped, 1);
      assert.equal(result.findings.length, 0);
    }
    writeFileSync(
      join(p, "package.json"),
      JSON.stringify({
        devDependencies: { react: "^18.0.0", "react-dom": "^19.0.0" },
      }),
    );
    assert.equal(scan(p, { checks: [check] }).skipped, 1);
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("environment template comparison points to the missing declaration without exposing names or values", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-env-location-"));
  try {
    const rule = checks.find((c) => c.id === "ENV-002");
    writeFileSync(
      join(p, ".env.example"),
      "# example\r\nexport EXISTING=placeholder\r\nMISSING_NAME=secret-value\r\n",
    );
    writeFileSync(join(p, ".env"), "EXISTING=another-secret\r\n");
    const result = scan(p, { checks: [rule] });
    assert.deepEqual(result.findings[0].location, {
      path: ".env.example",
      line: 3,
    });
    const output = JSON.stringify(result);
    for (const secret of ["MISSING_NAME", "secret-value", "another-secret"])
      assert(!output.includes(secret));
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("local environment ignore check respects negation, missing inputs and unsafe paths", (t) => {
  const p = mkdtempSync(join(tmpdir(), "doctor-env-ignore-"));
  try {
    const rule = checks.find((c) => c.id === "GIT-005");
    const run = () => scan(p, { checks: [rule] });
    assert.equal(run().skipped, 1);
    writeFileSync(join(p, ".env.production.local"), "SECRET=private-value\n");
    assert.equal(run().skipped, 1);
    writeFileSync(join(p, ".gitignore"), ".env.*.local\n");
    assert.equal(run().passed, 1);
    writeFileSync(
      join(p, ".gitignore"),
      ".env.*.local\n!.env.production.local\n",
    );
    let r = run();
    assert.equal(r.findings[0].id, "GIT-005");
    assert(!JSON.stringify(r).includes("private-value"));
    writeFileSync(join(p, ".gitignore"), ".env.*.local\n");
    try {
      symlinkSync(join(p, "missing"), join(p, ".env.test.local"));
    } catch (e) {
      if (e.code === "EPERM" || e.code === "EACCES") {
        t.skip("symlink creation not permitted");
        return;
      }
      throw e;
    }
    r = run();
    assert.equal(r.skipped, 1);
    assert.equal(r.findings.length, 0);
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("pull_request_target check requires PR head checkout followed by a run step", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-gha-pr-"));
  try {
    const dir = join(p, ".github", "workflows");
    mkdirSync(dir, { recursive: true });
    const file = join(dir, "ci.yml");
    const check = checks.find((c) => c.id === "GHA-003");
    const workflow = (trigger, ref, after) =>
      `on: ${trigger}\njobs:\n  test:\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          ref: ${ref}\n${after}`;
    const head = "${{ github.event.pull_request.head.sha }}",
      base = "${{ github.sha }}";
    const run = (text) => {
      writeFileSync(file, text);
      return scan(p, { checks: [check] });
    };
    assert.equal(
      run(workflow("pull_request_target", head, "      - run: npm test\n"))
        .findings.length,
      1,
    );
    for (const text of [
      workflow("pull_request", head, "      - run: npm test\n"),
      workflow("pull_request_target", base, "      - run: npm test\n"),
      workflow(
        "pull_request_target",
        head,
        "      - name: inspect only\n        uses: actions/upload-artifact@v4\n",
      ),
    ])
      assert.equal(run(text).findings.length, 0);
    const invalid = run("on: [broken");
    assert.equal(invalid.skipped, 1);
    assert.equal(invalid.findings.length, 0);
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("pull request workflow check recognizes event forms and ignores empty commands", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-gha-events-"));
  try {
    const dir = join(p, ".github", "workflows");
    mkdirSync(dir, { recursive: true });
    const file = join(dir, "ci.yml");
    const check = checks.find((c) => c.id === "GHA-003");
    const run = (event, command) => {
      writeFileSync(
        file,
        `${event}\njobs:\n  test:\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          ref: \${{ github.event.pull_request.head.ref }}\n      - run: ${command}\n`,
      );
      return scan(p, { checks: [check] });
    };
    assert.equal(
      run("on: [pull_request_target]", "npm test").findings.length,
      1,
    );
    assert.equal(
      run("on:\n  pull_request_target:\n    types: [opened]", "npm test")
        .findings.length,
      1,
    );
    assert.equal(run("on: pull_request_target", '""').findings.length, 0);
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
