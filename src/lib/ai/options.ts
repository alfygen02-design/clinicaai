export type ExplanationLevel = "beginner" | "intermediate" | "advanced" | "exam";
export type AnswerLength = "very_brief" | "brief" | "detailed" | "in_depth";
export type AnswerLanguage = "en" | "sw";
export type CitationStyle = "simple" | "apa" | "vancouver";
export type AnswerMode = "expanded" | "document";

export type AnswerSettings = {
  level: ExplanationLevel;
  length: AnswerLength;
  language: AnswerLanguage;
  subject: string;
  citationStyle: CitationStyle;
};

export const LEVEL_OPTIONS = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
  { value: "exam", label: "University examination level" },
] as const;

export const LENGTH_OPTIONS = [
  { value: "very_brief", label: "Very brief" },
  { value: "brief", label: "Brief but comprehensive" },
  { value: "detailed", label: "Detailed" },
  { value: "in_depth", label: "In-depth" },
] as const;

export const LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "sw", label: "Kiswahili" },
] as const;

export const CITATION_OPTIONS = [
  { value: "simple", label: "Simple (source names)" },
  { value: "apa", label: "APA style" },
  { value: "vancouver", label: "Vancouver style" },
] as const;

export const MODE_OPTIONS = [
  { value: "expanded", label: "Expanded clinical knowledge" },
  { value: "document", label: "Document-based (my notes only)" },
] as const;

export const DEFAULT_SETTINGS: AnswerSettings = {
  level: "intermediate",
  length: "brief",
  language: "en",
  subject: "",
  citationStyle: "simple",
};

export const MAX_QUESTION_CHARS = 4000;
export const MAX_NOTES_CHARS = 30000;
export const MAX_MESSAGES = 20;

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export function sanitizeSettings(input: unknown): AnswerSettings {
  const s = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const subject =
    typeof s.subject === "string" ? s.subject.replace(/[\r\n]+/g, " ").trim().slice(0, 80) : "";

  return {
    level: pick(s.level, LEVEL_OPTIONS.map((o) => o.value), DEFAULT_SETTINGS.level),
    length: pick(s.length, LENGTH_OPTIONS.map((o) => o.value), DEFAULT_SETTINGS.length),
    language: pick(s.language, LANGUAGE_OPTIONS.map((o) => o.value), DEFAULT_SETTINGS.language),
    citationStyle: pick(s.citationStyle, CITATION_OPTIONS.map((o) => o.value), DEFAULT_SETTINGS.citationStyle),
    subject,
  };
}