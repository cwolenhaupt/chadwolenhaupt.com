import { buildCalendarCells, entryStatus, formatPlanDate } from "./src/calendar.js";
import { createCloudClient, resolveAuthRedirectUrl } from "./src/cloud.js";
import { appConfig } from "./src/config.js";
import {
  buildReminderCopy,
  ensureNotificationPermission,
  scheduleLocalReminder,
  showReadingReminder,
} from "./src/reminders.js";
import { computeStats, formatPercent, resolveActiveDate, toggleCompleted } from "./src/progress.js";
import { loadLocalState, saveLocalState } from "./src/storage.js";

const PLAN_YEAR = 2027;
const monthNames = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });

const elements = {
  activeDate: document.querySelector("#active-date"),
  backupEmail: document.querySelector("#backup-email"),
  backupCode: document.querySelector("#backup-code"),
  backupCodeBlock: document.querySelector("#backup-code-block"),
  verifyBackupCode: document.querySelector("#verify-backup-code"),
  calendarGrid: document.querySelector("#calendar-grid"),
  calendarMonth: document.querySelector("#calendar-month"),
  cloudDialog: document.querySelector("#cloud-dialog"),
  cloudDialogBody: document.querySelector("#cloud-dialog-body"),
  cloudDialogTitle: document.querySelector("#cloud-dialog-title"),
  cloudStatus: document.querySelector("#cloud-status"),
  cloudStatusPill: document.querySelector("#cloud-status-pill"),
  completeButton: document.querySelector("#complete-button"),
  completeLabel: document.querySelector("#complete-label"),
  completedCount: document.querySelector("#completed-count"),
  connectCloud: document.querySelector("#connect-cloud"),
  deleteBackup: document.querySelector("#delete-backup"),
  dateContext: document.querySelector("#date-context"),
  detailPercent: document.querySelector("#detail-percent"),
  detailProgressRing: document.querySelector("#detail-progress-ring"),
  enableReminders: document.querySelector("#enable-reminders"),
  testReminderNow: document.querySelector("#test-reminder-now"),
  testReminderMinute: document.querySelector("#test-reminder-minute"),
  headerPercent: document.querySelector("#header-percent"),
  headerProgressRing: document.querySelector("#header-progress-ring"),
  heroSummary: document.querySelector("#hero-summary"),
  helpButton: document.querySelector("#help-button"),
  helpDoneButton: document.querySelector("#help-done-button"),
  helpInstallButton: document.querySelector("#help-install-button"),
  helpSettingsButton: document.querySelector("#help-settings-button"),
  openHelpFromSettings: document.querySelector("#open-help-from-settings"),
  installButton: document.querySelector("#install-button"),
  installDialog: document.querySelector("#install-dialog"),
  linearProgress: document.querySelector("#linear-progress"),
  missedCount: document.querySelector("#missed-count"),
  nextDay: document.querySelector("#next-day"),
  nextMonth: document.querySelector("#next-month"),
  offlineBanner: document.querySelector("#offline-banner"),
  openCalendar: document.querySelector("#open-calendar"),
  previousDay: document.querySelector("#previous-day"),
  previousMonth: document.querySelector("#previous-month"),
  progressDetail: document.querySelector("#progress-detail"),
  progressMessage: document.querySelector("#progress-message"),
  readingList: document.querySelector("#reading-list"),
  reminderStatus: document.querySelector("#reminder-status"),
  reminderTime: document.querySelector("#reminder-time"),
  remainingCount: document.querySelector("#remaining-count"),
  signOutCloud: document.querySelector("#sign-out-cloud"),
  syncCloud: document.querySelector("#sync-cloud"),
  toast: document.querySelector("#toast"),
};

let entries = [];
let entryByDate = new Map();
let dates = [];
let validDates = new Set();
let localState;
let activeDate;
let calendarMonth = 0;
let installPrompt = null;
let toastTimer = null;
let minuteReminderTimer = null;
let cloud = createCloudClient({
  supabaseUrl: appConfig.supabaseUrl,
  anonKey: appConfig.anonKey,
});

function localISODate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function planDayNumber(date) {
  return entryByDate.get(date)?.dayOfYear ?? 1;
}

function updateProgressRing(ring, percent) {
  ring.style.setProperty("--progress", `${percent * 3.6}deg`);
  ring.setAttribute("aria-label", `${percent} percent complete`);
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  toastTimer = window.setTimeout(() => {
    elements.toast.hidden = true;
  }, 2600);
}

