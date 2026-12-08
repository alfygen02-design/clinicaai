import { NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import mammoth from "mammoth";
import { MAX_FILE_BYTES, identifyFile } from "@/lib/fileValidation";
import { findMissingNumbers, parseQuestions } from "@/lib/questionParser";
import type { ExtractionResult } from "@/lib/types";

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("The upload could not be read. Please try again.", 400);
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return fail("No file was received.", 400);
  }
  if (file.size === 0) {
    return fail("The file is empty.", 400);
  }
  if (file.size > MAX_FILE_BYTES) {
    return fail("The file is too large. The maximum size is 4 MB.", 413);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = identifyFile(file.name, bytes);
  if (!check.ok) {
    return fail(check.error, 400);
  }

  if (check.kind === "image") {
    return fail(
      "Photos and scanned images need an AI vision model to read them. This is added in Part 4B, after the AI provider is connected. For now, please upload a PDF or DOCX with typed text.",
      422
    );
  }

  let text = "";
  let pageCount: number | null = null;

  try {
    if (check.kind === "pdf") {
      const pdf = await getDocumentProxy(bytes);
      const result = await extractText(pdf, { mergePages: true });
      text = result.text;
      pageCount = result.totalPages;
    } else {
      const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      text = result.value;
    }
  } catch {
    return fail(
      "This file could not be read. It may be damaged or password-protected. Please upload a clearer copy.",
      422
    );
  }

  if (text.trim().length === 0) {
    return fail(
      "No readable text was found. This looks like a scanned or photographed document. Scanned pages need AI vision reading, which is added in Part 4B.",
      422
    );
  }

  const documentWarnings: string[] = [];

  if (pageCount !== null && text.trim().length < 40 * pageCount) {
    documentWarnings.push(
      "Very little text was found for the number of pages. Some pages may be scanned images that could not be read. Please compare with your original."
    );
  }

  const questions = parseQuestions(text);

  if (questions.length === 0) {
    documentWarnings.push(
      "No numbered questions were found. Check the raw text below, then add the questions yourself with the Add question button."
    );
  }

  const missing = findMissingNumbers(questions);
  if (missing.length > 0) {
    documentWarnings.push(
      `Question number${missing.length > 1 ? "s" : ""} ${missing.join(", ")} ${missing.length > 1 ? "are" : "is"} missing from the numbering. A question may have been skipped. Please check the raw text.`
    );
  }

  const body: ExtractionResult = {
    fileName: file.name.slice(0, 120),
    fileType: check.kind,
    pageCount,
    rawText: text,
    questions,
    documentWarnings,
  };

  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}