import { PlanCreateForm } from "@/components/plan-create-form";

export default function NewPlanPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-sm font-medium text-indigo-600 dark:text-indigo-300">
        NEW STUDY PLAN
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">
        Start with the exam details
      </h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        StudyPilot will extract topics for you to review before scheduling anything.
      </p>
      <div className="mt-8">
        <PlanCreateForm />
      </div>
    </div>
  );
}
