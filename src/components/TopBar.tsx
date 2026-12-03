import React from "react";

export type AppView = "studio" | "chat" | "commands" | "vocabulary" | "history";

interface TopBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  onNewDraft: () => void;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: "studio", label: "Studio" },
  { id: "chat", label: "Chat" },
  { id: "commands", label: "Commands" },
  { id: "vocabulary", label: "Vocabulary" },
  { id: "history", label: "History" },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onChangeView,
  onNewDraft,
}) => {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-6">
        <button
          type="button"
          onClick={() => onChangeView("studio")}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700"
        >
          Magic Voice Writer
        </button>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-6 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                  isActive
                    ? "text-blue-700"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-700"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onNewDraft}
            className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            New Draft
          </button>
        </div>
      </div>
    </header>
  );
};