function createReadingCard(reference, index) {
  const card = document.createElement("article");
  card.className = "reading-card";

  const number = document.createElement("span");
  number.className = "reading-number";
  number.textContent = String(index + 1);

  const reading = document.createElement("strong");
  reading.textContent = reference;

  card.append(number, reading);
  return card;
}

function renderToday() {
  const entry = entryByDate.get(activeDate);
  const today = localISODate();
  const completed = localState.completedDates.has(activeDate);

  elements.activeDate.textContent = formatPlanDate(activeDate);
  if (activeDate === today) {
    elements.dateContext.textContent = "Today’s reading";
  } else if (today < dates[0] && activeDate === dates[0]) {
    elements.dateContext.textContent = "The plan begins here";
  } else {
    elements.dateContext.textContent = `Day ${planDayNumber(activeDate)} of 365`;
  }

  elements.readingList.replaceChildren(
    ...entry.readings.map((reading, index) => createReadingCard(reading, index)),
  );

  elements.completeButton.classList.toggle("completed", completed);
  elements.completeButton.setAttribute("aria-pressed", String(completed));
  elements.completeLabel.textContent = completed
    ? "Completed — tap to undo"
    : "Mark this day complete";

  const position = dates.indexOf(activeDate);
  elements.previousDay.disabled = position === 0;
  elements.nextDay.disabled = position === dates.length - 1;
}

function renderStats() {
  const stats = computeStats({
    dates,
    completedDates: localState.completedDates,
    today: localISODate(),
  });
  const remaining = stats.total - stats.completed;
  const progressLabel = formatPercent(stats.completionPercent);

  elements.headerPercent.textContent = progressLabel;
  elements.detailPercent.textContent = progressLabel;
  elements.completedCount.textContent = String(stats.completed);
  elements.missedCount.textContent = String(stats.missed);
  elements.remainingCount.textContent = String(remaining);
  elements.linearProgress.style.width = `${stats.completionPercent}%`;
  updateProgressRing(elements.headerProgressRing, stats.completionPercent);
  updateProgressRing(elements.detailProgressRing, stats.completionPercent);

  if (stats.completed === 0) {
    elements.heroSummary.textContent = "Your progress begins with the first reading.";
    elements.progressMessage.textContent = "Begin with day one.";
  } else if (stats.completed === stats.total) {
    elements.heroSummary.textContent = "The full year is complete. Well done, faithful reader.";
    elements.progressMessage.textContent = "The year is complete.";
  } else {
    elements.heroSummary.textContent = `${stats.completed} ${stats.completed === 1 ? "day" : "days"} completed. Keep returning.`;
    elements.progressMessage.textContent = stats.missed === 0 ? "You are current." : `${stats.missed} ${stats.missed === 1 ? "day is" : "days are"} ready to recover.`;
  }
  elements.progressDetail.textContent = `${remaining} ${remaining === 1 ? "day remains" : "days remain"}.`;
}

function renderCalendar() {
  const monthDate = new Date(Date.UTC(PLAN_YEAR, calendarMonth, 1));
  elements.calendarMonth.textContent = `${monthNames.format(monthDate)} ${PLAN_YEAR}`;
  elements.previousMonth.disabled = calendarMonth === 0;
  elements.nextMonth.disabled = calendarMonth === 11;

  const cells = buildCalendarCells(PLAN_YEAR, calendarMonth).map((date) => {
    if (!date) {
      const spacer = document.createElement("span");
      spacer.setAttribute("aria-hidden", "true");
      return spacer;
    }

    const button = document.createElement("button");
    const status = entryStatus(
      date,
      localISODate(),
      localState.completedDates.has(date),
    );
    button.type = "button";
    button.className = `calendar-day ${status}`;
    button.classList.toggle("selected", date === activeDate);
    button.textContent = String(Number(date.slice(-2)));
    button.setAttribute("aria-label", `${formatPlanDate(date)}, ${status}`);
    button.addEventListener("click", () => {
      activeDate = date;
      renderToday();
      renderCalendar();
      switchView("today");
    });
    return button;
  });

  elements.calendarGrid.replaceChildren(...cells);
}

