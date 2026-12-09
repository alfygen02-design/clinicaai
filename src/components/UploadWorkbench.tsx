"use client";

import { useEffect, useRef, useState } from "react";
import type { ExtractedQuestion, ExtractionResult } from "@/lib/types";
import { getQuestionWarnings } from "@/lib/questionParser";
import { compressImage } from "@/lib/imageCompress";

type Status = "idle" | "loading" | "done" | "error";
type Tab = "document" | "photo";
type Photo = { id: number; file: File; url: string };

const MAX_DOC_BYTES = 4 * 1024 * 1024;
const MAX_PHOTOS = 4;
const MAX_PHOTO_TOTAL_BYTES = 3.8 * 1024 * 1024;

const tabClass = (active: boolean) =>
  `rounded-full px-4 py-2 text-sm font-semibold ${
    active ? "bg-blue-900 text-white" : "border border-slate-300 bg-white text-slate-700"
  }`;

export default function UploadWorkbench() {
  const [tab, setTab] = useState<Tab>("document");
  const [file, setFile] = useState<File | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [questions, setQuestions] = useState<ExtractedQuestion[]>([]);
  const [included, setIncluded] = useState<Record<string, boolean>>({});
  const [showRaw, setShowRaw] = useState(false);

  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const nextPhotoId = useRef(1);
  const photosRef = useRef<Photo[]>([]);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    return () => {
      photosRef.current.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, []);

  function switchTab(next: Tab) {
    setTab(next);
    setStatus("idle");
    setMessage("");
  }

  async function addPhotos(list: FileList | null) {
    if (!list || list.length === 0) return;
    const incoming = Array.from(list);

    if (photos.length + incoming.length > MAX_PHOTOS) {
      setStatus("error");
      setMessage(`You can add up to ${MAX_PHOTOS} photos at a time. Each photo is one page.`);
      return;
    }

    setPreparing(true);
    setStatus("idle");
    setMessage("");
    const added: Photo[] = [];

    try {
      for (const f of incoming) {
        if (!f.type.startsWith("image/") && !/\.(jpe?g|png|heic|heif)$/i.test(f.name)) {
          throw new Error(`"${f.name}" is not a photo.`);
        }
        const small = await compressImage(f);
        added.push({ id: nextPhotoId.current++, file: small, url: URL.createObjectURL(small) });
      }
      setPhotos((prev) => [...prev, ...added]);
    } catch (e) {
      added.forEach((p) => URL.revokeObjectURL(p.url));
      setStatus("error");
      setMessage(e instanceof Error ? e.message : "The photo could not be prepared. Please try again.");
    } finally {
      setPreparing(false);
    }
  }

  function removePhoto(id: number) {
    setPhotos((prev) => {
      const gone = prev.find((p) => p.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      return prev.filter((p) => p.id !== id);
    });
  }

  function clearPhotos() {
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    setPhotos([]);
  }

  async function submit(url: string, body: FormData) {
    setStatus("loading");
    setMessage("");
    setResult(null);
    setQuestions([]);

    try {
      const res = await fetch(url, { method: "POST", body });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setStatus("error");
        setMessage(data?.error ?? `The server rejected the upload (code ${res.status}).`);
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

  async function handleExtractDocument() {
    if (!file) {
      setStatus("error");
      setMessage("Please choose a file first.");
      return;
    }
    if (file.size > MAX_DOC_BYTES) {
      setStatus("error");
      setMessage("The file is too large. The maximum size is 4 MB.");
      return;
    }
    const body = new FormData();
    body.append("file", file);
    await submit("/api/extract", body);
  }

  async function handleExtractPhotos() {
    if (photos.length === 0) {
      setStatus("error");
      setMessage("Please take or choose at least one photo first.");
      return;
    }
    const total = photos.reduce((sum, p) => sum + p.file.size, 0);
    if (total > MAX_PHOTO_TOTAL_BYTES) {
      setStatus("error");
      setMessage("The photos are too large together. Please remove one.");
      return;
    }
    const body = new FormData();
    photos.forEach((p) => body.append("file", p.file, "page.jpg"));
    await submit("/api/extract-image", body);
  }

  function updateQuestion(id: string, patch: Partial<ExtractedQuestion>) {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }

  function updateOption(id: string, index: number, text: string) {
    setQuestions((prev) =>
      prev.map((q) =>
        q.id !== id ? q : { ...q, options: q.options.map((o, i) => (i === index ? { ...o, text } : o)) }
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
    setQuestions((prev) => [...prev, { id, number: next, heading: "", text: "", options: [], isCase: false }]);
    setIncluded((prev) => ({ ...prev, [id]: true }));
  }

  function setAll(value: boolean) {
    setIncluded(Object.fromEntries(questions.map((q) => [q.id, value])));
  }

  const selectedCount = questions.filter((q) => included[q.id]).length;
  const busy = status === "loading" || preparing;

  return (
    <div>
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:p-6">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => switchTab("document")} className={tabClass(tab === "document")}>
            Document (PDF or Word)
          </button>
          <button type="button" onClick={() => switchTab("photo")} className={tabClass(tab === "photo")}>
            Photos (camera)
          </button>
        </div>

        {tab === "document" && (
          <div className="mt-4">
            <label htmlFor="file" className="block text-sm font-semibold text-blue-900">
              Choose a questionnaire (PDF or DOCX, up to 4 MB)
            </label>
            <input
              id="file"
              type="file"
              accept=".pdf,.docx"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setStatus("idle");
                setMessage("");
              }}
              className="mt-2 block w-full text-sm text-slate-700 file:mr-4 file:rounded-md file:border-0 file:bg-teal-500 file:px-4 file:py-2 file:font-semibold file:text-white hover:file:bg-teal-600"
            />
            <button
              type="button"
              onClick={handleExtractDocument}
              disabled={busy}
              className="mt-4 rounded-md bg-blue-900 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {status === "loading" ? "Reading the file..." : "Extract questions"}
            </button>
          </div>
        )}

        {tab === "photo" && (
          <div className="mt-4">
            <p className="text-sm font-semibold text-blue-900">Take a photo of each page, in order</p>
            <ul className="mt-2 list-disc pl-5 text-sm text-slate-600">
              <li>Use good light and hold the camera steady.</li>
              <li>Lay the page flat with all four corners in the picture.</li>
              <li>Avoid shadows and glare. One page per photo, up to {MAX_PHOTOS} pages.</li>
              <li>Printed text works best. Handwriting may be read wrongly.</li>
            </ul>

            <p className="mt-3 rounded-md border border-teal-300 bg-teal-50 p-3 text-sm text-teal-900">
              <strong>Privacy:</strong> photos are sent to an AI service (Google) to read the text. On the free tier,
              Google may use content to improve its products. Never photograph patient names, hospital numbers or
              records.
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => cameraRef.current?.click()}
                disabled={busy || photos.length >= MAX_PHOTOS}
                className="rounded-md bg-teal-500 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-600 disabled:opacity-60"
              >
                Take photo
              </button>
              <button
                type="button"
                onClick={() => galleryRef.current?.click()}
                disabled={busy || photos.length >= MAX_PHOTOS}
                className="rounded-md border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 disabled:opacity-60"
              >
                Choose from gallery
              </button>
              {photos.length > 0 && (
                <button
                  type="button"
                  onClick={clearPhotos}
                  disabled={busy}
                  className="rounded-md border border-slate-300 bg-white px-5 py-3 text-sm text-slate-700 disabled:opacity-60"
                >
                  Clear photos
                </button>
              )}
            </div>

            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const input = e.target;
                void addPhotos(input.files).then(() => {
                  input.value = "";
                });
              }}
            />
            <input
              ref={galleryRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const input = e.target;
                void addPhotos(input.files).then(() => {
                  input.value = "";
                });
              }}
            />

            {preparing && <p className="mt-3 text-sm text-slate-600">Preparing your photo...</p>}

            {photos.length > 0 && (
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {photos.map((p, i) => (
                  <li key={p.id} className="rounded-md border border-slate-200 p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={`Page ${i + 1}`} className="h-28 w-full rounded object-cover" />
                    <p className="mt-1 text-xs text-slate-600">
                      Page {i + 1} ({Math.round(p.file.size / 1024)} KB)
                    </p>
                    <button
                      type="button"
                      onClick={() => removePhoto(p.id)}
                      disabled={busy}
                      className="mt-1 w-full rounded border border-red-300 px-2 py-1 text-xs text-red-700 disabled:opacity-60"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <button
              type="button"
              onClick={handleExtractPhotos}
              disabled={busy || photos.length === 0}
              className="mt-4 w-full rounded-md bg-blue-900 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 sm:w-auto"
            >
              {status === "loading" ? "Reading your photos... this can take a little while" : "Extract questions from photos"}
            </button>
          </div>
        )}

        {status === "error" && (
          <p role="alert" className="mt-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {message}
          </p>
        )}
      </div>

      {status === "done" && result && (
        <div className="mt-8">
          <h2 className="text-lg font-semibold text-blue-900">Review the extracted questions</h2>
          <p className="mt-1 text-sm text-slate-600">
            Source: {result.fileName}
            {result.pageCount ? ` (${result.pageCount} ${result.fileType === "image" ? "photo" : "page"}${result.pageCount === 1 ? "" : "s"})` : ""}
            . Found {questions.length} question{questions.length === 1 ? "" : "s"}. Please check each one against
            your original and correct any mistakes.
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
                    {isMcq && <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-900">Multiple choice</span>}
                    {q.isCase && <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-900">Case scenario</span>}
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

                  <button type="button" onClick={() => addOption(q.id)} className="mt-2 text-xs font-semibold text-teal-700">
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
              Answer generation for uploaded questionnaires is added in the next upload step, so the questions you
              checked here can be answered one by one.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}