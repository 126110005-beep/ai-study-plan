import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type PlanExport = {
  id: string;
  name: string;
  subject: string;
  exam_date: string;
};

export type TaskExport = {
  id: string;
  scheduled_date: string;
  title: string;
  minutes: number;
};

function nextDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10).replaceAll("-", "");
}

function escapeCalendarText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function foldCalendarLine(line: string) {
  const chunks: string[] = [];
  let chunk = "";
  let byteLength = 0;
  for (const character of line) {
    const characterLength = new TextEncoder().encode(character).length;
    if (byteLength + characterLength > 75) {
      chunks.push(chunk);
      chunk = " ";
      byteLength = 1;
    }
    chunk += character;
    byteLength += characterLength;
  }
  chunks.push(chunk);
  return chunks.join("\r\n");
}

export function calendarFile(plan: PlanExport, tasks: TaskExport[]) {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StudyPilot//Study Plan//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  for (const task of tasks) {
    const date = task.scheduled_date.replaceAll("-", "");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${task.id}@studypilot`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${date}`,
      `DTEND;VALUE=DATE:${nextDate(task.scheduled_date)}`,
      `SUMMARY:${escapeCalendarText(task.title)}`,
      `DESCRIPTION:${escapeCalendarText(`${plan.name} · ${plan.subject} · ${task.minutes} minutes`)}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR", "");
  return lines.map(foldCalendarLine).join("\r\n");
}

function pdfSafeText(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^\x20-\x7e]/g, "?");
}

function wrapText(
  text: string,
  maxWidth: number,
  font: Awaited<ReturnType<PDFDocument["embedFont"]>>,
  size: number,
) {
  const words = pdfSafeText(text).split(/\s+/);
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [""];
}

export async function createPlanPdf(
  plan: PlanExport,
  tasks: TaskExport[],
  completedTaskIds: Set<string>,
) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pageSize: [number, number] = [612, 792];
  const margin = 48;
  let page = pdf.addPage(pageSize);
  let y = pageSize[1] - margin;
  const maxWidth = pageSize[0] - margin * 2;

  const drawText = (
    text: string,
    options: { font?: typeof regular; size?: number; color?: ReturnType<typeof rgb> } = {},
  ) => {
    const font = options.font ?? regular;
    const size = options.size ?? 10;
    const lines = wrapText(text, maxWidth, font, size);
    for (const line of lines) {
      if (y < margin + size + 8) {
        page = pdf.addPage(pageSize);
        y = pageSize[1] - margin;
      }
      page.drawText(line, {
        x: margin,
        y,
        size,
        font,
        color: options.color ?? rgb(0.12, 0.16, 0.25),
      });
      y -= size + 5;
    }
  };

  drawText(plan.name, { font: bold, size: 20 });
  y -= 3;
  drawText(`${plan.subject}  ·  Exam date: ${plan.exam_date}`, {
    size: 11,
    color: rgb(0.28, 0.32, 0.42),
  });
  y -= 15;

  let currentDate = "";
  for (const task of tasks) {
    if (currentDate !== task.scheduled_date) {
      currentDate = task.scheduled_date;
      y -= 8;
      drawText(currentDate, { font: bold, size: 12 });
    }
    const status = completedTaskIds.has(task.id) ? "[x]" : "[ ]";
    drawText(`${status} ${task.title} - ${task.minutes} min`, {
      size: 10,
    });
  }

  if (tasks.length === 0) {
    drawText("No schedule has been generated for this plan yet.");
  }
  return pdf.save();
}
