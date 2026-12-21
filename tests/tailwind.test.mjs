import { scanFixture as scan } from "./fixtures/project-snapshot.mjs";
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checks } from "../dist/core.js";

const check = checks.find((item) => item.id === "TAILWIND-001");
function fixture(files, version = "^4.0.0") {
  const dir = mkdtempSync(join(tmpdir(), "doctor-tailwind-"));
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ devDependencies: { tailwindcss: version } }),
  );
  for (const [name, content] of Object.entries(files))
    writeFileSync(join(dir, name), content);
  return {
    dir,
    report: scan(dir, { checks: [check] }),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}
function verify(files, expected, version) {
  const f = fixture(files, version);
  try {
    assert.equal(f.report.findings.length, expected === "finding" ? 1 : 0);
    assert.equal(f.report.skipped, expected === "skipped" ? 1 : 0);
    return f.report;
  } finally {
    f.cleanup();
  }
}

test("Tailwind migration checks supported static configurations and reports source lines", () => {
  for (const [name, text] of [
    [
      "postcss.config.mjs",
      "export default {\n plugins: {\n  tailwindcss: {},\n },\n};",
    ],
    [
      "postcss.config.cjs",
      "module.exports = {\n plugins: {\n  tailwindcss: null,\n },\n};",
    ],
    [".postcssrc.json", '{\n "plugins": {\n  "tailwindcss": {}\n }\n}'],
  ]) {
    const report = verify({ [name]: text }, "finding");
    assert.deepEqual(report.findings[0].location, { path: name, line: 3 });
  }
  verify(
    {
      "postcss.config.js": "module.exports = {plugins: {tailwindcss: false}};",
    },
    "pass",
  );
  verify({ ".postcssrc.json": '{"plugins":{"tailwindcss":false}}' }, "pass");
  verify(
    {
      "postcss.config.js":
        'module.exports = {plugins: {"@tailwindcss/postcss": {}}};',
    },
    "pass",
  );
  verify(
    { "postcss.config.js": "module.exports = {plugins: {tailwindcss: {}}};" },
    "skipped",
    "^3.4.0",
  );
  verify(
    { "postcss.config.js": "module.exports = {plugins: {tailwindcss: {}}};" },
    "skipped",
    ">=4",
  );
});

test("Tailwind migration check skips ambiguous and invalid configurations", () => {
  for (const text of [
    "export default {plugins: {...other, tailwindcss: {}}}",
    "export default {plugins: {tailwindcss: {}, tailwindcss: false}}",
    "export default {plugins: {tailwindcss: getPlugin()}}",
    "export default makeConfig()",
    "export default {plugins: [",
    "export default {plugins: {tailwindcss: {}}};\n" + " ".repeat(132000),
  ])
    verify({ "postcss.config.mjs": text }, "skipped");
  verify(
    { ".postcssrc.json": '{"plugins":{"tailwindcss":{},"tailwindcss":false}}' },
    "skipped",
  );
  verify(
    { ".postcssrc.json": '{"plugins":{},"plugins":{"tailwindcss":{}}}' },
    "skipped",
  );
  verify(
    {
      "postcss.config.js": "module.exports = {};",
      "postcss.config.mjs": "export default {};",
    },
    "skipped",
  );
});

test("Tailwind config is never executed or echoed", () => {
  const sentinel = join(
    tmpdir(),
    `doctor-tailwind-sentinel-${process.pid}-${Date.now()}`,
  );
  const text = `require("node:fs").writeFileSync(${JSON.stringify(sentinel)}, "secret-value");\nmodule.exports = {plugins: {tailwindcss: {}}};`;
  const report = verify({ "postcss.config.cjs": text }, "skipped");
  assert.equal(existsSync(sentinel), false);
  assert.equal(JSON.stringify(report).includes("secret-value"), false);
});
