import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Eraser,
  Languages,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Upload,
  Volume2,
} from "lucide-react";
import {
  ChatMessage,
  DraftEntry,
  ProcessResponse,
  SamplePrompt,
  UserSettings,
} from "./types";
import { DEFAULT_CUSTOM_VOCABULARY } from "./data/presets";
import { AppView, TopBar } from "./components/TopBar";
import { AudioMeter } from "./components/AudioMeter";
import { StudioSidebar } from "./components/StudioSidebar";
import { IntentInspector } from "./components/IntentInspector";
import { ChatView } from "./components/ChatView";
import { CommandsView } from "./components/CommandsView";
import { VocabularyView } from "./components/VocabularyView";
import { HistoryView } from "./components/HistoryView";

const STORAGE_SETTINGS_KEY = "mvw_settings_v2";
const STORAGE_HISTORY_KEY = "mvw_history_v1";
const STORAGE_CHAT_KEY = "mvw_chat_v1";
const DEFAULT_METER = new Array<number>(24).fill(0.14);

const DEFAULT_SETTINGS: UserSettings = {
  language_mode: "auto",
  output_mode: "auto",
  target_language: "en",
  tone: "polite",
  relationship: "customer",
  enable_context_fix: true,
  auto_correct_before_send: true,
  background_auto_listen: true,
  custom_vocabulary: DEFAULT_CUSTOM_VOCABULARY,
};

const INITIAL_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: "seed-1",
    sender: "other",
    senderName: "Tanvir (Webix Solution)",
    text: "Are we still meeting on Friday at Gulshan 2? Also let me know about the parcel.",
    timestamp: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
  },
];

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionConstructor():
  | (new () => SpeechRecognitionLike)
  | null {
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read audio data."));
    reader.readAsDataURL(blob);
  });
}

