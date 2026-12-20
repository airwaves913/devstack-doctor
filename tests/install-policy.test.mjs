import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

test(
  "project npm policy blocks dependency lifecycle scripts during installation",
  { timeout: 60000 },
  (t) => {
    const npm = process.env.npm_execpath;
    if (!npm) {
      t.skip("npm execution path unavailable");
      return;
    }
    const root = mkdtempSync(join(tmpdir(), "doctor-install-policy-"));
    const marker = join(root, "lifecycle-ran");
    const env = { ...process.env, DOCTOR_TEST_MARKER: marker };
    delete env.npm_config_ignore_scripts;
    delete env.NPM_CONFIG_IGNORE_SCRIPTS;
    const run = (...args) =>
      spawnSync(
        process.execPath,
        [
          npm,
          ...args,
          "--offline",
          "--no-audit",
          "--no-fund",
          "--cache",
          join(root, "cache"),
        ],
        { cwd: root, encoding: "utf8", env },
      );
    try {
      mkdirSync(join(root, "dependency"));
      writeFileSync(
        join(root, "dependency", "package.json"),
        JSON.stringify({
          name: "fixture-dependency",
          version: "1.0.0",
          scripts: {
            install:
              "node -e \"require('node:fs').writeFileSync(process.env.DOCTOR_TEST_MARKER,'ran')\"",
          },
        }),
      );
      writeFileSync(
        join(root, "package.json"),
        JSON.stringify({
          name: "fixture-consumer",
          version: "1.0.0",
          private: true,
          dependencies: { "fixture-dependency": "file:./dependency" },
        }),
      );
      copyFileSync(resolve(".npmrc"), join(root, ".npmrc"));
      const lock = run("install", "--package-lock-only", "--ignore-scripts");
      assert.equal(lock.status, 0, lock.stderr);
      const allowed = run("ci", "--ignore-scripts=false");
      assert.equal(allowed.status, 0, allowed.stderr);
      assert.equal(
        existsSync(marker),
        true,
        "control confirms the synthetic install script would run",
      );
      rmSync(marker);
      const blocked = run("ci");
      assert.equal(blocked.status, 0, blocked.stderr);
      assert.equal(
        existsSync(marker),
        false,
        "project policy must block the install script",
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
