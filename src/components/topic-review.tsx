"use client";

import Link from "next/link";
import { useState } from "react";
import { z } from "zod";

type TopicRow = {
  id: string;
  unit_title: string;
  name: string;
  subtopics: string[];
  difficulty: number;
  estimated_hours: number;
  frequency_count: number;
  sort_order: number;
};

type EditableTopic = {
  localKey: string;
  id?: string;
  unitTitle: string;
  name: string;
  subtopics: string[];
  difficulty: number;
  estimatedHours: string;
  frequencyCount: number;
};

const topicRowSchema = z.object({
  id: z.uuid(),
  unit_title: z.string(),
  name: z.string(),
  subtopics: z.array(z.string()),
  difficulty: z.number().int().min(1).max(5),
  estimated_hours: z.coerce.number().positive(),
  frequency_count: z.number().int().nonnegative(),
  sort_order: z.number().int(),
});

const extractionResultSchema = z.object({
  topics: z.array(topicRowSchema),
  unreadablePapers: z.number().int().nonnegative(),
  paperWeightingApplied: z.boolean(),
});

const saveResultSchema = z.object({ topics: z.array(topicRowSchema) });

function toEditable(topic: TopicRow): EditableTopic {
  return {
    localKey: topic.id,
    id: topic.id,
    unitTitle: topic.unit_title,
    name: topic.name,
    subtopics: topic.subtopics,
    difficulty: topic.difficulty,
    estimatedHours: String(topic.estimated_hours),
    frequencyCount: topic.frequency_count,
  };
}

function getErrorMessage(result: unknown, fallback: string) {
  const parsed = z.object({ error: z.string() }).safeParse(result);
  return parsed.success ? parsed.data.error : fallback;
}

