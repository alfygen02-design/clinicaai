import { NextResponse } from "next/server";
import { getProvider } from "@/lib/ai";
import { AiError } from "@/lib/ai/types";
import type { ChatMessage, StreamEvent } from "@/lib/ai/types";
import {
  MAX_MESSAGES,
  MAX_NOTES_CHARS,
  MAX_QUESTION_CHARS,
  sanitizeSettings,
} from "@/lib/ai/options";
import type { AnswerLength, AnswerMode } from "@/lib/ai/options";
import { buildSystemPrompt } from "@/lib/ai/prompts";

const MAX_TOKENS: Record<AnswerLength, number> = {
  very_brief: 2048,
  brief: 3072,
  detailed: 5120,
  in_depth: 8192,
};

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function describeError(e: unknown): { status: number; message: string } {
  const code = e instanceof AiError ? e.code : "unknown";
  console.error("AI request failed:", code);

  switch (code) {
    case "rate_limited":
      return { status: 429, message: "The AI service is busy or the free limit was reached. Please wait a minute and try again." };
    case "timeout":
      return { status: 504, message: "The AI took too long to answer. Please try again or ask a shorter question." };
    case "blocked":
      return { status: 422, message: "The AI declined this request. Please rephrase your question." };
    case "not_configured":
    case "auth":
      return { status: 500, message: "The AI service is not set up correctly on the server." };
    default:
      return { status: 502, message: "The AI service had a problem. Please try again." };
  }
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "The request could not be read." }, 400);
  }

  if (typeof payload !== "object" || payload === null) {
    return json({ error: "The request could not be read." }, 400);
  }
  const p = payload as Record<string, unknown>;

  const mode: AnswerMode = p.mode === "document" ? "document" : "expanded";
  const settings = sanitizeSettings(p.settings);
  const notes = typeof p.notes === "string" ? p.notes.trim() : "";

  if (notes.length > MAX_NOTES_CHARS) {
    return json({ error: `Your notes are too long. The limit is ${MAX_NOTES_CHARS} characters.` }, 413);
  }
  if (mode === "document" && notes.length < 50) {
    return json(
      { error: "Document-based mode needs your notes. Please paste your study notes, or switch to Expanded mode." },
      400
    );
  }

  if (!Array.isArray(p.messages) || p.messages.length === 0 || p.messages.length > MAX_MESSAGES) {
    return json({ error: "Please send a question." }, 400);
  }

  const messages: ChatMessage[] = [];
  for (const item of p.messages) {
    if (typeof item !== "object" || item === null) {
      return json({ error: "A message was not valid." }, 400);
    }
    const m = item as Record<string, unknown>;
    const role = m.role;
    const text = typeof m.text === "string" ? m.text.trim() : "";

    if ((role !== "user" && role !== "model") || text.length === 0) {
      return json({ error: "A message was not valid." }, 400);
    }
    const limit = role === "user" ? MAX_QUESTION_CHARS : 20000;
    if (text.length > limit) {
      return json({ error: `A message is too long. The limit is ${limit} characters.` }, 400);
    }
    messages.push({ role, text });
  }

  if (messages[messages.length - 1].role !== "user") {
    return json({ error: "The last message must be your question." }, 400);
  }

  // Start the AI and wait only for the FIRST words, so errors can still be sent normally.
  let iterator: AsyncGenerator<StreamEvent, void, undefined>;
  let first: IteratorResult<StreamEvent, void>;
  try {
    iterator = getProvider().stream({
      system: buildSystemPrompt(settings, mode, notes),
      messages,
      temperature: 0.3,
      maxOutputTokens: MAX_TOKENS[settings.length],
    });
    first = await iterator.next();
  } catch (e) {
    const { status, message } = describeError(e);
    return json({ error: message }, status);
  }

  const encoder = new TextEncoder();

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      try {
        let result = first;
        while (!result.done) {
          const event = result.value;
          if (event.type === "text") {
            send({ t: "text", d: event.text });
          } else {
            send({ t: "done", truncated: event.truncated, model: event.model, mode });
          }
          result = await iterator.next();
        }
      } catch (e) {
        send({ t: "error", message: describeError(e).message });
      }
      controller.close();
    },
    cancel() {
      void iterator.return(undefined);
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}