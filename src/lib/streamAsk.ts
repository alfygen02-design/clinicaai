export type StreamDone = { truncated: boolean; model: string };

export type StreamHandlers = {
  onText: (chunk: string) => void;
  onDone: (info: StreamDone) => void;
};

type StreamMessage = {
  t: string;
  d?: string;
  truncated?: boolean;
  model?: string;
  message?: string;
};

export async function streamAsk(
  payload: unknown,
  handlers: StreamHandlers,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error ?? `Something went wrong (code ${res.status}).`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    let newline = buffer.indexOf("\n");
    while (newline !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);

      if (line) {
        let msg: StreamMessage | null = null;
        try {
          msg = JSON.parse(line) as StreamMessage;
        } catch {
          msg = null;
        }

        if (msg) {
          if (msg.t === "text" && msg.d) {
            handlers.onText(msg.d);
          } else if (msg.t === "done") {
            handlers.onDone({ truncated: Boolean(msg.truncated), model: msg.model ?? "" });
          } else if (msg.t === "error") {
            throw new Error(msg.message ?? "The AI service had a problem. Please try again.");
          }
        }
      }

      newline = buffer.indexOf("\n");
    }
  }
}