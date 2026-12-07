import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { calendarFile, createPlanPdf } from "../src/lib/plan-exports";

const plan = {
  id: "plan-1",
  name: "Biology",
  subject: "Cell science",
  exam_date: "2026-07-20",
};

const tasks = [
  {
    id: "task-1",
    scheduled_date: "2026-07-18",
    title: "Cells, membranes; and transport\\review",
    minutes: 45,
  },
];

describe("plan exports", () => {
  it("writes escaped all-day calendar events", () => {
    const calendar = calendarFile(plan, tasks);

    expect(calendar).toContain("DTSTART;VALUE=DATE:20260718");
    expect(calendar).toContain("DTEND;VALUE=DATE:20260719");
    expect(calendar).toContain(
      "SUMMARY:Cells\\, membranes\\; and transport\\\\review",
    );
    expect(calendar).toContain("END:VCALENDAR\r\n");
    expect(
      calendar
        .split("\r\n")
        .every((line) => new TextEncoder().encode(line).length <= 75),
    ).toBe(true);
  });

  it("creates a readable PDF document", async () => {
    const bytes = await createPlanPdf(plan, tasks, new Set(["task-1"]));
    const pdf = await PDFDocument.load(bytes);

    expect(pdf.getPageCount()).toBe(1);
    expect(new TextDecoder().decode(bytes.slice(0, 8))).toBe("%PDF-1.7");
  });
});
