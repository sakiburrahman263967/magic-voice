export type LanguageMode = "auto" | "bangla" | "english" | "banglish";
export type OutputMode = "auto" | "clean" | "refine" | "translate";
export type TargetLanguage = "bn" | "en";
export type DetectedLanguage = "bn" | "en" | "banglish";
export type DominantScript = "bengali" | "latin" | "mixed";
export type RouterAction = "clean" | "refine" | "translate" | "command";
export type VoiceCommand =
  | "send"
  | "clear"
  | "delete_last"
  | "cancel"
  | "refine"
  | "translate_en"
  | "translate_bn"
  | null;
export type TonePreset = "polite" | "formal" | "friendly" | "respectful";
export type RelationshipType =
  | "unknown"
  | "friend"
  | "family"
  | "boss"
  | "customer"
  | "colleague";

export interface UserSettings {
  apiKey: string;
  language_mode: LanguageMode;
  output_mode: OutputMode;
  target_language: TargetLanguage;
  tone: TonePreset;
  relationship: RelationshipType;
  enable_context_fix: boolean;
  auto_correct_before_send: boolean;
  background_auto_listen: boolean;
  custom_vocabulary: string[];
}

export interface ChatMessage {
  id: string;
  sender: "other" | "me";
  senderName: string;
  text: string;
  rawText?: string;
  detectedLanguage?: DetectedLanguage;
  timestamp: string;
}

export interface SafetyCheckResult {
  allowed: boolean;
  category: "none" | "hate" | "sexual" | "violence" | "selfharm" | "illegal" | "pii";
  reason: string;
}

export interface LanguageDetectResult {
  primary: DetectedLanguage;
  confidence: number;
  mixed: boolean;
  dominant_script: DominantScript;
}

export interface CommandCheckResult {
  is_command: boolean;
  command: VoiceCommand;
  confidence: number;
  remainder_text: string;
}

export interface IntentResult {
  detected_language: DetectedLanguage;
  action: RouterAction;
  command: VoiceCommand;
  confidence: number;
}

export interface PipelineStageInfo {
  stage: string;
  status: "passed" | "applied" | "skipped" | "blocked";
  detail: string;
}

export interface ProcessResponse {
  blocked?: boolean;
  safety: SafetyCheckResult;
  language_detect: LanguageDetectResult;
  command_check: CommandCheckResult;
  intent: IntentResult;
  cleaned_text: string;
  context_fixed_text: string;
  processed_text: string;
  applied_vocab: string[];
  stages: PipelineStageInfo[];
}

export interface DraftEntry {
  id: string;
  timestamp: string;
  rawTranscript: string;
  cleanedText: string;
  processedText: string;
  intent: IntentResult;
  tone: TonePreset;
  relationship: RelationshipType;
  targetLanguage: TargetLanguage;
  status: "sent" | "saved";
}

export interface SamplePrompt {
  id: string;
  label: string;
  category: string;
  transcript: string;
  hint: string;
}
