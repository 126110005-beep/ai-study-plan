import { notFound } from "next/navigation";
import { z } from "zod";
import { TopicReview } from "@/components/topic-review";
import { createClient } from "@/lib/supabase/server";

const paramsSchema = z.object({ planId: z.uuid() });

type TopicRow = {
  id: string;
  unit_title: string;
  name: string;
  subtopics: string[];
  difficulty: number;
  estimated_hours: number;
  frequency_count: number;
  sort_order: number;
};

export default async function TopicReviewPage({
  params,
}: {
  params: Promise<{ planId: string }>;
}) {
  const parsedParams = paramsSchema.safeParse(await params);
  if (!parsedParams.success) notFound();

  const supabase = await createClient();
  const [planResult, topicsResult] = await Promise.all([
    supabase
      .from("plans")
      .select("id, name, status")
      .eq("id", parsedParams.data.planId)
      .maybeSingle(),
    supabase
      .from("topics")
      .select(
        "id, unit_title, name, subtopics, difficulty, estimated_hours, frequency_count, sort_order",
      )
      .eq("plan_id", parsedParams.data.planId)
      .order("sort_order", { ascending: true }),
  ]);

  if (planResult.error || !planResult.data || topicsResult.error) {
    if (planResult.error) console.error("Could not open topic review:", planResult.error);
    if (topicsResult.error) console.error("Could not load plan topics:", topicsResult.error);
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl">
      <p className="text-sm font-medium text-indigo-600 dark:text-indigo-300">
        TOPIC REVIEW
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">
        Review topics for {planResult.data.name}
      </h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        Edit names, difficulty, and study time before generating your schedule.
      </p>
      {planResult.data.status !== "draft" ? (
        <p className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100">
          This plan is no longer a draft, so its topics cannot be changed here.
        </p>
      ) : (
        <div className="mt-8">
          <TopicReview
            planId={planResult.data.id}
            initialTopics={(topicsResult.data ?? []) as TopicRow[]}
          />
        </div>
      )}
    </div>
  );
}