function renderSettings() {
  elements.reminderTime.value = localState.reminderTime;
  const signedIn = Boolean(cloud?.getSession()?.access_token);
  const notificationState =
    typeof Notification === "undefined" ? "unsupported" : Notification.permission;

  if (notificationState === "unsupported") {
    elements.reminderStatus.textContent =
      `Preferred time saved as ${localState.reminderTime}. Notifications are not available in this browser.`;
  } else if (notificationState === "granted" && localState.reminderEnabled) {
    elements.reminderStatus.textContent =
      `Notifications allowed. Preferred daily time: ${localState.reminderTime}. Use the test buttons anytime, including before January 1.`;
  } else if (notificationState === "granted") {
    elements.reminderStatus.textContent =
      `Notifications allowed. Preferred time ${localState.reminderTime} is saved. Tap Allow notifications to mark reminders enabled.`;
  } else if (notificationState === "denied") {
    elements.reminderStatus.textContent =
      `Notifications are blocked on this device. Preferred time ${localState.reminderTime} is still saved.`;
  } else {
    elements.reminderStatus.textContent =
      `Preferred time saved as ${localState.reminderTime}. Tap Allow notifications, then send a test reminder.`;
  }

  elements.cloudStatusPill.textContent = signedIn ? "Connected" : "Not connected";
  elements.connectCloud.hidden = signedIn;
  elements.backupEmail.hidden = signedIn;
  elements.backupCodeBlock.hidden = signedIn;
  document.querySelector('label[for="backup-email"]')?.toggleAttribute("hidden", signedIn);
  document.querySelector("#cloud-steps")?.toggleAttribute("hidden", signedIn);
  elements.syncCloud.hidden = !signedIn;
  elements.signOutCloud.hidden = !signedIn;
  elements.deleteBackup.hidden = !signedIn;
  elements.cloudStatus.textContent = signedIn
    ? "Backup is connected on this device. Use Sync now anytime you want to match this device with your saved progress."
    : "Local progress works without an account. After you send a magic link, open the newest email on this device and tap the sign-in link. Then confirm Settings shows Connected.";
}

function currentReminderPayload(mode = "now") {
  const entry = entryByDate.get(activeDate);
  return buildReminderCopy({
    activeDate,
    readings: entry?.readings || [],
    mode,
  });
}

async function enableLocalReminders() {
  await ensureNotificationPermission();
  localState.reminderEnabled = true;
  saveLocalState(window.localStorage, localState);
  renderSettings();
  if (cloud?.getSession()?.access_token) {
    syncCloudProgress({ quiet: true });
  }
  showCloudDialog(
    "Notifications allowed",
    "This device can show reading reminders. Use Send test reminder now, or Remind me in 1 minute, to verify before January 1. Automatic daily scheduling is still being finished.",
  );
  showToast("Notifications allowed on this device.");
}

async function sendTestReminder(mode = "now") {
  const payload = currentReminderPayload(mode);
  await showReadingReminder(payload);
  localState.reminderEnabled = true;
  saveLocalState(window.localStorage, localState);
  renderSettings();
  showToast(mode === "minute" ? "One-minute reminder fired." : "Test reminder sent.");
}

function showCloudDialog(title, body) {
  elements.cloudDialogTitle.textContent = title;
  elements.cloudDialogBody.textContent = body;
  elements.cloudDialog.showModal();
}

async function syncCloudProgress({ quiet = false } = {}) {
  if (!cloud?.getSession()?.access_token) {
    return;
  }
  try {
    await cloud.ensureProfile({
      reminderTime: localState.reminderTime,
      reminderEnabled: localState.reminderEnabled,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Chicago",
    });
    const merged = await cloud.syncCompletedDates([...localState.completedDates]);
    localState.completedDates = new Set(merged.filter((date) => validDates.has(date)));
    saveLocalState(window.localStorage, localState);
    renderAll();
    if (!quiet) {
      showToast("Progress synced.");
    }
  } catch (error) {
    console.error(error);
    if (!quiet) {
      showToast(error.message || "Sync failed.");
    }
  }
}

function renderAll() {
  renderToday();
  renderStats();
  renderCalendar();
  renderSettings();
}

