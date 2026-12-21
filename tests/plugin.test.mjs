import { scan as scanSnapshot } from "../dist/core.js";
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
import { checks } from "../dist/core.js";
import { sarif } from "../dist/reporters.js";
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
test("duplicate check IDs and live project paths are rejected", () => {
  const c = { ...base, run: () => false };
  assert.throws(() => scanSnapshot({}, { checks: [c, c] }), /unique/);
  assert.throws(
    () => scanSnapshot(join(tmpdir(), "missing-doctor-root-1234")),
    /Invalid project snapshot/,
  );
});

test("path status distinguishes missing, wrong type, traversal and symlinks", (t) => {
  const root = mkdtempSync(join(tmpdir(), "doctor-status-"));
  try {
    mkdirSync(join(root, "README.md"));
    writeFileSync(join(root, "plain"), "content");
    const rule = {
      ...base,
      run: (c) => {
        assert.equal(c.status("plain", "file"), "present");
        assert.equal(c.status("missing", "file"), "missing");
        assert.equal(c.status("README.md", "file"), "unavailable");
        assert.equal(c.status("plain/child", "file"), "unavailable");
        assert.equal(c.status("../secret", "file"), "unavailable");
        return false;
      },
    };
    assert.equal(scan(root, { checks: [rule] }).passed, 1);
    const readme = scan(root, {
      checks: checks.filter((c) => c.id === "DOC-001"),
    });
    assert.deepEqual(readme.skippedIds, ["DOC-001"]);
    assert.equal(readme.findings.length, 0);
    try {
      symlinkSync(join(root, "missing"), join(root, ".gitignore"));
    } catch (e) {
      if (e.code === "EPERM" || e.code === "EACCES") {
        t.skip("symlink creation not permitted");
        return;
      }
      throw e;
    }
    const ignore = scan(root, {
      checks: checks.filter((c) => c.id === "GIT-001"),
    });
    assert.deepEqual(ignore.skippedIds, ["GIT-001"]);
    assert.equal(ignore.findings.length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("missing-file rules skip inaccessible or symbolic-link targets", (t) => {
  const root = mkdtempSync(join(tmpdir(), "doctor-unknown-"));
  try {
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ devDependencies: { typescript: "1" } }),
    );
    writeFileSync(join(root, "Dockerfile"), "FROM node:22");
    writeFileSync(join(root, ".env"), "X=placeholder");
    mkdirSync(join(root, "tsconfig.json"));
    for (const name of [
      "package-lock.json",
      ".dockerignore",
      ".env.example",
      "id_rsa",
    ]) {
      try {
        symlinkSync(join(root, "absent"), join(root, name));
      } catch (e) {
        if (e.code === "EPERM" || e.code === "EACCES") {
          t.skip("symlink creation not permitted");
          return;
        }
        throw e;
      }
    }
    const ids = ["NODE-004", "DOCKER-001", "ENV-001", "GIT-004", "TS-001"];
    const result = scan(root, {
      checks: checks.filter((c) => ids.includes(c.id)),
    });
    assert.deepEqual(new Set(result.skippedIds), new Set(ids));
    assert.equal(result.findings.length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("custom locations must name a readable in-project line and never expose invalid paths", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-location-"));
  try {
    mkdirSync(join(p, "folder with space"));
    writeFileSync(
      join(p, "folder with space", "config.txt"),
      "first\nsecond\n",
    );
    const rule = {
      ...base,
      run: () => ({ path: "folder with space/config.txt", line: 2 }),
    };
    let r = scan(p, { checks: [rule] });
    assert.deepEqual(r.findings[0].location, {
      path: "folder with space/config.txt",
      line: 2,
    });
    const artifact = sarif(r, p).runs[0].results[0].locations[0]
      .physicalLocation.artifactLocation;
    assert.equal(artifact.uri, "folder%20with%20space/config.txt");
    for (const location of [
      { path: "../private", line: 1 },
      { path: "folder with space/config.txt", line: 99 },
      { path: "/private", line: 1 },
      { path: "", line: 1 },
      { path: "folder with space/config.txt", line: 1.5 },
      { path: "\uD800", line: 1 },
      { path: "folder with space\\config.txt", line: 1 },
    ]) {
      r = scan(p, { checks: [{ ...rule, run: () => location }] });
      assert.deepEqual(r.failed, ["CUSTOM-001"]);
      assert.equal(r.findings.length, 0);
      assert(!JSON.stringify(r).includes("private"));
    }
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});
