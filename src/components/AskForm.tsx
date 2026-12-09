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

type Msg = {
  id: number;
  role: "user" | "model";
  text: string;
  truncated: boolean;
  mode: AnswerMode;
};

type Option = { value: string; label: string };

const FOLLOW_UPS = [
  { label: "Explain further", prompt: "Explain this further, with more detail." },
  { label: "Simplify", prompt: "Simplify this explanation as if I am a beginner." },
  {
    label: "Clinical example",
    prompt: "Give me a clinical example. Use a synthetic educational case, not a real patient.",
  },
  {
    label: "Nursing interventions",
    prompt: "Explain the nursing interventions and the rationale for each one.",
  },
  {
    label: "5 exam questions",
    prompt: "Give me five examination questions on this topic. Do not give the answers yet.",
  },
  { label: "Revision notes", prompt: "Summarize this topic into concise revision notes." },
];

// Only the latest messages are sent to the AI, so long chats stay fast.
const MAX_CONTEXT_MESSAGES = 10;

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
  const [followUp, setFollowUp] = useState("");
  const [mode, setMode] = useState<AnswerMode>("expanded");
  const [notes, setNotes] = useState("");
  const [settings, setSettings] = useState<AnswerSettings>(DEFAULT_SETTINGS);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const nextId = useRef(1);
  const lastRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const textRef = useRef("");
  const answerIdRef = useRef<number | null>(null);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const count = messages.length;
  useEffect(() => {
    if (count > 0) {
      lastRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [count]);

  function updateSetting<K extends keyof AnswerSettings>(key: K, value: AnswerSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  function setAssistantText(id: number, text: string) {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, text } : m)));
  }

  // Update the screen at most about 10 times a second, so phones stay smooth.
  function scheduleFlush() {
    if (flushTimerRef.current) return;
    flushTimerRef.current = setTimeout(() => {
      flushTimerRef.current = null;
      const id = answerIdRef.current;
      if (id !== null) setAssistantText(id, textRef.current);
    }, 100);
  }

  function flushNow() {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const id = answerIdRef.current;
    if (id !== null) setAssistantText(id, textRef.current);
  }

  async function sendMessage(raw: string, restore?: () => void) {
    const text = raw.trim();
    if (!text || loading) return;

    if (mode === "document" && notes.trim().length < 50) {
      setError(
        "Document-based mode needs your study notes (at least a few sentences). Open the settings bar, paste your notes, or switch to Expanded mode."
      );
      restore?.();
      return;
    }

    const sentMode = mode;
    const userMsg: Msg = { id: nextId.current++, role: "user", text, truncated: false, mode: sentMode };
    const history = [...messages, userMsg];

    setMessages(history);
    setError("");
    setLoading(true);
    setCopiedId(null);
    textRef.current = "";
    answerIdRef.current = null;

    const context = history.slice(-MAX_CONTEXT_MESSAGES).map((m) => ({ role: m.role, text: m.text }));
    while (context.length > 0 && context[0].role !== "user") {
      context.shift();
    }

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamAsk(
        { messages: context, mode: sentMode, notes, settings },
        {
          onText: (chunk) => {
            if (answerIdRef.current === null) {
              const id = nextId.current++;
              answerIdRef.current = id;
              setMessages((prev) => [
                ...prev,
                { id, role: "model", text: "", truncated: false, mode: sentMode },
              ]);
            }
            textRef.current += chunk;
            scheduleFlush();
          },
          onDone: (info) => {
            flushNow();
            const id = answerIdRef.current;
            if (id !== null) {
              setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, truncated: info.truncated } : m)));
            }
          },
        },
        controller.signal
      );
    } catch (e) {
      flushNow();
      if (!controller.signal.aborted) {
        setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      }
      if (answerIdRef.current === null) {
        // Nothing arrived, so remove the unanswered question and give the text back.
        setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
        restore?.();
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }

  function submitFollowUp() {
    const t = followUp.trim();
    if (!t || loading) return;
    setFollowUp("");
    void sendMessage(t, () => setFollowUp(t));
  }

  function handleStop() {
    abortRef.current?.abort();
  }

  function newConversation() {
    abortRef.current?.abort();
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    textRef.current = "";
    answerIdRef.current = null;
    setMessages([]);
    setQuestion("");
    setFollowUp("");
    setError("");
    setCopiedId(null);
  }

  async function copyMessage(m: Msg) {
    try {
      await navigator.clipboard.writeText(m.text);
      setCopiedId(m.id);
    } catch {
      setError("Copying is not available in this browser. Please select the text and copy it.");
    }
  }

  const config = (
    <div>
      <SelectField
        id="mode"
        label="Answer mode"
        value={mode}
        onChange={(v) => setMode(v as AnswerMode)}
        options={MODE_OPTIONS}
      />
      <p className="mt-1 text-xs text-slate-500">
        {mode === "document"
          ? "Answers use only the notes you paste below. If the notes do not cover the question, it will say so."
          : "Answers use your notes first (if you add any) and clearly label extra knowledge."}
      </p>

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
        <summary className="cursor-pointer text-sm font-semibold text-blue-900">Answer settings</summary>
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
    </div>
  );

  const lastMessage = messages[messages.length - 1];

  return (
    <div>
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
        {messages.length === 0 ? (
          <>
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

            <div className="mt-3">{config}</div>

            <button
              type="button"
              onClick={() => {
                if (!question.trim()) {
                  setError("Please type your question first.");
                  return;
                }
                void sendMessage(question);
              }}
              disabled={loading}
              className="mt-4 w-full rounded-md bg-blue-900 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 sm:w-auto"
            >
              Get answer
            </button>
          </>
        ) : (
          <div className="flex flex-wrap items-start gap-2">
            <details className="min-w-0 flex-1 rounded-md border border-slate-200 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-blue-900">
                Mode, notes and answer settings (used for your next question)
              </summary>
              <div className="mt-3">{config}</div>
            </details>
            <button
              type="button"
              onClick={newConversation}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm"
            >
              New conversation
            </button>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}
      </div>

      {messages.length > 0 && (
        <div className="mt-6 space-y-4">
          {messages.map((m, i) => (
            <div key={m.id} ref={i === messages.length - 1 ? lastRef : undefined} className="scroll-mt-4">
              {m.role === "user" ? (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
                  <p className="text-xs font-semibold text-blue-900">You</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{m.text}</p>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-900">
                      {m.mode === "document" ? "Document-based mode" : "Expanded mode"}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyMessage(m)}
                      className="ml-auto rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                    >
                      {copiedId === m.id ? "Copied" : "Copy"}
                    </button>
                  </div>

                  {m.truncated && (
                    <p className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                      This answer was cut off because it reached the length limit. Try a shorter
                      answer length or ask about one part of the topic.
                    </p>
                  )}

                  <div className="mt-2">
                    <AnswerView markdown={m.text} />
                  </div>
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-3">
              <p className="text-sm text-slate-600">
                {lastMessage?.role === "user" ? "Thinking..." : "Writing the answer..."}
              </p>
              <button type="button" onClick={handleStop} className="rounded-md border border-slate-300 px-4 py-2 text-sm">
                Stop
              </button>
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
            <p className="text-sm font-semibold text-blue-900">Ask a follow-up</p>

            <div className="mt-2 flex flex-wrap gap-2">
              {FOLLOW_UPS.map((f) => (
                <button
                  key={f.label}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendMessage(f.prompt)}
                  className="rounded-full border border-teal-500 px-3 py-1.5 text-sm text-teal-800 disabled:opacity-50"
                >
                  {f.label}
                </button>
              ))}
            </div>

            <label htmlFor="followup" className="sr-only">
              Your follow-up question
            </label>
            <textarea
              id="followup"
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  submitFollowUp();
                }
              }}
              maxLength={MAX_QUESTION_CHARS}
              rows={2}
              placeholder="Type your follow-up, for example: Why is oxygen given?"
              className="mt-3 w-full rounded-md border border-slate-300 p-3"
            />
            <button
              type="button"
              onClick={submitFollowUp}
              disabled={loading || !followUp.trim()}
              className="mt-2 w-full rounded-md bg-blue-900 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 sm:w-auto"
            >
              Send
            </button>
          </div>

          <p className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <strong className="text-blue-900">Educational use only.</strong> These answers are
            AI-generated and may contain errors. Check important points against your class notes,
            textbooks and the current WHO and Kenya Ministry of Health guidelines. Clinical
            decisions must follow approved protocols and professional supervision.
          </p>
        </div>
      )}
    </div>
  );
}