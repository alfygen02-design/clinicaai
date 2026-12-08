"use client";

import { useState } from "react";
import type { ExtractedQuestion, ExtractionResult } from "@/lib/types";
import { getQuestionWarnings } from "@/lib/questionParser";

type Status = "idle" | "loading" | "done" | "error";

const MAX_BYTES = 4 * 1024 * 1024;

export default function UploadWorkbench() {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [questions, setQuestions] = useState<ExtractedQuestion[]>([]);
  const [included, setIncluded] = useState<Record<string, boolean>>({});
  const [showRaw, setShowRaw] = useState(false);

  async function handleExtract() {
    if (!file) {
      setStatus("error");
      setMessage("Please choose a file first.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setStatus("error");
      setMessage("The file is too large. The maximum size is 4 MB.");
      return;
    }

    setStatus("loading");
    setMessage("");
    setResult(null);
    setQuestions([]);

    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/extract", { method: "POST", body });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setStatus("error");
        setMessage(data?.error ?? `The server rejected the file (code ${res.status}).`);
        return;
      }

      const r = data as ExtractionResult;
      setResult(r);
      setQuestions(r.questions);
      setIncluded(Object.fromEntries(r.questions.map((q) => [q.id, true])));
      setShowRaw(false);
      setStatus("done");
    } catch {
      setStatus("error");
      setMessage("Could not reach the server. Check your connection and try again.");
    }
  }

  function updateQuestion(id: string, patch: Partial<ExtractedQuestion>) {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }

  function updateOption(id: string, index: number, text: string) {
    setQuestions((prev) =>
      prev.map((q) =>
        q.id !== id
          ? q
          : { ...q, options: q.options.map((o, i) => (i === index ? { ...o, text } : o)) }
      )
    );
  }

  function addOption(id: string) {
    setQuestions((prev) =>
      prev.map((q) =>
        q.id !== id
          ? q
          : { ...q, options: [...q.options, { label: "ABCDEFGH"[q.options.length] ?? "?", text: "" }] }
      )
    );
  }

  function removeOption(id: string, index: number) {
    setQuestions((prev) =>
      prev.map((q) =>
        q.id !== id
          ? q
          : {
              ...q,
              options: q.options
                .filter((_, i) => i !== index)
                .map((o, i) => ({ ...o, label: "ABCDEFGH"[i] ?? o.label })),
            }
      )
    );
  }

  function deleteQuestion(id: string) {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  }

  function addQuestion() {
    const id = "q-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
    const lastNumber = parseInt(questions[questions.length - 1]?.number ?? "0", 10);
    const next = Number.isNaN(lastNumber) ? "1" : String(lastNumber + 1);
    setQuestions((prev) => [
      ...prev,
      { id, number: next, heading: "", text: "", options: [], isCase: false },
    ]);
    setIncluded((prev) => ({ ...prev, [id]: true }));
  }

  function setAll(value: boolean) {
    setIncluded(Object.fromEntries(questions.map((q) => [q.id, value])));
  }

  const selectedCount = questions.filter((q) => included[q.id]).length;

  return (
    <div>
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
        <label htmlFor="file" className="block text-sm font-semibold text-blue-900">
          Choose a questionnaire (PDF or DOCX, up to 4 MB)
        </label>
        <input
          id="file"
          type="file"
          accept=".pdf,.docx,.jpg,.jpeg,.png"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setStatus("idle");
            setMessage("");
          }}
          className="mt-2 block w-full text-sm text-slate-700 file:mr-4 file:rounded-md file:border-0 file:bg-teal-500 file:px-4 file:py-2 file:font-semibold file:text-white hover:file:bg-teal-600"
        />
        <button
          type="button"
          onClick={handleExtract}
          disabled={status === "loading"}
          className="mt-4 rounded-md bg-blue-900 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
        >
          {status === "loading" ? "Reading the file..." : "Extract questions"}
        </button>

        {status === "error" && (
          <p role="alert" className="mt-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {message}
          </p>
        )}
      </div>

      {status === "done" && result && (
        <div className="mt-8">
          <h2 className="text-lg font-semibold text-blue-900">
            Review the extracted questions
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            File: {result.fileName}
            {result.pageCount ? ` (${result.pageCount} pages)` : ""}. Found {questions.length}{" "}
            question{questions.length === 1 ? "" : "s"}. Please check each one against your
            original and correct any mistakes.
          </p>

          {result.documentWarnings.map((w) => (
            <p key={w} className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              {w}
            </p>
          ))}

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => setAll(true)} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm">
              Select all
            </button>
            <button type="button" onClick={() => setAll(false)} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm">
              Clear selection
            </button>
            <button type="button" onClick={addQuestion} className="rounded-md border border-teal-500 bg-white px-3 py-1.5 text-sm text-teal-700">
              Add question
            </button>
            <button type="button" onClick={() => setShowRaw(!showRaw)} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm">
              {showRaw ? "Hide raw text" : "Show raw text"}
            </button>
          </div>

          {showRaw && (
            <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-700">
              {result.rawText}
            </pre>
          )}

          <ul className="mt-4 space-y-4">
            {questions.map((q) => {
              const warnings = getQuestionWarnings(q);
              const isMcq = q.options.length >= 2;
              return (
                <li key={q.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2 text-sm font-semibold text-blue-900">
                      <input
                        type="checkbox"
                        checked={included[q.id] ?? false}
                        onChange={(e) => setIncluded((prev) => ({ ...prev, [q.id]: e.target.checked }))}
                      />
                      Question
                    </label>
                    <input
                      aria-label="Question number"
                      value={q.number}
                      onChange={(e) => updateQuestion(q.id, { number: e.target.value })}
                      className="w-16 rounded border border-slate-300 px-2 py-1 text-sm"
                    />
                    {isMcq && (
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-900">Multiple choice</span>
                    )}
                    {q.isCase && (
                      <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-900">Case scenario</span>
                    )}
                    {q.heading && <span className="text-xs text-slate-500">{q.heading}</span>}
                    <button
                      type="button"
                      onClick={() => deleteQuestion(q.id)}
                      className="ml-auto rounded border border-red-300 px-2 py-1 text-xs text-red-700"
                    >
                      Delete
                    </button>
                  </div>

                  <textarea
                    aria-label="Question text"
                    value={q.text}
                    onChange={(e) => updateQuestion(q.id, { text: e.target.value })}
                    rows={3}
                    className="mt-3 w-full rounded border border-slate-300 p-2 text-sm"
                  />

                  {q.options.length > 0 && (
                    <ul className="mt-2 space-y-2">
                      {q.options.map((o, i) => (
                        <li key={i} className="flex items-center gap-2">
                          <span className="w-6 text-sm font-semibold text-blue-900">{o.label}.</span>
                          <input
                            aria-label={`Option ${o.label}`}
                            value={o.text}
                            onChange={(e) => updateOption(q.id, i, e.target.value)}
                            className="flex-1 rounded border border-slate-300 px-2 py-1 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => removeOption(q.id, i)}
                            className="rounded border border-slate-300 px-2 py-1 text-xs"
                            aria-label={`Remove option ${o.label}`}
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <button
                    type="button"
                    onClick={() => addOption(q.id)}
                    className="mt-2 text-xs font-semibold text-teal-700"
                  >
                    + Add option
                  </button>

                  {warnings.map((w) => (
                    <p key={w} className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-900">
                      {w}
                    </p>
                  ))}
                </li>
              );
            })}
          </ul>

          <div className="mt-6 rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-700">
              {selectedCount} of {questions.length} question{questions.length === 1 ? "" : "s"} selected.
            </p>
            <button
              type="button"
              disabled
              className="mt-2 cursor-not-allowed rounded-md bg-slate-300 px-5 py-2 text-sm font-semibold text-slate-600"
            >
              Generate answers
            </button>
            <p className="mt-2 text-xs text-slate-500">
              Answer generation is added in Phase 5, when we connect the AI provider.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}