"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export type CalendarEvent = {
  id: string;
  planId: string;
  planName: string;
  date: string;
  title: string;
  minutes: number;
  isComplete: boolean;
};

const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function monthString(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function shiftMonth(value: string, delta: number) {
  const [year, month] = value.split("-").map(Number);
  return monthString(new Date(Date.UTC(year, month - 1 + delta, 1)));
}

export function CalendarView({
  events,
  today,
}: {
  events: CalendarEvent[];
  today: string;
}) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState(today);
  const [year, monthNumber] = month.split("-").map(Number);
  const monthStart = new Date(Date.UTC(year, monthNumber - 1, 1));
  const leadingDays = monthStart.getUTCDay();
  const monthDayCount = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const cells = [
    ...Array.from({ length: leadingDays }, () => null),
    ...Array.from({ length: monthDayCount }, (_, index) => index + 1),
  ];
  const eventsByDate = useMemo(() => {
    const grouped = new Map<string, CalendarEvent[]>();
    for (const event of events) {
      const current = grouped.get(event.date) ?? [];
      current.push(event);
      grouped.set(event.date, current);
    }
    return grouped;
  }, [events]);
  const selectedEvents = eventsByDate.get(selectedDate) ?? [];
  const monthLabel = new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(monthStart);

  function getStatus(date: string, dateEvents: CalendarEvent[]) {
    if (dateEvents.length === 0) return "empty";
    if (dateEvents.every((event) => event.isComplete)) return "done";
    if (date < today) return "missed";
    return "upcoming";
  }

  const statusStyles: Record<string, string> = {
    empty: "border-transparent bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-400",
    done: "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-100",
    missed: "border-red-200 bg-red-50 text-red-950 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-100",
    upcoming: "border-indigo-200 bg-indigo-50 text-indigo-950 dark:border-indigo-400/20 dark:bg-indigo-400/10 dark:text-indigo-100",
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-slate-900 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              const next = shiftMonth(month, -1);
              setMonth(next);
              setSelectedDate(`${next}-01`);
            }}
            className="grid size-10 place-items-center rounded-full border border-slate-200 text-lg hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:hover:bg-slate-800"
            aria-label="Previous month"
          >
            ‹
          </button>
          <h2 className="text-lg font-semibold">{monthLabel}</h2>
          <button
            type="button"
            onClick={() => {
              const next = shiftMonth(month, 1);
              setMonth(next);
              setSelectedDate(`${next}-01`);
            }}
            className="grid size-10 place-items-center rounded-full border border-slate-200 text-lg hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:hover:bg-slate-800"
            aria-label="Next month"
          >
            ›
          </button>
        </div>

        <div className="mt-5 grid grid-cols-7 gap-1" role="grid" aria-label={monthLabel}>
          {weekDays.map((day) => (
            <div
              key={day}
              role="columnheader"
              className="py-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400"
            >
              {day}
            </div>
          ))}
          {cells.map((day, index) => {
            if (day === null) {
              return <div key={`empty-${index}`} role="gridcell" aria-hidden="true" />;
            }
            const date = `${month}-${String(day).padStart(2, "0")}`;
            const dateEvents = eventsByDate.get(date) ?? [];
            const status = getStatus(date, dateEvents);
            const selected = date === selectedDate;
            return (
              <div key={date} role="gridcell">
                <button
                  type="button"
                  onClick={() => setSelectedDate(date)}
                  aria-label={`${date}, ${dateEvents.length} task${dateEvents.length === 1 ? "" : "s"}${status === "empty" ? "" : `, ${status}`}`}
                  aria-pressed={selected}
                  className={`flex min-h-14 w-full flex-col items-center justify-center rounded-xl border p-1 text-sm transition hover:border-indigo-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600 sm:min-h-20 ${statusStyles[status]} ${selected ? "ring-2 ring-indigo-600 ring-offset-1 dark:ring-offset-slate-900" : ""} ${date === today ? "font-bold" : ""}`}
                >
                  <span>{day}</span>
                  {dateEvents.length > 0 && (
                    <span className="mt-1 text-[10px] font-medium">
                      {dateEvents.length} task{dateEvents.length === 1 ? "" : "s"}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs">
          <Legend color="bg-emerald-500" label="Done" />
          <Legend color="bg-red-500" label="Missed" />
          <Legend color="bg-indigo-500" label="Upcoming" />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900 sm:p-6">
        <p className="text-sm font-medium text-indigo-600 dark:text-indigo-300">
          SELECTED DAY
        </p>
        <h2 className="mt-2 text-xl font-semibold">{selectedDate}</h2>
        {selectedEvents.length === 0 ? (
          <p className="mt-4 text-sm leading-6 text-slate-600 dark:text-slate-300">
            No study tasks are scheduled for this day.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {selectedEvents.map((event) => (
              <li
                key={event.id}
                className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"
              >
                <Link
                  href={`/plans/${event.planId}`}
                  className="font-medium hover:text-indigo-600 hover:underline dark:hover:text-indigo-300"
                >
                  {event.title}
                </Link>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {event.planName} · {event.minutes} min ·{" "}
                  {event.isComplete ? "Done" : "Not complete"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
      <span className={`size-2.5 rounded-full ${color}`} aria-hidden="true" />
      {label}
    </span>
  );
}