function removeLastSegment(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  const lines = trimmed.split("\n");
  if (lines.length > 1) {
    return lines.slice(0, -1).join("\n").trim();
  }
  const sentences = trimmed.split(/(?<=[.!?।])\s+/);
  if (sentences.length > 1) {
    return sentences.slice(0, -1).join(" ").trim();
  }
  return "";
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>("studio");

  const [settings, setSettings] = useState<UserSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (saved) {
        return { ...DEFAULT_SETTINGS, ...(JSON.parse(saved) as Partial<UserSettings>) };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SETTINGS;
  });

  const [history, setHistory] = useState<DraftEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_HISTORY_KEY);
      if (saved) {
        return JSON.parse(saved) as DraftEntry[];
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CHAT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_CHAT_MESSAGES;
  });

  // Studio state
  const [rawTranscript, setRawTranscript] = useState("");
  const [draftText, setDraftText] = useState("");
  const [lastResult, setLastResult] = useState<ProcessResponse | null>(null);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [lastProcessedRaw, setLastProcessedRaw] = useState("");

  // Chat composer state
  const [chatComposer, setChatComposer] = useState("");
  const [chatComposerRaw, setChatComposerRaw] = useState("");
  const [chatAutoCorrected, setChatAutoCorrected] = useState(false);
  const [lastCorrectedChatVal, setLastCorrectedChatVal] = useState("");

  // Shared capture & processing state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>(DEFAULT_METER);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);

  const [notice, setNotice] = useState<{
    type: "info" | "success" | "error";
    text: string;
  } | null>(null);

  // Refs for capture, silence detection, and debounced background auto-correct
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeViewRef = useRef<AppView>(activeView);
  const recordingTargetRef = useRef<"studio" | "chat">("studio");
  const studioDebounceRef = useRef<number | null>(null);
  const chatDebounceRef = useRef<number | null>(null);

  useEffect(() => {
    activeViewRef.current = activeView;
  }, [activeView]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history));
    } catch {
      // ignore storage errors
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CHAT_KEY, JSON.stringify(chatMessages));
    } catch {
      // ignore storage errors
    }
  }, [chatMessages]);

  useEffect(() => {
    return () => {
      cleanupAudioCapture();
      if (studioDebounceRef.current) window.clearTimeout(studioDebounceRef.current);
      if (chatDebounceRef.current) window.clearTimeout(chatDebounceRef.current);
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
    };
  }, []);

  const wordCount = useMemo(() => {
    const t = draftText.trim();
    return t ? t.split(/\s+/).length : 0;
  }, [draftText]);

  const charCount = draftText.length;

  function updateSettings(patch: Partial<UserSettings>) {
    setSettings((prev) => ({ ...prev, ...patch }));
  }

  function addVocabTerms(terms: string[]) {
    setSettings((prev) => {
      const existingLower = new Set(prev.custom_vocabulary.map((t) => t.toLowerCase()));
      const additions = terms.filter((t) => {
        const clean = t.trim();
        if (!clean || existingLower.has(clean.toLowerCase())) return false;
        existingLower.add(clean.toLowerCase());
        return true;
      });
      if (additions.length === 0) return prev;
      return {
        ...prev,
        custom_vocabulary: [...prev.custom_vocabulary, ...additions],
      };
    });
  }

  function removeVocabTerm(term: string) {
    setSettings((prev) => ({
      ...prev,
      custom_vocabulary: prev.custom_vocabulary.filter((t) => t !== term),
    }));
  }

  const pushDraft = useCallback((nextText: string) => {
    setDraftText((current) => {
      setUndoStack((prev) => [...prev.slice(-14), current]);
      return nextText;
    });
  }, []);

  const archiveDraft = useCallback(
    (
      textToSave: string,
      sourceRaw: string,
      status: "sent" | "saved",
      resultSnapshot?: ProcessResponse | null
    ) => {
      const trimmed = textToSave.trim();
      if (!trimmed) return;
      const snap = resultSnapshot ?? lastResult;
      const entry: DraftEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
        rawTranscript: sourceRaw,
        cleanedText: snap?.cleaned_text || trimmed,
        processedText: trimmed,
        intent: snap?.intent ?? {
          detected_language: "en",
          action: "clean",
          command: status === "sent" ? "send" : null,
          confidence: 1,
        },
        tone: settings.tone,
        relationship: settings.relationship,
        targetLanguage: settings.target_language,
        status,
      };
      setHistory((prev) => [entry, ...prev]);
    },
    [lastResult, settings.relationship, settings.target_language, settings.tone]
  );

  const callProcessApi = useCallback(
    async (
      inputText: string,
      existingDraft: string,
      recentMessages: string[]
    ): Promise<ProcessResponse> => {
      const res = await fetch("/api/voice/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: inputText,
          existing_draft: existingDraft,
          recent_messages: recentMessages,
          settings,
        }),
      });
      const data = (await res.json()) as ProcessResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to process transcript.");
      }
      return data;
    },
    [settings]
  );

  const processForStudio = useCallback(
    async (inputText: string, mode: "append" | "replace" = "append") => {
      const trimmed = inputText.trim();
      if (!trimmed) return;

      setIsProcessing(true);
      setNotice(null);

      try {
        const recentMessages = history.slice(0, 3).map((item) => item.processedText);
        const data = await callProcessApi(trimmed, draftText, recentMessages);
        setLastResult(data);
        setLastProcessedRaw(trimmed);

        if (data.blocked) {
          setNotice({
            type: "error",
            text: `Blocked by Safety Check (${data.safety.category}): ${data.safety.reason || "Restricted content."}`,
          });
          return;
        }

        const cmd = data.intent.command;

        if (cmd === "clear") {
          pushDraft("");
          setRawTranscript("");
          setLastProcessedRaw("");
          setNotice({ type: "info", text: "Voice command executed: editor cleared." });
          return;
        }

        if (cmd === "delete_last") {
          const shortened = removeLastSegment(draftText);
          pushDraft(shortened);
          setNotice({
            type: "info",
            text: shortened
              ? "Voice command executed: removed last segment."
              : "Voice command executed: cleared remaining text.",
          });
          return;
        }

        if (cmd === "cancel") {
          setRawTranscript("");
          setLastProcessedRaw("");
          setNotice({
            type: "info",
            text: "Voice command executed: pending dictation canceled.",
          });
          return;
        }

        if (cmd === "send") {
          const combined = data.processed_text
            ? draftText.trim()
              ? `${draftText.trim()}\n${data.processed_text}`
              : data.processed_text
            : draftText.trim();

          if (!combined) {
            setNotice({
              type: "error",
              text: "Voice command 'send' received, but the editor draft is empty.",
            });
            return;
          }

          archiveDraft(combined, trimmed, "sent", data);
          pushDraft("");
          setRawTranscript("");
          setLastProcessedRaw("");
          setNotice({
            type: "success",
            text: "Auto-corrected and sent draft to History.",
          });
          return;
        }

        if (cmd === "refine" || cmd === "translate_en" || cmd === "translate_bn") {
          if (data.processed_text) {
            if (data.command_check.remainder_text && mode === "append") {
              const next = draftText.trim()
                ? `${draftText.trim()}\n${data.processed_text}`
                : data.processed_text;
              pushDraft(next);
            } else {
              pushDraft(data.processed_text);
            }
            setNotice({
              type: "success",
              text:
                cmd === "refine"
                  ? `Refined draft (${settings.tone} tone).`
                  : `Translated draft (${cmd === "translate_en" ? "en" : "bn"}).`,
            });
          } else {
            setNotice({
              type: "error",
              text: "No draft text to transform yet.",
            });
          }
          return;
        }

        if (data.processed_text) {
          if (mode === "replace") {
            pushDraft(data.processed_text);
          } else {
            const next = draftText.trim()
              ? `${draftText.trim()}\n${data.processed_text}`
              : data.processed_text;
            pushDraft(next);
          }
          setNotice({
            type: "success",
            text: `Auto-corrected (${data.intent.detected_language} · ${data.intent.action}) before sending.`,
          });
        }
      } catch (err) {
        setNotice({
          type: "error",
          text: err instanceof Error ? err.message : "Failed to process transcript.",
        });
      } finally {
        setIsProcessing(false);
      }
    },
    [archiveDraft, callProcessApi, draftText, history, pushDraft, settings.tone]
  );

  const postChatMessage = useCallback(
    (finalText: string, rawText?: string, detectedLang?: ProcessResponse["intent"]["detected_language"]) => {
      const clean = finalText.trim();
      if (!clean) return;
      const msg: ChatMessage = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: "me",
        senderName: "You",
        text: clean,
        rawText: rawText && rawText !== clean ? rawText : undefined,
        detectedLanguage: detectedLang,
        timestamp: new Date().toISOString(),
      };
      setChatMessages((prev) => [...prev, msg]);
      setChatComposer("");
      setChatComposerRaw("");
      setChatAutoCorrected(false);
      setLastCorrectedChatVal("");
    },
    []
  );

  const processForChat = useCallback(
    async (inputText: string, autoSendAfter = false) => {
      const trimmed = inputText.trim();
      if (!trimmed) return;

      setIsProcessing(true);
      setNotice(null);

      try {
        const recentChat = chatMessages.slice(-3).map((m) => m.text);
        const data = await callProcessApi(trimmed, chatComposer, recentChat);
        setLastResult(data);

        if (data.blocked) {
          setNotice({
            type: "error",
            text: `Blocked by Safety Check (${data.safety.category}): ${data.safety.reason || "Restricted content."}`,
          });
          return;
        }

        const cmd = data.intent.command;

        if (cmd === "clear") {
          setChatComposer("");
          setChatComposerRaw("");
          setChatAutoCorrected(false);
          setLastCorrectedChatVal("");
          return;
        }

        if (cmd === "delete_last") {
          const shortened = removeLastSegment(chatComposer);
          setChatComposer(shortened);
          setLastCorrectedChatVal(shortened);
          return;
        }

        if (cmd === "cancel") {
          setChatAutoCorrected(false);
          return;
        }

        if (cmd === "send") {
          const toSend = data.processed_text
            ? data.processed_text
            : chatComposer.trim();
          if (toSend) {
            postChatMessage(
              toSend,
              data.command_check.remainder_text || chatComposerRaw || trimmed,
              data.intent.detected_language
            );
          }
          return;
        }

        const corrected = data.processed_text || trimmed;
        if (autoSendAfter) {
          postChatMessage(corrected, trimmed, data.intent.detected_language);
        } else {
          setChatComposerRaw(trimmed);
          setChatComposer(corrected);
          setLastCorrectedChatVal(corrected);
          setChatAutoCorrected(true);
        }
      } catch (err) {
        setNotice({
          type: "error",
          text: err instanceof Error ? err.message : "Chat auto-correction failed.",
        });
      } finally {
        setIsProcessing(false);
      }
    },
    [callProcessApi, chatComposer, chatComposerRaw, chatMessages, postChatMessage]
  );

  // Background Auto-Correction on typing pause in Studio Raw Input
  const handleRawTranscriptChange = (val: string) => {
    setRawTranscript(val);
    if (studioDebounceRef.current) {
      window.clearTimeout(studioDebounceRef.current);
      studioDebounceRef.current = null;
    }
    if (!settings.auto_correct_before_send) return;
    const trimmed = val.trim();
    if (trimmed.length < 4 || trimmed === lastProcessedRaw) return;

    studioDebounceRef.current = window.setTimeout(() => {
      if (!isRecording && !isTranscribing && !isProcessing) {
        void processForStudio(trimmed, "replace");
      }
    }, 1200);
  };

  // Background Auto-Correction on typing pause in Chat Composer
  const handleChatComposerChange = (val: string) => {
    setChatComposer(val);
    setChatAutoCorrected(false);
    if (chatDebounceRef.current) {
      window.clearTimeout(chatDebounceRef.current);
      chatDebounceRef.current = null;
    }
    if (!settings.auto_correct_before_send) return;
    const trimmed = val.trim();
    if (trimmed.length < 4 || trimmed === lastCorrectedChatVal) return;

    chatDebounceRef.current = window.setTimeout(() => {
      if (!isRecording && !isTranscribing && !isProcessing) {
        void processForChat(trimmed, false);
      }
    }, 1150);
  };

  async function handleSendChat() {
    if (chatDebounceRef.current) {
      window.clearTimeout(chatDebounceRef.current);
      chatDebounceRef.current = null;
    }
    const trimmed = chatComposer.trim();
    if (!trimmed) return;

    // If auto-correct is enabled and text changed since last correction, correct before sending
    if (
      settings.auto_correct_before_send &&
      trimmed !== lastCorrectedChatVal &&
      !isProcessing
    ) {
      await processForChat(trimmed, true);
      return;
    }

    postChatMessage(
      trimmed,
      chatComposerRaw || undefined,
      lastResult?.intent.detected_language
    );
  }

  async function handleSendAndSaveStudio() {
    if (studioDebounceRef.current) {
      window.clearTimeout(studioDebounceRef.current);
      studioDebounceRef.current = null;
    }

    const rawTrimmed = rawTranscript.trim();
    if (
      settings.auto_correct_before_send &&
      rawTrimmed &&
      rawTrimmed !== lastProcessedRaw &&
      !isProcessing
    ) {
      // Auto-correct raw speech right before sending/archiving
      try {
        setIsProcessing(true);
        const recentMessages = history.slice(0, 3).map((item) => item.processedText);
        const data = await callProcessApi(rawTrimmed, draftText, recentMessages);
        setLastResult(data);
        if (!data.blocked && data.processed_text) {
          archiveDraft(data.processed_text, rawTrimmed, "sent", data);
          setDraftText("");
          setRawTranscript("");
          setLastProcessedRaw("");
          setNotice({
            type: "success",
            text: "Auto-corrected and sent draft to History.",
          });
          return;
        }
      } catch (err) {
        setNotice({
          type: "error",
          text: err instanceof Error ? err.message : "Failed to auto-correct before send.",
        });
        return;
      } finally {
        setIsProcessing(false);
      }
    }

    if (!draftText.trim()) return;
    archiveDraft(draftText, rawTranscript, "sent");
    pushDraft("");
    setRawTranscript("");
    setLastProcessedRaw("");
    setNotice({
      type: "success",
      text: "Draft sent and saved to History.",
    });
  }

  function cleanupAudioCapture() {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore stop error
      }
      speechRecRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setAudioLevels(DEFAULT_METER);
  }

  async function transcribeAudioBlob(blob: Blob, mimeType: string, target: "studio" | "chat") {
    setIsTranscribing(true);
    setNotice(null);

    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await fetch("/api/voice/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64,
          mimeType,
          languageMode: settings.language_mode,
          customVocabulary: settings.custom_vocabulary,
        }),
      });

      const data = (await res.json()) as { transcript?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Audio transcription failed.");
      }

      const transcript = (data.transcript ?? "").trim();
      if (!transcript) {
        setNotice({
          type: "info",
          text: "No clear speech detected in the recording.",
        });
        return;
      }

      if (target === "chat") {
        setChatComposerRaw(transcript);
        if (settings.auto_correct_before_send) {
          await processForChat(transcript, false);
        } else {
          setChatComposer(transcript);
        }
      } else {
        setRawTranscript(transcript);
        await processForStudio(transcript, "append");
      }
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to transcribe audio.",
      });
    } finally {
      setIsTranscribing(false);
    }
  }

  function stopRecording() {
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    } else {
      cleanupAudioCapture();
    }
  }

  async function startRecording(target: "studio" | "chat" = activeView === "chat" ? "chat" : "studio") {
    setNotice(null);
    recordingTargetRef.current = target;

    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice({
        type: "error",
        text: "Microphone recording is not supported in this browser. You can upload audio or type directly.",
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "audio/mp4";

      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const cleanMime = mimeType.split(";")[0] || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: cleanMime });
        cleanupAudioCapture();
        if (blob.size > 0) {
          void transcribeAudioBlob(blob, cleanMime, recordingTargetRef.current);
        }
      };

      // Live Web Audio metering + silence auto-stop when background_auto_listen is enabled
      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      let hasSpoken = false;
      let silenceStartedAt: number | null = null;

      const updateMeter = () => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        const bars = Array.from({ length: 24 }, (_, i) => {
          const val = dataArray[i % dataArray.length] ?? 0;
          sum += val;
          return val / 255;
        });
        const avgLevel = sum / (24 * 255);
        setAudioLevels(bars);

        if (settings.background_auto_listen && recorder.state === "recording") {
          if (avgLevel > 0.065) {
            hasSpoken = true;
            silenceStartedAt = null;
          } else if (hasSpoken) {
            if (silenceStartedAt === null) {
              silenceStartedAt = Date.now();
            } else if (Date.now() - silenceStartedAt > 1800) {
              setIsRecording(false);
              recorder.stop();
              return;
            }
          }
        }

        animFrameRef.current = requestAnimationFrame(updateMeter);
      };
      updateMeter();

      // Optional live interim preview via browser SpeechRecognition
      const SpeechRec = getSpeechRecognitionConstructor();
      if (SpeechRec) {
        try {
          const rec = new SpeechRec();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang =
            settings.language_mode === "bangla"
              ? "bn-BD"
              : settings.language_mode === "english"
                ? "en-US"
                : "bn-BD";
          rec.onresult = (ev) => {
            let live = "";
            for (let i = 0; i < ev.results.length; i++) {
              live += ev.results[i][0].transcript + " ";
            }
            if (live.trim()) {
              if (recordingTargetRef.current === "chat") {
                setChatComposer(live.trim());
              } else {
                setRawTranscript(live.trim());
              }
            }
          };
          rec.onerror = () => undefined;
          rec.start();
          speechRecRef.current = rec;
        } catch {
          // ignore if browser SpeechRecognition fails
        }
      }

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      cleanupAudioCapture();
      setNotice({
        type: "error",
        text: "Microphone permission was denied. Allow mic access or paste/upload audio below.",
      });
    }
  }

  async function handleAudioUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await transcribeAudioBlob(file, file.type || "audio/webm", "studio");
  }

  async function handleConvertBanglish() {
    const sourceText = draftText.trim() || rawTranscript.trim();
    if (!sourceText) return;
    setIsProcessing(true);
    setNotice(null);
    try {
      const res = await fetch("/api/voice/banglish-to-bn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sourceText,
          customVocabulary: settings.custom_vocabulary,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Conversion failed.");
      if (data.text) {
        pushDraft(data.text);
        setNotice({ type: "success", text: "Converted Banglish text to Bengali Unicode." });
      }
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Conversion failed.",
      });
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleQuickRefine() {
    const sourceText = draftText.trim();
    if (!sourceText) return;
    setIsProcessing(true);
    setNotice(null);
    try {
      const hasBengali = /[\u0980-\u09FF]/.test(sourceText);
      const res = await fetch("/api/voice/refine-tone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sourceText,
          language: hasBengali ? "bn" : "en",
          tone: settings.tone,
          relationship: settings.relationship,
          customVocabulary: settings.custom_vocabulary,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Tone refinement failed.");
      if (data.text) {
        pushDraft(data.text);
        setNotice({
          type: "success",
          text: `Refined draft for ${settings.relationship} in ${settings.tone} tone.`,
        });
      }
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Tone refinement failed.",
      });
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleReadAloud() {
    const text = draftText.trim();
    if (!text) return;

    if (isSpeaking && audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
      setIsSpeaking(false);
      return;
    }

    setIsSpeaking(true);
    setNotice(null);
    try {
      const res = await fetch("/api/voice/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || "Speech synthesis failed.");
      }

      const audio = new Audio(`data:${data.mimeType ?? "audio/wav"};base64,${data.audioBase64}`);
      audioPlayerRef.current = audio;
      audio.onended = () => setIsSpeaking(false);
      audio.onerror = () => setIsSpeaking(false);
      await audio.play();
    } catch (err) {
      setIsSpeaking(false);
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to play speech.",
      });
    }
  }

  async function handleCopyDraft() {
    if (!draftText.trim()) return;
    try {
      await navigator.clipboard.writeText(draftText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  }

  function handleNewDraft() {
    if (draftText.trim()) {
      archiveDraft(draftText, rawTranscript, "saved");
    }
    setDraftText("");
    setRawTranscript("");
    setLastProcessedRaw("");
    setUndoStack([]);
    setLastResult(null);
    setNotice(null);
    setActiveView("studio");
  }

  function handleSelectSample(sample: SamplePrompt) {
    setRawTranscript(sample.transcript);
    void processForStudio(sample.transcript, "append");
  }

  function handleTestCommandPhrase(phrase: string) {
    setActiveView("studio");
    setRawTranscript(phrase);
    void processForStudio(phrase, "append");
  }

  function handleUndo() {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setDraftText(prev);
  }

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        onNewDraft={handleNewDraft}
      />

      <main className="mx-auto max-w-[1440px] px-6 py-8">
        {activeView === "studio" && (
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
            <StudioSidebar
              settings={settings}
              onUpdateSettings={updateSettings}
              onSelectSample={handleSelectSample}
              isProcessing={isProcessing || isTranscribing}
            />

            <section className="min-w-0 flex-1 space-y-6">
              {/* Voice Capture & Raw Transcript Panel */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {!isRecording ? (
                      <button
                        type="button"
                        disabled={isTranscribing || isProcessing}
                        onClick={() => void startRecording("studio")}
                        className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Mic className="h-4 w-4" />
                        Record Voice
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap shrink-0"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        Stop Recording
                      </button>
                    )}

                    <AudioMeter levels={audioLevels} isRecording={isRecording} />

                    {isRecording && (
                      <span className="font-mono text-xs font-medium tabular-nums text-red-700">
                        Recording · {formatTimer(recordingSeconds)}
                      </span>
                    )}
                    {isTranscribing && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Transcribing audio...
                      </span>
                    )}
                    {!isRecording && !isTranscribing && settings.auto_correct_before_send && (
                      <span className="text-xs text-slate-500">
                        Background auto-correct on
                        {settings.background_auto_listen ? " · Pause auto-stop" : ""}
                      </span>
                    )}
                  </div>

                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="audio/*"
                      onChange={handleAudioUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isRecording || isTranscribing || isProcessing}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Upload Audio
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="raw-transcript"
                      className="text-xs font-medium text-slate-700"
                    >
                      Raw Speech Transcript
                    </label>
                    <span className="text-xs text-slate-400">
                      {settings.auto_correct_before_send
                        ? "Auto-corrects automatically after you pause"
                        : "Supports Bangla, English, Banglish, and voice commands"}
                    </span>
                  </div>

                  <textarea
                    id="raw-transcript"
                    rows={3}
                    value={rawTranscript}
                    onChange={(e) => handleRawTranscriptChange(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                        e.preventDefault();
                        void processForStudio(rawTranscript, "append");
                      }
                    }}
                    placeholder="Speak via microphone or type messy Bangla / Banglish / English speech here..."
                    className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-400">
                      Ctrl+Enter or pause to process
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isProcessing || isTranscribing || !rawTranscript.trim()}
                        onClick={() => {
                          setRawTranscript("");
                          setLastProcessedRaw("");
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        Clear Input
                      </button>
                      <button
                        type="button"
                        disabled={isProcessing || isTranscribing || !rawTranscript.trim()}
                        onClick={() => void processForStudio(rawTranscript, "append")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {isProcessing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        {isProcessing ? "Auto-correcting..." : "Process Speech"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {notice && (
                <div
                  role="status"
                  className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium ${
                    notice.type === "error"
                      ? "border-red-200 bg-red-50 text-red-800"
                      : notice.type === "success"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-white text-slate-800"
                  }`}
                >
                  {notice.type === "error" ? (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  ) : (
                    <Check className="h-4 w-4 shrink-0" />
                  )}
                  <span>{notice.text}</span>
                </div>
              )}

              {/* Writing Output Editor */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="font-display text-base font-semibold text-slate-900">
                      Document Output
                    </h1>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span>{wordCount} words</span>
                      <span aria-hidden="true">·</span>
                      <span>{charCount} characters</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isProcessing || (!draftText.trim() && !rawTranscript.trim())}
                      onClick={handleConvertBanglish}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-700 hover:text-blue-700 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <Languages className="h-3.5 w-3.5" />
                      Banglish → বাংলা
                    </button>

                    <button
                      type="button"
                      disabled={isProcessing || !draftText.trim()}
                      onClick={handleQuickRefine}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-700 hover:text-blue-700 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Refine Tone
                    </button>

                    <button
                      type="button"
                      disabled={!draftText.trim()}
                      onClick={handleReadAloud}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-700 hover:text-blue-700 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      {isSpeaking ? "Stop Audio" : "Listen"}
                    </button>
                  </div>
                </div>

                {lastResult?.cleaned_text &&
                  lastResult.processed_text &&
                  lastResult.cleaned_text !== lastResult.processed_text && (
                    <div className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs">
                      <span className="font-semibold text-slate-600">
                        Cleaned intermediate:{" "}
                      </span>
                      <span className="text-slate-700">
                        {lastResult.cleaned_text}
                      </span>
                    </div>
                  )}

                <textarea
                  aria-label="Processed document output"
                  rows={10}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder="Your cleaned, refined, or translated writing appears here before sending. Speak 'send' or 'pathao' to archive, 'delete last' to remove the last line, or 'clear koro' to reset."
                  className="w-full resize-y rounded-lg border border-slate-200 bg-white px-4 py-3 text-base leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={undoStack.length === 0}
                      onClick={handleUndo}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Undo
                    </button>
                    <button
                      type="button"
                      disabled={!draftText.trim()}
                      onClick={() => {
                        pushDraft("");
                        setNotice({ type: "info", text: "Editor cleared." });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-red-700 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      Clear
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!draftText.trim()}
                      onClick={handleCopyDraft}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copied ? "Copied" : "Copy Text"}
                    </button>

                    <button
                      type="button"
                      disabled={!draftText.trim() && !rawTranscript.trim()}
                      onClick={() => void handleSendAndSaveStudio()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send & Save
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <IntentInspector
              result={lastResult}
              customVocabulary={settings.custom_vocabulary}
              onAddVocab={(term) => addVocabTerms([term])}
              onRemoveVocab={removeVocabTerm}
            />
          </div>
        )}

        {activeView === "chat" && (
          <ChatView
            messages={chatMessages}
            composerText={chatComposer}
            composerRaw={chatComposerRaw}
            isAutoCorrected={chatAutoCorrected}
            isRecording={isRecording}
            isTranscribing={isTranscribing}
            isProcessing={isProcessing}
            audioLevels={audioLevels}
            recordingSeconds={recordingSeconds}
            settings={settings}
            lastResult={lastResult}
            onChangeComposer={handleChatComposerChange}
            onRevertComposer={() => {
              if (chatComposerRaw) {
                setChatComposer(chatComposerRaw);
                setLastCorrectedChatVal(chatComposerRaw);
                setChatAutoCorrected(false);
              }
            }}
            onSendChat={() => void handleSendChat()}
            onStartRecording={() => void startRecording("chat")}
            onStopRecording={stopRecording}
            onUpdateSettings={updateSettings}
            onResetThread={() => {
              setChatMessages(INITIAL_CHAT_MESSAGES);
              setChatComposer("");
              setChatComposerRaw("");
              setChatAutoCorrected(false);
            }}
            onQuickTestInput={(phrase) => {
              setChatComposer(phrase);
              void processForChat(phrase, false);
            }}
          />
        )}

        {activeView === "commands" && (
          <CommandsView onTestPhrase={handleTestCommandPhrase} />
        )}

        {activeView === "vocabulary" && (
          <VocabularyView
            vocabulary={settings.custom_vocabulary}
            onAddTerms={addVocabTerms}
            onRemoveTerm={removeVocabTerm}
            onResetDefaults={() =>
              updateSettings({ custom_vocabulary: DEFAULT_CUSTOM_VOCABULARY })
            }
          />
        )}

        {activeView === "history" && (
          <HistoryView
            entries={history}
            onLoadEntry={(entry) => {
              setRawTranscript(entry.rawTranscript);
              setLastProcessedRaw(entry.rawTranscript);
              pushDraft(entry.processedText);
              setActiveView("studio");
            }}
            onDeleteEntry={(id) =>
              setHistory((prev) => prev.filter((item) => item.id !== id))
            }
            onClearAll={() => setHistory([])}
          />
        )}
      </main>
    </div>
  );
}
