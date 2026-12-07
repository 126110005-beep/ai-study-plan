import Link from "next/link";

export function PlanExportButtons({ planId }: { planId: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link
        href={`/api/plans/${planId}/export?format=pdf`}
        className="inline-flex min-h-10 items-center rounded-full border border-slate-300 px-4 text-sm font-medium hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
      >
        Download PDF
      </Link>
      <Link
        href={`/api/plans/${planId}/export?format=ics`}
        className="inline-flex min-h-10 items-center rounded-full border border-slate-300 px-4 text-sm font-medium hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
      >
        Download .ics
      </Link>
    </div>
  );
}
