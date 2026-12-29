export function computeStats({ dates, completedDates, today }) {
  const completed = dates.filter((date) => completedDates.has(date)).length;
  const missed = dates.filter(
    (date) => date < today && !completedDates.has(date),
  ).length;

  return {
    total: dates.length,
    completed,
    missed,
    completionPercent:
      dates.length === 0
        ? 0
        : Math.round((completed / dates.length) * 1000) / 10,
  };
}

export function formatPercent(value) {
  if (!Number.isFinite(value)) {
    return "0%";
  }
  const rounded = Math.round(value * 10) / 10;
  return `${rounded}%`;
}

export function resolveActiveDate(dates, today) {
  if (dates.length === 0) {
    return null;
  }
  if (today <= dates[0]) {
    return dates[0];
  }
  const lastDate = dates.at(-1);
  if (today >= lastDate) {
    return lastDate;
  }
  return dates.includes(today) ? today : dates[0];
}

export function toggleCompleted(completedDates, date) {
  const next = new Set(completedDates);
  if (next.has(date)) {
    next.delete(date);
  } else {
    next.add(date);
  }
  return next;
}
