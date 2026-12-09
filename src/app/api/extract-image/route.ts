import { NextResponse } from "next/server";
import { getProvider } from "@/lib/ai";
import { AiError } from "@/lib/ai/types";
import type { ChatImage } from "@/lib/ai/types";
import { TRANSCRIBE_SYSTEM, parseTranscription } from "@/lib/ai/transcribe";
import { identifyFile } from "@/lib/fileValidation";
import { findMissingNumbers, parseQuestions } from "@/lib/questionParser";
import type { ExtractionResult } from "@/lib/types";

const MAX_IMAGES = 4;
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function describeError(e: unknown): { status: number; message: string } {
  const code = e instanceof AiError ? e.code : "unknown";
  console.error("Photo reading failed:", code);

  switch (code) {
    case "rate_limited":
      return { status: 429, message: "The AI service is busy or the free limit was reached. Please wait a minute and try again." };
    case "timeout":
      return { status: 504, message: "Reading the photo took too long. Please try again, or use fewer photos." };
    case "blocked":
      return { status: 422, message: "The AI declined to read this image. Please try a clearer photo of the questionnaire." };
    case "not_configured":
    case "auth":
      return { status: 500, message: "The AI service is not set up correctly on the server." };
    default:
      return { status: 502, message: "The AI service had a problem reading the photo. Please try again." };
  }
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("The upload could not be read. Please try again.", 400);
  }

  const files = form.getAll("file").filter((f): f is File => f instanceof File);
  if (files.length === 0) {
    return fail("No photo was received.", 400);
  }
  if (files.length > MAX_IMAGES) {
    return fail(`Please send at most ${MAX_IMAGES} photos at a time.`, 400);
  }

  const total = files.reduce((sum, f) => sum + f.size, 0);
  if (total === 0) {
    return fail("The photo is empty.", 400);
  }
  if (total > MAX_TOTAL_BYTES) {
    return fail("The photos are too large together. Please remove one, or retake with the page filling the frame.", 413);
  }

  const images: ChatImage[] = [];
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = identifyFile(file.name, bytes);
    if (!check.ok || check.kind !== "image") {
      return fail("Only JPG or PNG photos can be read here.", 400);
    }
    images.push({
      mimeType: bytes[0] === 0xff ? "image/jpeg" : "image/png",
      dataBase64: Buffer.from(bytes).toString("base64"),
    });
  }

  let rawOutput: string;
  try {
    const out = await getProvider().generate({
      system: TRANSCRIBE_SYSTEM,
      messages: [
        {
          role: "user",
          text: `Transcribe ${images.length === 1 ? "this page" : `these ${images.length} pages, in order`}.`,
          images,
        },
      ],
      temperature: 0,
      maxOutputTokens: 8192,
    });
    rawOutput = out.text;
  } catch (e) {
    const { status, message } = describeError(e);
    return fail(message, status);
  }

  const transcription = parseTranscription(rawOutput);

  if (transcription.quality === "UNREADABLE" || transcription.text.length === 0) {
    return fail(
      "The text in the photo could not be read. Please retake it in good light, with the page flat, the camera steady and all four corners in view.",
      422
    );
  }

  const documentWarnings: string[] = [
    "Text read from a photo can contain mistakes, especially with handwriting. Please compare every question with your original before generating answers.",
  ];

  if (transcription.quality === "POOR") {
    documentWarnings.push(
      "The photo quality is poor, so many words may be wrong or missing. Please retake clearer photos in good light."
    );
  } else if (transcription.quality === "FAIR") {
    documentWarnings.push("A few words were unclear. Please check each question carefully.");
  } else if (transcription.quality === "UNKNOWN") {
    documentWarnings.push("The reading quality could not be assessed. Please check each question carefully.");
  }

  if (transcription.unreadableCount > 0) {
    documentWarnings.push(
      `${transcription.unreadableCount} part${transcription.unreadableCount === 1 ? "" : "s"} could not be read and ${
        transcription.unreadableCount === 1 ? "is" : "are"
      } marked [UNREADABLE]. Please type the missing words, or upload a clearer photo.`
    );
  }

  const questions = parseQuestions(transcription.text);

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
    fileName: images.length === 1 ? "Photo" : `${images.length} photos`,
    fileType: "image",
    pageCount: images.length,
    rawText: transcription.text,
    questions,
    documentWarnings,
  };

  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}