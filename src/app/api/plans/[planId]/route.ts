import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { drainStorageCleanup } from "@/lib/storage-cleanup";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const paramsSchema = z.object({ planId: z.uuid() });

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function DELETE(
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
  if (authError || !user) return jsonError("Please log in to delete a plan.", 401);

  let admin;
  try {
    admin = createAdminClient();
  } catch (caught) {
    return jsonError(
      caught instanceof Error
        ? caught.message
        : "Plan deletion is not configured on the server.",
      503,
    );
  }

  const { data: plan, error: planError } = await supabase
    .from("plans")
    .select("id")
    .eq("id", params.data.planId)
    .maybeSingle();
  if (planError || !plan) {
    if (planError) console.error("Could not load plan for deletion:", planError);
    return jsonError("This study plan could not be found.", 404);
  }

  const { error: deleteError } = await supabase
    .from("plans")
    .delete()
    .eq("id", plan.id)
    .eq("user_id", user.id);
  if (deleteError) {
    console.error("Could not delete study plan:", deleteError);
    return jsonError("The study plan could not be deleted.", 500);
  }

  try {
    await drainStorageCleanup(admin);
  } catch (caught) {
    console.error("Study plan was deleted but PDF cleanup is pending:", caught);
    return NextResponse.json(
      {
        deleted: true,
        cleanupPending: true,
        message:
          "The plan was deleted. Its private PDFs are queued for the nightly cleanup job.",
      },
      { status: 200 },
    );
  }

  return NextResponse.json({ deleted: true, cleanupPending: false });
}
