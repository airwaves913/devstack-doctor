import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import {
  createExclusive,
  linkPreparedFile,
} from "../dist/utils/create-exclusive.js";

test("prepared file publication never replaces a file or follows a target symlink", (t) => {
  const p = mkdtempSync(join(tmpdir(), "doctor-link-test-"));
  try {
    const source = join(p, "source"),
      target = join(p, "target"),
      outside = join(p, "outside");
    writeFileSync(source, "new contents");
    writeFileSync(target, "existing contents");
    assert.equal(linkPreparedFile(source, target), "exists");
    assert.equal(readFileSync(target, "utf8"), "existing contents");
    rmSync(target);
    try {
      symlinkSync(outside, target);
    } catch (e) {
      if (e.code === "EPERM" || e.code === "EACCES") {
        t.skip("symlink creation not permitted");
        return;
      }
      throw e;
    }
    assert.equal(linkPreparedFile(source, target), "exists");
    assert(lstatSync(target).isSymbolicLink());
    assert.equal(existsSync(outside), false);
    writeFileSync(outside, "outside contents");
    assert.equal(linkPreparedFile(source, target), "exists");
    assert.equal(readFileSync(outside, "utf8"), "outside contents");
  } finally {
    rmSync(p, { recursive: true, force: true });
  }
});

test("safe creation is exclusive and removes its temporary files", () => {
  const p = mkdtempSync(join(tmpdir(), "doctor-create-test-"));
  const temp = join(p, "temp"),
    project = join(p, "project");
  mkdirSync(temp);
  mkdirSync(project);
  const key = process.platform === "win32" ? "TEMP" : "TMPDIR",
    old = process.env[key];
  process.env[key] = temp;
  try {
    assert.equal(
      createExclusive(project, ".gitignore", "safe\n", true).status,
      "planned",
    );
    assert.deepEqual(readdirSync(temp), []);
    assert.equal(existsSync(join(project, ".gitignore")), false);
    assert.equal(
      createExclusive(project, ".gitignore", "safe\n").status,
      "created",
    );
    assert.equal(readFileSync(join(project, ".gitignore"), "utf8"), "safe\n");
    assert.deepEqual(readdirSync(temp), []);
    assert.equal(
      createExclusive(project, ".gitignore", "overwrite").status,
      "exists",
    );
    assert.equal(readFileSync(join(project, ".gitignore"), "utf8"), "safe\n");
    assert.deepEqual(readdirSync(temp), []);
    assert.equal(createExclusive(project, "../outside", "x").status, "error");
    assert.equal(existsSync(join(p, "outside")), false);
  } finally {
    if (old === undefined) delete process.env[key];
    else process.env[key] = old;
    rmSync(p, { recursive: true, force: true });
  }
});

test("cross-device creation fails without creating a partial target", (t) => {
  if (process.platform !== "linux" || !existsSync("/dev/shm")) {
    t.skip("separate temporary filesystem unavailable");
    return;
  }
  const project = mkdtempSync(join(tmpdir(), "doctor-project-"));
  let other;
  try {
    try {
      other = mkdtempSync("/dev/shm/doctor-temp-");
    } catch (e) {
      if (e.code === "EACCES" || e.code === "EROFS") {
        t.skip("temporary filesystem unavailable");
        return;
      }
      throw e;
    }
    if (statSync(project).dev === statSync(other).dev) {
      t.skip("temporary filesystems are on the same device");
      return;
    }
    const old = process.env.TMPDIR;
    process.env.TMPDIR = other;
    try {
      const result = createExclusive(project, ".gitignore", "safe\n");
      assert.equal(result.status, "unsupported");
      assert.equal(existsSync(join(project, ".gitignore")), false);
      assert.deepEqual(readdirSync(other), []);
      const cli = resolve("dist/cli.js");
      for (const command of ["fix", "init"]) {
        const processResult = spawnSync(process.execPath, [cli, command], {
          cwd: project,
          encoding: "utf8",
        });
        assert.equal(processResult.status, 2);
        assert.match(processResult.stdout, /same filesystem/);
      }
      assert.equal(existsSync(join(project, ".gitignore")), false);
      assert.equal(existsSync(join(project, ".devstack-doctor.json")), false);
      assert.deepEqual(readdirSync(other), []);
    } finally {
      if (old === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = old;
    }
  } finally {
    if (other) rmSync(other, { recursive: true, force: true });
    rmSync(project, { recursive: true, force: true });
  }
});
