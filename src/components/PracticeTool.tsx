"use client";

import { useRef, useState } from "react";
import { LANGUAGE_OPTIONS, LEVEL_OPTIONS } from "@/lib/ai/options";
import type { AnswerLanguage, ExplanationLevel } from "@/lib/ai/options";
import { COUNT_OPTIONS, MAX_TOPIC_CHARS, PRACTICE_TYPE_OPTIONS } from "@/lib/practiceTypes";
import type { PracticeQuestion, PracticeType } from "@/lib/practiceTypes";

type Phase = "setup" | "loading" | "quiz" | "summary";
type Resp = {
  selected: number | null;
  checked: boolean;
  answer: string;
  revealed: boolean;
  selfMark: "got" | "revise" | null;
};

type Option = { value: string; label: string };

const emptyResp: Resp = { selected: null, checked: false, answer: "", revealed: false, selfMark: null };
const selectClass = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2";
const labelClass = "block text-sm font-semibold text-blue-900";

const TYPE_LABEL: Record<string, string> = {
  mcq: "Multiple choice",
  short: "Short answer",
  structured: "Structured",
  case: "Case study",
};

function Field({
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

export default function PracticeTool() {
  const [phase, setPhase] = useState<Phase>("setup");
  const [topic, setTopic] = useState("");
  const [type, setType] = useState<PracticeType>("mcq");
  const [count, setCount] = useState(5);
  const [level, setLevel] = useState<ExplanationLevel>("intermediate");
  const [language, setLanguage] = useState<AnswerLanguage>("en");
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [requested, setRequested] = useState(0);
  const [responses, setResponses] = useState<Resp[]>([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  async function start() {
    const t = topic.replace(/\s+/g, " ").trim();
    if (t.length < 2) {
      setError("Please type a topic first.");
      return;
    }
    setError("");
    setPhase("loading");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: t, type, count, level, language }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setError(data?.error ?? `Something went wrong (code ${res.status}).`);
        setPhase("setup");
        return;
      }

      const qs = data.questions as PracticeQuestion[];
      setQuestions(qs);
      setRequested(data.requested as number);
      setResponses(qs.map(() => ({ ...emptyResp })));
      setIndex(0);
      setPhase("quiz");
    } catch {
      if (!controller.signal.aborted) {
        setError("Could not reach the server. Check your connection and try again.");
      }
      setPhase("setup");
    } finally {
      abortRef.current = null;
    }
  }

  function patch(i: number, change: Partial<Resp>) {
    setResponses((prev) => prev.map((r, k) => (k === i ? { ...r, ...change } : r)));
  }

  function next() {
    if (index < questions.length - 1) {
      setIndex(index + 1);
    } else {
      setPhase("summary");
    }
  }

  function newSet() {
    setQuestions([]);
    setResponses([]);
    setIndex(0);
    setError("");
    setPhase("setup");
  }

  if (phase === "setup" || phase === "loading") {
    const loading = phase === "loading";
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
        className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6"
      >
        <label htmlFor="topic" className={labelClass}>
          Topic
        </label>
        <input
          id="topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          maxLength={MAX_TOPIC_CHARS}
          enterKeyHint="go"
          placeholder="Example: Hand hygiene, Pneumonia, Maternal health"
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-3"
        />

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field
            id="ptype"
            label="Question type"
            value={type}
            onChange={(v) => setType(v as PracticeType)}
            options={PRACTICE_TYPE_OPTIONS}
          />
          <Field
            id="pcount"
            label="Number of questions"
            value={String(count)}
            onChange={(v) => setCount(Number(v))}
            options={COUNT_OPTIONS.map((n) => ({ value: String(n), label: String(n) }))}
          />
          <Field
            id="plevel"
            label="Level"
            value={level}
            onChange={(v) => setLevel(v as ExplanationLevel)}
            options={LEVEL_OPTIONS}
          />
          <Field
            id="plang"
            label="Language"
            value={language}
            onChange={(v) => setLanguage(v as AnswerLanguage)}
            options={LANGUAGE_OPTIONS}
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-blue-900 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 sm:w-auto"
          >
            {loading ? "Writing your questions..." : "Create questions"}
          </button>
          {loading && (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="w-full rounded-md border border-slate-300 px-5 py-3 text-sm sm:w-auto"
            >
              Cancel
            </button>
          )}
        </div>

        {loading && (
          <p className="mt-3 text-sm text-slate-600">This usually takes 10 to 30 seconds. Please wait.</p>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}
      </form>
    );
  }

  if (phase === "summary") {
    const mcqIdx = questions.map((q, i) => (q.type === "mcq" ? i : -1)).filter((i) => i >= 0);
    const writtenIdx = questions.map((q, i) => (q.type !== "mcq" ? i : -1)).filter((i) => i >= 0);
    const mcqCorrect = mcqIdx.filter((i) => responses[i].checked && responses[i].selected === questions[i].correctIndex).length;
    const writtenGot = writtenIdx.filter((i) => responses[i].selfMark === "got").length;

    const toRevise = questions
      .map((q, i) => ({ q, i }))
      .filter(({ q, i }) => {
        const r = responses[i];
        if (q.type === "mcq") return !(r.checked && r.selected === q.correctIndex);
        return r.selfMark !== "got";
      });

    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
        <h2 className="text-xl font-bold text-blue-900">Your results: {topic}</h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {mcqIdx.length > 0 && (
            <div className="rounded-md bg-blue-50 p-4">
              <p className="text-sm text-blue-900">Multiple choice</p>
              <p className="text-2xl font-bold text-blue-900">
                {mcqCorrect} / {mcqIdx.length}
              </p>
            </div>
          )}
          {writtenIdx.length > 0 && (
            <div className="rounded-md bg-teal-50 p-4">
              <p className="text-sm text-teal-900">Written (your own marking)</p>
              <p className="text-2xl font-bold text-teal-900">
                {writtenGot} / {writtenIdx.length}
              </p>
            </div>
          )}
        </div>

        {toRevise.length > 0 ? (
          <div className="mt-5">
            <p className="text-sm font-semibold text-blue-900">Worth revising</p>
            <ul className="mt-2 space-y-2">
              {toRevise.map(({ q, i }) => (
                <li key={i} className="rounded-md border border-slate-200 p-3 text-sm text-slate-700">
                  <span className="font-semibold">Question {i + 1}:</span> {q.prompt}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-5 rounded-md border border-teal-300 bg-teal-50 p-3 text-sm text-teal-900">
            You answered everything correctly. Well done. Try a harder level or another topic next.
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={newSet}
            className="w-full rounded-md bg-blue-900 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 sm:w-auto"
          >
            New practice set
          </button>
          <button
            type="button"
            onClick={() => {
              setIndex(0);
              setPhase("quiz");
            }}
            className="w-full rounded-md border border-slate-300 px-5 py-3 text-sm sm:w-auto"
          >
            Review the questions
          </button>
        </div>
      </div>
    );
  }

  // Quiz
  const q = questions[index];
  const r = responses[index];
  const isMcq = q.type === "mcq";
  const done = isMcq ? r.checked : r.revealed;
  const percent = Math.round(((index + (done ? 1 : 0)) / questions.length) * 100);

  return (
    <div>
      {questions.length < requested && (
        <p className="mb-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          You asked for {requested} questions, but only {questions.length} usable question
          {questions.length === 1 ? " was" : "s were"} produced.
        </p>
      )}

      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold text-blue-900">
            Question {index + 1} of {questions.length}
          </p>
          <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-900">{TYPE_LABEL[q.type]}</span>
          <button
            type="button"
            onClick={newSet}
            className="ml-auto rounded-md border border-slate-300 px-3 py-1.5 text-xs"
          >
            Quit
          </button>
        </div>

        <div className="mt-2 h-2 w-full rounded-full bg-slate-200">
          <div className="h-2 rounded-full bg-teal-500" style={{ width: `${percent}%` }} />
        </div>

        {q.scenario && (
          <div className="mt-4 rounded-md border border-blue-200 bg-blue-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-900">
              Educational scenario (not a real patient)
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{q.scenario}</p>
          </div>
        )}

        <p className="mt-4 whitespace-pre-wrap text-base font-medium text-slate-900">{q.prompt}</p>

        {isMcq && q.options && (
          <ul className="mt-4 space-y-2">
            {q.options.map((opt, i) => {
              const isSelected = r.selected === i;
              const isCorrect = i === q.correctIndex;
              let style = "border-slate-300 bg-white";
              if (r.checked && isCorrect) style = "border-green-500 bg-green-50";
              else if (r.checked && isSelected) style = "border-red-400 bg-red-50";
              else if (isSelected) style = "border-blue-600 bg-blue-50";

              return (
                <li key={i}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    disabled={r.checked}
                    onClick={() => patch(index, { selected: i })}
                    className={`flex w-full items-start gap-3 rounded-md border-2 px-3 py-3 text-left text-sm ${style}`}
                  >
                    <span className="font-bold text-blue-900">{"ABCDE"[i]}.</span>
                    <span className="flex-1 text-slate-800">{opt}</span>
                    {r.checked && isCorrect && <span className="text-xs font-semibold text-green-700">Correct</span>}
                    {r.checked && isSelected && !isCorrect && (
                      <span className="text-xs font-semibold text-red-700">Your answer</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {isMcq && !r.checked && (
          <button
            type="button"
            onClick={() => patch(index, { checked: true })}
            disabled={r.selected === null}
            className="mt-4 w-full rounded-md bg-blue-900 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 sm:w-auto"
          >
            Check answer
          </button>
        )}

        {isMcq && r.checked && (
          <div className="mt-4">
            <p
              className={`rounded-md p-3 text-sm font-semibold ${
                r.selected === q.correctIndex ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"
              }`}
            >
              {r.selected === q.correctIndex ? "Correct." : "Not quite. The correct answer is highlighted in green."}
            </p>
            <p className="mt-3 text-sm font-semibold text-blue-900">Explanation</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{q.explanation}</p>
          </div>
        )}

        {!isMcq && (
          <div className="mt-4">
            <label htmlFor="written" className={labelClass}>
              Your answer
            </label>
            <textarea
              id="written"
              value={r.answer}
              onChange={(e) => patch(index, { answer: e.target.value })}
              disabled={r.revealed}
              rows={6}
              maxLength={4000}
              placeholder="Write your answer here before looking at the model answer."
              className="mt-1 w-full rounded-md border border-slate-300 p-3"
            />

            {!r.revealed && (
              <button
                type="button"
                onClick={() => patch(index, { revealed: true })}
                className="mt-3 w-full rounded-md bg-blue-900 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 sm:w-auto"
              >
                Show model answer
              </button>
            )}

            {r.revealed && (
              <div className="mt-4">
                <p className="text-sm font-semibold text-blue-900">Model answer</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{q.modelAnswer}</p>

                {q.keyPoints && q.keyPoints.length > 0 && (
                  <>
                    <p className="mt-3 text-sm font-semibold text-blue-900">Marking points</p>
                    <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">
                      {q.keyPoints.map((k, i) => (
                        <li key={i}>{k}</li>
                      ))}
                    </ul>
                  </>
                )}

                {q.explanation && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{q.explanation}</p>}

                <p className="mt-4 text-sm font-semibold text-blue-900">How did you do? Mark yourself honestly.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => patch(index, { selfMark: "got" })}
                    className={`rounded-md border-2 px-4 py-2 text-sm ${
                      r.selfMark === "got" ? "border-green-500 bg-green-50 text-green-800" : "border-slate-300"
                    }`}
                  >
                    I got it
                  </button>
                  <button
                    type="button"
                    onClick={() => patch(index, { selfMark: "revise" })}
                    className={`rounded-md border-2 px-4 py-2 text-sm ${
                      r.selfMark === "revise" ? "border-amber-500 bg-amber-50 text-amber-800" : "border-slate-300"
                    }`}
                  >
                    Need to revise
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {done && (
          <p className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <strong className="text-blue-900">Check this yourself.</strong> These questions and answers are
            AI-generated and can contain errors. Compare them with your class notes, textbooks and current WHO and
            Kenya Ministry of Health guidelines.
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          {index > 0 && (
            <button
              type="button"
              onClick={() => setIndex(index - 1)}
              className="rounded-md border border-slate-300 px-5 py-3 text-sm"
            >
              Previous
            </button>
          )}
          <button
            type="button"
            onClick={next}
            className="ml-auto rounded-md bg-teal-500 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-600"
          >
            {index === questions.length - 1 ? "Finish" : done ? "Next question" : "Skip"}
          </button>
        </div>
      </div>
    </div>
  );
}