import test from "node:test";
import assert from "node:assert/strict";

import {
  buildReminderCopy,
  ensureNotificationPermission,
  scheduleLocalReminder,
  showReadingReminder,
} from "../src/reminders.js";

test("buildReminderCopy includes the active readings", () => {
  const copy = buildReminderCopy({
    activeDate: "2027-01-01",
    readings: ["Gen. 1", "Matt. 1"],
    mode: "now",
  });
  assert.equal(copy.title, "Time to read");
  assert.match(copy.body, /2027-01-01/);
  assert.match(copy.body, /Gen\. 1/);
});

test("ensureNotificationPermission requests when needed and rejects denials", async () => {
  const requests = [];
  const granted = await ensureNotificationPermission({
    permission: "default",
    async requestPermission() {
      requests.push(true);
      return "granted";
    },
  });
  assert.equal(granted, "granted");
  assert.equal(requests.length, 1);

  await assert.rejects(
    () =>
      ensureNotificationPermission({
        permission: "denied",
        async requestPermission() {
          return "denied";
        },
      }),
    /not granted/i,
  );
});

test("showReadingReminder prefers the service worker path", async () => {
  const shown = [];
  const result = await showReadingReminder(
    { title: "Test", body: "Hello" },
    {
      notificationApi: {
        permission: "granted",
        async requestPermission() {
          return "granted";
        },
      },
      serviceWorker: {
        ready: Promise.resolve({
          showNotification(title, options) {
            shown.push({ title, options });
          },
        }),
      },
    },
  );
  assert.equal(result, "service-worker");
  assert.equal(shown[0].title, "Test");
  assert.equal(shown[0].options.body, "Hello");
});

test("scheduleLocalReminder uses the provided timer", () => {
  const calls = [];
  const id = scheduleLocalReminder(() => calls.push("fired"), 1000, {
    setTimeout(fn, delay) {
      calls.push(delay);
      fn();
      return 42;
    },
  });
  assert.equal(id, 42);
  assert.deepEqual(calls, [1000, "fired"]);
});
