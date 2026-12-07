import Link from "next/link";
import { InAppReminder } from "@/components/in-app-reminder";
import { TodayTaskList, type TodayTask } from "@/components/today-task-list";
import { dateInTimeZone, normalizeTimeZone } from "@/lib/progress";
import { createClient } from "@/lib/supabase/server";

type ProfileRow = { timezone: string };
type TaskRow = {
  id: string;
  plan_id: string;
  scheduled_date: string;
  title: string;
  minutes: number;
  sort_order: number;
};
type PlanRow = { id: string; name: string };
type CompletionRow = { task_id: string; is_complete: boolean };
type ReminderRow = { enabled: boolean; local_time: string; timezone: string };

export default async function TodayPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return <p role="alert">Please log in to view your study tasks.</p>;
  }

  const [profileResult, tasksResult, plansResult, reminderResult] = await Promise.all([
    supabase.from("profiles").select("timezone").eq("id", user.id).maybeSingle(),
    supabase
      .from("plan_tasks")
      .select("id, plan_id, scheduled_date, title, minutes, sort_order")
      .order("scheduled_date", { ascending: true })
      .order("sort_order", { ascending: true }),
    supabase.from("plans").select("id, name"),
    supabase
      .from("reminders")
      .select("enabled, local_time, timezone")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);
  if (
    profileResult.error ||
    tasksResult.error ||
    plansResult.error ||
    reminderResult.error
  ) {
    console.error("Could not load Today view data:", {
      profile: profileResult.error,
      tasks: tasksResult.error,
      plans: plansResult.error,
      reminder: reminderResult.error,
    });
    return (
      <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-900 dark:bg-red-400/10 dark:text-red-100">
        Today’s study tasks could not be loaded. Refresh and try again.
      </p>
    );
  }

  const timeZone = normalizeTimeZone(
    (profileResult.data as ProfileRow | null)?.timezone ?? "UTC",
  );
  const reminder = reminderResult.data as ReminderRow | null;
  const today = dateInTimeZone(new Date(), timeZone);
  const allTasks = (tasksResult.data ?? []) as TaskRow[];
  const planNames = new Map(
    ((plansResult.data ?? []) as PlanRow[]).map((plan) => [plan.id, plan.name]),
  );
  const { data: completionData, error: completionError } = await supabase
    .from("task_completions")
    .select("task_id, is_complete")
    .eq("is_complete", true);
  if (completionError) {
    console.error("Could not load Today view completion data:", completionError);
    return (
      <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-900 dark:bg-red-400/10 dark:text-red-100">
        Task progress could not be loaded. Refresh and try again.
      </p>
    );
  }

  const completions = (completionData ?? []) as CompletionRow[];
  const completeIds = new Set(completions.map((completion) => completion.task_id));
  const todayTasks: TodayTask[] = allTasks
    .filter((task) => task.scheduled_date === today)
    .map((task) => ({
      id: task.id,
      planId: task.plan_id,
      planName: planNames.get(task.plan_id) ?? "Study plan",
      title: task.title,
      minutes: task.minutes,
      isComplete: completeIds.has(task.id),
    }));

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-sm font-medium text-indigo-600 dark:text-indigo-300">
        {new Intl.DateTimeFormat("en", {
          weekday: "long",
          month: "long",
          day: "numeric",
          timeZone,
        }).format(new Date())}
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Today</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        Complete the next small step and keep your momentum.
      </p>

      <InAppReminder
        enabled={reminder?.enabled ?? false}
        reminderTime={reminder?.local_time.slice(0, 5) ?? "09:00"}
        timeZone={normalizeTimeZone(reminder?.timezone ?? timeZone)}
        hasIncompleteTasks={todayTasks.some((task) => !task.isComplete)}
      />

      {todayTasks.length === 0 && (plansResult.data ?? []).length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-lg font-semibold">Create your first study plan</h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Your daily tasks will appear here after you generate a plan.
          </p>
          <Link
            href="/plans/new"
            className="mt-5 inline-flex min-h-11 items-center rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Create a study plan
          </Link>
        </div>
      ) : (
        <div id="today-tasks" className="mt-8">
          <TodayTaskList
            initialTasks={todayTasks}
            totalTasks={allTasks.length}
            initialCompletedCount={completeIds.size}
          />
        </div>
      )}
    </div>
  );
}
