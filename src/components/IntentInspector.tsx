import React, { useState } from "react";
import { Check, Code2, Plus, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { ProcessResponse } from "../types";

interface IntentInspectorProps {
  result: ProcessResponse | null;
  customVocabulary: string[];
  onAddVocab: (term: string) => void;
  onRemoveVocab: (term: string) => void;
}

const LANG_LABEL: Record<string, string> = {
  bn: "Bengali (bn)",
  en: "English (en)",
  banglish: "Banglish",
};

const ACTION_LABEL: Record<string, string> = {
  clean: "Clean Transcript",
  refine: "Refine Tone",
  translate: "Translate",
  command: "Voice Command",
};

export const IntentInspector: React.FC<IntentInspectorProps> = ({
  result,
  customVocabulary,
  onAddVocab,
  onRemoveVocab,
}) => {
  const [showRawJson, setShowRawJson] = useState(false);
  const [newTerm, setNewTerm] = useState("");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTerm.trim();
    if (!trimmed) return;
    onAddVocab(trimmed);
    setNewTerm("");
  };

  return (
    <aside className="w-full shrink-0 space-y-6 xl:w-80">
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Pipeline & Intent
          </h2>
          <button
            type="button"
            onClick={() => setShowRawJson((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-blue-700 whitespace-nowrap shrink-0"
          >
            <Code2 className="h-3.5 w-3.5" />
            {showRawJson ? "Summary" : "Raw JSON"}
          </button>
        </div>

        {!result ? (
          <p className="text-xs leading-relaxed text-slate-500">
            Record voice or submit a transcript to inspect safety status,
            language detection, command parsing, and pipeline stages.
          </p>
        ) : showRawJson ? (
          <pre className="max-h-96 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-800">
            {JSON.stringify(
              {
                safety: result.safety,
                language_detect: result.language_detect,
                command_check: result.command_check,
                intent: result.intent,
              },
              null,
              2
            )}
          </pre>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Safety Check</span>
              {result.safety.allowed ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Allowed
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-red-700">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Blocked ({result.safety.category})
                </span>
              )}
            </div>

            <dl className="divide-y divide-slate-100 border-t border-slate-100 text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500">Detected Language</dt>
                <dd className="font-medium text-slate-900">
                  {LANG_LABEL[result.intent.detected_language] ??
                    result.intent.detected_language}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500">Script Profile</dt>
                <dd className="font-medium text-slate-700">
                  {result.language_detect.dominant_script}
                  {result.language_detect.mixed ? " · mixed" : ""}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500">Routed Action</dt>
                <dd className="font-medium text-blue-700">
                  {ACTION_LABEL[result.intent.action] ?? result.intent.action}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500">Command</dt>
                <dd className="font-mono text-slate-900">
                  {result.intent.command ?? "null"}
                </dd>
              </div>
              {result.command_check.remainder_text && (
                <div className="py-2">
                  <dt className="text-slate-500">Hybrid Remainder</dt>
                  <dd className="mt-1 font-mono text-[11px] text-slate-800">
                    {result.command_check.remainder_text}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500">Confidence</dt>
                <dd className="font-mono font-medium tabular-nums text-slate-900">
                  {Math.round(result.intent.confidence * 100)}% (
                  {result.intent.confidence.toFixed(2)})
                </dd>
              </div>
            </dl>

            {result.stages.length > 0 && (
              <div className="border-t border-slate-100 pt-3 space-y-2">
                <div className="text-xs font-medium text-slate-700">
                  Execution Trace
                </div>
                <ul className="space-y-1.5 text-xs">
                  {result.stages.map((s) => (
                    <li
                      key={s.stage}
                      className="flex items-start justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 shrink-0">
                        {s.status === "applied" || s.status === "passed" ? (
                          <Check className="h-3 w-3 text-emerald-700" />
                        ) : s.status === "blocked" ? (
                          <X className="h-3 w-3 text-red-700" />
                        ) : (
                          <span className="inline-block w-3 text-center text-slate-300">
                            -
                          </span>
                        )}
                        {s.stage}
                      </span>
                      <span
                        className={`text-right truncate ${
                          s.status === "skipped"
                            ? "text-slate-400"
                            : s.status === "blocked"
                              ? "text-red-700"
                              : "text-slate-600"
                        }`}
                      >
                        {s.detail}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.applied_vocab.length > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <div className="text-xs font-medium text-slate-600">
                  Preserved Vocabulary
                </div>
                <p className="mt-1 text-xs text-slate-800">
                  {result.applied_vocab.join(" · ")}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Custom Vocabulary
          </h2>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            {customVocabulary.length}
          </span>
        </div>

        <form onSubmit={handleAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={newTerm}
            onChange={(e) => setNewTerm(e.target.value)}
            placeholder="Add name or term..."
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Add vocabulary term"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-blue-700 hover:text-blue-700"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>

        {customVocabulary.length === 0 ? (
          <p className="text-xs text-slate-500">No custom terms added yet.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {customVocabulary.map((term) => (
              <div
                key={term}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800"
              >
                <span className="max-w-[140px] truncate">{term}</span>
                <button
                  type="button"
                  onClick={() => onRemoveVocab(term)}
                  aria-label={`Remove ${term}`}
                  className="text-slate-400 hover:text-red-600"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
