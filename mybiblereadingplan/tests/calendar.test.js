import test from "node:test";
import assert from "node:assert/strict";

import {
  buildCalendarCells,
  entryStatus,
  formatPlanDate,
} from "../src/calendar.js";

test("entryStatus prioritizes completion over missed status", () => {
  assert.equal(entryStatus("2027-01-01", "2027-01-03", true), "complete");
  assert.equal(entryStatus("2027-01-02", "2027-01-03", false), "missed");
  assert.equal(entryStatus("2027-01-03", "2027-01-03", false), "today");
  assert.equal(entryStatus("2027-01-04", "2027-01-03", false), "upcoming");
});

test("buildCalendarCells aligns January 2027 to Friday and includes every day", () => {
  const cells = buildCalendarCells(2027, 0);

  assert.equal(cells.length, 36);
  assert.deepEqual(cells.slice(0, 5), [null, null, null, null, null]);
  assert.equal(cells[5], "2027-01-01");
  assert.equal(cells.at(-1), "2027-01-31");
});

test("formatPlanDate produces a readable date without timezone drift", () => {
  assert.equal(formatPlanDate("2027-01-01"), "Friday, January 1");
});
