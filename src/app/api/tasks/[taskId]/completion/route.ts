import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const paramsSchema = z.object({ taskId: z.uuid() });
const bodySchema = z.object({ isComplete: z.boolean() });

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ taskId: string }> },
) {
  const parsedParams = paramsSchema.safeParse(await context.params);
  if (!parsedParams.success) return jsonError("A valid task ID is required.", 400);

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return jsonError("Please log in to update tasks.", 401);

  const body: unknown = await request.json().catch(() => null);
  const parsedBody = bodySchema.safeParse(body);
  if (!parsedBody.success) {
    return jsonError("Choose whether the task is complete.", 400);
  }

  const { data: task, error: taskError } = await supabase
    .from("plan_tasks")
    .select("id, plan_id")
    .eq("id", parsedParams.data.taskId)
    .maybeSingle();
  if (taskError || !task) {
    if (taskError) console.error("Could not load task completion target:", taskError);
    return jsonError("This task could not be found.", 404);
  }

  const { error: completionError } = await supabase
    .from("task_completions")
    .upsert(
      {
        user_id: user.id,
        plan_id: task.plan_id,
        task_id: task.id,
        is_complete: parsedBody.data.isComplete,
        completed_at: parsedBody.data.isComplete
          ? new Date().toISOString()
          : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "task_id" },
    );
  if (completionError) {
    console.error("Could not update task completion:", completionError);
    return jsonError("The task’s completion status could not be saved.", 500);
  }

  return NextResponse.json({ isComplete: parsedBody.data.isComplete });
}
