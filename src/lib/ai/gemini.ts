import { AiError } from "./types";
import type { AiProvider, GenerateInput, GenerateOutput, StreamEvent } from "./types";

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const FIRST_CHUNK_MS = 25_000; // give up if no words start arriving
const TOTAL_MS = 90_000; // give up if the whole answer takes longer

type GeminiPart = { text?: string; thought?: boolean };
type GeminiChunk = {
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
};

// Different Gemini models accept different "thinking" settings.
// We try them in order and remember the first one that works.
const THINKING_VARIANTS: Record<string, unknown>[] = [
  { thinkingConfig: { thinkingLevel: "low" } },
  { thinkingConfig: { thinkingBudget: 0 } },
  {},
];
let preferredVariant = 0;

function buildBody(input: GenerateInput, extra: Record<string, unknown>): string {
  return JSON.stringify({
    systemInstruction: { parts: [{ text: input.system }] },
    contents: input.messages.map((m) => ({
      role: m.role,
      parts: [
        { text: m.text },
        ...(m.images ?? []).map((img) => ({
          inlineData: { mimeType: img.mimeType, data: img.dataBase64 },
        })),
      ],
    })),
    generationConfig: {
      temperature: input.temperature ?? 0.3,
      maxOutputTokens: input.maxOutputTokens ?? 4096,
      ...extra,
    },
  });
}

async function post(url: string, key: string, body: string, signal: AbortSignal): Promise<Response> {
  const send = () =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body,
      cache: "no-store",
      signal,
    });

  let res = await send();
  if (res.status === 500 || res.status === 503) {
    await res.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    res = await send();
  }
  return res;
}

function toAiError(e: unknown): AiError {
  if (e instanceof AiError) return e;
  if (e instanceof DOMException && (e.name === "AbortError" || e.name === "TimeoutError")) {
    return new AiError("timeout", "The AI took too long to answer.");
  }
  return new AiError("upstream", "The AI service could not be reached.");
}

async function* stream(input: GenerateInput): AsyncGenerator<StreamEvent, void, undefined> {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;

  if (!key || !model) {
    throw new AiError("not_configured", "The AI service is not configured on the server.");
  }

  const url = `${BASE_URL}/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(), FIRST_CHUNK_MS);

  try {
    let res: Response | undefined;
    for (let v = preferredVariant; v < THINKING_VARIANTS.length; v++) {
      res = await post(url, key, buildBody(input, THINKING_VARIANTS[v]), controller.signal);
      if (res.status === 400 && v < THINKING_VARIANTS.length - 1) {
        await res.body?.cancel();
        continue;
      }
      if (res.ok) preferredVariant = v;
      break;
    }

    if (!res) {
      throw new AiError("upstream", "The AI service returned no response.");
    }
    if (res.status === 429) {
      throw new AiError("rate_limited", "The AI service is busy or the free limit was reached.");
    }
    if (!res.ok) {
      const errorText = await res.text().catch(() => "");
      if (res.status === 401 || res.status === 403 || /API key/i.test(errorText)) {
        throw new AiError("auth", "The AI service rejected the server key.");
      }
      throw new AiError("upstream", `The AI service returned an error (${res.status}).`);
    }
    if (!res.body) {
      throw new AiError("upstream", "The AI service returned an empty response.");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finish = "";
    let blockReason = "";
    let gotText = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      let match = /\r?\n\r?\n/.exec(buffer);
      while (match) {
        const rawEvent = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);

        const data = rawEvent
          .split(/\r?\n/)
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trim())
          .join("");

        if (data) {
          let chunk: GeminiChunk | null = null;
          try {
            chunk = JSON.parse(data) as GeminiChunk;
          } catch {
            chunk = null;
          }

          if (chunk) {
            if (chunk.promptFeedback?.blockReason) {
              blockReason = chunk.promptFeedback.blockReason;
            }
            const candidate = chunk.candidates?.[0];
            if (candidate?.finishReason) {
              finish = candidate.finishReason;
            }
            const text = (candidate?.content?.parts ?? [])
              .filter((p) => !p.thought && typeof p.text === "string")
              .map((p) => p.text as string)
              .join("");

            if (text) {
              if (!gotText) {
                gotText = true;
                clearTimeout(timer);
                timer = setTimeout(() => controller.abort(), TOTAL_MS);
              }
              yield { type: "text", text };
            }
          }
        }

        match = /\r?\n\r?\n/.exec(buffer);
      }
    }

    const blockedFinish = finish === "SAFETY" || finish === "PROHIBITED_CONTENT" || finish === "BLOCKLIST";

    if (!gotText) {
      if (blockReason || blockedFinish) {
        throw new AiError("blocked", "The AI service declined to answer this request.");
      }
      throw new AiError("upstream", "The AI service returned an empty answer.");
    }

    yield { type: "done", truncated: finish === "MAX_TOKENS" || blockedFinish, model };
  } catch (e) {
    throw toAiError(e);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

async function generate(input: GenerateInput): Promise<GenerateOutput> {
  let text = "";
  let truncated = false;
  let model = "";
  for await (const event of stream(input)) {
    if (event.type === "text") {
      text += event.text;
    } else {
      truncated = event.truncated;
      model = event.model;
    }
  }
  return { text: text.trim(), truncated, model };
}

export const geminiProvider: AiProvider = {
  name: "gemini",
  generate,
  stream,
};