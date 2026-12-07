import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { drainStorageCleanup } from "@/lib/storage-cleanup";
import { createClient } from "@/lib/supabase/server";

export async function DELETE() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json(
      { error: "Please log in again before deleting your account." },
      { status: 401 },
    );
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch (caught) {
    return NextResponse.json(
      {
        error:
          caught instanceof Error
            ? caught.message
            : "Account deletion is not configured on the server.",
      },
      { status: 503 },
    );
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("Could not delete user account:", error);
    return NextResponse.json(
      { error: "Your account could not be deleted. Please try again." },
      { status: 500 },
    );
  }

  let cleanupPending = false;
  try {
    for (let batch = 0; batch < 10; batch += 1) {
      const removed = await drainStorageCleanup(admin, 100);
      if (removed < 100) break;
    }
    const { count, error: countError } = await admin
      .from("storage_cleanup_queue")
      .select("id", { count: "exact", head: true });
    if (countError) throw countError;
    cleanupPending = (count ?? 0) > 0;
  } catch (caught) {
    cleanupPending = true;
    console.error("Account was deleted but PDF cleanup is pending:", caught);
  }

  return NextResponse.json({ deleted: true, cleanupPending });
}
