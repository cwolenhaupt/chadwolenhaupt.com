import test from "node:test";
import assert from "node:assert/strict";

import {
  computeStats,
  resolveActiveDate,
  toggleCompleted,
} from "../src/progress.js";

const dates = ["2027-01-01", "2027-01-02", "2027-01-03"];

test("computeStats counts only unfinished past dates as missed", () => {
  const stats = computeStats({
    dates,
    completedDates: new Set(["2027-01-01"]),
    today: "2027-01-03",
  });

  assert.deepEqual(stats, {
    total: 3,
    completed: 1,
    missed: 1,
    completionPercent: 33.3,
  });
});

test("computeStats shows visible progress after the first day of a 365-day plan", () => {
  const fullYear = Array.from(
    { length: 365 },
    (_, index) => `day-${String(index + 1).padStart(3, "0")}`,
  );
  const stats = computeStats({
    dates: fullYear,
    completedDates: new Set([fullYear[0]]),
    today: fullYear[0],
  });

  assert.equal(stats.completionPercent, 0.3);
});

test("computeStats removes a recovered past day from missed", () => {
  const stats = computeStats({
    dates,
    completedDates: new Set(["2027-01-01", "2027-01-02"]),
    today: "2027-01-03",
  });

  assert.equal(stats.missed, 0);
  assert.equal(stats.completed, 2);
});

test("computeStats does not count today or future dates as missed", () => {
  const stats = computeStats({
    dates,
    completedDates: new Set(),
    today: "2027-01-01",
  });

  assert.equal(stats.missed, 0);
});

test("resolveActiveDate selects today during the plan and clamps outside it", () => {
  assert.equal(resolveActiveDate(dates, "2026-12-31"), "2027-01-01");
  assert.equal(resolveActiveDate(dates, "2027-01-02"), "2027-01-02");
  assert.equal(resolveActiveDate(dates, "2028-01-01"), "2027-01-03");
});

test("toggleCompleted returns a new set without mutating the original", () => {
  const original = new Set(["2027-01-01"]);
  const added = toggleCompleted(original, "2027-01-02");
  const removed = toggleCompleted(added, "2027-01-01");

  assert.deepEqual([...original], ["2027-01-01"]);
  assert.deepEqual([...added].sort(), ["2027-01-01", "2027-01-02"]);
  assert.deepEqual([...removed], ["2027-01-02"]);
});
