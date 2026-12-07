import Link from "next/link";
import { notFound } from "next/navigation";
import { GeneratePlanButton } from "@/components/generate-plan-button";
import { PlanExportButtons } from "@/components/plan-export-buttons";
import { RebalancePlanButton } from "@/components/rebalance-plan-button";
import { calculateProgress } from "@/lib/progress";
import { createClient } from "@/lib/supabase/server";

type PlanRow = {
  id: string;
  name: string;
  subject: string;
  status: string;
  start_date: string;
  exam_date: string;
  daily_hours: number;
  required_study_minutes: number;
  scheduled_study_minutes: number;
  available_study_minutes: number;
  shortfall_minutes: number;
  planning_warnings: string[];
};
type TopicRow = { id: string };
type TaskRow = {
  id: string;
  scheduled_date: string;
  title: string;
  minutes: number;
  task_type: string;
};
type CompletionRow = { task_id: string };
type ChangeLogRow = { id: string; summary: string; created_at: string };

function daysUntil(date: string) {
  const exam = Date.parse(`${date}T00:00:00Z`);
  const current = new Date();
  const today = Date.UTC(
    current.getUTCFullYear(),
    current.getUTCMonth(),
    current.getUTCDate(),
  );
  return Math.max(0, Math.ceil((exam - today) / 86_400_000));
}

