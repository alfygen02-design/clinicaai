export const PRACTICE_TYPE_OPTIONS = [
  { value: "mcq", label: "Multiple-choice questions" },
  { value: "short", label: "Short-answer questions" },
  { value: "structured", label: "Structured questions" },
  { value: "case", label: "Case studies (educational scenarios)" },
  { value: "mixed", label: "Mixed" },
] as const;

export type PracticeType = (typeof PRACTICE_TYPE_OPTIONS)[number]["value"];
export type QuestionKind = Exclude<PracticeType, "mixed">;

export const COUNT_OPTIONS = [3, 5, 8, 10] as const;
export const MAX_TOPIC_CHARS = 200;

export type PracticeQuestion = {
  type: QuestionKind;
  prompt: string;
  scenario?: string;
  options?: string[];
  correctIndex?: number;
  explanation: string;
  modelAnswer?: string;
  keyPoints?: string[];
};