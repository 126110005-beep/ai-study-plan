import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { extractPdfText, isPdfHeader, MAX_PDF_BYTES } from "@/lib/pdf";
import { createClient } from "@/lib/supabase/server";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsedDate = new Date(`${value}T00:00:00Z`);
    return (
      Number.isFinite(parsedDate.getTime()) &&
      parsedDate.toISOString().slice(0, 10) === value
    );
  });

const planFormSchema = z.object({
  name: z.string().trim().min(1).max(120),
  subject: z.string().trim().min(1).max(160),
  startDate: dateSchema,
  examDate: dateSchema,
  dailyHours: z.coerce.number().positive().max(24),
  daysOff: z.array(z.coerce.number().int().min(0).max(6)).max(7),
  syllabusText: z.string().trim().max(100_000),
});

const pdfFileSchema = z
  .instanceof(File)
  .refine((file) => file.size > 0, "Choose a non-empty PDF.")
  .refine(
    (file) => file.size <= MAX_PDF_BYTES,
    "Each PDF must be 5 MB or smaller.",
  )
  .refine(
    (file) => file.type === "application/pdf",
    "Only PDF files are supported.",
  )
  .refine(
    (file) => file.name.toLowerCase().endsWith(".pdf"),
    "The selected file must have a .pdf extension.",
  );

type PreparedDocument = {
  file: File;
  documentType: "syllabus" | "past_paper";
  extractedText: string;
  extractionStatus: "extracted" | "needs_text";
};

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

