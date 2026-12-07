import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

type PlanSummary = {
  id: string;
  name: string;
  subject: string;
  exam_date: string;
  status: "draft" | "active" | "completed" | "archived";
};

function daysUntil(date: string) {
  const exam = Date.parse(`${date}T00:00:00Z`);
  const today = new Date();
  const todayUtc = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  return Math.ceil((exam - todayUtc) / 86_400_000);
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("plans")
    .select("id, name, subject, exam_date, status")
    .order("exam_date", { ascending: true });

  if (error) {
    console.error("Could not load dashboard plans:", error);
    return (
      <section role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-900 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-100">
        <h1 className="text-xl font-semibold">Your plans couldn’t be loaded</h1>
        <p className="mt-2 text-sm">Refresh the page. If this keeps happening, check your connection and try again.</p>
      </section>
    );
  }

  const plans = (data ?? []) as PlanSummary[];
  const activePlans = plans.filter((plan) => plan.status === "active");

  return (
    <div>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-indigo-600 dark:text-indigo-300">
            YOUR STUDY SPACE
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-2 text-slate-600 dark:text-slate-300">
            Keep your next exam and study plan in view.
          </p>
        </div>
        <Link
          href="/plans/new"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          Create a study plan
        </Link>
      </div>

      <section aria-label="Study plan summary" className="mt-8 grid gap-4 sm:grid-cols-3">
        <SummaryCard label="Total plans" value={plans.length.toString()} />
        <SummaryCard label="Active plans" value={activePlans.length.toString()} />
        <SummaryCard
          label="Next exam"
          value={
            plans.length
              ? `${Math.max(0, daysUntil(plans[0].exam_date))} days`
              : "—"
          }
        />
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Your plans</h2>
        {plans.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
            <h3 className="text-lg font-semibold">No study plans yet</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600 dark:text-slate-300">
              Create a plan with your syllabus, exam date, and available study time to get started.
            </p>
            <Link
              href="/plans/new"
              className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full border border-indigo-600 px-5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-400/10"
            >
              Create your first plan
            </Link>
          </div>
        ) : (
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {plans.map((plan) => (
              <li key={plan.id}>
                <Link
                  href={`/plans/${plan.id}`}
                  className="block rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-md dark:border-white/10 dark:bg-slate-900 dark:hover:border-indigo-400/40"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-indigo-600 dark:text-indigo-300">
                        {plan.subject}
                      </p>
                      <h3 className="mt-1 text-lg font-semibold">{plan.name}</h3>
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {plan.status}
                    </span>
                  </div>
                  <p className="mt-5 text-sm text-slate-600 dark:text-slate-300">
                    Exam in {Math.max(0, daysUntil(plan.exam_date))} days
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900">
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}
