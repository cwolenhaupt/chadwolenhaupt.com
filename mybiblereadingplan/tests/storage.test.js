import test from "node:test";
import assert from "node:assert/strict";

import {
  defaultLocalState,
  loadLocalState,
  saveLocalState,
} from "../src/storage.js";

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
    value(key) {
      return values.get(key);
    },
  };
}

const validDates = new Set(["2027-01-01", "2027-01-02"]);

test("loadLocalState returns safe defaults when storage is empty", () => {
  assert.deepEqual(loadLocalState(memoryStorage(), validDates), defaultLocalState());
});

test("loadLocalState rejects malformed persisted JSON", () => {
  const storage = memoryStorage({ "my-bible-plan:v1": "{broken" });

  assert.deepEqual(loadLocalState(storage, validDates), defaultLocalState());
});

test("loadLocalState filters invalid dates and validates reminder settings", () => {
  const storage = memoryStorage({
    "my-bible-plan:v1": JSON.stringify({
      version: 1,
      completedDates: ["2027-01-01", "2030-05-01", 42],
      reminderTime: "25:99",
      reminderEnabled: "yes",
    }),
  });

  assert.deepEqual(loadLocalState(storage, validDates), {
    completedDates: new Set(["2027-01-01"]),
    reminderTime: "08:00",
    reminderEnabled: false,
  });
});

test("saveLocalState persists a sorted, versioned payload", () => {
  const storage = memoryStorage();

  saveLocalState(storage, {
    completedDates: new Set(["2027-01-02", "2027-01-01"]),
    reminderTime: "07:30",
    reminderEnabled: true,
  });

  assert.deepEqual(JSON.parse(storage.value("my-bible-plan:v1")), {
    version: 1,
    completedDates: ["2027-01-01", "2027-01-02"],
    reminderTime: "07:30",
    reminderEnabled: true,
  });
});
