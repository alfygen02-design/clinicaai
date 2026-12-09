export type ChatImage = {
  mimeType: string;
  dataBase64: string;
};

export type ChatMessage = {
  role: "user" | "model";
  text: string;
  images?: ChatImage[];
};

export type GenerateInput = {
  system: string;
  messages: ChatMessage[];
  temperature?: number;
  maxOutputTokens?: number;
};

export type GenerateOutput = {
  text: string;
  truncated: boolean;
  model: string;
};

export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "done"; truncated: boolean; model: string };

export interface AiProvider {
  name: string;
  generate(input: GenerateInput): Promise<GenerateOutput>;
  stream(input: GenerateInput): AsyncGenerator<StreamEvent, void, undefined>;
}

export type AiErrorCode =
  | "not_configured"
  | "rate_limited"
  | "blocked"
  | "timeout"
  | "auth"
  | "upstream";

export class AiError extends Error {
  code: AiErrorCode;

  constructor(code: AiErrorCode, message: string) {
    super(message);
    this.name = "AiError";
    this.code = code;
  }
}