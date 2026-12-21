import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

test("scanning a named pipe does not block or treat it as a regular file", (t) => {
  if (process.platform === "win32") {
    t.skip("POSIX named pipes are unavailable");
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), "doctor-fifo-"));
  try {
    const fifo = join(dir, ".env.example"),
      made = spawnSync("mkfifo", [fifo], { encoding: "utf8" });
    if (made.error?.code === "ENOENT") {
      t.skip("mkfifo unavailable");
      return;
    }
    assert.equal(made.status, 0, made.stderr);
    const cli = resolve("dist/cli.js");
    const result = spawnSync(
      process.execPath,
      [cli, "scan", "--snapshot", "--json"],
      {
        cwd: dir,
        input: "{}",
        encoding: "utf8",
        timeout: 3000,
      },
    );
    assert.notEqual(
      result.error?.code,
      "ETIMEDOUT",
      "scanner blocked on a named pipe",
    );
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(result.stdout);
    assert(report.skippedIds.includes("SEC-001"));
    assert(report.skippedIds.includes("SEC-002"));
    assert(report.skippedIds.includes("SEC-003"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
