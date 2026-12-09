"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { DEFAULT_SETTINGS } from "@/lib/ai/options";
import type { AnswerSettings } from "@/lib/ai/options";
import { streamAsk } from "@/lib/streamAsk";
import SettingsFields from "@/components/SettingsFields";

const AnswerView = dynamic(() => import("@/components/AnswerView"), {
  loading: () => <p className="text-sm text-slate-500">Preparing the answer...</p>,
});

export type LearnAction = {
  label: string;
  template: string; // {topic} is replaced by what the student typed
};

type Props = {
  inputLabel: string;
  placeholder: string;
  primary: LearnAction;
  followUpsTitle: string;
  followUps: LearnAction[];
};

const MAX_TOPIC = 200;

export default function LearnTool({ inputLabel, placeholder, primary, followUpsTitle, followUps }: Props) {
  const [topic, setTopic] = useState("");
  const [settings, setSettings] = useState<AnswerSettings>(DEFAULT_SETTINGS);
  const [output, setOutput] = useState("");
  const [activeLabel, setActiveLabel] = useState("");
  const [lastTopic, setLastTopic] = useState("");
  const [truncated, setTruncated] = useState(false);
  const [started, setStarted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const textRef = useRef("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (started) {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [started]);

  function scheduleFlush() {
    if (timerRef.current) return;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setOutput(textRef.current);
    }, 100);
  }

  function flushNow() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setOutput(textRef.current);
  }

  async function run(action: LearnAction, topicText: string) {
    const t = topicText.replace(/\s+/g, " ").trim();
    if (!t) {
      setError("Please type a topic first.");
      return;
    }
    if (loading) return;

    setLoading(true);
    setError("");
    setOutput("");
    setTruncated(false);
    setCopied(false);
    setStarted(false);
    setActiveLabel(action.label);
    setLastTopic(t);
    textRef.current = "";

    const prompt = action.template.split("{topic}").join(t);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamAsk(
        { messages: [{ role: "user", text: prompt }], mode: "expanded", notes: "", settings },
        {
          onText: (chunk) => {
            if (textRef.current === "") setStarted(true);
            textRef.current += chunk;
            scheduleFlush();
          },
          onDone: (info) => {
            flushNow();
            setTruncated(info.truncated);
          },
        },
        controller.signal
      );
    } catch (e) {
      flushNow();
      if (!controller.signal.aborted) {
        setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }

  async function copyOutput() {
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
    } catch {
      setError("Copying is not available in this browser. Please select the text and copy it.");
    }
  }

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(primary, topic);
        }}
        className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6"
      >
        <label htmlFor="topic" className="block text-sm font-semibold text-blue-900">
          {inputLabel}
        </label>
        <input
          id="topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          maxLength={MAX_TOPIC}
          enterKeyHint="go"
          placeholder={placeholder}
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-3"
        />

        <details className="mt-3 rounded-md border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-blue-900">Answer settings</summary>
          <div className="mt-3">
            <SettingsFields settings={settings} onChange={(patch) => setSettings((prev) => ({ ...prev, ...patch }))} />
          </div>
        </details>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-blue-900 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 sm:w-auto"
          >
            {loading ? (started ? "Writing..." : "Thinking...") : primary.label}
          </button>
          {loading && (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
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
      </form>

      {output && (
        <div ref={resultRef} className="mt-6 scroll-mt-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-900">
              {activeLabel}: {lastTopic}
            </span>
            <button
              type="button"
              onClick={copyOutput}
              className="ml-auto rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>

          {truncated && (
            <p className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              This answer was cut off because it reached the length limit. Try a shorter answer length.
            </p>
          )}

          <div className="mt-2">
            <AnswerView markdown={output} />
          </div>

          <div className="mt-5">
            <p className="text-sm font-semibold text-blue-900">{followUpsTitle}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {followUps.map((f) => (
                <button
                  key={f.label}
                  type="button"
                  disabled={loading}
                  onClick={() => void run(f, lastTopic)}
                  className="rounded-full border border-teal-500 px-3 py-1.5 text-sm text-teal-800 disabled:opacity-50"
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-5 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <strong className="text-blue-900">Educational use only.</strong> This content is AI-generated and may
            contain errors. Check important points against your class notes, textbooks and the current WHO and
            Kenya Ministry of Health guidelines. Clinical decisions must follow approved protocols and
            professional supervision.
          </p>
        </div>
      )}
    </div>
  );
}