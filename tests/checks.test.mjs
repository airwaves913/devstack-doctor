import { scanFixture as scan } from "./fixtures/project-snapshot.mjs";
import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  mkdtempSync,
  writeFileSync,
  rmSync,
  symlinkSync,
  mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { checks } from "../dist/core.js";
const cases = [
  [
    "TAILWIND-001",
    {
      "package.json": '{"devDependencies":{"tailwindcss":"^4.0.0"}}',
      "postcss.config.mjs": "export default { plugins: { tailwindcss: {} } };",
    },
  ],
  [
    "GHA-003",
    {
      ".github/workflows/test.yml":
        "on: pull_request_target\njobs:\n  test:\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          ref: ${{ github.event.pull_request.head.sha }}\n      - run: npm test\n",
    },
  ],
  [
    "GIT-005",
    {
      ".gitignore": "node_modules/\n",
      ".env.production.local": "TOKEN=example",
    },
  ],
  [
    "REACT-001",
    {
      "package.json":
        '{"dependencies":{"react":"^18.2.0","react-dom":"^19.0.0"}}',
    },
  ],
  ["PY-002", { "pyproject.toml": '[project\nname = "demo"' }],
  ["CF-002", { "wrangler.toml": "name = [" }],
  ["SUPABASE-002", { "supabase/config.toml": "[api\nport = 123" }],
  ["COMPOSE-001", { "compose.yaml": "services: [broken" }],
  [
    "POSTGRES-001",
    {
      "compose.yaml":
        "services:\n  db:\n    image: postgres:16\n    environment:\n      POSTGRES_HOST_AUTH_METHOD: trust\n",
    },
  ],
  ["VERCEL-001", { "vercel.json": "{ broken" }],
  ["CF-001", { "wrangler.jsonc": "{ broken" }],
  [
    "SUPABASE-001",
    { ".env.example": "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY=placeholder\n" },
  ],
  ["TS-002", { "tsconfig.json": "{ broken" }],
  [
    "ENV-002",
    { ".env.example": "API_URL=placeholder\n", ".env": "OTHER=placeholder\n" },
  ],
  [
    "GHA-001",
    { ".github/workflows/test.yml": "permissions: write-all\njobs: {}\n" },
  ],
  [
    "GHA-002",
    {
      ".github/workflows/test.yml":
        "jobs:\n  test:\n    steps:\n      - uses: actions/checkout@main\n",
    },
  ],
  ["DOC-001", {}],
  ["GIT-001", {}],
  ["GIT-002", { "package.json": "{}", ".gitignore": "dist/" }],
  ["GIT-003", { ".env": "x", ".gitignore": "dist/" }],
  ["NODE-001", { "package.json": "{" }],
  ["NODE-002", { "package.json": "{}" }],
  ["NODE-003", { "package.json": "{}" }],
  ["NODE-004", { "package.json": "{}" }],
  ["NODE-005", { "package.json": '{"scripts":"bad"}' }],
  ["NODE-006", { "package.json": '{"dependencies":[]}' }],
  ["NODE-007", { "package.json": '{"devDependencies":null}' }],
  ["NODE-008", { "package.json": '{"private":"yes"}' }],
  ["NODE-009", { "package.json": '{"type":"bad"}' }],
  ["NODE-010", { "package.json": '{"version":1}' }],
  ["NODE-011", { "package.json": '{"name":1}' }],
  ["DOCKER-001", { Dockerfile: "FROM node" }],
  ["DOCKER-002", { Dockerfile: "FROM node" }],
  ["DOCKER-003", { Dockerfile: "FROM node:latest" }],
  ["DOCKER-004", { Dockerfile: "FROM node:22\nUSER root" }],
  ["DOCKER-005", { Dockerfile: "COPY .env /app/" }],
  ["ENV-001", { ".env": "X=x" }],
  ["SEC-001", { ".env.example": "-----BEGIN PRIVATE KEY-----" }],
  ["SEC-002", { ".env.example": "AKIA" + "A".repeat(16) }],
  ["SEC-003", { ".env.example": "ghp_" + "a".repeat(36) }],
  ["TS-001", { "package.json": '{"devDependencies":{"typescript":"1"}}' }],
  ["PY-001", { "main.py": "pass" }],
  ["WEB-001", { "package.json": '{"devDependencies":{"vite":"1"}}' }],
  ["WEB-002", { "package.json": '{"dependencies":{"next":"1"}}' }],
  ["DOC-002", { "package.json": "{}" }],
  ["DOC-003", { "package.json": "{}" }],
  ["GIT-004", { id_rsa: "private" }],
  [
    "DOCKER-006",
    { "compose.yaml": "services:\n  app:\n    privileged: true\n" },
  ],
];
test("all registered checks have a positive fixture", () => {
  assert.equal(new Set(cases.map(([id]) => id)).size, checks.length);
  assert.equal(new Set(checks.map((c) => c.id)).size, checks.length);
  for (const [id, files] of cases) {
    const p = mkdtempSync(join(tmpdir(), "doctor-"));
    try {
      for (const [name, content] of Object.entries(files)) {
        mkdirSync(dirname(join(p, name)), { recursive: true });
        writeFileSync(join(p, name), content);
      }
      const result = scan(p);
      assert(
        result.findings.some((f) => f.id === id),
        id,
      );
      for (const content of Object.values(files))
        if (content.length > 20)
          assert(!JSON.stringify(result).includes(content), id);
    } finally {
      rmSync(p, { recursive: true, force: true });
    }
  }
});
test("safe examples do not produce targeted findings", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-"));
  try {
    writeFileSync(join(p, "Dockerfile"), "FROM node:22\nUSER node\n");
    writeFileSync(join(p, ".dockerignore"), ".env\n");
    writeFileSync(join(p, ".env.example"), "API_KEY=replace-me\n");
    const ids = scan(p).findings.map((f) => f.id);
    for (const id of [
      "DOCKER-001",
      "DOCKER-002",
      "DOCKER-003",
      "DOCKER-004",
      "DOCKER-005",
      "SEC-001",
      "SEC-002",
      "SEC-003",
    ])
      assert(!ids.includes(id), id);
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
test("oversized package is skipped instead of reported as invalid", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-"));
  try {
    writeFileSync(join(p, "package.json"), "x".repeat(1048577));
    assert(!scan(p).findings.some((f) => f.id === "NODE-001"));
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
test("symbolic link files are not read", (t) => {
  const p = mkdtempSync(join(tmpdir(), "doctor-"));
  try {
    writeFileSync(join(p, "outside"), "{");
    try {
      symlinkSync(join(p, "outside"), join(p, "package.json"));
    } catch (e) {
      if (e.code === "EPERM" || e.code === "EACCES") {
        t.skip("symlink creation not permitted");
        return;
      }
      throw e;
    }
    assert(!scan(p).findings.some((f) => f.id === "NODE-001"));
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
