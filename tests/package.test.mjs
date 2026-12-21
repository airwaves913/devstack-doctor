import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  mkdtempSync,
  writeFileSync,
  rmSync,
  existsSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, isAbsolute } from "node:path";
import { spawnSync } from "node:child_process";

test(
  "packed package installs offline and exposes CLI and typed API",
  { timeout: 60000 },
  (t) => {
    const npm = process.env.npm_execpath;
    if (!npm) {
      assert.equal(
        process.env.DEVSTACK_DOCTOR_TARBALL,
        undefined,
        "npm execution path is required for release verification",
      );
      t.skip("npm execution path unavailable");
      return;
    }
    const temp = mkdtempSync(join(tmpdir(), "doctor-pack-"));
    const npmRun = (cwd, ...args) =>
      spawnSync(process.execPath, [npm, ...args], { cwd, encoding: "utf8" });
    try {
      let tar = process.env.DEVSTACK_DOCTOR_TARBALL;
      if (tar !== undefined) {
        assert(
          isAbsolute(tar) && existsSync(tar),
          "release tarball must be an existing absolute path",
        );
      } else {
        const pack = npmRun(
          resolve("."),
          "pack",
          "--json",
          "--pack-destination",
          temp,
          "--ignore-scripts",
        );
        assert.equal(pack.status, 0, pack.stderr);
        tar = join(temp, JSON.parse(pack.stdout)[0].filename);
      }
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
      const expected = JSON.parse(
        readFileSync(resolve("package.json"), "utf8"),
      );
      const installed = JSON.parse(
        readFileSync(join(packageRoot, "package.json"), "utf8"),
      );
      assert.equal(installed.name, expected.name);
      assert.equal(installed.version, expected.version);
      assert(existsSync(join(packageRoot, "dist", "core.d.ts")));
      const cli = spawnSync(
        process.execPath,
        [join(packageRoot, "dist", "cli.js"), "--version"],
        { cwd: temp, encoding: "utf8" },
      );
      assert.equal(cli.status, 0);
      assert.match(cli.stdout, /0\.1\.0/);
      const scanned = spawnSync(
        process.execPath,
        [join(packageRoot, "dist", "cli.js"), "scan", "--snapshot", "--json"],
        { cwd: temp, encoding: "utf8", input: "{}" },
      );
      assert.equal(scanned.status, 0, scanned.stderr);
      const report = JSON.parse(scanned.stdout);
      assert(report.findings.some((finding) => finding.id === "GIT-001"));
      assert.equal(report.failed.length, 0);
      assert(
        !existsSync(join(packageRoot, "dist", "utils", "create-exclusive.js")),
      );
      for (const command of ["scan", "fix", "init"]) {
        const refused = spawnSync(
          process.execPath,
          [join(packageRoot, "dist", "cli.js"), command],
          {
            cwd: temp,
            encoding: "utf8",
          },
        );
        assert.equal(refused.status, 2);
        assert.match(refused.stdout + refused.stderr, /Live project/);
      }
      assert(!existsSync(join(temp, ".gitignore")));
      assert(!existsSync(join(temp, ".devstack-doctor.json")));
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
      const source = `import { scan, type Check } from "devstack-doctor/core";
const check: Check = { id: "CUSTOM-001", description: "Custom", severity: "warning", remedy: "Review", run: () => false };
const findings: string[] = scan({}, { checks: [check] }).findings.map(f => f.id);
console.log(findings);\n`;
      writeFileSync(join(temp, "consumer.mts"), source);
      const compile = () =>
        spawnSync(
          process.execPath,
          [
            resolve("node_modules/typescript/bin/tsc"),
            "--strict",
            "--noEmit",
            "--module",
            "NodeNext",
            "--moduleResolution",
            "NodeNext",
            "--target",
            "ES2022",
            "consumer.mts",
          ],
          { cwd: temp, encoding: "utf8" },
        );
      const types = compile();
      assert.equal(types.status, 0, types.stdout + types.stderr);
      writeFileSync(
        join(temp, "consumer.mts"),
        source.replace('severity: "warning"', 'severity: "critical"'),
      );
      const invalidTypes = compile();
      assert.equal(invalidTypes.status, 2);
      assert.match(invalidTypes.stdout, /critical/);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  },
);
