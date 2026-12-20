import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

test("build cleanup removes stale output without following a dist symlink", (t) => {
  const root = mkdtempSync(join(tmpdir(), "doctor-build-clean-"));
  try {
    const scripts = join(root, "scripts"),
      dist = join(root, "dist"),
      outside = join(root, "outside");
    mkdirSync(scripts);
    mkdirSync(dist);
    mkdirSync(outside);
    copyFileSync(
      resolve("scripts/clean-build.mjs"),
      join(scripts, "clean-build.mjs"),
    );
    writeFileSync(join(dist, "stale.js"), "stale");
    writeFileSync(join(outside, "keep.txt"), "keep");
    const run = () =>
      spawnSync(process.execPath, [join(scripts, "clean-build.mjs")], {
        cwd: outside,
        encoding: "utf8",
      });
    const first = run();
    assert.equal(first.status, 0, first.stderr);
    assert.equal(existsSync(dist), false);
    assert.equal(existsSync(join(outside, "keep.txt")), true);
    try {
      symlinkSync(
        outside,
        dist,
        process.platform === "win32" ? "junction" : "dir",
      );
    } catch (error) {
      if (error.code === "EPERM" || error.code === "EACCES") {
        t.diagnostic("symlink creation unavailable");
        return;
      }
      throw error;
    }
    const second = run();
    assert.equal(second.status, 0, second.stderr);
    assert.equal(existsSync(dist), false);
    assert.equal(existsSync(join(outside, "keep.txt")), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
