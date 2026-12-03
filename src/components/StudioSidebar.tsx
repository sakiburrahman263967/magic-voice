import React from "react";
import {
  LanguageMode,
  OutputMode,
  RelationshipType,
  SamplePrompt,
  TargetLanguage,
  TonePreset,
  UserSettings,
} from "../types";
import { SAMPLE_PROMPTS } from "../data/presets";

interface StudioSidebarProps {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onSelectSample: (sample: SamplePrompt) => void;
  isProcessing: boolean;
}

const LANGUAGE_OPTIONS: { value: LanguageMode; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "bangla", label: "Bangla" },
  { value: "english", label: "English" },
  { value: "banglish", label: "Banglish" },
];

const OUTPUT_OPTIONS: { value: OutputMode; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "clean", label: "Clean" },
  { value: "refine", label: "Refine" },
  { value: "translate", label: "Translate" },
];

const TARGET_OPTIONS: { value: TargetLanguage; label: string }[] = [
  { value: "bn", label: "Bengali (bn)" },
  { value: "en", label: "English (en)" },
];

const TONE_OPTIONS: { value: TonePreset; label: string }[] = [
  { value: "polite", label: "Polite" },
  { value: "formal", label: "Formal" },
  { value: "friendly", label: "Friendly" },
  { value: "respectful", label: "Respectful" },
];

const RELATIONSHIP_OPTIONS: { value: RelationshipType; label: string }[] = [
  { value: "unknown", label: "General" },
  { value: "customer", label: "Customer" },
  { value: "colleague", label: "Colleague" },
  { value: "boss", label: "Boss" },
  { value: "friend", label: "Friend" },
  { value: "family", label: "Family" },
];

export const StudioSidebar: React.FC<StudioSidebarProps> = ({
  settings,
  onUpdateSettings,
  onSelectSample,
  isProcessing,
}) => {
  return (
    <aside className="w-full shrink-0 space-y-6 lg:w-72">
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Routing Settings
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Configure language mode, pipeline stage, and tone.
          </p>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="gemini-api-key"
            className="block text-xs font-medium text-slate-700"
          >
            Gemini API Key
          </label>
          <input
            id="gemini-api-key"
            type="password"
            value={settings.apiKey}
            onChange={(e) => onUpdateSettings({ apiKey: e.target.value.trim() })}
            placeholder="Paste your Gemini API key"
            autoComplete="off"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
          <p className="text-[11px] leading-relaxed text-slate-500">
            {settings.apiKey
              ? "API key saved on this device only."
              : "Add your key to enable voice features. It stays in this browser only — get a free key from Google AI Studio."}
          </p>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-700">
            Language Mode
          </label>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = settings.language_mode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateSettings({ language_mode: opt.value })}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-white text-blue-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-700">
            Output Mode
          </label>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            {OUTPUT_OPTIONS.map((opt) => {
              const active = settings.output_mode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateSettings({ output_mode: opt.value })}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-white text-blue-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-700">
            Translation Target
          </label>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            {TARGET_OPTIONS.map((opt) => {
              const active = settings.target_language === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateSettings({ target_language: opt.value })}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-white text-blue-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="tone-select"
              className="block text-xs font-medium text-slate-700"
            >
              Refinement Tone
            </label>
            <select
              id="tone-select"
              value={settings.tone}
              onChange={(e) =>
                onUpdateSettings({ tone: e.target.value as TonePreset })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none"
            >
              {TONE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="relationship-select"
              className="block text-xs font-medium text-slate-700"
            >
              Recipient Relationship
            </label>
            <select
              id="relationship-select"
              value={settings.relationship}
              onChange={(e) =>
                onUpdateSettings({
                  relationship: e.target.value as RelationshipType,
                })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none"
            >
              {RELATIONSHIP_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
            <span className="text-xs font-medium text-slate-700">
              Context-Aware Fix
            </span>
            <input
              type="checkbox"
              checked={settings.enable_context_fix}
              onChange={(e) =>
                onUpdateSettings({ enable_context_fix: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-700">
              Auto-Correct Before Send
            </span>
            <input
              type="checkbox"
              checked={settings.auto_correct_before_send}
              onChange={(e) =>
                onUpdateSettings({ auto_correct_before_send: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-700">
              Background Auto-Listen
            </span>
            <input
              type="checkbox"
              checked={settings.background_auto_listen}
              onChange={(e) =>
                onUpdateSettings({ background_auto_listen: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
            />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Sample Transcripts
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Load and route realistic utterances and hybrid commands.
          </p>
        </div>

        <div className="divide-y divide-slate-100">
          {SAMPLE_PROMPTS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={isProcessing}
              onClick={() => onSelectSample(sample)}
              className="w-full py-2.5 text-left transition-colors hover:text-blue-700 disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 truncate">
                  {sample.label}
                </span>
                <span className="text-[11px] font-medium text-slate-400 shrink-0">
                  {sample.category}
                </span>
              </div>
              <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                {sample.transcript}
              </p>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};