export function TopicReview({
  planId,
  initialTopics,
}: {
  planId: string;
  initialTopics: TopicRow[];
}) {
  const [topics, setTopics] = useState<EditableTopic[]>(() =>
    initialTopics.map(toEditable),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [unreadablePapers, setUnreadablePapers] = useState(0);

  async function extract() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/topics/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setError(
          getErrorMessage(
            result,
            "Topics could not be extracted. Please check the AI settings and try again.",
          ),
        );
        return;
      }

      const validated = extractionResultSchema.safeParse(result);
      if (!validated.success) {
        setError("The topic response could not be read. Please try again.");
        return;
      }
      setTopics(validated.data.topics.map(toEditable));
      setUnreadablePapers(validated.data.unreadablePapers);
      setMessage(`Extracted ${validated.data.topics.length} topics. Review them before continuing.`);
    } catch {
      setError("We couldn’t connect to StudyPilot. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  function addTopic() {
    setTopics((current) => [
      ...current,
      {
        localKey: crypto.randomUUID(),
        unitTitle: "",
        name: "",
        subtopics: [],
        difficulty: 3,
        estimatedHours: "1",
        frequencyCount: 0,
      },
    ]);
    setMessage("");
  }

  function updateTopic(
    localKey: string,
    changes: Partial<Omit<EditableTopic, "localKey" | "id">>,
  ) {
    setTopics((current) =>
      current.map((topic) =>
        topic.localKey === localKey ? { ...topic, ...changes } : topic,
      ),
    );
    setMessage("");
  }

  function removeTopic(localKey: string) {
    setTopics((current) =>
      current.filter((topic) => topic.localKey !== localKey),
    );
    setMessage("");
  }

  async function save() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/plans/${planId}/topics`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          topics: topics.map((topic) => ({
            ...(topic.id ? { id: topic.id } : {}),
            unitTitle: topic.unitTitle,
            name: topic.name,
            subtopics: topic.subtopics,
            difficulty: topic.difficulty,
            estimatedHours: Number(topic.estimatedHours),
          })),
        }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setError(getErrorMessage(result, "Your topic changes could not be saved."));
        return;
      }

      const validated = saveResultSchema.safeParse(result);
      if (!validated.success) {
        setError("The saved topics could not be confirmed. Refresh and check your changes.");
        return;
      }
      setTopics(validated.data.topics.map(toEditable));
      setMessage("Your topics are saved.");
    } catch {
      setError("We couldn’t connect to StudyPilot. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {unreadablePapers > 0 && (
        <p className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100">
          {unreadablePapers} past paper{unreadablePapers === 1 ? " was" : "s were"} scanned or had no selectable text, so topic frequency could not be counted for {unreadablePapers === 1 ? "it" : "them"}. Scanned papers need text that can be selected to be analyzed.
        </p>
      )}

      {topics.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-slate-900 sm:p-8">
          <h2 className="text-lg font-semibold">No topics to review yet</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
            Extract topics from the syllabus, or add them yourself if you prefer.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={extract}
              disabled={busy}
              className="min-h-11 rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? "Extracting topics…" : "Extract topics with AI"}
            </button>
            <button
              type="button"
              onClick={addTopic}
              disabled={busy}
              className="min-h-11 rounded-full border border-slate-300 px-5 text-sm font-semibold hover:bg-slate-100 disabled:opacity-60 dark:border-slate-600 dark:hover:bg-slate-800"
            >
              Add a topic manually
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {topics.length} topic{topics.length === 1 ? "" : "s"} · Frequency scores come from readable past papers.
            </p>
            <button
              type="button"
              onClick={addTopic}
              disabled={busy}
              className="min-h-10 rounded-full border border-slate-300 px-4 text-sm font-semibold hover:bg-slate-100 disabled:opacity-60 dark:border-slate-600 dark:hover:bg-slate-800"
            >
              + Add topic
            </button>
          </div>
          <ol className="space-y-4">
            {topics.map((topic, index) => (
              <li
                key={topic.localKey}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-4">
                  <h2 className="font-semibold">Topic {index + 1}</h2>
                  <button
                    type="button"
                    onClick={() => removeTopic(topic.localKey)}
                    disabled={busy}
                    className="text-sm font-medium text-red-700 hover:underline disabled:opacity-50 dark:text-red-300"
                    aria-label={`Delete topic ${index + 1}`}
                  >
                    Delete
                  </button>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Unit"
                    id={`${topic.localKey}-unit`}
                    value={topic.unitTitle}
                    onChange={(value) =>
                      updateTopic(topic.localKey, { unitTitle: value })
                    }
                  />
                  <Field
                    label="Topic name"
                    id={`${topic.localKey}-name`}
                    value={topic.name}
                    onChange={(value) =>
                      updateTopic(topic.localKey, { name: value })
                    }
                    required
                  />
                  <Field
                    label="Subtopics (comma-separated)"
                    id={`${topic.localKey}-subtopics`}
                    value={topic.subtopics.join(", ")}
                    onChange={(value) =>
                      updateTopic(topic.localKey, {
                        subtopics: value
                          .split(",")
                          .map((item) => item.trim())
                          .filter(Boolean),
                      })
                    }
                  />
                  <label className="block text-sm font-medium">
                    Difficulty
                    <select
                      value={topic.difficulty}
                      onChange={(event) =>
                        updateTopic(topic.localKey, {
                          difficulty: Number(event.target.value),
                        })
                      }
                      className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-transparent px-3 dark:border-slate-600"
                    >
                      {[1, 2, 3, 4, 5].map((value) => (
                        <option key={value} value={value}>
                          {value} of 5
                        </option>
                      ))}
                    </select>
                  </label>
                  <Field
                    label="Estimated study hours"
                    id={`${topic.localKey}-hours`}
                    value={topic.estimatedHours}
                    onChange={(value) =>
                      updateTopic(topic.localKey, { estimatedHours: value })
                    }
                    type="number"
                    min="0.1"
                    max="1000"
                    step="0.1"
                    required
                  />
                  <p className="self-end pb-2 text-sm text-slate-500 dark:text-slate-400">
                    Past paper frequency: {topic.frequencyCount}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-col-reverse justify-between gap-3 sm:flex-row">
            <Link
              href="/dashboard"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-slate-300 px-5 text-sm font-semibold hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
            >
              Back to dashboard
            </Link>
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="min-h-11 rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? "Saving topics…" : "Save reviewed topics"}
            </button>
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-400/10 dark:text-red-200">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200">
          {message}
        </p>
      )}
    </div>
  );
}

function Field({
  label,
  id,
  value,
  onChange,
  ...attributes
}: {
  label: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <label htmlFor={id} className="block text-sm font-medium">
      {label}
      <input
        {...attributes}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-transparent px-3 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-600"
      />
    </label>
  );
}
