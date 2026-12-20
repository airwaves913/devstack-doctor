import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { parseDocument } from "yaml";

test("release workflow separates rehearsal from approval-gated staging", () => {
  const doc = parseDocument(
    readFileSync(".github/workflows/publish.yml", "utf8"),
  );
  assert.deepEqual(doc.errors, []);
  const workflow = doc.toJS();
  const prepare = workflow.jobs.prepare,
    stage = workflow.jobs.stage;
  assert.match(prepare.if, /REHEARSE/);
  assert.match(prepare.if, /STAGE/);
  assert.match(stage.if, /STAGE/);
  assert.doesNotMatch(stage.if, /REHEARSE/);
  assert.equal(stage.needs, "prepare");
  assert.equal(stage.environment, "npm-release");
  assert.equal(prepare.permissions?.["id-token"], undefined);
  assert.equal(stage.permissions["id-token"], undefined);
  const prepCommands = prepare.steps.map((step) => step.run ?? "").join("\n");
  assert.doesNotMatch(prepCommands, /npm\s+(?:stage\s+)?publish/);
  assert.match(prepCommands, /npm run test:package/);
  assert(
    prepare.steps.some((step) =>
      step.uses?.startsWith("actions/upload-artifact@"),
    ),
  );
  assert(
    stage.steps.some((step) =>
      step.uses?.startsWith("actions/download-artifact@"),
    ),
  );
  const step = stage.steps.find(
    (item) => item.name === "Stage explicitly authorized initial release",
  );
  assert.equal(step.env.NODE_AUTH_TOKEN, "${{ secrets.NPM_STAGING_TOKEN }}");
  const command = step.run;
  assert(command.indexOf("sha256sum") < command.indexOf("npm stage publish"));
  assert.match(command, /npm stage publish "\$tarball" --ignore-scripts/);
  assert.doesNotMatch(command, /npm stage approve/);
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
