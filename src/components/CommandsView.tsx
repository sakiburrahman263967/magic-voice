import React from "react";
import { Play } from "lucide-react";
import { VOICE_COMMANDS } from "../data/presets";

interface CommandsViewProps {
  onTestPhrase: (phrase: string) => void;
}

export const CommandsView: React.FC<CommandsViewProps> = ({ onTestPhrase }) => {
  return (
    <div className="mx-auto max-w-[1160px] space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Voice Commands Reference
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Speak any trigger phrase standalone or as a hybrid command like{" "}
            <span className="font-mono text-slate-800">
              "send koro ami asbo"
            </span>{" "}
            to execute actions automatically.
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-5 py-3.5">Command</th>
                <th className="px-5 py-3.5">Bangla</th>
                <th className="px-5 py-3.5">English</th>
                <th className="px-5 py-3.5">Banglish</th>
                <th className="px-5 py-3.5">Action</th>
                <th className="px-5 py-3.5 text-right">Test</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {VOICE_COMMANDS.map((item) => (
                <tr
                  key={item.command}
                  className="transition-colors hover:bg-slate-50/70"
                >
                  <td className="px-5 py-4 align-top">
                    <div className="font-mono text-xs font-semibold text-blue-700">
                      {item.command}
                    </div>
                    <div className="mt-0.5 text-xs font-medium text-slate-900">
                      {item.title}
                    </div>
                  </td>
                  <td className="px-5 py-4 align-top text-xs text-slate-700">
                    {item.banglaTriggers.join(" · ")}
                  </td>
                  <td className="px-5 py-4 align-top text-xs text-slate-700">
                    {item.englishTriggers.join(" · ")}
                  </td>
                  <td className="px-5 py-4 align-top font-mono text-xs text-slate-700">
                    {item.banglishTriggers.join(" · ")}
                  </td>
                  <td className="px-5 py-4 align-top text-xs leading-relaxed text-slate-600">
                    {item.effect}
                  </td>
                  <td className="px-5 py-4 align-top text-right">
                    <button
                      type="button"
                      onClick={() => onTestPhrase(item.banglishTriggers[0])}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-700 hover:text-blue-700 whitespace-nowrap shrink-0"
                    >
                      <Play className="h-3 w-3" />
                      Run
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
