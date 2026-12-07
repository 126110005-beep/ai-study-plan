import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const timeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Choose a valid IANA timezone, such as America/Los_Angeles.");

const settingsSchema = z.object({
  displayName: z.string().trim().min(1).max(100),
  timeZone: timeZoneSchema,
  remindersEnabled: z.boolean(),
  reminderTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
});

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function PATCH(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return jsonError("Please log in to update settings.", 401);

  const body: unknown = await request.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? "Check your settings and try again.",
      400,
    );
  }

  const { error } = await supabase.rpc("update_user_settings", {
    p_display_name: parsed.data.displayName,
    p_timezone: parsed.data.timeZone,
    p_reminders_enabled: parsed.data.remindersEnabled,
    p_reminder_time: parsed.data.reminderTime,
  });
  if (error) {
    console.error("Could not save user settings:", error);
    return jsonError(
      "Settings could not be saved. Confirm the latest Supabase migration has been applied.",
      500,
    );
  }

  return NextResponse.json({ saved: true });
}
