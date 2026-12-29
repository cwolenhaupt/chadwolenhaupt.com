import test from "node:test";
import assert from "node:assert/strict";

import { mergeCompletedDates, normalizeEmail } from "../src/cloud.js";

test("mergeCompletedDates unions local and remote without duplicates", () => {
  const merged = mergeCompletedDates(
    ["2027-01-01", "2027-01-03"],
    ["2027-01-03", "2027-01-02"],
  );
  assert.deepEqual(merged, ["2027-01-01", "2027-01-02", "2027-01-03"]);
});

test("normalizeEmail trims and lowercases addresses", () => {
  assert.equal(normalizeEmail("  Chad@Example.com "), "chad@example.com");
  assert.equal(normalizeEmail(""), null);
});
