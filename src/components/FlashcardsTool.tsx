"use client";

import { useRef, useState } from "react";
import { LANGUAGE_OPTIONS, LEVEL_OPTIONS } from "@/lib/ai/options";
import type { AnswerLanguage, ExplanationLevel } from "@/lib/ai/options";
import { EMPTY_DECK, INTERVAL_DAYS, STORAGE_KEY, isDue, newCardId, nextState } from "@/lib/flashcards";
import type { Flashcard } from "@/lib/flashcards";
import { useMounted, useStored } from "@/lib/useStored";

type Tab = "study" | "add" | "deck";
type Session = { queue: string[]; flipped: boolean; knew: number; again: number; total: number };
type Draft = { front: string; back: string; include: boolean };
type Option = { value: string; label: string };

const COUNTS = [5, 8, 10];
const selectClass = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2";
const labelClass = "block text-sm font-semibold text-blue-900";
const inputClass = "mt-1 w-full rounded-md border border-slate-300 px-3 py-2";

const tabClass = (active: boolean) =>
  `rounded-full px-4 py-2 text-sm font-semibold ${
    active ? "bg-blue-900 text-white" : "border border-slate-300 bg-white text-slate-700"
  }`;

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

export default function FlashcardsTool() {
  const mounted = useMounted();
  const { value: deck, setValue: setDeck } = useStored<Flashcard[]>(STORAGE_KEY, EMPTY_DECK);

  const [tab, setTab] = useState<Tab>("study");
  const [nowStamp, setNow] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Add tab
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(8);
  const [level, setLevel] = useState<ExplanationLevel>("intermediate");
  const [language, setLanguage] = useState<AnswerLanguage>("en");
  const [loading, setLoading] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [draftTopic, setDraftTopic] = useState("");
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [manualTopic, setManualTopic] = useState("");

  // Deck tab
  const [filter, setFilter] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  if (!mounted) {
    return <p className="text-sm text-slate-500">Loading your cards...</p>;
  }

  const now = nowStamp || Date.now();
  const dueCount = deck.filter((c) => isDue(c, now)).length;

  function switchTab(next: Tab) {
    setTab(next);
    setNow(Date.now());
    setNotice("");
    setError("");
    setConfirmClear(false);
  }

  function addCards(cards: { front: string; back: string; topic: string }[]): number {
    const known = new Set(deck.map((c) => c.front.trim().toLowerCase()));
    const t = Date.now();
    const fresh: Flashcard[] = [];

    for (const c of cards) {
      const key = c.front.trim().toLowerCase();
      if (!key || known.has(key)) continue;
      known.add(key);
      fresh.push({ id: newCardId(), front: c.front.trim(), back: c.back.trim(), topic: c.topic.trim(), box: 0, due: t, createdAt: t });
    }

    if (fresh.length === 0) return 0;
    const saved = setDeck((prev) => [...fresh, ...prev]);
    if (!saved) {
      setError("Your browser would not save the cards (storage may be full or blocked). They were not added.");
      return 0;
    }
    return fresh.length;
  }

  async function generate() {
    const t = topic.replace(/\s+/g, " ").trim();
    if (t.length < 2) {
      setError("Please type a topic first.");
      return;
    }
    setError("");
    setNotice("");
    setDrafts([]);
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: t, count, level, language }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setError(data?.error ?? `Something went wrong (code ${res.status}).`);
        return;
      }

      const cards = data.cards as { front: string; back: string }[];
      setDrafts(cards.map((c) => ({ ...c, include: true })));
      setDraftTopic(t);
    } catch {
      if (!controller.signal.aborted) {
        setError("Could not reach the server. Check your connection and try again.");
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }

  function addSelectedDrafts() {
    const chosen = drafts.filter((d) => d.include).map((d) => ({ front: d.front, back: d.back, topic: draftTopic }));
    if (chosen.length === 0) {
      setError("Please keep at least one card ticked.");
      return;
    }
    const added = addCards(chosen);
    if (added > 0) {
      setNotice(`${added} card${added === 1 ? "" : "s"} added to your deck.`);
      setDrafts([]);
      setError("");
    } else if (!error) {
      setNotice("Those cards are already in your deck.");
      setDrafts([]);
    }
  }

  function addManual() {
    if (front.trim().length < 2 || back.trim().length < 1) {
      setError("Please fill in both the front and the back of the card.");
      return;
    }
    const added = addCards([{ front, back, topic: manualTopic || "My cards" }]);
    if (added > 0) {
      setNotice("Card added to your deck.");
      setFront("");
      setBack("");
      setError("");
    } else if (!error) {
      setError("A card with that front is already in your deck.");
    }
  }

  function startSession(all: boolean) {
    const t = Date.now();
    setNow(t);
    const ids = deck.filter((c) => all || isDue(c, t)).map((c) => c.id);
    if (ids.length === 0) {
      setNotice("No cards are due right now. Come back later, or choose Study all cards.");
      return;
    }
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setNotice("");
    setSession({ queue: ids, flipped: false, knew: 0, again: 0, total: ids.length });
  }

  function answer(knewIt: boolean) {
    if (!session || session.queue.length === 0) return;
    const id = session.queue[0];
    const t = Date.now();
    setDeck((prev) => prev.map((c) => (c.id === id ? nextState(c, knewIt, t) : c)));
    const rest = session.queue.slice(1);
    setSession({
      queue: knewIt ? rest : [...rest, id],
      flipped: false,
      knew: session.knew + (knewIt ? 1 : 0),
      again: session.again + (knewIt ? 0 : 1),
      total: session.total,
    });
  }

  function endSession() {
    setSession(null);
    setNow(Date.now());
  }

  function deleteCard(id: string) {
    setDeck((prev) => prev.filter((c) => c.id !== id));
  }

  function clearDeck() {
    setDeck([]);
    setConfirmClear(false);
    setNotice("Your deck is now empty.");
  }

  const filtered = deck.filter((c) => {
    const f = filter.trim().toLowerCase();
    if (!f) return true;
    return c.front.toLowerCase().includes(f) || c.back.toLowerCase().includes(f) || c.topic.toLowerCase().includes(f);
  });

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => switchTab("study")} className={tabClass(tab === "study")}>
          Study {dueCount > 0 ? `(${dueCount} due)` : ""}
        </button>
        <button type="button" onClick={() => switchTab("add")} className={tabClass(tab === "add")}>
          Add cards
        </button>
        <button type="button" onClick={() => switchTab("deck")} className={tabClass(tab === "deck")}>
          My deck ({deck.length})
        </button>
      </div>

      <p className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
        Your cards are saved in this browser on this device only. Clearing your browser data or using another phone
        will not bring them back. They will move into your account in a later step.
      </p>

      {notice && (
        <p className="mt-3 rounded-md border border-teal-300 bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      {tab === "study" && (
        <div className="mt-4">
          {deck.length === 0 && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
              <p className="text-sm text-slate-700">Your deck is empty. Add some cards first.</p>
              <button
                type="button"
                onClick={() => switchTab("add")}
                className="mt-3 rounded-md bg-blue-900 px-5 py-3 text-sm font-semibold text-white"
              >
                Add cards
              </button>
            </div>
          )}

          {deck.length > 0 && !session && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
              <p className="text-lg font-bold text-blue-900">
                {dueCount} card{dueCount === 1 ? "" : "s"} due now
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Cards you know come back after {INTERVAL_DAYS.slice(1).join(", ")} days. Cards you miss come back
                until you get them.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => startSession(false)}
                  className="w-full rounded-md bg-blue-900 px-5 py-3 text-sm font-semibold text-white sm:w-auto"
                >
                  Study due cards
                </button>
                <button
                  type="button"
                  onClick={() => startSession(true)}
                  className="w-full rounded-md border border-slate-300 px-5 py-3 text-sm sm:w-auto"
                >
                  Study all cards
                </button>
              </div>
            </div>
          )}

          {session && session.queue.length > 0 && (() => {
            const card = deck.find((c) => c.id === session.queue[0]);
            if (!card) {
              return (
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-sm text-slate-700">This card is no longer in your deck.</p>
                  <button type="button" onClick={endSession} className="mt-3 rounded-md border border-slate-300 px-4 py-2 text-sm">
                    End session
                  </button>
                </div>
              );
            }
            const done = session.total - session.queue.length;
            return (
              <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-blue-900">
                    {session.queue.length} left
                  </p>
                  {card.topic && <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-900">{card.topic}</span>}
                  <button
                    type="button"
                    onClick={endSession}
                    className="ml-auto rounded-md border border-slate-300 px-3 py-1.5 text-xs"
                  >
                    End session
                  </button>
                </div>
                <div className="mt-2 h-2 w-full rounded-full bg-slate-200">
                  <div
                    className="h-2 rounded-full bg-teal-500"
                    style={{ width: `${Math.round((Math.max(done, 0) / session.total) * 100)}%` }}
                  />
                </div>

                <button
                  type="button"
                  aria-label={session.flipped ? "Showing the answer. Tap to show the question." : "Tap to show the answer"}
                  onClick={() => setSession({ ...session, flipped: !session.flipped })}
                  className={`mt-4 flex min-h-48 w-full flex-col items-center justify-center rounded-lg border-2 p-5 text-center ${
                    session.flipped ? "border-teal-400 bg-teal-50" : "border-blue-300 bg-blue-50"
                  }`}
                >
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {session.flipped ? "Answer" : "Question"}
                  </span>
                  <span className="mt-2 whitespace-pre-wrap text-lg font-medium text-slate-900">
                    {session.flipped ? card.back : card.front}
                  </span>
                  <span className="mt-3 text-xs text-slate-500">
                    {session.flipped ? "Tap to see the question again" : "Tap to show the answer"}
                  </span>
                </button>

                {session.flipped && (
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => answer(false)}
                      className="rounded-md border-2 border-amber-500 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900"
                    >
                      Again
                    </button>
                    <button
                      type="button"
                      onClick={() => answer(true)}
                      className="rounded-md border-2 border-green-500 bg-green-50 px-4 py-3 text-sm font-semibold text-green-900"
                    >
                      Got it
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {session && session.queue.length === 0 && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
              <p className="text-lg font-bold text-blue-900">Session finished</p>
              <p className="mt-2 text-sm text-slate-700">
                You reviewed {session.total} card{session.total === 1 ? "" : "s"}. You marked &quot;Got it&quot;{" "}
                {session.knew} time{session.knew === 1 ? "" : "s"} and &quot;Again&quot; {session.again} time
                {session.again === 1 ? "" : "s"}.
              </p>
              <button
                type="button"
                onClick={endSession}
                className="mt-4 rounded-md bg-blue-900 px-5 py-3 text-sm font-semibold text-white"
              >
                Done
              </button>
            </div>
          )}
        </div>
      )}

      {tab === "add" && (
        <div className="mt-4 space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void generate();
            }}
            className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6"
          >
            <p className="text-base font-semibold text-blue-900">Make cards with AI</p>
            <label htmlFor="ftopic" className={`${labelClass} mt-3`}>
              Topic
            </label>
            <input
              id="ftopic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={200}
              enterKeyHint="go"
              placeholder="Example: Signs of dehydration, Infection prevention"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-3"
            />
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Field
                id="fcount"
                label="Number of cards"
                value={String(count)}
                onChange={(v) => setCount(Number(v))}
                options={COUNTS.map((n) => ({ value: String(n), label: String(n) }))}
              />
              <Field
                id="flevel"
                label="Level"
                value={level}
                onChange={(v) => setLevel(v as ExplanationLevel)}
                options={LEVEL_OPTIONS}
              />
              <Field
                id="flang"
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
                {loading ? "Writing your cards..." : "Create cards"}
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

            {drafts.length > 0 && (
              <div className="mt-5">
                <p className="text-sm font-semibold text-blue-900">
                  Check the cards, untick any you do not want, then add them.
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  AI-written cards can contain mistakes. Compare them with your notes before relying on them.
                </p>
                <ul className="mt-3 space-y-2">
                  {drafts.map((d, i) => (
                    <li key={i} className="rounded-md border border-slate-200 p-3">
                      <label className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={d.include}
                          onChange={(e) =>
                            setDrafts((prev) => prev.map((x, k) => (k === i ? { ...x, include: e.target.checked } : x)))
                          }
                          className="mt-1"
                        />
                        <span className="text-sm">
                          <span className="block font-semibold text-slate-900">{d.front}</span>
                          <span className="mt-1 block text-slate-700">{d.back}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={addSelectedDrafts}
                  className="mt-3 w-full rounded-md bg-teal-500 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-600 sm:w-auto"
                >
                  Add selected cards to my deck
                </button>
              </div>
            )}
          </form>

          <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
            <p className="text-base font-semibold text-blue-900">Write your own card</p>
            <label htmlFor="mfront" className={`${labelClass} mt-3`}>
              Front (question or term)
            </label>
            <textarea
              id="mfront"
              value={front}
              onChange={(e) => setFront(e.target.value)}
              maxLength={300}
              rows={2}
              className="mt-1 w-full rounded-md border border-slate-300 p-3"
            />
            <label htmlFor="mback" className={`${labelClass} mt-3`}>
              Back (answer)
            </label>
            <textarea
              id="mback"
              value={back}
              onChange={(e) => setBack(e.target.value)}
              maxLength={600}
              rows={3}
              className="mt-1 w-full rounded-md border border-slate-300 p-3"
            />
            <label htmlFor="mtopic" className={`${labelClass} mt-3`}>
              Topic (optional)
            </label>
            <input
              id="mtopic"
              value={manualTopic}
              onChange={(e) => setManualTopic(e.target.value)}
              maxLength={80}
              className={inputClass}
            />
            <button
              type="button"
              onClick={addManual}
              className="mt-4 w-full rounded-md bg-blue-900 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 sm:w-auto"
            >
              Add card
            </button>
          </div>
        </div>
      )}

      {tab === "deck" && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
          {deck.length === 0 ? (
            <p className="text-sm text-slate-700">Your deck is empty.</p>
          ) : (
            <>
              <label htmlFor="filter" className={labelClass}>
                Search your cards
              </label>
              <input
                id="filter"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Type a word or topic"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
              />
              <p className="mt-2 text-xs text-slate-500">
                Showing {filtered.length} of {deck.length} card{deck.length === 1 ? "" : "s"}.
              </p>

              <ul className="mt-3 space-y-2">
                {filtered.map((c) => (
                  <li key={c.id} className="rounded-md border border-slate-200 p-3">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="font-semibold text-slate-900">{c.front}</p>
                        <p className="mt-1 whitespace-pre-wrap text-slate-700">{c.back}</p>
                        {c.topic && <p className="mt-1 text-xs text-slate-500">{c.topic}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteCard(c.id)}
                        className="rounded border border-red-300 px-2 py-1 text-xs text-red-700"
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="mt-5">
                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="rounded-md border border-red-300 px-4 py-2 text-sm text-red-700"
                  >
                    Delete all cards
                  </button>
                ) : (
                  <div className="rounded-md border border-red-300 bg-red-50 p-3">
                    <p className="text-sm text-red-800">This deletes every card on this device. It cannot be undone.</p>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={clearDeck}
                        className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white"
                      >
                        Yes, delete all
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}