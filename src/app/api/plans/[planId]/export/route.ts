import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  calendarFile,
  createPlanPdf,
  type PlanExport,
  type TaskExport,
} from "@/lib/plan-exports";
import { createClient } from "@/lib/supabase/server";

const paramsSchema = z.object({ planId: z.uuid() });
const formatSchema = z.enum(["pdf", "ics"]);

type CompletionExport = { task_id: string };

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ planId: string }> },
) {
  const params = paramsSchema.safeParse(await context.params);
  if (!params.success) return errorResponse("A valid plan ID is required.", 400);
  const format = formatSchema.safeParse(request.nextUrl.searchParams.get("format"));
  if (!format.success) return errorResponse("Choose a PDF or ICS export.", 400);

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return errorResponse("Please log in to export a plan.", 401);

  const { data: planData, error: planError } = await supabase
    .from("plans")
    .select("id, name, subject, exam_date")
    .eq("id", params.data.planId)
    .maybeSingle();
  if (planError || !planData) {
    if (planError) console.error("Could not load plan for export:", planError);
    return errorResponse("This study plan could not be found.", 404);
  }

  const { data: taskData, error: taskError } = await supabase
    .from("plan_tasks")
    .select("id, scheduled_date, title, minutes")
    .eq("plan_id", planData.id)
    .order("scheduled_date", { ascending: true })
    .order("sort_order", { ascending: true });
  if (taskError) {
    console.error("Could not load plan tasks for export:", taskError);
    return errorResponse("The plan schedule could not be exported.", 500);
  }

  const plan = planData as PlanExport;
  const tasks = (taskData ?? []) as TaskExport[];
  if (format.data === "ics") {
    const content = calendarFile(plan, tasks);
    return new NextResponse(content, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${plan.id}.ics"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  let completedTaskIds = new Set<string>();
  if (tasks.length > 0) {
    const { data: completionData, error: completionError } = await supabase
      .from("task_completions")
      .select("task_id")
      .eq("plan_id", plan.id)
      .eq("is_complete", true);
    if (completionError) {
      console.error("Could not load task completion for PDF export:", completionError);
      return errorResponse("The plan’s progress could not be exported.", 500);
    }
    completedTaskIds = new Set(
      ((completionData ?? []) as CompletionExport[]).map((row) => row.task_id),
    );
  }

  try {
    const pdf = await createPlanPdf(plan, tasks, completedTaskIds);
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${plan.id}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (caught) {
    console.error("Could not create study plan PDF:", caught);
    return errorResponse("The PDF could not be created from this plan.", 500);
  }
}
