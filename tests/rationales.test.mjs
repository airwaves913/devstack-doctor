import { test } from "node:test";
import { strict as assert } from "node:assert";
import { checks } from "../dist/core.js";
import { rationales } from "../dist/checks/rationales.js";
test("every built-in check has a unique, substantive rationale and remedy", () => {
  assert.equal(Object.keys(rationales).length, checks.length);
  for (const c of checks) {
    assert.equal(typeof c.rationale, "string", c.id);
    assert(c.rationale.length > 35, c.id);
    assert(c.remedy.length > 10, c.id);
    assert.equal(rationales[c.id], c.rationale, c.id);
  }
});
