import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { rebalancePlan } from "@/lib/rebalance";
import { drainStorageCleanup } from "@/lib/storage-cleanup";
import { createAdminClient } from "@/lib/supabase/admin";

const duePlansSchema = z.array(
  z.object({
    plan_id: z.uuid(),
    user_id: z.uuid(),
    local_today: z.iso.date(),
  }),
);

function authorized(request: NextRequest) {
  const expectedSecret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization") ?? "";
  const providedSecret = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";
  if (!expectedSecret || !providedSecret) return false;

  const expected = Buffer.from(expectedSecret);
  const provided = Buffer.from(providedSecret);
  return (
    expected.length === provided.length &&
    timingSafeEqual(expected, provided)
  );
}

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured on the server." },
      { status: 503 },
    );
  }
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let supabase;
  try {
    supabase = createAdminClient();
  } catch (caught) {
    return NextResponse.json(
      {
        error:
          caught instanceof Error
            ? caught.message
            : "The nightly job is not configured.",
      },
      { status: 503 },
    );
  }

  let cleanupError: string | null = null;
  let filesRemoved = 0;
  try {
    filesRemoved = await drainStorageCleanup(supabase, 100);
  } catch (caught) {
    cleanupError =
      caught instanceof Error
        ? caught.message
        : "Queued PDF cleanup could not be completed.";
    console.error("Nightly PDF cleanup failed:", caught);
  }

  const { data, error } = await supabase.rpc("list_plans_with_missed_tasks", {
    p_limit: 20,
  });
  if (error) {
    console.error("Could not find missed plans for nightly rebalance:", error);
    return NextResponse.json(
      {
        error:
          "Nightly rebalancing could not start. Confirm the latest database migration is applied.",
      },
      { status: 500 },
    );
  }
  const parsed = duePlansSchema.safeParse(data);
  if (!parsed.success) {
    console.error("Nightly job returned invalid plan rows:", parsed.error);
    return NextResponse.json(
      { error: "Nightly job returned invalid plan data." },
      { status: 500 },
    );
  }

  const failures: string[] = [];
  let rebalanced = 0;
  for (const plan of parsed.data) {
    try {
      await rebalancePlan(
        supabase,
        plan.plan_id,
        plan.user_id,
        plan.local_today,
      );
      rebalanced += 1;
    } catch (caught) {
      console.error(`Nightly rebalance failed for plan ${plan.plan_id}:`, caught);
      failures.push(plan.plan_id);
    }
  }

  return NextResponse.json(
    {
      checked: parsed.data.length,
      rebalanced,
      failedPlanIds: failures,
      filesRemoved,
      cleanupError,
    },
    { status: failures.length > 0 || cleanupError ? 500 : 200 },
  );
}
