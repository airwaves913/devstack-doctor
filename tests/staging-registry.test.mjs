import { test } from "node:test";
import { strict as assert } from "node:assert";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn, spawnSync } from "node:child_process";

test(
  "npm stages the exact tarball against an isolated local registry",
  { timeout: 60000 },
  async (t) => {
    const npm = process.env.npm_execpath;
    if (!npm) {
      t.skip("npm execution path unavailable");
      return;
    }
    const versionResult = spawnSync(process.execPath, [npm, "--version"], {
      encoding: "utf8",
    });
    const version = /^(\d+)\.(\d+)\.(\d+)/.exec(versionResult.stdout);
    if (
      !version ||
      +version[1] < 11 ||
      (+version[1] === 11 && +version[2] < 15)
    ) {
      t.skip("npm 11.15 or newer required for staging");
      return;
    }
    const root = mkdtempSync(join(tmpdir(), "doctor-local-registry-"));
    const expectedManifest = JSON.parse(
      readFileSync(resolve("package.json"), "utf8"),
    );
    assert.equal(expectedManifest.publishConfig?.registry, undefined);
    const pack = spawnSync(
      process.execPath,
      [npm, "pack", "--ignore-scripts", "--pack-destination", root, "--json"],
      { cwd: resolve("."), encoding: "utf8" },
    );
    assert.equal(pack.status, 0, pack.stderr);
    const filename = JSON.parse(pack.stdout)[0].filename;
    const tarball = join(root, filename);
    const expectedBytes = readFileSync(tarball);
    let received,
      requests = [];
    const server = createServer((req, res) => {
      requests.push({
        method: req.method,
        path: req.url,
        auth: req.headers.authorization,
      });
      if (req.method === "GET") {
        res.writeHead(404, { "content-type": "application/json" });
        res.end('{"error":"not_found"}');
        return;
      }
      if (
        req.method !== "POST" ||
        req.url !== "/-/stage/package/devstack-doctor"
      ) {
        res.writeHead(404);
        res.end();
        return;
      }
      const chunks = [];
      req.on("data", (part) => chunks.push(part));
      req.on("end", () => {
        received = Buffer.concat(chunks).toString("utf8");
        res.writeHead(201, { "content-type": "application/json" });
        res.end(
          JSON.stringify({ stageId: "11111111-1111-4111-8111-111111111111" }),
        );
      });
    });
    try {
      await new Promise((ok, fail) => {
        server.once("error", fail);
        server.listen(0, "127.0.0.1", ok);
      });
      const port = server.address().port;
      const registry = `http://127.0.0.1:${port}/`;
      writeFileSync(
        join(root, ".npmrc"),
        `registry=${registry}\n//127.0.0.1:${port}/:_authToken=synthetic-local-token\nignore-scripts=true\n`,
      );
      const env = { ...process.env };
      for (const key of [
        "NODE_AUTH_TOKEN",
        "NPM_TOKEN",
        "GITHUB_TOKEN",
        "GH_TOKEN",
        "GITHUB_ACTIONS",
        "ACTIONS_ID_TOKEN_REQUEST_URL",
        "ACTIONS_ID_TOKEN_REQUEST_TOKEN",
        "npm_config_registry",
        "NPM_CONFIG_REGISTRY",
        "npm_config_userconfig",
        "NPM_CONFIG_USERCONFIG",
        "npm_config_globalconfig",
        "NPM_CONFIG_GLOBALCONFIG",
        "HTTP_PROXY",
        "HTTPS_PROXY",
        "ALL_PROXY",
        "http_proxy",
        "https_proxy",
        "all_proxy",
        "npm_config_proxy",
        "npm_config_https_proxy",
      ])
        delete env[key];
      env.npm_config_update_notifier = "false";
      env.npm_config_audit = "false";
      env.npm_config_userconfig = join(root, "user.npmrc");
      env.npm_config_globalconfig = join(root, "global.npmrc");
      const child = spawn(
        process.execPath,
        [
          npm,
          "stage",
          "publish",
          tarball,
          "--registry",
          registry,
          "--ignore-scripts",
          "--access",
          "public",
          "--fetch-retries=0",
          "--cache",
          join(root, "cache"),
        ],
        {
          cwd: root,
          env,
          stdio: ["ignore", "pipe", "pipe"],
          signal: AbortSignal.timeout(30000),
        },
      );
      let output = "";
      child.stdout.on("data", (chunk) => {
        output += chunk;
      });
      child.stderr.on("data", (chunk) => {
        output += chunk;
      });
      const result = await new Promise((ok, fail) => {
        child.once("error", fail);
        child.once("close", (code, signal) => ok({ code, signal }));
      });
      assert.deepEqual(
        result,
        { code: 0, signal: null },
        output.replaceAll("synthetic-local-token", "[redacted]"),
      );
      const posted = requests.filter((request) => request.method === "POST");
      assert.equal(posted.length, 1);
      assert.equal(posted[0].path, "/-/stage/package/devstack-doctor");
      assert.equal(posted[0].auth, "Bearer synthetic-local-token");
      const payload = JSON.parse(received);
      assert.equal(payload.name, expectedManifest.name);
      assert(
        Buffer.from(payload._attachments[filename].data, "base64").equals(
          expectedBytes,
        ),
      );
    } finally {
      await new Promise((ok) => server.close(ok));
      rmSync(root, { recursive: true, force: true });
    }
  },
);
