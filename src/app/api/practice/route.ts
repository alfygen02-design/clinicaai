import { NextResponse } from "next/server";
import { getProvider } from "@/lib/ai";
import { AiError } from "@/lib/ai/types";
import { sanitizeSettings } from "@/lib/ai/options";
import { buildPracticePrompt, parsePracticeQuestions } from "@/lib/ai/practice";
import { COUNT_OPTIONS, MAX_TOPIC_CHARS, PRACTICE_TYPE_OPTIONS } from "@/lib/practiceTypes";
import type { PracticeType } from "@/lib/practiceTypes";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function describeError(e: unknown): { status: number; message: string } {
  const code = e instanceof AiError ? e.code : "unknown";
  console.error("Practice questions failed:", code);

  switch (code) {
    case "rate_limited":
      return { status: 429, message: "The AI service is busy or the free limit was reached. Please wait a minute and try again." };
    case "timeout":
      return { status: 504, message: "The AI took too long. Please try again, or ask for fewer questions." };
    case "blocked":
      return { status: 422, message: "The AI declined this request. Please try a different topic wording." };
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

  const topic = typeof p.topic === "string" ? p.topic.replace(/\s+/g, " ").trim() : "";
  if (topic.length < 2 || topic.length > MAX_TOPIC_CHARS) {
    return json({ error: `Please type a topic (up to ${MAX_TOPIC_CHARS} characters).` }, 400);
  }

  const allowedTypes = PRACTICE_TYPE_OPTIONS.map((o) => o.value as string);
  if (typeof p.type !== "string" || !allowedTypes.includes(p.type)) {
    return json({ error: "Please choose a question type." }, 400);
  }
  const type = p.type as PracticeType;

  const count = typeof p.count === "number" ? p.count : 0;
  if (!(COUNT_OPTIONS as readonly number[]).includes(count)) {
    return json({ error: "Please choose how many questions you want." }, 400);
  }

  const settings = sanitizeSettings({ level: p.level, language: p.language });
  const system = buildPracticePrompt(type, settings.level, settings.language);

  let raw: string;
  try {
    const out = await getProvider().generate({
      system,
      messages: [{ role: "user", text: `Topic: ${topic}\nNumber of questions: ${count}` }],
      temperature: 0.5,
      maxOutputTokens: 8192,
    });
    raw = out.text;
  } catch (e) {
    const { status, message } = describeError(e);
    return json({ error: message }, status);
  }

  const questions = parsePracticeQuestions(raw, type, count);

  // If some questions failed our checks, make one quick extra request for the missing ones.
  if (questions.length > 0 && questions.length < count) {
    const missing = count - questions.length;
    try {
      const known = questions.map((q) => `- ${q.prompt.slice(0, 160)}`).join("\n");
      const more = await getProvider().generate({
        system,
        messages: [
          {
            role: "user",
            text: `Topic: ${topic}\nNumber of questions: ${missing + 1}\nDo not repeat or closely copy any of these existing questions:\n${known}`,
          },
        ],
        temperature: 0.6,
        maxOutputTokens: 8192,
      });
      const seen = new Set(questions.map((q) => q.prompt.toLowerCase()));
      for (const extra of parsePracticeQuestions(more.text, type, missing + 1)) {
        if (questions.length >= count) break;
        const key = extra.prompt.toLowerCase();
        if (!seen.has(key)) {
          questions.push(extra);
          seen.add(key);
        }
      }
    } catch {
      // Keep the questions we already have.
    }
  }

  console.warn("Practice questions: asked", count, "produced", questions.length);

  if (questions.length === 0) {
    return json({ error: "The AI did not return usable questions. Please try again." }, 502);
  }

  return json({ questions, requested: count, topic });
}