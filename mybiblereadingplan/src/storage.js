const STORAGE_KEY = "my-bible-plan:v1";
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function defaultLocalState() {
  return {
    completedDates: new Set(),
    reminderTime: "08:00",
    reminderEnabled: false,
  };
}

export function loadLocalState(storage, validDates) {
  const fallback = defaultLocalState();
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) {
    return fallback;
  }

  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return fallback;
  }

  if (!value || typeof value !== "object" || value.version !== 1) {
    return fallback;
  }

  const completedDates = new Set(
    Array.isArray(value.completedDates)
      ? value.completedDates.filter(
          (item) => typeof item === "string" && validDates.has(item),
        )
      : [],
  );

  return {
    completedDates,
    reminderTime:
      typeof value.reminderTime === "string" &&
      TIME_PATTERN.test(value.reminderTime)
        ? value.reminderTime
        : fallback.reminderTime,
    reminderEnabled:
      typeof value.reminderEnabled === "boolean"
        ? value.reminderEnabled
        : fallback.reminderEnabled,
  };
}

export function saveLocalState(storage, state) {
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      completedDates: [...state.completedDates].sort(),
      reminderTime: state.reminderTime,
      reminderEnabled: state.reminderEnabled,
    }),
  );
}
