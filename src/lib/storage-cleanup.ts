import type { SupabaseClient } from "@supabase/supabase-js";

type CleanupRow = { id: string; storage_path: string };

export async function drainStorageCleanup(
  supabase: SupabaseClient,
  limit = 50,
) {
  const { data, error: loadError } = await supabase
    .from("storage_cleanup_queue")
    .select("id, storage_path")
    .order("created_at", { ascending: true })
    .limit(limit);
  if (loadError) {
    console.error("Could not load queued storage cleanup:", loadError);
    throw new Error("Queued file cleanup could not be loaded.");
  }

  const rows = (data ?? []) as CleanupRow[];
  if (rows.length === 0) return 0;

  const { error: removeError } = await supabase.storage
    .from("study-documents")
    .remove(rows.map((row) => row.storage_path));
  if (removeError) {
    console.error("Could not remove queued study PDFs:", removeError);
    throw new Error("One or more uploaded PDFs could not be removed yet.");
  }

  const { error: deleteError } = await supabase
    .from("storage_cleanup_queue")
    .delete()
    .in(
      "id",
      rows.map((row) => row.id),
    );
  if (deleteError) {
    console.error("Could not clear storage cleanup queue:", deleteError);
    throw new Error("Removed PDFs could not be cleared from the cleanup queue.");
  }

  return rows.length;
}
