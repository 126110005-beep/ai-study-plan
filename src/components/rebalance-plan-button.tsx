"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";

const resultSchema = z.object({
  summary: z.string(),
  movedTasks: z.number().int().nonnegative(),
  tasksCreated: z.number().int().nonnegative(),
  warnings: z.array(z.string()),
  shortfallMinutes: z.number().int().nonnegative(),
});

export function RebalancePlanButton({ planId }: { planId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function rebalance() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/plans/${planId}/rebalance`, {
        method: "POST",
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const parsed = z.object({ error: z.string() }).safeParse(payload);
        setError(
          parsed.success
            ? parsed.data.error
            : "Your schedule could not be rebalanced. Try again.",
        );
        return;
      }

      const result = resultSchema.safeParse(payload);
      if (!result.success) {
        setError("The updated schedule could not be confirmed. Refresh and try again.");
        return;
      }
      setMessage(result.data.summary);
      router.refresh();
    } catch {
      setError("We couldn’t connect to StudyPilot. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={rebalance}
        disabled={busy}
        className="min-h-10 rounded-full border border-indigo-600 px-4 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:cursor-wait disabled:opacity-60 dark:text-indigo-300 dark:hover:bg-indigo-400/10"
      >
        {busy ? "Rebalancing…" : "Re-balance my plan"}
      </button>
      {message && (
        <p role="status" className="mt-2 text-sm text-emerald-700 dark:text-emerald-300">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
