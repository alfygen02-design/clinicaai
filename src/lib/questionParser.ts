import type { ExtractedQuestion, QuestionOption } from "./types";

// Matches: "1. text", "1) text", "Q1. text", "Question 1: text"
const QUESTION_START = /^\s*(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*[.):]\s+(.+)$/i;

// Matches: "A. text", "A) text", "(a) text"
const OPTION_START = /^\s*\(?([A-Ea-e])[.)]\s+(.+)$/;

function isHeading(line: string): boolean {
  const t = line.trim();
  if (t.length < 3 || t.length > 90) return false;
  if (/^(Section|Part|Unit|Chapter|SECTION|PART|UNIT|CHAPTER)\s+([A-Z]|\d+|[IVX]+)\s*[:.\-\u2013]/.test(t)) return true;
  if (/^instructions?\s*:/i.test(t)) return true;
  const letters = t.replace(/[^A-Za-z]/g, "");
  return letters.length >= 4 && t === t.toUpperCase();
}

function normalise(text: string): string {
  let t = text.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ");
  const lineCount = t.split("\n").filter((l) => l.trim()).length;
  // Some PDFs come out as one long line. Try to split it at question and option starts.
  if (t.length > 300 && lineCount < 4) {
    t = t
      .replace(/\s+(?=\d{1,3}[.)]\s+[A-Z])/g, "\n")
      .replace(/\s+(?=\(?[A-E][.)]\s+[A-Za-z0-9])/g, "\n");
  }
  return t;
}

function looksLikeCase(text: string): boolean {
  if (/\b\d{1,3}[- ]year[- ]old\b/i.test(text)) return true;
  return text.length > 280;
}

export function parseQuestions(rawText: string): ExtractedQuestion[] {
  const lines = normalise(rawText)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const questions: ExtractedQuestion[] = [];
  let heading = "";
  let current: ExtractedQuestion | null = null;
  let lastOption: QuestionOption | null = null;
  let counter = 0;

  const finish = () => {
    if (current) {
      current.isCase = looksLikeCase(current.text);
      questions.push(current);
    }
    current = null;
    lastOption = null;
  };

  for (const line of lines) {
    const q = line.match(QUESTION_START);
    if (q) {
      finish();
      counter += 1;
      current = {
        id: `q${counter}`,
        number: q[1],
        heading,
        text: q[2].trim(),
        options: [],
        isCase: false,
      };
      continue;
    }

    if (isHeading(line)) {
      finish();
      heading = line;
      continue;
    }

    const o = line.match(OPTION_START);
    if (o && current) {
      const option: QuestionOption = { label: o[1].toUpperCase(), text: o[2].trim() };
      current.options.push(option);
      lastOption = option;
      continue;
    }

    if (current) {
      if (lastOption) {
        lastOption.text += " " + line;
      } else {
        current.text += " " + line;
      }
    }
  }

  finish();
  return questions;
}

export function findMissingNumbers(questions: ExtractedQuestion[]): number[] {
  const nums = Array.from(
    new Set(questions.map((q) => parseInt(q.number, 10)).filter((n) => !Number.isNaN(n)))
  ).sort((a, b) => a - b);
  const missing: number[] = [];
  for (let i = 1; i < nums.length; i++) {
    for (let n = nums[i - 1] + 1; n < nums[i]; n++) {
      missing.push(n);
    }
  }
  return missing;
}

export function getQuestionWarnings(q: ExtractedQuestion): string[] {
  const warnings: string[] = [];

  if (q.text.trim().length < 12) {
    warnings.push("This question is very short and may be cut off. Please check it.");
  }
  if (/\uFFFD/.test(q.text) || q.options.some((o) => /\uFFFD/.test(o.text))) {
    warnings.push("Some characters could not be read. Please correct them.");
  }
  if (q.text.includes("[UNREADABLE]") || q.options.some((o) => o.text.includes("[UNREADABLE]"))) {
    warnings.push("Part of this question could not be read from the photo. Please type the missing words.");
  }
  if (q.options.length === 1) {
    warnings.push("Only one answer option was found. Please check the options.");
  }
  if (q.options.length >= 2) {
    const found = q.options.map((o) => o.label).join("");
    const expected = "ABCDEFGH".slice(0, q.options.length);
    if (found !== expected) {
      warnings.push("The option letters are not in order (A, B, C...). An option may be missing.");
    }
  }
  if (q.options.some((o) => o.text.trim().length === 0)) {
    warnings.push("An answer option is empty.");
  }

  return warnings;
}