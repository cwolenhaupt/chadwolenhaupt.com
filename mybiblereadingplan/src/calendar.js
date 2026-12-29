export function entryStatus(date, today, isComplete) {
  if (isComplete) {
    return "complete";
  }
  if (date < today) {
    return "missed";
  }
  if (date === today) {
    return "today";
  }
  return "upcoming";
}

export function buildCalendarCells(year, zeroBasedMonth) {
  const firstWeekday = new Date(Date.UTC(year, zeroBasedMonth, 1)).getUTCDay();
  const dayCount = new Date(
    Date.UTC(year, zeroBasedMonth + 1, 0),
  ).getUTCDate();
  const month = String(zeroBasedMonth + 1).padStart(2, "0");

  return [
    ...Array(firstWeekday).fill(null),
    ...Array.from(
      { length: dayCount },
      (_, index) => `${year}-${month}-${String(index + 1).padStart(2, "0")}`,
    ),
  ];
}

export function formatPlanDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}
