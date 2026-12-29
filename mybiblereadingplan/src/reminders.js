export async function ensureNotificationPermission(
  notificationApi = globalThis.Notification,
) {
  if (!notificationApi || typeof notificationApi.requestPermission !== "function") {
    throw new Error(
      "Notifications are not available in this browser. On iPhone, install the app to your Home Screen from Safari first.",
    );
  }
  let permission = notificationApi.permission;
  if (permission === "default") {
    permission = await notificationApi.requestPermission();
  }
  if (permission !== "granted") {
    throw new Error(
      "Notification permission was not granted. Check system settings for this app or Safari.",
    );
  }
  return permission;
}

export function buildReminderCopy({ activeDate, readings = [], mode = "now" } = {}) {
  const readingText = readings.length
    ? readings.join(" · ")
    : "Open today’s four readings";
  if (mode === "minute") {
    return {
      title: "Bible reading reminder test",
      body: `One-minute test worked. ${readingText}`,
    };
  }
  return {
    title: "Time to read",
    body: activeDate
      ? `${activeDate}: ${readingText}`
      : `Your reading plan is ready. ${readingText}`,
  };
}

export async function showReadingReminder(
  { title, body, icon = "./icons/icon-192.png", tag = "bible-plan-reminder" },
  {
    notificationApi = globalThis.Notification,
    serviceWorker = globalThis.navigator?.serviceWorker,
  } = {},
) {
  await ensureNotificationPermission(notificationApi);

  if (serviceWorker?.ready) {
    const registration = await serviceWorker.ready;
    if (typeof registration.showNotification === "function") {
      await registration.showNotification(title, {
        body,
        icon,
        badge: icon,
        tag,
        renotify: true,
        data: { url: "./" },
      });
      return "service-worker";
    }
  }

  // Fallback for browsers that support page notifications only.
  // eslint-disable-next-line no-new
  new notificationApi(title, { body, icon, tag });
  return "page";
}

export function scheduleLocalReminder(callback, delayMs, timerApi = globalThis) {
  if (typeof callback !== "function") {
    throw new Error("Reminder callback is required.");
  }
  const delay = Math.max(0, Number(delayMs) || 0);
  return timerApi.setTimeout(callback, delay);
}
