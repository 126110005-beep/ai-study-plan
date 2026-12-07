import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { dateInTimeZone, normalizeTimeZone } from "@/lib/progress";
import { rebalancePlan } from "@/lib/rebalance";
import { createClient } from "@/lib/supabase/server";

const paramsSchema = z.object({ planId: z.uuid() });
const responseSchema = z.object({
  summary: z.string(),
  movedTasks: z.number().int().nonnegative(),
  tasksCreated: z.number().int().nonnegative(),
  warnings: z.array(z.string()),
  shortfallMinutes: z.number().int().nonnegative(),
});

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ planId: string }> },
) {
  const params = paramsSchema.safeParse(await context.params);
  if (!params.success) return jsonError("A valid plan ID is required.", 400);

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return jsonError("Please log in to rebalance your plan.", 401);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Could not load timezone for plan rebalance:", profileError);
    return jsonError("Your timezone setting could not be loaded.", 500);
  }
  const timeZone = normalizeTimeZone(profile?.timezone ?? "UTC");
  const startDate = dateInTimeZone(new Date(), timeZone);

  try {
    const result = await rebalancePlan(
      supabase,
      params.data.planId,
      user.id,
      startDate,
    );
    const validated = responseSchema.safeParse(result);
    if (!validated.success) {
      console.error("Rebalance result did not match response schema:", validated.error);
      return jsonError("The updated schedule could not be confirmed.", 500);
    }
    return NextResponse.json(validated.data);
  } catch (caught) {
    const message =
      caught instanceof Error
        ? caught.message
        : "Your schedule could not be rebalanced.";
    return jsonError(message, 422);
  }
}