export default async function PlanOverviewPage({
  params,
}: {
  params: Promise<{ planId: string }>;
}) {
  const { planId } = await params;
  const supabase = await createClient();
  const [planResult, topicsResult, tasksResult, changeLogResult] = await Promise.all([
    supabase
      .from("plans")
      .select(
        "id, name, subject, status, start_date, exam_date, daily_hours, required_study_minutes, scheduled_study_minutes, available_study_minutes, shortfall_minutes, planning_warnings",
      )
      .eq("id", planId)
      .maybeSingle(),
    supabase.from("topics").select("id").eq("plan_id", planId),
    supabase
      .from("plan_tasks")
      .select("id, scheduled_date, title, minutes, task_type")
      .eq("plan_id", planId)
      .order("scheduled_date", { ascending: true })
      .order("sort_order", { ascending: true }),
    supabase
      .from("plan_change_log")
      .select("id, summary, created_at")
      .eq("plan_id", planId)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  if (
    planResult.error ||
    !planResult.data ||
    topicsResult.error ||
    tasksResult.error ||
    changeLogResult.error
  ) {
    if (planResult.error) console.error("Could not load plan overview:", planResult.error);
    if (topicsResult.error) console.error("Could not load plan topics:", topicsResult.error);
    if (tasksResult.error) console.error("Could not load plan tasks:", tasksResult.error);
    if (changeLogResult.error) console.error("Could not load plan changelog:", changeLogResult.error);
    notFound();
  }

  const plan = planResult.data as PlanRow;
  const topics = (topicsResult.data ?? []) as TopicRow[];
  const tasks = (tasksResult.data ?? []) as TaskRow[];
  const changeLog = (changeLogResult.data ?? []) as ChangeLogRow[];
  let completedIds = new Set<string>();

  if (tasks.length > 0) {
    const { data: completions, error } = await supabase
      .from("task_completions")
      .select("task_id")
      .eq("is_complete", true)
      .eq("plan_id", plan.id);
    if (error) {
      console.error("Could not load plan completion progress:", error);
      return (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-900 dark:bg-red-400/10 dark:text-red-100">
          Task progress could not be loaded. Refresh and try again.
        </p>
      );
    }
    completedIds = new Set(
      ((completions ?? []) as CompletionRow[]).map((row) => row.task_id),
    );
  }

  const progress = calculateProgress(tasks.length, completedIds.size);
  const taskGroups = new Map<string, TaskRow[]>();
  for (const task of tasks) {
    const group = taskGroups.get(task.scheduled_date) ?? [];
    group.push(task);
    taskGroups.set(task.scheduled_date, group);
  }

  return (
    <div>
      <div className="flex flex-col justify-between gap-5 md:flex-row md:items-start">
        <div>
          <Link
            href="/dashboard"
            className="text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-300"
          >
            ← Dashboard
          </Link>
          <p className="mt-5 text-sm font-medium text-indigo-600 dark:text-indigo-300">
            {plan.subject}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{plan.name}</h1>
          <p className="mt-2 text-slate-600 dark:text-slate-300">
            Exam in {daysUntil(plan.exam_date)} days · {plan.daily_hours} study hours per day
          </p>
        </div>
        <span className="w-fit rounded-full bg-slate-100 px-3 py-1.5 text-sm font-medium capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {plan.status}
        </span>
      </div>

      {plan.status === "draft" ? (
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-slate-900">
          <h2 className="text-xl font-semibold">Review topics, then generate the schedule</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
            {topics.length} topic{topics.length === 1 ? "" : "s"} ready · {plan.start_date} to {plan.exam_date}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href={`/plans/${plan.id}/topics`}
              className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-5 text-sm font-semibold hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
            >
              Review topics
            </Link>
            {topics.length > 0 ? (
              <GeneratePlanButton planId={plan.id} />
            ) : (
              <p className="self-center text-sm text-slate-500 dark:text-slate-400">
                Add at least one topic before generating.
              </p>
            )}
          </div>
        </section>
      ) : (
        <>
          <section aria-label="Plan progress" className="mt-8 grid gap-4 sm:grid-cols-3">
            <Summary label="Progress" value={`${progress}%`} />
            <Summary label="Tasks complete" value={`${completedIds.size} / ${tasks.length}`} />
            <Summary label="Scheduled tasks" value={tasks.length.toString()} />
          </section>
          <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900">
            <div>
              <h2 className="font-semibold">Take your plan with you</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Calendar entries are exported as all-day events.
              </p>
            </div>
            <PlanExportButtons planId={plan.id} />
          </section>
          <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-semibold">Study plan progress</h2>
              <span className="text-sm font-semibold">{progress}%</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Plan completion">
              <div className="h-full rounded-full bg-indigo-600" style={{ width: `${progress}%` }} />
            </div>
          </div>
          {plan.planning_warnings.length > 0 && (
            <section className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100">
              <h2 className="font-semibold">Schedule notes</h2>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm leading-6">
                {plan.planning_warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
              {plan.shortfall_minutes > 0 && (
                <p className="mt-3 text-sm font-semibold">
                  Estimated study-time shortfall: {(plan.shortfall_minutes / 60).toFixed(1)} hours
                </p>
              )}
            </section>
          )}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Upcoming schedule</h2>
            <div className="flex flex-wrap items-center gap-3">
              <RebalancePlanButton planId={plan.id} />
              <Link
                href="/calendar"
                className="text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-300"
              >
                Open calendar →
              </Link>
            </div>
          </div>
          {changeLog.length > 0 && (
            <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900">
              <h2 className="font-semibold">Recent plan changes</h2>
              <ul className="mt-3 space-y-2">
                {changeLog.map((entry) => (
                  <li key={entry.id} className="text-sm text-slate-600 dark:text-slate-300">
                    <span>{entry.summary}</span>
                    <time
                      className="ml-2 text-xs text-slate-400"
                      dateTime={entry.created_at}
                    >
                      {new Intl.DateTimeFormat("en", {
                        dateStyle: "medium",
                      }).format(new Date(entry.created_at))}
                    </time>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {taskGroups.size === 0 ? (
            <p className="mt-4 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300">
              No tasks fit into the available days. Adjust the dates or daily hours before trying again.
            </p>
          ) : (
            <ol className="mt-4 space-y-3">
              {[...taskGroups.entries()].map(([date, dayTasks]) => (
                <li key={date} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900">
                  <h3 className="font-semibold">{date}</h3>
                  <ul className="mt-3 space-y-2">
                    {dayTasks.map((task) => (
                      <li key={task.id} className="flex items-start justify-between gap-4 text-sm">
                        <span>{task.title}</span>
                        <span className="shrink-0 text-slate-500 dark:text-slate-400">{task.minutes} min</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900">
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}
