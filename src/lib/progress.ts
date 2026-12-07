export function calculateProgress(total: number, completed: number) {
  if (total <= 0) return 0;
  return Math.round((Math.min(total, completed) / total) * 100);
}

export function calculateStreak(
  completedDates: Iterable<string>,
  today: string,
) {
  const completed = new Set(completedDates);
  let date = completed.has(today) ? today : shiftDate(today, -1);
  let streak = 0;

  while (completed.has(date)) {
    streak += 1;
    date = shiftDate(date, -1);
  }
  return streak;
}

export function normalizeTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return timeZone;
  } catch {
    return "UTC";
  }
}

export function dateInTimeZone(date: Date, timeZone: string) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const values = Object.fromEntries(
      parts.map((part) => [part.type, part.value]),
    );
    return `${values.year}-${values.month}-${values.day}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
