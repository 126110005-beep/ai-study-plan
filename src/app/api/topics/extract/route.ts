import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  AIConfigurationError,
  AIResponseError,
  analyzePaperFrequencies,
  extractTopics,
} from "@/lib/ai";
import { createClient } from "@/lib/supabase/server";

const requestSchema = z.object({ planId: z.uuid() });
const MAX_AI_TEXT = 100_000;

type PlanData = { id: string; status: string; syllabus_text: string };
type PaperData = { extracted_text: string | null; extraction_status: string };

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return jsonError("Please log in to extract topics.", 401);

  const body: unknown = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("A valid plan ID is required.", 400);
  }

  const { data: planData, error: planError } = await supabase
    .from("plans")
    .select("id, status, syllabus_text")
    .eq("id", parsed.data.planId)
    .maybeSingle();
  if (planError || !planData) {
    if (planError) console.error("Could not load plan for extraction:", planError);
    return jsonError("This study plan could not be found.", 404);
  }

  const plan = planData as PlanData;
  if (plan.status !== "draft") {
    return jsonError("Topics can only be extracted while the plan is a draft.", 409);
  }
  if (!plan.syllabus_text.trim()) {
    return jsonError("Add syllabus text before extracting topics.", 422);
  }
  if (plan.syllabus_text.length > MAX_AI_TEXT) {
    return jsonError(
      "This syllabus is too long for topic extraction. Shorten it to 100,000 characters or fewer and try again.",
      413,
    );
  }

  const { data: existingTopics, error: topicsError } = await supabase
    .from("topics")
    .select("id")
    .eq("plan_id", plan.id)
    .limit(1);
  if (topicsError) {
    console.error("Could not check existing plan topics:", topicsError);
    return jsonError("Topics could not be loaded. Please try again.", 500);
  }
  if (existingTopics && existingTopics.length > 0) {
    return jsonError("Topics have already been extracted. Review the saved topics.", 409);
  }

  const { data: allowed, error: quotaError } = await supabase.rpc(
    "consume_ai_request",
  );
  if (quotaError) {
    console.error("Could not check AI request limit:", quotaError);
    return jsonError(
      "AI topic extraction is not ready yet. Confirm the Supabase database migration has been applied.",
      503,
    );
  }
  if (allowed !== true) {
    return jsonError(
      "You’ve reached today’s AI limit of 20 requests. Try again tomorrow.",
      429,
    );
  }

  const { data: papersData, error: papersError } = await supabase
    .from("documents")
    .select("extracted_text, extraction_status")
    .eq("plan_id", plan.id)
    .eq("document_type", "past_paper");
  if (papersError) {
    console.error("Could not load past paper text:", papersError);
    return jsonError("Past question papers could not be read.", 500);
  }
  const papers = (papersData ?? []) as PaperData[];
  const readablePapers = papers
    .map((paper) => paper.extracted_text?.trim() ?? "")
    .filter(Boolean)
    .map((text) => text.slice(0, 20_000));
  const unreadablePapers = papers.filter(
    (paper) => !paper.extracted_text?.trim(),
  ).length;

  try {
    const extraction = await extractTopics(plan.syllabus_text);
    const extracted = extraction.units.flatMap((unit) =>
      unit.topics.map((topic) => ({
        unitTitle: unit.title,
        name: topic.name,
        subtopics: topic.subtopics,
        difficulty: topic.difficulty,
        estimatedHours: topic.estimatedHours,
        frequencyCount: 0,
      })),
    );
    if (extracted.length === 0) {
      return jsonError(
        "No study topics were found. Add more syllabus detail and try again.",
        422,
      );
    }

    if (readablePapers.length > 0) {
      const frequencies = await analyzePaperFrequencies(
        extracted.map((topic) => topic.name),
        readablePapers,
      );
      const frequencyByName = new Map(
        frequencies.frequencies.map((item) => [
          item.topicName.trim().toLocaleLowerCase(),
          item.frequencyCount,
        ]),
      );
      extracted.forEach((topic) => {
        topic.frequencyCount =
          frequencyByName.get(topic.name.trim().toLocaleLowerCase()) ?? 0;
      });
    }

    const topicRows = extracted.map((topic, sortOrder) => ({
      user_id: user.id,
      plan_id: plan.id,
      unit_title: topic.unitTitle,
      name: topic.name,
      subtopics: topic.subtopics,
      difficulty: topic.difficulty,
      estimated_hours: topic.estimatedHours,
      frequency_count: topic.frequencyCount,
      sort_order: sortOrder,
    }));
    const { data: savedTopics, error: saveError } = await supabase
      .from("topics")
      .insert(topicRows)
      .select(
        "id, unit_title, name, subtopics, difficulty, estimated_hours, frequency_count, sort_order",
      );

    if (saveError || !savedTopics) {
      console.error("Could not save extracted topics:", saveError);
      return jsonError("The extracted topics could not be saved.", 500);
    }

    return NextResponse.json({
      topics: savedTopics,
      unreadablePapers,
      paperWeightingApplied: readablePapers.length > 0,
    });
  } catch (caught) {
    if (caught instanceof AIConfigurationError) {
      return jsonError(caught.message, 503);
    }
    if (caught instanceof AIResponseError) {
      return jsonError(caught.message, 502);
    }
    console.error("AI topic extraction failed:", caught);
    return jsonError(
      "Topic extraction failed. Check your AI configuration and try again.",
      502,
    );
  }
}
