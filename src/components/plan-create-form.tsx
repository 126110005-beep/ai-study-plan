"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

const weekDays = [
  ["0", "Sunday"],
  ["1", "Monday"],
  ["2", "Tuesday"],
  ["3", "Wednesday"],
  ["4", "Thursday"],
  ["5", "Friday"],
  ["6", "Saturday"],
];

export function PlanCreateForm() {
  const router = useRouter();
  const syllabusTextRef = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const form = event.currentTarget;
    const formData = new FormData(form);
    const syllabusFile = formData.get("syllabusFile");
    const papers = formData
      .getAll("pastPapers")
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);

    if (syllabusFile instanceof File && syllabusFile.size > 5 * 1024 * 1024) {
      setError("The syllabus PDF must be 5 MB or smaller.");
      return;
    }
    if (papers.length > 5) {
      setError("Choose no more than 5 past question papers.");
      return;
    }
    if (papers.some((file) => file.size > 5 * 1024 * 1024)) {
      setError("Each past question paper must be 5 MB or smaller.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/plans", {
        method: "POST",
        body: formData,
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Your plan could not be created. Check your details and try again.";
        setError(message);
        if (
          typeof result === "object" &&
          result !== null &&
          "code" in result &&
          result.code === "syllabus_text_required"
        ) {
          syllabusTextRef.current?.focus();
        }
        return;
      }

      if (
        typeof result !== "object" ||
        result === null ||
        !("planId" in result) ||
        typeof result.planId !== "string"
      ) {
        setError("The plan was saved, but its review page could not be opened.");
        return;
      }
      router.push(`/plans/${result.planId}/topics`);
      router.refresh();
    } catch {
      setError("We couldn’t connect to StudyPilot. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900 sm:p-7">
        <h2 className="text-lg font-semibold">Plan details</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Plan name
            <input
              name="name"
              required
              maxLength={120}
              placeholder="e.g. Final exam preparation"
              className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-transparent px-3.5 text-base outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-600"
            />
          </label>
          <label className="block text-sm font-medium">
            Subject or course
            <input
              name="subject"
              required
              maxLength={160}
              placeholder="e.g. Biology 101"
              className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-transparent px-3.5 text-base outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-600"
            />
          </label>
          <label className="block text-sm font-medium">
            Start date
            <input
              type="date"
              name="startDate"
              required
              className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-transparent px-3.5 text-base outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-600"
            />
          </label>
          <label className="block text-sm font-medium">
            Exam date
            <input
              type="date"
              name="examDate"
              required
              className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-transparent px-3.5 text-base outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-600"
            />
          </label>
          <label className="block text-sm font-medium sm:col-span-2">
            Daily study hours
            <input
              type="number"
              name="dailyHours"
              required
              min="0.1"
              max="24"
              step="0.1"
              inputMode="decimal"
              placeholder="2"
              className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-transparent px-3.5 text-base outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-600 sm:max-w-xs"
            />
          </label>
        </div>
        <fieldset className="mt-6">
          <legend className="text-sm font-medium">Days off</legend>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Select days you do not want scheduled for study.
          </p>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-3">
            {weekDays.map(([value, label]) => (
              <label key={value} className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="daysOff"
                  value={value}
                  className="size-4 rounded border-slate-300 accent-indigo-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900 sm:p-7">
        <h2 className="text-lg font-semibold">Syllabus</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
          Upload a PDF up to 5 MB, or paste your syllabus text. If the PDF is scanned, you can paste the text here instead.
        </p>
        <label className="mt-5 block text-sm font-medium">
          Syllabus PDF
          <input
            type="file"
            name="syllabusFile"
            accept="application/pdf,.pdf"
            className="mt-2 block w-full cursor-pointer rounded-xl border border-slate-300 p-3 text-sm file:mr-4 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-4 file:py-2 file:font-semibold file:text-indigo-700 dark:border-slate-600 dark:file:bg-indigo-400/10 dark:file:text-indigo-200"
          />
        </label>
        <label className="mt-5 block text-sm font-medium">
          Or paste syllabus text
          <textarea
            ref={syllabusTextRef}
            name="syllabusText"
            rows={8}
            maxLength={100000}
            placeholder="Paste course units, topics, learning outcomes, or other syllabus text…"
            className="mt-2 w-full rounded-xl border border-slate-300 bg-transparent px-3.5 py-3 text-base outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-600"
          />
        </label>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900 sm:p-7">
        <h2 className="text-lg font-semibold">Past question papers (optional)</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
          Add up to 5 PDFs. StudyPilot uses readable question text to estimate topic frequency.
        </p>
        <label className="mt-5 block text-sm font-medium">
          Past papers
          <input
            type="file"
            name="pastPapers"
            accept="application/pdf,.pdf"
            multiple
            className="mt-2 block w-full cursor-pointer rounded-xl border border-slate-300 p-3 text-sm file:mr-4 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-4 file:py-2 file:font-semibold file:text-indigo-700 dark:border-slate-600 dark:file:bg-indigo-400/10 dark:file:text-indigo-200"
          />
        </label>
      </section>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-400/10 dark:text-red-200">
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse justify-between gap-3 sm:flex-row">
        <Link
          href="/dashboard"
          className="inline-flex min-h-12 items-center justify-center rounded-full border border-slate-300 px-5 text-sm font-semibold hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          {busy ? "Creating plan…" : "Create plan and review topics"}
        </button>
      </div>
    </form>
  );
}
