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
import { scan, checks } from "../dist/core.js";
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
test("duplicate check IDs and invalid project roots are rejected", () => {
  const c = { ...base, run: () => false };
  assert.throws(() => scan(".", { checks: [c, c] }), /unique/);
  assert.throws(
    () => scan(join(tmpdir(), "missing-doctor-root-1234")),
    /unavailable/,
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
