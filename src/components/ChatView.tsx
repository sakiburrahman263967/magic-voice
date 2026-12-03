import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Square,
  Trash2,
} from "lucide-react";
import {
  ChatMessage,
  ProcessResponse,
  RelationshipType,
  TonePreset,
  UserSettings,
} from "../types";
import { AudioMeter } from "./AudioMeter";

interface ChatViewProps {
  messages: ChatMessage[];
  composerText: string;
  composerRaw: string;
  isAutoCorrected: boolean;
  isRecording: boolean;
  isTranscribing: boolean;
  isProcessing: boolean;
  audioLevels: number[];
  recordingSeconds: number;
  settings: UserSettings;
  lastResult: ProcessResponse | null;
  onChangeComposer: (text: string) => void;
  onRevertComposer: () => void;
  onSendChat: () => void;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onResetThread: () => void;
  onQuickTestInput: (text: string) => void;
}

const RELATIONSHIP_CHOICES: { value: RelationshipType; label: string }[] = [
  { value: "customer", label: "Customer" },
  { value: "colleague", label: "Colleague" },
  { value: "boss", label: "Boss" },
  { value: "friend", label: "Friend" },
  { value: "family", label: "Family" },
];

const TONE_CHOICES: { value: TonePreset; label: string }[] = [
  { value: "polite", label: "Polite" },
  { value: "formal", label: "Formal" },
  { value: "friendly", label: "Friendly" },
  { value: "respectful", label: "Respectful" },
];

const QUICK_CHAT_SAMPLES = [
  "ha kal 5 tay Gulshan 2 te dekha hobe",
  "bhai parcel ta kal pathay dimu, COD 1200 taka",
  "umm report ta aj e pathachi, wait na na kal sokale dibo",
  "pathao",
];

export const ChatView: React.FC<ChatViewProps> = ({
  messages,
  composerText,
  composerRaw,
  isAutoCorrected,
  isRecording,
  isTranscribing,
  isProcessing,
  audioLevels,
  recordingSeconds,
  settings,
  lastResult,
  onChangeComposer,
  onRevertComposer,
  onSendChat,
  onStartRecording,
  onStopRecording,
  onUpdateSettings,
  onResetThread,
  onQuickTestInput,
}) => {
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const [showRawOnId, setShowRawOnId] = useState<string | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-6 lg:flex-row lg:items-start">
      {/* Left Chat Controls */}
      <aside className="w-full shrink-0 space-y-5 lg:w-72">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Chat Auto-Correction
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Speech and typed drafts auto-correct after a short pause before
              sending.
            </p>
          </div>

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

          <div className="border-t border-slate-100 pt-3 space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="chat-relationship"
                className="block text-xs font-medium text-slate-700"
              >
                Chat Contact Role
              </label>
              <select
                id="chat-relationship"
                value={settings.relationship}
                onChange={(e) =>
                  onUpdateSettings({
                    relationship: e.target.value as RelationshipType,
                  })
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none"
              >
                {RELATIONSHIP_CHOICES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="chat-tone"
                className="block text-xs font-medium text-slate-700"
              >
                Reply Tone
              </label>
              <select
                id="chat-tone"
                value={settings.tone}
                onChange={(e) =>
                  onUpdateSettings({ tone: e.target.value as TonePreset })
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none"
              >
                {TONE_CHOICES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="text-xs font-semibold text-slate-900">
            Quick Chat Dictations
          </div>
          <div className="divide-y divide-slate-100">
            {QUICK_CHAT_SAMPLES.map((sample) => (
              <button
                key={sample}
                type="button"
                disabled={isProcessing || isTranscribing}
                onClick={() => onQuickTestInput(sample)}
                className="w-full py-2 text-left text-xs text-slate-600 hover:text-blue-700 disabled:opacity-40"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Main Chat Conversation & Composer */}
      <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h1 className="font-display text-base font-semibold text-slate-900">
              Tanvir · Webix Solution
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              {settings.auto_correct_before_send
                ? "Auto-correction active before send"
                : "Manual review only"}
              {" · "}
              {lastResult
                ? `Last detected: ${lastResult.intent.detected_language}`
                : "Ready"}
            </p>
          </div>

          <button
            type="button"
            onClick={onResetThread}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Reset Thread
          </button>
        </div>

        <div className="max-h-[420px] min-h-[280px] flex-1 space-y-4 overflow-y-auto bg-slate-50/50 p-5">
          {messages.map((msg) => {
            const isMe = msg.sender === "me";
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
              >
                <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-500">
                  <span className="font-medium text-slate-700">
                    {msg.senderName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time className="font-mono tabular-nums">
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                  {msg.detectedLanguage && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{msg.detectedLanguage}</span>
                    </>
                  )}
                </div>

                <div
                  className={`max-w-[82%] rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                    isMe
                      ? "bg-blue-700 text-white"
                      : "border border-slate-200 bg-white text-slate-900"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                </div>

                {msg.rawText && msg.rawText !== msg.text && (
                  <div className="mt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setShowRawOnId((cur) => (cur === msg.id ? null : msg.id))
                      }
                      className="text-[11px] text-slate-400 hover:text-slate-600"
                    >
                      {showRawOnId === msg.id
                        ? `Original: "${msg.rawText}"`
                        : "Show original speech"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          <div ref={scrollEndRef} />
        </div>

        {/* Chat Composer */}
        <div className="border-t border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {!isRecording ? (
                <button
                  type="button"
                  disabled={isTranscribing || isProcessing}
                  onClick={onStartRecording}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-blue-700 hover:text-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Mic className="h-3.5 w-3.5 text-blue-700" />
                  Speak Reply
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onStopRecording}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stop ({formatTimer(recordingSeconds)})
                </button>
              )}

              <AudioMeter levels={audioLevels} isRecording={isRecording} />
            </div>

            <div className="flex items-center gap-3 text-xs">
              {isTranscribing && (
                <span className="inline-flex items-center gap-1.5 font-medium text-blue-700">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Transcribing...
                </span>
              )}
              {isProcessing && (
                <span className="inline-flex items-center gap-1.5 font-medium text-blue-700">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Auto-correcting...
                </span>
              )}
              {!isProcessing && !isTranscribing && isAutoCorrected && (
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    Auto-corrected
                  </span>
                  {composerRaw && composerRaw !== composerText && (
                    <button
                      type="button"
                      onClick={onRevertComposer}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Revert
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-end gap-2">
            <textarea
              aria-label="Chat message composer"
              rows={2}
              value={composerText}
              onChange={(e) => onChangeComposer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  onSendChat();
                }
              }}
              placeholder="Speak or type Banglish / Bangla / English — pauses auto-correct before sending..."
              className="min-w-0 flex-1 resize-none rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              disabled={!composerText.trim() || isTranscribing}
              onClick={onSendChat}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
