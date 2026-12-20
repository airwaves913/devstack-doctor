import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { parseDocument } from "yaml";

test("release workflow separates artifact preparation from the approval-gated publisher", () => {
  const doc = parseDocument(
    readFileSync(".github/workflows/publish.yml", "utf8"),
  );
  assert.deepEqual(doc.errors, []);
  const workflow = doc.toJS();
  const prepare = workflow.jobs.prepare,
    publish = workflow.jobs.publish;
  assert.match(prepare.if, /REHEARSE/);
  assert.match(prepare.if, /PUBLISH/);
  assert.match(publish.if, /PUBLISH/);
  assert.doesNotMatch(publish.if, /REHEARSE/);
  assert.equal(publish.needs, "prepare");
  assert.equal(publish.environment, "npm-release");
  assert.equal(prepare.permissions?.["id-token"], undefined);
  assert.equal(publish.permissions["id-token"], "write");
  const prepCommands = prepare.steps.map((step) => step.run ?? "").join("\n");
  assert.doesNotMatch(prepCommands, /npm\s+publish/);
  assert.match(prepCommands, /npm run test:package/);
  assert(
    prepare.steps.some((step) =>
      step.uses?.startsWith("actions/upload-artifact@"),
    ),
  );
  assert(
    publish.steps.some((step) =>
      step.uses?.startsWith("actions/download-artifact@"),
    ),
  );
  const command = publish.steps.find(
    (step) => step.name === "Publish explicitly authorized initial release",
  ).run;
  assert(command.indexOf("sha256sum") < command.indexOf("npm publish"));
  assert.match(command, /npm publish "\$tarball" --ignore-scripts/);
});

test("release verification fails closed if the specified tarball is missing", () => {
  const absent = join(
    tmpdir(),
    `doctor-no-release-${process.pid}-${Date.now()}.tgz`,
  );
  const env = {
    ...process.env,
    npm_execpath: process.env.npm_execpath ?? process.execPath,
    DEVSTACK_DOCTOR_TARBALL: absent,
  };
  delete env.NODE_TEST_CONTEXT;
  const child = spawnSync(
    process.execPath,
    ["--test", resolve("tests/package.test.mjs")],
    {
      cwd: resolve("."),
      encoding: "utf8",
      timeout: 15000,
      env,
    },
  );
  assert.equal(child.status, 1, child.stderr);
  assert.match(
    child.stdout + child.stderr,
    /release tarball must be an existing absolute path/,
  );
});
