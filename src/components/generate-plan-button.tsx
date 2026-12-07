"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";

const generationResultSchema = z.object({
  warnings: z.array(z.string()),
  requiredStudyMinutes: z.number().int().nonnegative(),
  scheduledStudyMinutes: z.number().int().nonnegative(),
  availableStudyMinutes: z.number().int().nonnegative(),
  shortfallMinutes: z.number().int().nonnegative(),
  tasksCreated: z.number().int().nonnegative(),
});

export function GeneratePlanButton({ planId }: { planId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/plans/${planId}/generate`, {
        method: "POST",
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = z.object({ error: z.string() }).safeParse(result);
        setError(
          message.success
            ? message.data.error
            : "Your schedule could not be generated. Try again.",
        );
        return;
      }

      const validated = generationResultSchema.safeParse(result);
      if (!validated.success) {
        setError("The schedule was created, but the result could not be confirmed.");
        return;
      }
      router.push(`/plans/${planId}`);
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
        onClick={generate}
        disabled={busy}
        className="min-h-12 rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-60"
      >
        {busy ? "Building your schedule…" : "Generate study plan"}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