async function validateAndExtractPdf(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isPdfHeader(bytes)) {
    throw new Error("The selected file is not a valid PDF.");
  }
  return { bytes, text: await extractPdfText(bytes) };
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return jsonError("Please log in to create a plan.", 401);

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("The submitted form could not be read.", 400);
  }

  const syllabusValue = formData.get("syllabusFile");
  if (typeof syllabusValue === "string" && syllabusValue.trim()) {
    return jsonError("The syllabus must be uploaded as a PDF file.", 400);
  }
  const syllabusFile =
    syllabusValue instanceof File && syllabusValue.size > 0
      ? syllabusValue
      : undefined;
  const pastPaperEntries = formData.getAll("pastPapers");
  if (
    pastPaperEntries.some(
      (value) => typeof value !== "string" && !(value instanceof File),
    ) ||
    pastPaperEntries.some((value) => typeof value === "string" && value.trim())
  ) {
    return jsonError("Past question papers must be uploaded as PDF files.", 400);
  }
  const pastPaperFiles = pastPaperEntries
    .filter((value): value is File => value instanceof File && value.size > 0);

  const parsed = planFormSchema.safeParse({
    name: formData.get("name"),
    subject: formData.get("subject"),
    startDate: formData.get("startDate"),
    examDate: formData.get("examDate"),
    dailyHours: formData.get("dailyHours"),
    daysOff: formData.getAll("daysOff"),
    syllabusText: formData.get("syllabusText") ?? "",
  });
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? "Check your plan details and try again.",
      400,
    );
  }

  if (!syllabusFile && !parsed.data.syllabusText) {
    return jsonError("Upload a syllabus PDF or paste your syllabus text.", 400);
  }
  if (parsed.data.examDate < parsed.data.startDate) {
    return jsonError("The exam date must be on or after the plan start date.", 400);
  }
  if (pastPaperFiles.length > 5) {
    return jsonError("You can upload up to 5 past question papers.", 400);
  }

  const files = [
    ...(syllabusFile
      ? [{ file: syllabusFile, documentType: "syllabus" as const }]
      : []),
    ...pastPaperFiles.map((file) => ({
      file,
      documentType: "past_paper" as const,
    })),
  ];

  for (const { file } of files) {
    const fileResult = pdfFileSchema.safeParse(file);
    if (!fileResult.success) {
      return jsonError(
        fileResult.error.issues[0]?.message ?? "Choose a valid PDF file.",
        400,
      );
    }
  }

  const prepared: PreparedDocument[] = [];
  let syllabusPdfText = "";
  try {
    for (const { file, documentType } of files) {
      const { text } = await validateAndExtractPdf(file);
      if (documentType === "syllabus") syllabusPdfText = text;
      prepared.push({
        file,
        documentType,
        extractedText: text,
        extractionStatus: text ? "extracted" : "needs_text",
      });
    }
  } catch (caught) {
    const message =
      caught instanceof Error &&
      (caught.message.includes("pages or fewer") ||
        caught.message.includes("text is too long") ||
        caught.message.includes("not a valid PDF"))
        ? caught.message
        : "A PDF could not be read. Re-export it as a PDF or paste the syllabus text instead.";
    return jsonError(message, 422);
  }

  const syllabusText = parsed.data.syllabusText || syllabusPdfText;
  if (!syllabusText) {
    return NextResponse.json(
      {
        error:
          "This syllabus PDF has no selectable text, which usually means it is scanned. Paste the syllabus text below and submit again.",
        code: "syllabus_text_required",
      },
      { status: 422 },
    );
  }
  if (syllabusText.length > 100_000) {
    return jsonError(
      "The syllabus text exceeds the 100,000-character AI limit. Paste a shorter relevant excerpt and submit again.",
      413,
    );
  }

  const { data: plan, error: planError } = await supabase
    .from("plans")
    .insert({
      user_id: user.id,
      name: parsed.data.name,
      subject: parsed.data.subject,
      start_date: parsed.data.startDate,
      exam_date: parsed.data.examDate,
      daily_hours: parsed.data.dailyHours,
      days_off: [...new Set(parsed.data.daysOff)],
      syllabus_text: syllabusText,
      status: "draft",
    })
    .select("id")
    .single();

  if (planError || !plan) {
    console.error("Could not create study plan:", planError);
    return jsonError("Your plan could not be saved. Please try again.", 500);
  }

  const uploadedPaths: string[] = [];
  const documentRows: Array<{
    user_id: string;
    plan_id: string;
    document_type: "syllabus" | "past_paper";
    storage_path: string;
    original_name: string;
    mime_type: string;
    size_bytes: number;
    extracted_text: string;
    extraction_status: "extracted" | "needs_text";
  }> = [];

  for (const document of prepared) {
    const path = `${user.id}/${plan.id}/${crypto.randomUUID()}.pdf`;
    const { error: uploadError } = await supabase.storage
      .from("study-documents")
      .upload(path, document.file, {
        contentType: "application/pdf",
        upsert: false,
      });

    if (uploadError) {
      console.error("Could not upload study PDF:", uploadError);
      await rollbackPlan(supabase, plan.id, uploadedPaths);
      return jsonError("A PDF could not be uploaded. Please try again.", 500);
    }

    uploadedPaths.push(path);
    documentRows.push({
      user_id: user.id,
      plan_id: plan.id,
      document_type: document.documentType,
      storage_path: path,
      original_name: document.file.name,
      mime_type: "application/pdf",
      size_bytes: document.file.size,
      extracted_text: document.extractedText,
      extraction_status: document.extractionStatus,
    });
  }

  if (documentRows.length > 0) {
    const { error: documentsError } = await supabase
      .from("documents")
      .insert(documentRows);
    if (documentsError) {
      console.error("Could not save uploaded document metadata:", documentsError);
      await rollbackPlan(supabase, plan.id, uploadedPaths);
      return jsonError("The uploaded documents could not be saved.", 500);
    }
  }

  return NextResponse.json(
    {
      planId: plan.id,
      unreadablePastPapers: prepared.filter(
        (document) =>
          document.documentType === "past_paper" && !document.extractedText,
      ).length,
    },
    { status: 201 },
  );
}

async function rollbackPlan(
  supabase: Awaited<ReturnType<typeof createClient>>,
  planId: string,
  uploadedPaths: string[],
) {
  if (uploadedPaths.length > 0) {
    const { error } = await supabase.storage
      .from("study-documents")
      .remove(uploadedPaths);
    if (error) console.error("Could not remove incomplete plan uploads:", error);
  }
  const { error } = await supabase.from("plans").delete().eq("id", planId);
  if (error) console.error("Could not remove incomplete plan:", error);
}
