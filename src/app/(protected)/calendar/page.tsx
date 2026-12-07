import Link from "next/link";
import {
  CalendarView,
  type CalendarEvent,
} from "@/components/calendar-view";
import { dateInTimeZone, normalizeTimeZone } from "@/lib/progress";
import { createClient } from "@/lib/supabase/server";

type ProfileRow = { timezone: string };
type PlanRow = { id: string; name: string };
type TaskRow = {
  id: string;
  plan_id: string;
  scheduled_date: string;
  title: string;
  minutes: number;
};
type CompletionRow = { task_id: string };

export default async function CalendarPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return <p role="alert">Please log in to view your calendar.</p>;

  const [profileResult, plansResult, tasksResult, completionsResult] =
    await Promise.all([
      supabase.from("profiles").select("timezone").eq("id", user.id).maybeSingle(),
      supabase.from("plans").select("id, name"),
      supabase
        .from("plan_tasks")
        .select("id, plan_id, scheduled_date, title, minutes")
        .order("scheduled_date", { ascending: true }),
      supabase
        .from("task_completions")
        .select("task_id")
        .eq("is_complete", true),
    ]);

  if (
    profileResult.error ||
    plansResult.error ||
    tasksResult.error ||
    completionsResult.error
  ) {
    console.error("Could not load calendar data:", {
      profile: profileResult.error,
      plans: plansResult.error,
      tasks: tasksResult.error,
      completions: completionsResult.error,
    });
    return (
      <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-900 dark:bg-red-400/10 dark:text-red-100">
        Your calendar could not be loaded. Refresh and try again.
      </p>
    );
  }

  const plans = (plansResult.data ?? []) as PlanRow[];
  if (plans.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
        <h1 className="text-2xl font-semibold">Your calendar is ready</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Create a study plan to see its daily tasks here.
        </p>
        <Link
          href="/plans/new"
          className="mt-5 inline-flex min-h-11 items-center rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          Create a study plan
        </Link>
      </div>
    );
  }

  const planNames = new Map(plans.map((plan) => [plan.id, plan.name]));
  const completedIds = new Set(
    ((completionsResult.data ?? []) as CompletionRow[]).map(
      (completion) => completion.task_id,
    ),
  );
  const events: CalendarEvent[] = (
    (tasksResult.data ?? []) as TaskRow[]
  ).map((task) => ({
    id: task.id,
    planId: task.plan_id,
    planName: planNames.get(task.plan_id) ?? "Study plan",
    date: task.scheduled_date,
    title: task.title,
    minutes: task.minutes,
    isComplete: completedIds.has(task.id),
  }));
  const timeZone = normalizeTimeZone(
    (profileResult.data as ProfileRow | null)?.timezone ?? "UTC",
  );
  const today = dateInTimeZone(new Date(), timeZone);

  return (
    <div>
      <p className="text-sm font-medium text-indigo-600 dark:text-indigo-300">
        YOUR SCHEDULE
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Calendar</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        See completed, missed, and upcoming study tasks across your plans.
      </p>
      <div className="mt-8">
        <CalendarView events={events} today={today} />
      </div>
    </div>
  );
}
