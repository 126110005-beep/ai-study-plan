"use client";

import { useState } from "react";
import { z } from "zod";
import { calculateProgress } from "@/lib/progress";

export type TodayTask = {
  id: string;
  planId: string;
  planName: string;
  title: string;
  minutes: number;
  isComplete: boolean;
};

const completionResultSchema = z.object({ isComplete: z.boolean() });

export function TodayTaskList({
  initialTasks,
  totalTasks,
  initialCompletedCount,
}: {
  initialTasks: TodayTask[];
  totalTasks: number;
  initialCompletedCount: number;
}) {
  const [tasks, setTasks] = useState(initialTasks);
  const [completedCount, setCompletedCount] = useState(initialCompletedCount);
  const [busyTaskId, setBusyTaskId] = useState("");
  const [taskErrors, setTaskErrors] = useState<Record<string, string>>({});
  const progress = calculateProgress(totalTasks, completedCount);

  async function toggle(task: TodayTask) {
    setBusyTaskId(task.id);
    setTaskErrors((current) => ({ ...current, [task.id]: "" }));
    try {
      const response = await fetch(`/api/tasks/${task.id}/completion`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isComplete: !task.isComplete }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const parsed = z.object({ error: z.string() }).safeParse(result);
        setTaskErrors((current) => ({
          ...current,
          [task.id]: parsed.success
            ? parsed.data.error
            : "The task status could not be updated.",
        }));
        return;
      }

      const validated = completionResultSchema.safeParse(result);
      if (!validated.success) {
        setTaskErrors((current) => ({
          ...current,
          [task.id]: "The task status could not be confirmed. Refresh and try again.",
        }));
        return;
      }
      setTasks((current) =>
        current.map((item) =>
          item.id === task.id
            ? { ...item, isComplete: validated.data.isComplete }
            : item,
        ),
      );
      setCompletedCount((current) =>
        Math.max(
          0,
          Math.min(
            totalTasks,
            current + (validated.data.isComplete ? 1 : -1),
          ),
        ),
      );
    } catch {
      setTaskErrors((current) => ({
        ...current,
        [task.id]: "We couldn’t connect to StudyPilot. Check your connection and try again.",
      }));
    } finally {
      setBusyTaskId("");
    }
  }

  return (
    <div>
      <section
        aria-label="Overall plan progress"
        className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold">Overall plan progress</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {completedCount} of {totalTasks} tasks complete
            </p>
          </div>
          <span className="text-2xl font-semibold text-indigo-600 dark:text-indigo-300">
            {progress}%
          </span>
        </div>
        <div
          className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
          role="progressbar"
          aria-label="Overall plan progress"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-indigo-600 transition-[width]"
            style={{ width: `${progress}%` }}
          />
        </div>
      </section>

      {tasks.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-lg font-semibold">Nothing scheduled for today</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
            Your study plan has no tasks for this date. Check your calendar or create a plan.
          </p>
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {tasks.map((task) => (
            <li
              key={task.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-slate-900 sm:p-5"
            >
              <div className="flex items-start gap-4">
                <input
                  type="checkbox"
                  checked={task.isComplete}
                  disabled={busyTaskId === task.id}
                  onChange={() => toggle(task)}
                  aria-label={`${task.isComplete ? "Mark incomplete" : "Mark complete"}: ${task.title}`}
                  className="mt-1 size-5 shrink-0 rounded border-slate-300 accent-indigo-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                />
                <div className="min-w-0 flex-1">
                  <p
                    className={`font-medium ${
                      task.isComplete
                        ? "text-slate-500 line-through dark:text-slate-400"
                        : ""
                    }`}
                  >
                    {task.title}
                  </p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {task.planName} · {task.minutes} min
                  </p>
                  {taskErrors[task.id] && (
                    <p className="mt-2 text-sm text-red-700 dark:text-red-300" role="alert">
                      {taskErrors[task.id]}
                    </p>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
