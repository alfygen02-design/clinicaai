"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import {
  CITATION_OPTIONS,
  DEFAULT_SETTINGS,
  LANGUAGE_OPTIONS,
  LENGTH_OPTIONS,
  LEVEL_OPTIONS,
  MAX_NOTES_CHARS,
  MAX_QUESTION_CHARS,
  MODE_OPTIONS,
} from "@/lib/ai/options";
import type { AnswerMode, AnswerSettings } from "@/lib/ai/options";
import { streamAsk } from "@/lib/streamAsk";

const AnswerView = dynamic(() => import("@/components/AnswerView"), {
  loading: () => <p className="text-sm text-slate-500">Preparing the answer...</p>,
});

type Answer = {
  text: string;
  truncated: boolean;
  question: string;
  mode: AnswerMode;
};

type Option = { value: string; label: string };

const selectClass = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2";
const labelClass = "block text-sm font-semibold text-blue-900";

function SelectField({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly Option[];
}) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function AskForm() {
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<AnswerMode>("expanded");
  const [notes, setNotes] = useState("");
  const [settings, setSettings] = useState<AnswerSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [copied, setCopied] = useState(false);

  const answerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const textRef = useRef("");
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasAnswer = answer !== null;
  useEffect(() => {
    if (hasAnswer) {
      answerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [hasAnswer]);

  function updateSetting<K extends keyof AnswerSettings>(key: K, value: AnswerSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  // Update the screen at most about 10 times a second, so phones stay smooth.
  function scheduleFlush() {
    if (flushTimerRef.current) return;
    flushTimerRef.current = setTimeout(() => {
      flushTimerRef.current = null;
      const t = textRef.current;
      setAnswer((prev) => (prev ? { ...prev, text: t } : prev));
    }, 100);
  }

  function flushNow() {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const t = textRef.current;
    setAnswer((prev) => (prev ? { ...prev, text: t } : prev));
  }

  async function handleSubmit() {
    const q = question.trim();
    if (!q) {
      setError("Please type your question first.");
      return;
    }
    if (mode === "document" && notes.trim().length < 50) {
      setError(
        "Document-based mode needs your study notes (at least a few sentences). Paste them in the notes box, or switch to Expanded mode."
      );
      return;
    }

    setLoading(true);
    setError("");
    setAnswer(null);
    setCopied(false);
    textRef.current = "";

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamAsk(
        { messages: [{ role: "user", text: q }], mode, notes, settings },
        {
          onText: (chunk) => {
            if (textRef.current === "") {
              setAnswer({ question: q, mode, truncated: false, text: "" });
            }
            textRef.current += chunk;
            scheduleFlush();
          },
          onDone: (info) => {
            flushNow();
            setAnswer((prev) => (prev ? { ...prev, truncated: info.truncated } : prev));
          },
        },
        controller.signal
      );
    } catch (e) {
      if (controller.signal.aborted) {
        flushNow();
      } else {
        flushNow();
        setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }

  function handleStop() {
    abortRef.current?.abort();
  }

  async function copyAnswer() {
    if (!answer) return;
    try {
      await navigator.clipboard.writeText(answer.text);
      setCopied(true);
    } catch {
      setError("Copying is not available in this browser. Please select the text and copy it.");
    }
  }

  return (
    <div>
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
        <label htmlFor="question" className={labelClass}>
          Your clinical question
        </label>
        <textarea
          id="question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={MAX_QUESTION_CHARS}
          rows={4}
          placeholder="Example: Explain the nursing management of a patient with pneumonia."
          className="mt-1 w-full rounded-md border border-slate-300 p-3"
        />
        <p className="mt-1 text-right text-xs text-slate-500">
          {question.length}/{MAX_QUESTION_CHARS}
        </p>

        <div className="mt-3">
          <SelectField
            id="mode"
            label="Answer mode"
            value={mode}
            onChange={(v) => setMode(v as AnswerMode)}
            options={MODE_OPTIONS}
          />
          <p className="mt-1 text-xs text-slate-500">
            {mode === "document"
              ? "The answer uses only the notes you paste below. If the notes do not cover the question, it will say so."
              : "The answer uses your notes first (if you add any) and clearly labels extra knowledge."}
          </p>
        </div>

        <div className="mt-3">
          <label htmlFor="notes" className={labelClass}>
            Your study notes {mode === "document" ? "(required)" : "(optional)"}
          </label>
          <textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={MAX_NOTES_CHARS}
            rows={5}
            placeholder="Paste text from your lecture notes or textbook. Do not paste patient names or records."
            className="mt-1 w-full rounded-md border border-slate-300 p-3"
          />
          <p className="mt-1 text-right text-xs text-slate-500">
            {notes.length}/{MAX_NOTES_CHARS}
          </p>
        </div>

        <details className="mt-3 rounded-md border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-blue-900">
            Answer settings
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <SelectField
              id="level"
              label="Explanation level"
              value={settings.level}
              onChange={(v) => updateSetting("level", v as AnswerSettings["level"])}
              options={LEVEL_OPTIONS}
            />
            <SelectField
              id="length"
              label="Answer length"
              value={settings.length}
              onChange={(v) => updateSetting("length", v as AnswerSettings["length"])}
              options={LENGTH_OPTIONS}
            />
            <SelectField
              id="language"
              label="Language"
              value={settings.language}
              onChange={(v) => updateSetting("language", v as AnswerSettings["language"])}
              options={LANGUAGE_OPTIONS}
            />
            <SelectField
              id="citation"
              label="Citation style"
              value={settings.citationStyle}
              onChange={(v) => updateSetting("citationStyle", v as AnswerSettings["citationStyle"])}
              options={CITATION_OPTIONS}
            />
            <div className="sm:col-span-2">
              <label htmlFor="subject" className={labelClass}>
                Clinical subject (optional)
              </label>
              <input
                id="subject"
                value={settings.subject}
                onChange={(e) => updateSetting("subject", e.target.value)}
                maxLength={80}
                placeholder="Example: Medical-surgical nursing"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
        </details>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            className="w-full rounded-md bg-blue-900 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 sm:w-auto"
          >
            {loading ? (answer ? "Writing the answer..." : "Thinking...") : "Get answer"}
          </button>
          {loading && (
            <button
              type="button"
              onClick={handleStop}
              className="w-full rounded-md border border-slate-300 px-5 py-3 text-sm sm:w-auto"
            >
              Stop
            </button>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}
      </div>

      {answer && (
        <div ref={answerRef} className="mt-6 scroll-mt-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-900">
              {answer.mode === "document" ? "Document-based mode" : "Expanded mode"}
            </span>
            <button
              type="button"
              onClick={copyAnswer}
              className="ml-auto rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            >
              {copied ? "Copied" : "Copy answer"}
            </button>
          </div>

          <p className="mt-3 text-sm font-semibold text-blue-900">Question</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{answer.question}</p>

          <hr className="my-4 border-slate-200" />

          {answer.truncated && (
            <p className="mb-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              This answer was cut off because it reached the length limit. Try a shorter answer
              length or ask about one part of the topic.
            </p>
          )}

          <AnswerView markdown={answer.text} />

          <p className="mt-5 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <strong className="text-blue-900">Educational use only.</strong> This answer is
            AI-generated and may contain errors. Check important points against your class notes,
            textbooks and the current WHO and Kenya Ministry of Health guidelines. Clinical
            decisions must follow approved protocols and professional supervision.
          </p>
        </div>
      )}
    </div>
  );
}