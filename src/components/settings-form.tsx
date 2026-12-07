"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export type SettingsPlan = { id: string; name: string };

type Props = {
  initialDisplayName: string;
  initialTimeZone: string;
  initialReminderEnabled: boolean;
  initialReminderTime: string;
  initialPlans: SettingsPlan[];
};

const fieldClass =
  "mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";

export function SettingsForm({
  initialDisplayName,
  initialTimeZone,
  initialReminderEnabled,
  initialReminderTime,
  initialPlans,
}: Props) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [timeZone, setTimeZone] = useState(initialTimeZone);
  const [remindersEnabled, setRemindersEnabled] = useState(
    initialReminderEnabled,
  );
  const [reminderTime, setReminderTime] = useState(initialReminderTime);
  const [plans, setPlans] = useState(initialPlans);
  const [saving, setSaving] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          timeZone,
          remindersEnabled,
          reminderTime,
        }),
      });
      const payload: { error?: string } = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Settings could not be saved.");
        return;
      }
      setNotice("Your settings have been saved.");
      router.refresh();
    } catch {
      setError("A network error stopped your settings from being saved.");
    } finally {
      setSaving(false);
    }
  }

  async function deletePlan(plan: SettingsPlan) {
    if (
      !window.confirm(
        `Delete “${plan.name}” and its tasks and uploaded PDFs? This cannot be undone.`,
      )
    ) {
      return;
    }
    setBusyPlanId(plan.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/plans/${plan.id}`, {
        method: "DELETE",
      });
      const payload: {
        error?: string;
        cleanupPending?: boolean;
        message?: string;
      } = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "The plan could not be deleted.");
        return;
      }
      setPlans((current) => current.filter((item) => item.id !== plan.id));
      setNotice(
        payload.message ??
          (payload.cleanupPending
            ? "The plan was deleted; its private PDFs are queued for cleanup."
            : "The plan and its uploaded PDFs were deleted."),
      );
      router.refresh();
    } catch {
      setError("A network error stopped the plan from being deleted.");
    } finally {
      setBusyPlanId(null);
    }
  }

  async function deleteAccount() {
    if (
      !window.confirm(
        "Permanently delete your account, every study plan, and all uploaded PDFs? This cannot be undone.",
      )
    ) {
      return;
    }
    setDeletingAccount(true);
    setError("");
    try {
      const response = await fetch("/api/settings/account", {
        method: "DELETE",
      });
      const payload: { error?: string; cleanupPending?: boolean } =
        await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Your account could not be deleted.");
        setDeletingAccount(false);
        return;
      }
      router.replace("/account-deleted");
    } catch {
      setError("A network error stopped account deletion.");
      setDeletingAccount(false);
    }
  }

  function useBrowserTimeZone() {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (detected) setTimeZone(detected);
  }

  return (
    <div className="mt-8 space-y-6">
      <form
        onSubmit={saveSettings}
        className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900 sm:p-7"
      >
        <h2 className="text-lg font-semibold">Profile and reminders</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Display name
            <input
              className={fieldClass}
              maxLength={100}
              required
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </label>
          <div className="text-sm font-medium">
            Timezone (IANA)
            <div className="mt-1.5 flex gap-2">
              <input
                id="timezone"
                className={`${fieldClass} mt-0`}
                maxLength={64}
                placeholder="America/Los_Angeles"
                required
                value={timeZone}
                onChange={(event) => setTimeZone(event.target.value)}
                aria-label="Timezone (IANA)"
              />
              <button
                type="button"
                onClick={useBrowserTimeZone}
                className="shrink-0 rounded-xl border border-slate-300 px-3 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Use browser
              </button>
            </div>
          </div>
          <label className="text-sm font-medium">
            Reminder time
            <input
              className={fieldClass}
              type="time"
              required
              value={reminderTime}
              onChange={(event) => setReminderTime(event.target.value)}
            />
          </label>
          <label className="flex items-center gap-3 self-end rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
            <input
              checked={remindersEnabled}
              className="size-4 accent-indigo-600"
              type="checkbox"
              onChange={(event) => setRemindersEnabled(event.target.checked)}
            />
            <span>
              <span className="block font-medium">In-app daily reminder</span>
              <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                Shown on Today when you open StudyPilot after this time.
              </span>
            </span>
          </label>
        </div>
        <p className="mt-4 text-xs leading-5 text-slate-500 dark:text-slate-400">
          Reminders are in-app only. They appear when you visit Today after the
          selected time; no email or browser notification is sent.
        </p>
        <button
          className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={saving}
          type="submit"
        >
          {saving ? "Saving…" : "Save settings"}
        </button>
      </form>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900 sm:p-7">
        <h2 className="text-lg font-semibold">Study plans</h2>
        {plans.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            You don’t have any plans to delete.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {plans.map((plan) => (
              <li
                key={plan.id}
                className="flex items-center justify-between gap-4 py-3"
              >
                <span className="min-w-0 truncate text-sm font-medium">
                  {plan.name}
                </span>
                <button
                  className="min-h-10 shrink-0 rounded-full border border-red-300 px-4 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-400/30 dark:text-red-200 dark:hover:bg-red-400/10"
                  disabled={busyPlanId === plan.id}
                  onClick={() => void deletePlan(plan)}
                  type="button"
                >
                  {busyPlanId === plan.id ? "Deleting…" : "Delete"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-red-200 bg-white p-5 dark:border-red-400/20 dark:bg-slate-900 sm:p-7">
        <h2 className="text-lg font-semibold text-red-800 dark:text-red-200">
          Delete account
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
          Permanently remove your profile, plans, progress, and uploaded files.
          This action cannot be undone.
        </p>
        <button
          className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-red-700 px-5 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-60"
          disabled={deletingAccount}
          onClick={() => void deleteAccount()}
          type="button"
        >
          {deletingAccount ? "Deleting account…" : "Delete my account"}
        </button>
      </section>

      <div aria-live="polite">
        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-100"
          >
            {error}
          </p>
        ) : null}
        {notice ? (
          <p
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-100"
          >
            {notice}
          </p>
        ) : null}
      </div>
    </div>
  );
}
