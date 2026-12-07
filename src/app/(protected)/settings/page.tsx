import { SettingsForm, type SettingsPlan } from "@/components/settings-form";
import { createClient } from "@/lib/supabase/server";

type ProfileRow = { display_name: string | null; timezone: string };
type ReminderRow = { enabled: boolean; local_time: string; timezone: string };
type PlanRow = { id: string; name: string };

export default async function SettingsPage() {
  const supabase = await createClient();
  const [profileResult, reminderResult, plansResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, timezone")
      .maybeSingle(),
    supabase
      .from("reminders")
      .select("enabled, local_time, timezone")
      .maybeSingle(),
    supabase.from("plans").select("id, name").order("created_at", { ascending: false }),
  ]);

  if (profileResult.error || reminderResult.error || plansResult.error) {
    console.error("Could not load settings:", {
      profile: profileResult.error,
      reminder: reminderResult.error,
      plans: plansResult.error,
    });
    return (
      <section
        role="alert"
        className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-900 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-100"
      >
        <h1 className="text-xl font-semibold">Settings couldn’t be loaded</h1>
        <p className="mt-2 text-sm">Refresh the page and try again.</p>
      </section>
    );
  }

  const profile = profileResult.data as ProfileRow | null;
  const reminder = reminderResult.data as ReminderRow | null;
  const plans = (plansResult.data ?? []) as PlanRow[];
  const initialPlans: SettingsPlan[] = plans.map((plan) => ({
    id: plan.id,
    name: plan.name,
  }));
  const localTime = reminder?.local_time.slice(0, 5) ?? "09:00";

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-sm font-medium text-indigo-600 dark:text-indigo-300">
        YOUR ACCOUNT
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Settings</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        Manage your profile, study reminders, and saved plans.
      </p>
      <SettingsForm
        initialDisplayName={profile?.display_name ?? ""}
        initialTimeZone={reminder?.timezone ?? profile?.timezone ?? "UTC"}
        initialReminderEnabled={reminder?.enabled ?? false}
        initialReminderTime={localTime}
        initialPlans={initialPlans}
      />
    </div>
  );
}
