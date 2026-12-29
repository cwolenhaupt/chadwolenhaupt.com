import test from "node:test";
import assert from "node:assert/strict";

import {
  mergeCompletedDates,
  normalizeEmail,
  resolveAuthRedirectUrl,
} from "../src/cloud.js";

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

test("resolveAuthRedirectUrl forces the app callback path on the personal domain", () => {
  assert.equal(
    resolveAuthRedirectUrl({
      origin: "https://chadwolenhaupt.com",
      hostname: "chadwolenhaupt.com",
      pathname: "/",
    }),
    "https://chadwolenhaupt.com/mybiblereadingplan/auth/callback/",
  );
  assert.equal(
    resolveAuthRedirectUrl({
      origin: "https://chadwolenhaupt.com",
      hostname: "chadwolenhaupt.com",
      pathname: "/mybiblereadingplan/",
    }),
    "https://chadwolenhaupt.com/mybiblereadingplan/auth/callback/",
  );
  assert.equal(
    resolveAuthRedirectUrl({
      origin: "http://127.0.0.1:4173",
      hostname: "127.0.0.1",
      pathname: "/mybiblereadingplan/",
    }),
    "http://127.0.0.1:4173/mybiblereadingplan/auth/callback/",
  );
});
