import { scanFixture as scan } from "./fixtures/project-snapshot.mjs";
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import Ajv from "ajv";
import { sarif } from "../dist/reporters.js";

const require = createRequire(import.meta.url);
const draft4 = require("ajv/lib/refs/json-schema-draft-04.json");
const schema = JSON.parse(
  readFileSync(
    new URL("./fixtures/sarif/sarif-schema-2.1.0.json", import.meta.url),
    "utf8",
  ),
);
const ajv = new Ajv({ schemaId: "id", meta: false, allErrors: true });
ajv.addMetaSchema(draft4);
const validate = ajv.compile(schema);

test("SARIF reports conform to the pinned OASIS 2.1.0 schema offline", () => {
  const dir = mkdtempSync(join(tmpdir(), "doctor-sarif-schema-"));
  try {
    const empty = sarif(scan(dir, { checks: [] }), dir);
    assert.equal(validate(empty), true, JSON.stringify(validate.errors));
    writeFileSync(join(dir, "package.json"), "{\n invalid");
    const populated = sarif(scan(dir), dir);
    assert(populated.runs[0].results.some((result) => result.locations));
    assert(populated.runs[0].results.some((result) => !result.locations));
    assert.equal(validate(populated), true, JSON.stringify(validate.errors));
    for (const id of ["CUSTOM-001", "GIT-001"]) {
      const rule = {
        id,
        description: "Custom description",
        rationale: "Custom rationale",
        remedy: "Custom remedy",
        severity: "recommendation",
        run: () => true,
      };
      const custom = sarif(scan(dir, { checks: [rule] }), dir);
      const declared = custom.runs[0].tool.driver.rules.filter(
        (item) => item.id === id,
      );
      assert.equal(declared.length, 1);
      assert.equal(declared[0].shortDescription.text, rule.description);
      assert.equal(declared[0].fullDescription.text, rule.rationale);
      assert.equal(declared[0].help.text, rule.remedy);
      assert.equal(declared[0].defaultConfiguration.level, "note");
      assert.equal(custom.runs[0].results[0].ruleId, id);
      assert.equal(validate(custom), true, JSON.stringify(validate.errors));
    }
    const invalid = structuredClone(populated);
    invalid.runs[0].results[0].level = "not-a-sarif-level";
    assert.equal(validate(invalid), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
