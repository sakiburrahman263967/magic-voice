import React, { useMemo, useState } from "react";
import { Plus, RotateCcw, Search, Trash2 } from "lucide-react";

interface VocabularyViewProps {
  vocabulary: string[];
  onAddTerms: (terms: string[]) => void;
  onRemoveTerm: (term: string) => void;
  onResetDefaults: () => void;
}

const SUGGESTED_PACKS: { label: string; terms: string[] }[] = [
  {
    label: "Dhaka Locations",
    terms: ["Mirpur 12", "Gulshan 2", "Banani", "Dhanmondi", "Uttara", "Motijheel"],
  },
  {
    label: "E-Commerce & Delivery",
    terms: ["COD", "Pathao", "Steadfast", "RedX", "bKash", "Nagad"],
  },
  {
    label: "Workspace & Names",
    terms: ["Webix Solution", "Tanvir", "Sakib", "WhatsApp", "Google Meet"],
  },
];

export const VocabularyView: React.FC<VocabularyViewProps> = ({
  vocabulary,
  onAddTerms,
  onRemoveTerm,
  onResetDefaults,
}) => {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return vocabulary;
    return vocabulary.filter((term) => term.toLowerCase().includes(q));
  }, [vocabulary, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parts = input
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    onAddTerms(parts);
    setInput("");
  };

  return (
    <div className="mx-auto max-w-[1160px] space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Custom Vocabulary Guard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Proper nouns, brand names, and local terms defined here preserve
            exact spelling and capitalization across cleanup, refinement, and
            translation.
          </p>
        </div>

        <button
          type="button"
          onClick={onResetDefaults}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 hover:text-slate-900 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Restore Defaults
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5 lg:col-span-1">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Add Vocabulary Terms
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Enter one term or separate multiple terms with commas.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. Webix Solution, Tanvir, Gulshan 2"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add Terms
            </button>
          </form>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div className="text-xs font-semibold text-slate-700">
              Quick Term Packs
            </div>
            {SUGGESTED_PACKS.map((pack) => (
              <div
                key={pack.label}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-800">{pack.label}</div>
                  <div className="truncate text-slate-500">
                    {pack.terms.join(", ")}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onAddTerms(pack.terms)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-700 hover:text-blue-700 whitespace-nowrap shrink-0"
                >
                  Add Pack
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 lg:col-span-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <span>Active Dictionary</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="font-mono text-xs font-medium tabular-nums text-slate-500">
                {vocabulary.length} terms
              </span>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter terms..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                {vocabulary.length === 0
                  ? "No custom vocabulary terms saved"
                  : "No matching terms found"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Add names, neighborhoods, or brand terms on the left to protect
                their spelling.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {filtered.map((term) => (
                <div
                  key={term}
                  className="flex items-center justify-between gap-4 py-2.5"
                >
                  <span className="text-sm font-medium text-slate-900">
                    {term}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveTerm(term)}
                    aria-label={`Delete ${term}`}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-600 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
