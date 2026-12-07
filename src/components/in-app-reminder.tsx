"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { dateInTimeZone } from "@/lib/progress";

type Props = {
  enabled: boolean;
  reminderTime: string;
  timeZone: string;
  hasIncompleteTasks: boolean;
};

export function InAppReminder({
  enabled,
  reminderTime,
  timeZone,
  hasIncompleteTasks,
}: Props) {
  const [now, setNow] = useState<Date | null>(null);
  const [dismissedDate, setDismissedDate] = useState("");

  useEffect(() => {
    const updateTime = () => setNow(new Date());
    updateTime();
    const interval = window.setInterval(updateTime, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  if (!enabled || !hasIncompleteTasks || !now) return null;

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  const localTime = `${values.hour}:${values.minute}`;
  const localDate = dateInTimeZone(now, timeZone);
  if (localTime < reminderTime || dismissedDate === localDate) return null;

  return (
    <aside
      aria-label="Study reminder"
      className="mt-6 flex items-start justify-between gap-4 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-400/20 dark:bg-indigo-400/10"
    >
      <div>
        <p className="font-semibold">Your daily study reminder</p>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Your study tasks are ready. A short session today keeps your plan on
          track.
        </p>
        <Link
          href="#today-tasks"
          className="mt-2 inline-flex min-h-9 items-center text-sm font-semibold text-indigo-700 underline underline-offset-4 dark:text-indigo-300"
        >
          View today’s tasks
        </Link>
      </div>
      <button
        aria-label="Dismiss reminder"
        className="grid size-9 shrink-0 place-items-center rounded-full text-xl leading-none hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:hover:bg-indigo-400/20"
        onClick={() => setDismissedDate(localDate)}
        type="button"
      >
        ×
      </button>
      <span className="sr-only">Reminder for {localDate}</span>
    </aside>
  );
}
