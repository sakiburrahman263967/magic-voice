import React from "react";

interface AudioMeterProps {
  levels: number[];
  isRecording: boolean;
}

export const AudioMeter: React.FC<AudioMeterProps> = ({ levels, isRecording }) => {
  return (
    <div
      className="flex h-8 items-center gap-1"
      aria-label={isRecording ? "Live microphone input level" : "Microphone idle"}
    >
      {levels.map((level, idx) => {
        const heightPct = isRecording ? Math.max(14, Math.min(100, Math.round(level * 100))) : 14;
        return (
          <span
            key={idx}
            className={`w-1 rounded-sm transition-[height,background-color] duration-75 ${
              isRecording ? "bg-blue-700" : "bg-slate-200"
            }`}
            style={{ height: `${heightPct}%` }}
          />
        );
      })}
    </div>
  );
};
