import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

test(
  "packed package installs offline and exposes CLI and typed API",
  { timeout: 30000 },
  (t) => {
    const npm = process.env.npm_execpath;
    if (!npm) {
      t.skip("npm execution path unavailable");
      return;
    }
    const temp = mkdtempSync(join(tmpdir(), "doctor-pack-"));
    const npmRun = (cwd, ...args) =>
      spawnSync(process.execPath, [npm, ...args], { cwd, encoding: "utf8" });
    try {
      const pack = npmRun(
        resolve("."),
        "pack",
        "--json",
        "--pack-destination",
        temp,
        "--ignore-scripts",
      );
      assert.equal(pack.status, 0, pack.stderr);
      const tar = join(temp, JSON.parse(pack.stdout)[0].filename);
      writeFileSync(
        join(temp, "package.json"),
        '{"name":"doctor-fixture","version":"1.0.0","private":true}',
      );
      const install = npmRun(
        temp,
        "install",
        "--offline",
        "--cache",
        join(temp, "empty-cache"),
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        tar,
      );
      assert.equal(install.status, 0, install.stderr);
      const packageRoot = join(temp, "node_modules", "devstack-doctor");
      assert(existsSync(join(packageRoot, "dist", "core.d.ts")));
      const cli = spawnSync(
        process.execPath,
        [join(packageRoot, "dist", "cli.js"), "--version"],
        { cwd: temp, encoding: "utf8" },
      );
      assert.equal(cli.status, 0);
      assert.match(cli.stdout, /0\.1\.0/);
      const api = spawnSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          "import {scan} from 'devstack-doctor/core'; if(typeof scan !== 'function') process.exit(1)",
        ],
        { cwd: temp, encoding: "utf8" },
      );
      assert.equal(api.status, 0, api.stderr);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  },
);