function switchView(target) {
  document.querySelectorAll(".view").forEach((view) => {
    const isTarget = view.dataset.view === target;
    view.hidden = !isTarget;
    view.classList.toggle("active", isTarget);
  });
  document.querySelectorAll(".tab").forEach((tab) => {
    const isTarget = tab.dataset.target === target;
    tab.classList.toggle("active", isTarget);
    if (isTarget) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  if (target === "calendar") renderCalendar();
  if (target === "progress") renderStats();
  if (target === "help") {
    try {
      window.localStorage.setItem("my-bible-plan:help-seen", "1");
    } catch {
      // ignore storage failures
    }
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function moveActiveDate(offset) {
  const currentIndex = dates.indexOf(activeDate);
  const nextIndex = Math.min(dates.length - 1, Math.max(0, currentIndex + offset));
  activeDate = dates[nextIndex];
  calendarMonth = Number(activeDate.slice(5, 7)) - 1;
  renderToday();
  renderCalendar();
}

function openReminderHelp() {
  enableLocalReminders().catch((error) => {
    console.error(error);
    showCloudDialog(
      "Could not enable notifications",
      error.message ||
        "On iPhone, install the app to your Home Screen from Safari, open it from there, and try again.",
    );
    showToast(error.message || "Could not enable notifications.");
  });
}

function bindEvents() {
  elements.previousDay.addEventListener("click", () => moveActiveDate(-1));
  elements.nextDay.addEventListener("click", () => moveActiveDate(1));
  elements.openCalendar.addEventListener("click", () => switchView("calendar"));
  elements.previousMonth.addEventListener("click", () => {
    calendarMonth = Math.max(0, calendarMonth - 1);
    renderCalendar();
  });
  elements.nextMonth.addEventListener("click", () => {
    calendarMonth = Math.min(11, calendarMonth + 1);
    renderCalendar();
  });

  elements.completeButton.addEventListener("click", async () => {
    const wasComplete = localState.completedDates.has(activeDate);
    localState.completedDates = toggleCompleted(localState.completedDates, activeDate);
    saveLocalState(window.localStorage, localState);
    renderAll();
    showToast(wasComplete ? "Completion removed." : "Day completed. Well done.");
    if (cloud?.getSession()?.access_token) {
      syncCloudProgress({ quiet: true });
    }
  });

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => switchView(tab.dataset.target));
  });

  elements.reminderTime.addEventListener("change", () => {
    localState.reminderTime = elements.reminderTime.value || "08:00";
    saveLocalState(window.localStorage, localState);
    renderSettings();
    showToast("Preferred reminder time saved.");
    if (cloud?.getSession()?.access_token) {
      syncCloudProgress({ quiet: true });
    }
  });
  elements.enableReminders.addEventListener("click", openReminderHelp);
  elements.testReminderNow?.addEventListener("click", () => {
    sendTestReminder("now").catch((error) => {
      console.error(error);
      showToast(error.message || "Could not send test reminder.");
    });
  });
  elements.testReminderMinute?.addEventListener("click", async () => {
    try {
      await ensureNotificationPermission();
      if (minuteReminderTimer) {
        window.clearTimeout(minuteReminderTimer);
      }
      minuteReminderTimer = scheduleLocalReminder(() => {
        sendTestReminder("minute").catch((error) => {
          console.error(error);
          showToast(error.message || "Could not send the delayed reminder.");
        });
      }, 60_000);
      localState.reminderEnabled = true;
      saveLocalState(window.localStorage, localState);
      renderSettings();
      showCloudDialog(
        "One-minute test armed",
        "Keep this app open. In about one minute you should get a test reading reminder on this device.",
      );
      showToast("One-minute reminder scheduled. Keep the app open.");
    } catch (error) {
      console.error(error);
      showToast(error.message || "Could not schedule the one-minute test.");
    }
  });

  elements.helpButton?.addEventListener("click", () => switchView("help"));
  elements.openHelpFromSettings?.addEventListener("click", () => switchView("help"));
  elements.helpDoneButton?.addEventListener("click", () => switchView("today"));
  elements.helpSettingsButton?.addEventListener("click", () => switchView("settings"));
  elements.helpInstallButton?.addEventListener("click", () => {
    elements.installDialog.showModal();
  });

  elements.connectCloud.addEventListener("click", async () => {
    if (!cloud) {
      showCloudDialog("Cloud unavailable", "Backup is not configured in this build.");
      return;
    }
    try {
      const email = elements.backupEmail.value;
      const redirectTo = resolveAuthRedirectUrl(window.location);
      await cloud.sendMagicLink(email, redirectTo);
      showCloudDialog(
        "Check your email",
        "We sent a sign-in message to your email. On this same device, open the newest message and tap the sign-in link. It should briefly say Connecting backup and then return you to the app. After that, open Settings and confirm it says Connected. Sync now is only a follow-up after you are connected. If your email happens to include a 6-digit code, you can enter that under Cloud backup instead of using the link.",
      );
      showToast("Magic link sent. Open the newest email link on this device.");
      elements.backupCode?.focus();
    } catch (error) {
      console.error(error);
      showToast(error.message || "Could not send magic link.");
    }
  });

  elements.verifyBackupCode?.addEventListener("click", async () => {
    if (!cloud) {
      showCloudDialog("Cloud unavailable", "Backup is not configured in this build.");
      return;
    }
    try {
      await cloud.verifyEmailCode(elements.backupEmail.value, elements.backupCode.value);
      if (elements.backupCode) elements.backupCode.value = "";
      renderSettings();
      await syncCloudProgress({ quiet: true });
      showCloudDialog(
        "Backup connected",
        "This device is connected. If you want to double-check your progress, tap Sync now.",
      );
      showToast("Backup connected on this device.");
    } catch (error) {
      console.error(error);
      showToast(error.message || "Could not verify that code.");
    }
  });

  elements.syncCloud.addEventListener("click", () => syncCloudProgress());
  elements.signOutCloud.addEventListener("click", async () => {
    await cloud?.signOut();
    renderSettings();
    showToast("Signed out of backup.");
  });
  elements.deleteBackup?.addEventListener("click", async () => {
    const confirmed = window.confirm(
      "Delete your cloud backup data? This removes synced progress from the backup account. Local progress on this device can stay unless you clear it separately.",
    );
    if (!confirmed || !cloud) {
      return;
    }
    try {
      await cloud.deleteBackupData();
      renderSettings();
      showCloudDialog(
        "Backup data deleted",
        "Your synced backup records were removed and this device is signed out of backup. Local checkmarks on this device were left in place.",
      );
      showToast("Backup data deleted.");
    } catch (error) {
      console.error(error);
      showToast(error.message || "Could not delete backup data.");
    }
  });

  document.querySelectorAll("dialog .dialog-close").forEach((button) => {
    button.addEventListener("click", () => button.closest("dialog").close());
  });
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  });

  elements.installButton.addEventListener("click", async () => {
    if (installPrompt) {
      installPrompt.prompt();
      await installPrompt.userChoice;
      installPrompt = null;
      return;
    }
    elements.installDialog.showModal();
  });
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
  });

  const updateOnlineStatus = () => {
    elements.offlineBanner.hidden = navigator.onLine;
  };
  window.addEventListener("online", updateOnlineStatus);
  window.addEventListener("offline", updateOnlineStatus);
  updateOnlineStatus();
}

