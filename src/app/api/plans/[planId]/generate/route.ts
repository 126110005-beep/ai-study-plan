import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { planStudySchedule, type PlannerTopic } from "@/lib/planner";
import { createClient } from "@/lib/supabase/server";

const paramsSchema = z.object({ planId: z.uuid() });
const MAX_PLAN_DAYS = 366;

type PlanData = {
  id: string;
  start_date: string;
  exam_date: string;
  daily_hours: number;
  days_off: number[];
  status: string;
};

type TopicData = {
  id: string;
  name: string;
  difficulty: number;
  estimated_hours: number;
  frequency_count: number;
};

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ planId: string }> },
) {
  const parsedParams = paramsSchema.safeParse(await context.params);
  if (!parsedParams.success) return jsonError("A valid plan ID is required.", 400);

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return jsonError("Please log in to generate a plan.", 401);

  const { data: planData, error: planError } = await supabase
    .from("plans")
    .select("id, start_date, exam_date, daily_hours, days_off, status")
    .eq("id", parsedParams.data.planId)
    .maybeSingle();
  if (planError || !planData) {
    if (planError) console.error("Could not load plan for generation:", planError);
    return jsonError("This study plan could not be found.", 404);
  }
  const plan = planData as PlanData;
  if (plan.status !== "draft") {
    return jsonError("This plan has already been generated.", 409);
  }

  const { data: topicsData, error: topicsError } = await supabase
    .from("topics")
    .select("id, name, difficulty, estimated_hours, frequency_count")
    .eq("plan_id", plan.id)
    .order("sort_order", { ascending: true });
  if (topicsError) {
    console.error("Could not load topics for generation:", topicsError);
    return jsonError("Plan topics could not be loaded.", 500);
  }
  const topics = (topicsData ?? []) as TopicData[];
  if (topics.length === 0) {
    return jsonError("Add at least one topic before generating the schedule.", 422);
  }

  const startDate = new Date(`${plan.start_date}T00:00:00Z`);
  const examDate = new Date(`${plan.exam_date}T00:00:00Z`);
  const today = new Date();
  const todayUtc = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  );
  const effectiveStartDate =
    startDate < todayUtc ? todayUtc.toISOString().slice(0, 10) : plan.start_date;
  const planLengthDays = Math.ceil(
    (examDate.getTime() - Date.parse(`${effectiveStartDate}T00:00:00Z`)) /
      86_400_000,
  );
  if (planLengthDays > MAX_PLAN_DAYS) {
    return jsonError(
      "Study plans can cover up to 366 days. Move the start date closer to the exam.",
      400,
    );
  }

  let result: ReturnType<typeof planStudySchedule>;
  try {
    result = planStudySchedule({
      topics: topics.map(
        (topic): PlannerTopic => ({
          id: topic.id,
          name: topic.name,
          difficulty: topic.difficulty,
          estimatedHours: topic.estimated_hours,
          frequencyCount: topic.frequency_count,
        }),
      ),
      startDate: effectiveStartDate,
      examDate: plan.exam_date,
      dailyHours: plan.daily_hours,
      daysOff: plan.days_off,
    });
  } catch (caught) {
    return jsonError(
      caught instanceof Error
        ? caught.message
        : "The schedule could not be generated from these plan details.",
      422,
    );
  }

  const taskRows = result.days.flatMap((day) =>
    day.tasks.map((task, sortOrder) => ({
      user_id: user.id,
      plan_id: plan.id,
      topic_id: task.topicId,
      scheduled_date: task.date,
      title: task.title,
      minutes: task.minutes,
      task_type: task.type,
      sort_order: sortOrder,
    })),
  );

  const { data: claimedPlan, error: claimError } = await supabase
    .from("plans")
    .update({
      status: "active",
      required_study_minutes: result.requiredStudyMinutes,
      scheduled_study_minutes: result.scheduledStudyMinutes,
      available_study_minutes: result.availableStudyMinutes,
      shortfall_minutes: result.shortfallMinutes,
      planning_warnings: result.warnings,
      updated_at: new Date().toISOString(),
    })
    .eq("id", plan.id)
    .eq("status", "draft")
    .select("id")
    .maybeSingle();
  if (claimError || !claimedPlan) {
    if (claimError) console.error("Could not activate draft plan:", claimError);
    return jsonError("This plan has already been generated or is unavailable.", 409);
  }

  if (taskRows.length > 0) {
    const { error: tasksError } = await supabase
      .from("plan_tasks")
      .insert(taskRows);
    if (tasksError) {
      console.error("Could not save generated tasks:", tasksError);
      const { error: rollbackError } = await supabase
        .from("plans")
        .update({
          status: "draft",
          required_study_minutes: 0,
          scheduled_study_minutes: 0,
          available_study_minutes: 0,
          shortfall_minutes: 0,
          planning_warnings: [],
        })
        .eq("id", plan.id)
        .eq("user_id", user.id);
      if (rollbackError) {
        console.error("Could not restore draft after failed generation:", rollbackError);
      }
      return jsonError("The generated schedule could not be saved.", 500);
    }
  }

  return NextResponse.json({
    warnings: result.warnings,
    requiredStudyMinutes: result.requiredStudyMinutes,
    scheduledStudyMinutes: result.scheduledStudyMinutes,
    availableStudyMinutes: result.availableStudyMinutes,
    shortfallMinutes: result.shortfallMinutes,
    tasksCreated: taskRows.length,
  });
}
