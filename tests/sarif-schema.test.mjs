import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import Ajv from "ajv";
import { scan } from "../dist/core.js";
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
    const invalid = structuredClone(populated);
    invalid.runs[0].results[0].level = "not-a-sarif-level";
    assert.equal(validate(invalid), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
