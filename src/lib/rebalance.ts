import type { SupabaseClient } from "@supabase/supabase-js";
import {
  planStudySchedule,
  type PlannerTopic,
  type PlannedTask,
  type StudyTaskType,
} from "@/lib/planner";

type PlanRow = {
  id: string;
  user_id: string;
  start_date: string;
  exam_date: string;
  daily_hours: number;
  days_off: number[];
  status: string;
};
type TopicRow = {
  id: string;
  name: string;
  difficulty: number;
  estimated_hours: number;
  frequency_count: number;
};
type TaskRow = {
  id: string;
  topic_id: string | null;
  scheduled_date: string;
  title: string;
  minutes: number;
  task_type: string;
};
type CompletionRow = { task_id: string };
type MoveDetail = {
  topicId: string;
  topicName: string;
  taskType: StudyTaskType;
  fromDate: string;
  toDate: string;
};

function isTaskType(value: string): value is StudyTaskType {
  return (
    value === "study" ||
    value === "spaced_revision" ||
    value === "final_revision"
  );
}

function weekday(date: string) {
  return new Intl.DateTimeFormat("en", {
    weekday: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function summarizeMoves(moves: MoveDetail[]) {
  if (moves.length === 0) return "";
  const grouped = new Map<string, number>();
  for (const move of moves) {
    const key = `${weekday(move.fromDate)}→${weekday(move.toDate)}`;
    grouped.set(key, (grouped.get(key) ?? 0) + 1);
  }
  const details = [...grouped.entries()]
    .slice(0, 5)
    .map(([days, count]) => {
      const [from, to] = days.split("→");
      return `${count} task${count === 1 ? "" : "s"} from ${from} to ${to}`;
    })
    .join("; ");
  const summary = `Moved ${moves.length} unfinished task${moves.length === 1 ? "" : "s"}: ${details}.`;
  return summary.length <= 500 ? summary : `${summary.slice(0, 497)}...`;
}

function findMoves(
  previousTasks: TaskRow[],
  nextTasks: PlannedTask[],
  topicNames: Map<string, string>,
) {
  const previousByKey = new Map<string, TaskRow[]>();
  const nextByKey = new Map<string, PlannedTask[]>();

  for (const task of previousTasks) {
    if (!task.topic_id || !isTaskType(task.task_type)) continue;
    const key = `${task.topic_id}:${task.task_type}`;
    const group = previousByKey.get(key) ?? [];
    group.push(task);
    previousByKey.set(key, group);
  }
  for (const task of nextTasks) {
    const key = `${task.topicId}:${task.type}`;
    const group = nextByKey.get(key) ?? [];
    group.push(task);
    nextByKey.set(key, group);
  }

  const moves: MoveDetail[] = [];
  for (const [key, previous] of previousByKey) {
    const next = nextByKey.get(key) ?? [];
    previous.sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
    next.sort((a, b) => a.date.localeCompare(b.date));
    const [topicId, rawType] = key.split(":");
    if (!isTaskType(rawType)) continue;
    for (let index = 0; index < Math.min(previous.length, next.length); index += 1) {
      const fromDate = previous[index].scheduled_date;
      const toDate = next[index].date;
      if (fromDate !== toDate) {
        moves.push({
          topicId,
          topicName: topicNames.get(topicId) ?? "Topic",
          taskType: rawType,
          fromDate,
          toDate,
        });
      }
    }
  }
  return moves;
}

export async function rebalancePlan(
  supabase: SupabaseClient,
  planId: string,
  userId: string,
  startDate: string,
) {
  const { data: planData, error: planError } = await supabase
    .from("plans")
    .select("id, user_id, start_date, exam_date, daily_hours, days_off, status")
    .eq("id", planId)
    .eq("user_id", userId)
    .maybeSingle();
  if (planError || !planData) {
    if (planError) console.error("Could not load plan to rebalance:", planError);
    throw new Error("This study plan could not be found.");
  }
  const plan = planData as PlanRow;
  if (plan.status !== "active") {
    throw new Error("Only generated study plans can be rebalanced.");
  }
  const effectiveStartDate =
    startDate < plan.start_date ? plan.start_date : startDate;

  const [topicsResult, tasksResult, completionsResult] = await Promise.all([
    supabase
      .from("topics")
      .select("id, name, difficulty, estimated_hours, frequency_count")
      .eq("plan_id", plan.id)
      .order("sort_order", { ascending: true }),
    supabase
      .from("plan_tasks")
      .select("id, topic_id, scheduled_date, title, minutes, task_type")
      .eq("plan_id", plan.id)
      .order("scheduled_date", { ascending: true }),
    supabase
      .from("task_completions")
      .select("task_id")
      .eq("plan_id", plan.id)
      .eq("is_complete", true),
  ]);
  if (topicsResult.error || tasksResult.error || completionsResult.error) {
    console.error("Could not load rebalance data:", {
      topics: topicsResult.error,
      tasks: tasksResult.error,
      completions: completionsResult.error,
    });
    throw new Error("The current schedule could not be loaded for rebalancing.");
  }

  const topics = (topicsResult.data ?? []) as TopicRow[];
  const tasks = (tasksResult.data ?? []) as TaskRow[];
  const completedIds = new Set(
    ((completionsResult.data ?? []) as CompletionRow[]).map(
      (completion) => completion.task_id,
    ),
  );
  const topicNames = new Map(topics.map((topic) => [topic.id, topic.name]));
  const plannerTopics: PlannerTopic[] = topics.map((topic) => ({
    id: topic.id,
    name: topic.name,
    difficulty: topic.difficulty,
    estimatedHours: topic.estimated_hours,
    frequencyCount: topic.frequency_count,
  }));
  const completedTasks: PlannedTask[] = tasks
    .filter((task) => completedIds.has(task.id))
    .flatMap((task) => {
      if (!isTaskType(task.task_type)) {
        throw new Error("The plan contains an unsupported task type.");
      }
      return [
        {
          id: task.id,
          topicId: task.topic_id ?? `deleted-topic:${task.id}`,
          topicName:
            (task.topic_id && topicNames.get(task.topic_id)) ??
            task.title.replace(/^(Study|Spaced review|Final review):\s*/, ""),
          date: task.scheduled_date,
          minutes: task.minutes,
          type: task.task_type,
          title: task.title,
        },
      ];
    });
  const pendingTasks = tasks.filter((task) => !completedIds.has(task.id));

  let schedule;
  try {
    schedule = planStudySchedule({
      topics: plannerTopics,
      startDate: effectiveStartDate,
      examDate: plan.exam_date,
      dailyHours: plan.daily_hours,
      daysOff: plan.days_off,
      completedTasks,
    });
  } catch (caught) {
    throw new Error(
      caught instanceof Error
        ? caught.message
        : "The remaining schedule could not be generated.",
    );
  }

  const newTasks = schedule.days.flatMap((day) => day.tasks);
  const moves = findMoves(pendingTasks, newTasks, topicNames);
  const summary =
    summarizeMoves(moves) ||
    `Rebalanced ${pendingTasks.length} unfinished task${pendingTasks.length === 1 ? "" : "s"} into ${newTasks.length} scheduled task${newTasks.length === 1 ? "" : "s"}.`;
  const details = moves.slice(0, 200);
  const taskPayload = newTasks.map((task) => ({
    topic_id: task.topicId,
    scheduled_date: task.date,
    title: task.title,
    minutes: task.minutes,
    task_type: task.type,
  }));

  const { error: saveError } = await supabase.rpc(
    "replace_incomplete_plan_schedule",
    {
      p_plan_id: plan.id,
      p_user_id: userId,
      p_start_date: effectiveStartDate,
      p_tasks: taskPayload,
      p_required_study_minutes: schedule.requiredStudyMinutes,
      p_scheduled_study_minutes: schedule.scheduledStudyMinutes,
      p_available_study_minutes: schedule.availableStudyMinutes,
      p_shortfall_minutes: schedule.shortfallMinutes,
      p_warnings: schedule.warnings,
      p_summary: summary,
      p_details: details,
    },
  );
  if (saveError) {
    console.error("Atomic schedule rebalance failed:", saveError);
    throw new Error(
      "The updated schedule could not be saved. Confirm the latest Supabase migration has been applied.",
    );
  }

  return {
    summary,
    movedTasks: moves.length,
    tasksCreated: newTasks.length,
    warnings: schedule.warnings,
    shortfallMinutes: schedule.shortfallMinutes,
  };
}