async function start() {
  try {
    const response = await fetch("./src/data/readings.json");
    if (!response.ok) throw new Error(`Reading data failed: ${response.status}`);
    entries = await response.json();
    entryByDate = new Map(entries.map((entry) => [entry.date, entry]));
    dates = entries.map((entry) => entry.date);
    validDates = new Set(dates);
    localState = loadLocalState(window.localStorage, validDates);
    activeDate = resolveActiveDate(dates, localISODate());
    calendarMonth = Number(activeDate.slice(5, 7)) - 1;
    bindEvents();

    if (cloud) {
      try {
        const authed = await cloud.exchangeCodeFromUrl(window.location.href);
        if (
          authed ||
          window.location.search.includes("code=") ||
          window.location.search.includes("token_hash=") ||
          window.location.hash.includes("access_token") ||
          window.location.hash.includes("token_hash")
        ) {
          const clean = resolveAuthRedirectUrl(window.location);
          window.history.replaceState({}, document.title, clean);
          if (authed) {
            showToast("Backup connected on this device.");
          }
        }
      } catch (error) {
        console.error(error);
        showToast(error.message || "Sign-in link could not be completed.");
      }
    }

    renderAll();
    if (cloud?.getSession()?.access_token) {
      await syncCloudProgress({ quiet: true });
    }

    try {
      const helpSeen = window.localStorage.getItem("my-bible-plan:help-seen") === "1";
      if (!helpSeen) {
        switchView("help");
      }
    } catch {
      // ignore storage failures
    }
  } catch (error) {
    console.error(error);
    elements.readingList.textContent = "The reading plan could not be loaded. Please refresh or try again when you are online.";
    elements.completeButton.disabled = true;
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.error("Service worker registration failed", error);
    });
  }
}

start();
