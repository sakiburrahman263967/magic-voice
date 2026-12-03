import React, { useMemo, useState } from "react";
import { ArrowUpRight, Copy, Search, Trash2 } from "lucide-react";
import { DraftEntry } from "../types";

interface HistoryViewProps {
  entries: DraftEntry[];
  onLoadEntry: (entry: DraftEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  entries,
  onLoadEntry,
  onDeleteEntry,
  onClearAll,
}) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "sent" | "saved">("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (statusFilter !== "all" && entry.status !== statusFilter) return false;
      if (!q) return true;
      return (
        entry.processedText.toLowerCase().includes(q) ||
        entry.rawTranscript.toLowerCase().includes(q)
      );
    });
  }, [entries, search, statusFilter]);

  const handleCopy = async (entry: DraftEntry) => {
    try {
      await navigator.clipboard.writeText(entry.processedText);
      setCopiedId(entry.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="mx-auto max-w-[1160px] space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Dictation History
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review sent messages and saved drafts with original transcripts and
            routing metadata.
          </p>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-red-700 hover:border-red-200 hover:bg-red-50 whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear History
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(["all", "sent", "saved"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search transcripts or output..."
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white py-14 text-center">
          <p className="text-sm font-semibold text-slate-800">
            {entries.length === 0
              ? "No sent or saved drafts yet"
              : "No entries match your filter"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Use "Send & Save" or speak the "pathao" / "send" voice command in the
            Studio to archive drafts here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {filtered.map((entry) => (
            <article key={entry.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-900 capitalize">
                    {entry.status}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.intent.detected_language}</span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.intent.action}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {entry.tone} / {entry.relationship}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time className="font-mono tabular-nums">
                    {new Date(entry.timestamp).toLocaleString()}
                  </time>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleCopy(entry)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-blue-700 whitespace-nowrap shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedId === entry.id ? "Copied" : "Copy"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadEntry(entry)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    Load in Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.id)}
                    aria-label="Delete draft entry"
                    className="text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-slate-900 whitespace-pre-wrap">
                {entry.processedText}
              </p>

              {entry.rawTranscript && (
                <p className="text-xs text-slate-500">
                  Raw speech: {entry.rawTranscript}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
