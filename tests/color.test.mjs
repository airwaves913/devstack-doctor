import { test } from "node:test";
import { strict as assert } from "node:assert";
import { severityLabel, shouldColor } from "../dist/utils/color.js";
test("terminal color is accessible and respects redirection and opt-out", () => {
  assert.equal(shouldColor(true, {}), true);
  assert.equal(shouldColor(false, {}), false);
  assert.equal(shouldColor(true, { NO_COLOR: "" }), false);
  assert.equal(shouldColor(true, { CI: "true" }), false);
  assert.equal(shouldColor(true, { TERM: "dumb" }), false);
  assert.equal(severityLabel("warning", false), "WARNING");
  assert.equal(severityLabel("warning", true), "\u001b[33mWARNING\u001b[0m");
  assert.match(severityLabel("error", true), /ERROR/);
  assert.match(severityLabel("recommendation", true), /RECOMMENDATION/);
});
