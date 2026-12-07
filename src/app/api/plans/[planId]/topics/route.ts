import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const paramsSchema = z.object({ planId: z.uuid() });
const topicInputSchema = z.object({
  id: z.uuid().optional(),
  unitTitle: z.string().trim().max(160),
  name: z.string().trim().min(1).max(200),
  subtopics: z.array(z.string().trim().min(1).max(200)).max(30),
  difficulty: z.number().int().min(1).max(5),
  estimatedHours: z.number().positive().max(1000),
});
const bodySchema = z.object({
  topics: z.array(topicInputSchema).min(1).max(200),
});

type ExistingTopic = { id: string; frequency_count: number };

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ planId: string }> },
) {
  const { planId: rawPlanId } = await context.params;
  const params = paramsSchema.safeParse({ planId: rawPlanId });
  if (!params.success) return jsonError("A valid plan ID is required.", 400);

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return jsonError("Please log in to edit topics.", 401);

  const body: unknown = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? "Check the topic details and try again.",
      400,
    );
  }

  const { data: planData, error: planError } = await supabase
    .from("plans")
    .select("id, status")
    .eq("id", params.data.planId)
    .maybeSingle();
  if (planError || !planData) {
    if (planError) console.error("Could not load plan for topic update:", planError);
    return jsonError("This study plan could not be found.", 404);
  }
  if (planData.status !== "draft") {
    return jsonError("Topics can only be edited while the plan is a draft.", 409);
  }

  const { data: currentData, error: currentError } = await supabase
    .from("topics")
    .select("id, frequency_count")
    .eq("plan_id", params.data.planId);
  if (currentError) {
    console.error("Could not load current plan topics:", currentError);
    return jsonError("Current topics could not be loaded.", 500);
  }

  const existing = (currentData ?? []) as ExistingTopic[];
  const existingById = new Map(
    existing.map((topic) => [topic.id, topic.frequency_count]),
  );
  const submittedIds = parsed.data.topics.flatMap((topic) =>
    topic.id ? [topic.id] : [],
  );
  if (new Set(submittedIds).size !== submittedIds.length) {
    return jsonError("A topic was included more than once.", 400);
  }
  if (submittedIds.some((id) => !existingById.has(id))) {
    return jsonError("One or more topics do not belong to this plan.", 400);
  }

  const rows = parsed.data.topics.map((topic, sortOrder) => ({
    id: topic.id ?? crypto.randomUUID(),
    user_id: user.id,
    plan_id: params.data.planId,
    unit_title: topic.unitTitle,
    name: topic.name,
    subtopics: topic.subtopics,
    difficulty: topic.difficulty,
    estimated_hours: topic.estimatedHours,
    frequency_count: topic.id ? existingById.get(topic.id) ?? 0 : 0,
    sort_order: sortOrder,
  }));
  const { data: savedTopics, error: saveError } = await supabase
    .from("topics")
    .upsert(rows, { onConflict: "id" })
    .select(
      "id, unit_title, name, subtopics, difficulty, estimated_hours, frequency_count, sort_order",
    );
  if (saveError || !savedTopics) {
    console.error("Could not save edited topics:", saveError);
    return jsonError("Your topic changes could not be saved.", 500);
  }

  const removedIds = existing
    .map((topic) => topic.id)
    .filter((id) => !submittedIds.includes(id));
  if (removedIds.length > 0) {
    const { error: deleteError } = await supabase
      .from("topics")
      .delete()
      .eq("plan_id", params.data.planId)
      .eq("user_id", user.id)
      .in("id", removedIds);
    if (deleteError) {
      console.error("Could not remove deleted plan topics:", deleteError);
      return jsonError(
        "Topic changes were partly saved, but deleted topics remain. Please save again.",
        500,
      );
    }
  }

  return NextResponse.json({ topics: savedTopics });
}
