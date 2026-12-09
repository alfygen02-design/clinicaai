"use client";

import {
  CITATION_OPTIONS,
  LANGUAGE_OPTIONS,
  LENGTH_OPTIONS,
  LEVEL_OPTIONS,
} from "@/lib/ai/options";
import type { AnswerSettings } from "@/lib/ai/options";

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

export default function SettingsFields({
  settings,
  onChange,
}: {
  settings: AnswerSettings;
  onChange: (patch: Partial<AnswerSettings>) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <SelectField
        id="lt-level"
        label="Explanation level"
        value={settings.level}
        onChange={(v) => onChange({ level: v as AnswerSettings["level"] })}
        options={LEVEL_OPTIONS}
      />
      <SelectField
        id="lt-length"
        label="Answer length"
        value={settings.length}
        onChange={(v) => onChange({ length: v as AnswerSettings["length"] })}
        options={LENGTH_OPTIONS}
      />
      <SelectField
        id="lt-language"
        label="Language"
        value={settings.language}
        onChange={(v) => onChange({ language: v as AnswerSettings["language"] })}
        options={LANGUAGE_OPTIONS}
      />
      <SelectField
        id="lt-citation"
        label="Citation style"
        value={settings.citationStyle}
        onChange={(v) => onChange({ citationStyle: v as AnswerSettings["citationStyle"] })}
        options={CITATION_OPTIONS}
      />
      <div className="sm:col-span-2">
        <label htmlFor="lt-subject" className={labelClass}>
          Clinical subject (optional)
        </label>
        <input
          id="lt-subject"
          value={settings.subject}
          onChange={(e) => onChange({ subject: e.target.value })}
          maxLength={80}
          placeholder="Example: Medical-surgical nursing"
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
        />
      </div>
    </div>
  );
}