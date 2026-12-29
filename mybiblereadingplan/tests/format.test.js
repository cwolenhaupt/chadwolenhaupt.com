import test from "node:test";
import assert from "node:assert/strict";

import { formatPercent } from "../src/progress.js";

test("formatPercent keeps one decimal when needed and drops trailing zero", () => {
  assert.equal(formatPercent(0), "0%");
  assert.equal(formatPercent(0.3), "0.3%");
  assert.equal(formatPercent(33.3), "33.3%");
  assert.equal(formatPercent(100), "100%");
});
