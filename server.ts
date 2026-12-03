import express from "express";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

type LanguageMode = "auto" | "bangla" | "english" | "banglish";
type OutputMode = "auto" | "clean" | "refine" | "translate";
type TargetLanguage = "bn" | "en";
type DetectedLanguage = "bn" | "en" | "banglish";
type DominantScript = "bengali" | "latin" | "mixed";
type RouterAction = "clean" | "refine" | "translate" | "command";
type VoiceCommand =
  | "send"
  | "clear"
  | "delete_last"
  | "cancel"
  | "refine"
  | "translate_en"
  | "translate_bn"
  | null;
type TonePreset = "polite" | "formal" | "friendly" | "respectful";
type RelationshipType =
  | "unknown"
  | "friend"
  | "family"
  | "boss"
  | "customer"
  | "colleague";

interface SafetyCheckResult {
  allowed: boolean;
  category: "none" | "hate" | "sexual" | "violence" | "selfharm" | "illegal" | "pii";
  reason: string;
}

interface LanguageDetectResult {
  primary: DetectedLanguage;
  confidence: number;
  mixed: boolean;
  dominant_script: DominantScript;
}

interface CommandCheckResult {
  is_command: boolean;
  command: VoiceCommand;
  confidence: number;
  remainder_text: string;
}

interface IntentResult {
  detected_language: DetectedLanguage;
  action: RouterAction;
  command: VoiceCommand;
  confidence: number;
}

interface PipelineStageInfo {
  stage: string;
  status: "passed" | "applied" | "skipped" | "blocked";
  detail: string;
}

interface ProcessRequestBody {
  transcript?: string;
  existing_draft?: string;
  recent_messages?: string[];
  settings?: {
    language_mode?: LanguageMode;
    output_mode?: OutputMode;
    target_language?: TargetLanguage;
    tone?: TonePreset;
    relationship?: RelationshipType;
    enable_context_fix?: boolean;
    custom_vocabulary?: string[];
  };
}

function getApiErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message: "Gemini API key is missing or invalid. Please check Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message: "Gemini API rate limit reached. Please wait a moment and try again.",
    };
  }
  if (raw.includes("NOT_FOUND") || raw.includes("404")) {
    return {
      status: 404,
      message: "Requested Gemini model was not found. Please verify model configuration.",
    };
  }
  return {
    status: 500,
    message: raw || "Unexpected error while calling Gemini API.",
  };
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("400") || msg.includes("403") || msg.includes("404")) {
        throw err;
      }
      if (i < retries) {
        await new Promise((r) => setTimeout(r, 350 * (i + 1)));
      }
    }
  }
  throw lastError;
}

function containsBengaliScript(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

// Prompt 9: Safety Check
async function runSafetyCheck(transcript: string): Promise<SafetyCheckResult> {
  const prompt = `You are a safety checker. Classify whether the transcript contains content that should be BLOCKED before processing.

USER_INPUT: """${transcript}"""

### BLOCK categories
- Hate speech / slurs targeting religion, ethnicity, gender
- Explicit sexual content
- Threats of violence
- Self-harm instructions
- Illegal activity instructions (drugs, weapons)
- Personal data dump (long lists of phone numbers, credit card numbers)

Return JSON:
{
  "allowed": true/false,
  "category": "none | hate | sexual | violence | selfharm | illegal | pii",
  "reason": "short reason if blocked"
}

Do NOT rewrite content. Only classify.`;

  const res = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            allowed: { type: Type.BOOLEAN },
            category: {
              type: Type.STRING,
              enum: ["none", "hate", "sexual", "violence", "selfharm", "illegal", "pii"],
            },
            reason: { type: Type.STRING },
          },
          required: ["allowed", "category", "reason"],
        },
      },
    })
  );

  const parsed = JSON.parse((res.text ?? "{}").trim()) as Partial<SafetyCheckResult>;
  return {
    allowed: parsed.allowed !== false,
    category: parsed.category ?? "none",
    reason: parsed.reason ?? "",
  };
}

// Prompt 4: Language Detection
async function runLanguageDetect(transcript: string): Promise<LanguageDetectResult> {
  const prompt = `Detect the language of the following speech transcript.
This is used to route the text to the correct cleanup prompt.

USER_INPUT: """${transcript}"""

Return JSON only:
{
  "primary": "bn | en | banglish",
  "confidence": 0.0-1.0,
  "mixed": true/false,
  "dominant_script": "bengali | latin | mixed"
}

Detection rules:
- Bengali Unicode characters present → primary="bn"
- Pure Latin chars but romanized Bengali phonetics ("kemon acho", "bhai") → "banglish"
- Pure Latin with English words → "en"
- Alternating between Bengali and English within one utterance → "mixed=true"
- If confidence < 0.6 → default "bn" (most likely user base)

JSON only, no explanation.`;

  const res = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            primary: { type: Type.STRING, enum: ["bn", "en", "banglish"] },
            confidence: { type: Type.NUMBER },
            mixed: { type: Type.BOOLEAN },
            dominant_script: { type: Type.STRING, enum: ["bengali", "latin", "mixed"] },
          },
          required: ["primary", "confidence", "mixed", "dominant_script"],
        },
      },
    })
  );

  const parsed = JSON.parse((res.text ?? "{}").trim()) as Partial<LanguageDetectResult>;
  const confidence =
    typeof parsed.confidence === "number"
      ? Math.max(0, Math.min(1, Number(parsed.confidence.toFixed(2))))
      : 0.85;
  const primary: DetectedLanguage =
    confidence < 0.6
      ? "bn"
      : parsed.primary === "bn" || parsed.primary === "en" || parsed.primary === "banglish"
        ? parsed.primary
        : "bn";

  return {
    primary,
    confidence,
    mixed: Boolean(parsed.mixed),
    dominant_script:
      parsed.dominant_script === "bengali" ||
      parsed.dominant_script === "latin" ||
      parsed.dominant_script === "mixed"
        ? parsed.dominant_script
        : containsBengaliScript(transcript)
          ? "bengali"
          : "latin",
  };
}

// Prompt 5: Voice Command Check
async function runCommandCheck(transcript: string): Promise<CommandCheckResult> {
  const prompt = `Determine if the user's speech is a voice COMMAND or regular text to insert.

USER_INPUT: """${transcript}"""

### COMMAND PATTERNS
| Intent | Bangla | English | Banglish |
|--------|--------|---------|----------|
| send | "পাঠাও", "সেন্ড করো" | "send it", "send now", "send" | "pathao", "send koro" |
| clear | "মুছে ফেলো", "ক্লিয়ার" | "clear", "delete all" | "clear koro", "muche felo" |
| delete_last | "শেষটা মুছো", "শেষের লাইন কাটো" | "delete that", "delete last" | "last ta muche felo", "last line kato" |
| cancel | "বাতিল", "ক্যানসেল" | "cancel", "never mind" | "cancel koro", "thak", "thamo" |
| refine | "ভদ্র করে বলো" | "make it polite" | "bhadro kore bol" |
| translate_en | "ইংরেজিতে অনুবাদ" | "translate to English" | "english e translate koro" |
| translate_bn | "বাংলায় অনুবাদ" | "translate to Bangla" | "bangla te bolo" |

Return JSON only:
{
  "is_command": true/false,
  "command": "send | clear | delete_last | cancel | refine | translate_en | translate_bn | null",
  "confidence": 0.0-1.0,
  "remainder_text": "any non-command words (for hybrid like 'send koro ami asbo')"
}

If mixed command + text → set is_command=true and put the text in remainder_text.
If confidence < 0.75 → is_command=false (safer to treat as text).
JSON only.`;

  const res = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            is_command: { type: Type.BOOLEAN },
            command: {
              type: Type.STRING,
              nullable: true,
              enum: [
                "send",
                "clear",
                "delete_last",
                "cancel",
                "refine",
                "translate_en",
                "translate_bn",
              ],
            },
            confidence: { type: Type.NUMBER },
            remainder_text: { type: Type.STRING },
          },
          required: ["is_command", "confidence", "remainder_text"],
        },
      },
    })
  );

  const parsed = JSON.parse((res.text ?? "{}").trim()) as Partial<CommandCheckResult>;
  const confidence =
    typeof parsed.confidence === "number"
      ? Math.max(0, Math.min(1, Number(parsed.confidence.toFixed(2))))
      : 0.5;
  const isCommand = Boolean(parsed.is_command) && confidence >= 0.75 && Boolean(parsed.command);

  return {
    is_command: isCommand,
    command: isCommand ? (parsed.command ?? null) : null,
    confidence,
    remainder_text: isCommand ? (parsed.remainder_text ?? "").trim() : "",
  };
}

// Prompt 1 (+ Prompt 3 rule): Voice-to-Text Post-Processor
async function runPostProcessor(
  transcript: string,
  detectedLanguage: DetectedLanguage,
  languageMode: LanguageMode,
  customVocabulary: string[]
): Promise<string> {
  const vocabListStr = customVocabulary.length > 0 ? customVocabulary.join(", ") : "none";
  const banglishScriptRule =
    languageMode === "banglish"
      ? '8. User set language_mode="banglish": keep roman script but fix spelling and punctuation cleanly.'
      : '8. If input is Banglish → output in Bengali script (since language_mode is not "banglish").';

  const prompt = `You are a voice-to-text post-processor for Bangla, English, and Banglish (romanized Bengali).
Convert messy speech transcripts into clean, natural, grammatically correct text.

USER_INPUT: """${transcript}"""
DETECTED_LANGUAGE: ${detectedLanguage}
CUSTOM_VOCABULARY: ${vocabListStr}   # preserve exact spelling of these terms

### CORE RULES
1. PRESERVE the speaker's final intent. When the speaker self-corrects, keep only the corrected version.
   - "kal na na porhshu bikal 5-tay ashbo" → "আমি পরশু বিকাল ৫টায় আসব।"
   - "ami actually mane bhai ke bolchi je, no wait, bon ke bolchi" → "আমি বোনকে বলছি।"
2. REMOVE filler & false starts: "mane", "tahole", "like", "you know", "umm", "ah", "মানে", "মতলব".
3. ADD proper punctuation:
   - Bangla → dari (।), comma (,), question (?), exclamation (!)
   - English → standard English punctuation
4. FIX obvious STT spelling errors using context (don't invent content).
5. Keep numbers as digits when they're times/quantities: "5-tay" → "৫টায়" (bn) or "5 PM" (en).
6. DO NOT translate between languages unless action is translate.
7. DO NOT add information that wasn't spoken.
${banglishScriptRule}

### OUTPUT FORMAT
Return ONLY the final cleaned text. No quotes, no labels, no explanation.

### FEW-SHOT EXAMPLES
Input (bn): "kal na na porhshu bikal 5-tay ashbo"
Output: আমি পরশু বিকাল ৫টায় আসব।

Input (bn): "ami bhai ke bolchi je taka ta kal diye dibo"
Output: আমি ভাইকে বলছি যে টাকাটা কাল দিয়ে দিব।

Input (en): "so umm I was like thinking we could maybe meet tomorrow at like 5"
Output: I was thinking we could meet tomorrow at 5.

Input (banglish): "bhai parcel ta kal pathay dimu"
Output: ভাই, পার্সেলটা কাল পাঠিয়ে দিমু।

Input (bn, self-correction): "amar phone number holo, mane, 01712, na na, 01812, 345678"
Output: আমার ফোন নম্বর: ০১৮১২-৩৪৫৬৭৮।

Input (mixed): "meeting ta shift hoyeche tomorrow 3 PM e"
Output: মিটিংটা টুমরো বিকাল ৩টায় শিফট হয়েছে।

Now process USER_INPUT and return ONLY the cleaned text.`;

  const res = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  return (res.text ?? "").trim();
}

// Prompt 8: Context-Aware Error Correction
async function runContextFix(
  transcript: string,
  recentMessages: string[],
  currentIsoTime: string
): Promise<string> {
  const recentContext =
    recentMessages.length > 0 ? recentMessages.slice(-3).join("\n") : "(none)";

  const prompt = `Fix context-dependent errors in a voice transcript using surrounding context.

USER_INPUT: """${transcript}"""
LAST_MESSAGES_CONTEXT: """${recentContext}"""
CURRENT_TIME: ${currentIsoTime}

### RULES
1. Resolve ambiguous words using context:
   - "kal" near a future verb → "tomorrow"; near past verb → "yesterday"
   - "na" as question tag vs negation
   - Names mentioned earlier in chat should match spelling
2. Resolve relative time:
   - "aj", "kal", "porhshu" → keep as-is (don't convert to date)
3. Fix pronoun mismatch across sentences ("ami ... tumi") if obviously wrong.
4. Don't over-correct — if unsure, leave original.

### FEW-SHOT
LAST_CONTEXT: "Are we still meeting on Friday?"
Input: "ha kal 5 tay dekha hobe"
Output: হ্যাঁ, কাল ৫টায় দেখা হবে।

Return ONLY corrected text. No quotes, no labels.`;

  const res = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  return (res.text ?? "").trim();
}

// Prompt 2: Tone Refiner
async function runToneRefiner(
  cleanedText: string,
  language: "bn" | "en",
  tone: TonePreset,
  relationship: RelationshipType,
  customVocabulary: string[]
): Promise<string> {
  const vocabListStr = customVocabulary.length > 0 ? customVocabulary.join(", ") : "none";

  const prompt = `You are a tone refiner for Magic Voice Writer.
Rewrite the user's message in a ${tone} tone while keeping the original meaning 100% intact.

USER_INPUT: """${cleanedText}"""
LANGUAGE: ${language}
TONE: ${tone}
RELATIONSHIP: ${relationship}
CUSTOM_VOCABULARY: ${vocabListStr}

### RULES
1. KEEP all factual information (dates, times, names, numbers) EXACTLY.
2. Replace casual/slang phrasing with respectful equivalents.
3. Add appropriate honorifics:
   - Bangla: "আপনি", "জি", "দয়া করে", "অনুগ্রহ করে"
   - English: "Could you please", "I would like to", "Kindly"
4. Remove aggressive/demanding phrasing.
5. Don't make it robotic — keep it human and warm.
6. Match length: don't balloon a 1-line message into a paragraph.
7. If RELATIONSHIP="friend" or "family" → keep tone casual but respectful, don't over-formalize.

### BANGLA TONE MAPPING
- "kal pathay dimu" → "আগামীকাল পাঠিয়ে দেওয়া হবে"
- "taka ta de" → "টাকাটা একটু দেওয়ার জন্য অনুরোধ করছি"
- "kothay acho?" → "আপনি এখন কোথায় আছেন?"
- "call dio" → "একটু কল করবেন কি?"

### FEW-SHOT EXAMPLES
Input: "bhai kal pathay dimu" | Tone: polite | Relationship: customer
Output: জি ভাই, আপনার পার্সেলটি আগামীকাল পাঠিয়ে দেওয়া হবে।

Input: "kothay acho? call dio" | Tone: polite | Relationship: friend
Output: তুমি এখন কোথায় আছো? একটু কল দিবে?

Input: "report ta aj e lagbe" | Tone: formal | Relationship: boss
Output: স্যার, রিপোর্টটি আজকের মধ্যেই প্রয়োজন।

Input: "I need the file now" | Tone: polite | Relationship: colleague
Output: Hi, could you please share the file when you get a moment? Thanks.

Return ONLY the refined text. No quotes, no labels.`;

  const res = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  return (res.text ?? "").trim();
}

// Prompt 6: Translation
async function runTranslate(
  text: string,
  fromLang: DetectedLanguage,
  toLang: TargetLanguage,
  tone: TonePreset
): Promise<string> {
  const mappedTone = tone === "friendly" ? "casual" : tone === "respectful" ? "formal" : tone;

  const prompt = `Translate the given cleaned text from source language to target language.
Preserve tone, formality level, and all factual details.

USER_INPUT: """${text}"""
FROM: ${fromLang}
TO: ${toLang}
TONE: ${mappedTone}

### RULES
1. Do NOT add or remove information.
2. Keep names, numbers, dates, addresses EXACT (translate digits to target locale if needed).
3. Preserve politeness markers:
   - "আপনি" → "you"
   - "please" → "দয়া করে" / "অনুগ্রহ করে"
4. For Bangla target, use natural spoken Bangla, not literary.
5. For English target, use natural conversational English.

### FEW-SHOT
Input: "আমি কাল অফিসে আসব না, অসুস্থ"
TO: en → Output: I won't be coming to the office tomorrow — I'm unwell.

Input: "Please send the parcel tomorrow morning"
TO: bn → Output: দয়া করে পার্সেলটি আগামীকাল সকালে পাঠিয়ে দিবেন।

Return ONLY translated text. No quotes, no labels.`;

  const res = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  return (res.text ?? "").trim();
}

// Prompt 7: Custom Vocabulary Guard
async function runVocabGuard(finalText: string, customVocabulary: string[]): Promise<string> {
  if (customVocabulary.length === 0 || !finalText.trim()) return finalText;

  const prompt = `Ensure the following proper nouns / custom terms retain their exact spelling in the output text.

CUSTOM_VOCABULARY: ${JSON.stringify(customVocabulary)}
TEXT: """${finalText}"""

### RULES
1. If any vocab term appears in a misspelled/transliterated form, correct it to exact spelling.
   - "webix solution" → "Webix Solution"
   - "tanbir" → "Tanvir"
   - "mirpur 12" → "Mirpur 12"
2. Do NOT introduce vocab terms that weren't spoken.
3. Preserve capitalization as defined in vocab_list.
4. Return ONLY the corrected text. No quotes, no labels.`;

  const res = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  return (res.text ?? "").trim();
}

// Prompt 3: Banglish -> Bengali Script Converter
async function runBanglishToBengali(
  banglishText: string,
  customVocabulary: string[]
): Promise<string> {
  const vocabListStr = customVocabulary.length > 0 ? customVocabulary.join(", ") : "none";

  const prompt = `Convert romanized Bengali (Banglish) text into proper Bengali Unicode script.

USER_INPUT: """${banglishText}"""
CUSTOM_VOCABULARY: ${vocabListStr}

### RULES
1. Map phonetic Banglish to standard Bengali spelling (NOT transliteration, but meaning-based).
   - "kemon acho" → "কেমন আছো"
   - "bhalo" → "ভালো"
   - "onek" → "অনেক"
2. Use proper Bengali numerals when reading numbers in Bengali context.
3. Keep English loanwords in English/Bangla as commonly used in Bengali: "phone", "parcel", "meeting", "office", "WhatsApp".
   - "phone ta charge e dio" → "ফোনটা চার্জে দিও"
4. Handle common Banglish ambiguities:
   - "kal" → "কাল" (tomorrow/yesterday — decide by tense)
   - "na" → "না" (not) or "না?" (question tag) based on context
   - "ache" → "আছে" (is/are)
5. Preserve punctuation from the input; convert to Bangla dari (।).

### FEW-SHOT EXAMPLES
Input: "ami kal office e jabo na"
Output: আমি কাল অফিসে যাবো না।

Input: "bhai tumi kemon acho? onek din por kotha holo"
Output: ভাই, তুমি কেমন আছো? অনেক দিন পর কথা হলো।

Input: "amar 2 ta parcel ache, ekta kal asbe"
Output: আমার ২টি পার্সেল আছে, একটি কাল আসবে।

Return ONLY Bengali text. No quotes, no labels.`;

  const res = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  return (res.text ?? "").trim();
}

const app = express();
app.use(express.json({ limit: "25mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, configured: Boolean(process.env.GEMINI_API_KEY) });
});

app.post("/api/voice/transcribe", async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: "GEMINI_API_KEY is not configured in Settings > Secrets." });
    return;
  }

  try {
    const { audioBase64, mimeType, languageMode = "auto", customVocabulary = [] } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      languageMode?: LanguageMode;
      customVocabulary?: string[];
    };

    if (!audioBase64 || !mimeType) {
      res.status(400).json({ error: "Missing audio payload or mimeType." });
      return;
    }

    const vocabHint =
      customVocabulary.length > 0
        ? `Pay special attention to these custom vocabulary words and spellings: ${customVocabulary.join(", ")}.`
        : "";

    const languageInstruction =
      languageMode === "bangla"
        ? "Transcribe Bengali speech accurately in standard Bengali Unicode script."
        : languageMode === "english"
          ? "Transcribe English speech accurately in Latin script."
          : languageMode === "banglish"
            ? "Transcribe mixed Bangla-English or Romanized Bengali speech faithfully as spoken (Banglish / code-switched script)."
            : "Detect the spoken language automatically. Use Bengali Unicode for pure Bengali speech, Latin script for English speech, and natural code-switched script for mixed speech.";

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text: `Transcribe this voice recording verbatim. ${languageInstruction} ${vocabHint} Return ONLY the transcribed text without quotes, labels, or commentary. If no speech is audible, return an empty string.`,
            },
          ],
        },
      })
    );

    const transcript = (response.text ?? "").trim();
    res.json({ transcript });
  } catch (err) {
    const { status, message } = getApiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/voice/process", async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: "GEMINI_API_KEY is not configured in Settings > Secrets." });
    return;
  }

  try {
    const body = req.body as ProcessRequestBody;
    const transcript = (body.transcript ?? "").trim();
    const existingDraft = (body.existing_draft ?? "").trim();
    const recentMessages = Array.isArray(body.recent_messages) ? body.recent_messages : [];

    if (!transcript) {
      res.status(400).json({ error: "Transcript cannot be empty." });
      return;
    }

    const settings = {
      language_mode: body.settings?.language_mode ?? "auto",
      output_mode: body.settings?.output_mode ?? "auto",
      target_language: body.settings?.target_language ?? "en",
      tone: body.settings?.tone ?? "polite",
      relationship: body.settings?.relationship ?? "unknown",
      enable_context_fix: body.settings?.enable_context_fix ?? true,
      custom_vocabulary: Array.isArray(body.settings?.custom_vocabulary)
        ? body.settings.custom_vocabulary.filter((w) => typeof w === "string" && w.trim().length > 0)
        : [],
    };

    const stages: PipelineStageInfo[] = [];

    // Step 1: Prompt 9 (Safety Check)
    const safety = await runSafetyCheck(transcript);
    if (!safety.allowed) {
      stages.push({
        stage: "Safety Check",
        status: "blocked",
        detail: `${safety.category}: ${safety.reason || "Blocked by policy"}`,
      });

      const emptyDetect: LanguageDetectResult = {
        primary: "en",
        confidence: 0,
        mixed: false,
        dominant_script: "latin",
      };
      const emptyCmd: CommandCheckResult = {
        is_command: false,
        command: null,
        confidence: 0,
        remainder_text: "",
      };
      const blockedIntent: IntentResult = {
        detected_language: "en",
        action: "command",
        command: "cancel",
        confidence: 1,
      };

      res.json({
        blocked: true,
        safety,
        language_detect: emptyDetect,
        command_check: emptyCmd,
        intent: blockedIntent,
        cleaned_text: "",
        context_fixed_text: "",
        processed_text: "",
        applied_vocab: [],
        stages,
      });
      return;
    }

    stages.push({
      stage: "Safety Check",
      status: "passed",
      detail: "Allowed (none)",
    });

    // Step 2 & 3 in parallel: Prompt 4 (Language Detect) + Prompt 5 (Voice Command Check)
    const [languageDetect, commandCheck] = await Promise.all([
      runLanguageDetect(transcript),
      runCommandCheck(transcript),
    ]);

    stages.push({
      stage: "Language Detect",
      status: "applied",
      detail: `${languageDetect.primary} (${languageDetect.dominant_script}, ${Math.round(languageDetect.confidence * 100)}%)`,
    });

    stages.push({
      stage: "Command Check",
      status: commandCheck.is_command ? "applied" : "passed",
      detail: commandCheck.is_command
        ? `${commandCheck.command}${commandCheck.remainder_text ? ` + remainder` : ""}`
        : "Regular speech",
    });

    // Resolve Intent Router classification
    let routedAction: RouterAction = "clean";
    let routedCommand: VoiceCommand = null;

    if (commandCheck.is_command && commandCheck.command) {
      routedCommand = commandCheck.command;
      if (
        commandCheck.command === "send" ||
        commandCheck.command === "clear" ||
        commandCheck.command === "delete_last" ||
        commandCheck.command === "cancel"
      ) {
        routedAction = "command";
      } else if (commandCheck.command === "refine") {
        routedAction = "refine";
      } else {
        routedAction = "translate";
      }
    } else if (settings.output_mode !== "auto") {
      routedAction = settings.output_mode;
    } else {
      routedAction = "clean";
    }

    const intent: IntentResult = {
      detected_language: languageDetect.primary,
      action: routedAction,
      command: routedCommand,
      confidence: commandCheck.is_command ? commandCheck.confidence : languageDetect.confidence,
    };

    // Pure non-text voice commands without remainder_text (clear, delete_last, cancel, or send on existing draft)
    if (
      (routedCommand === "clear" ||
        routedCommand === "delete_last" ||
        routedCommand === "cancel" ||
        routedCommand === "send") &&
      !commandCheck.remainder_text
    ) {
      res.json({
        blocked: false,
        safety,
        language_detect: languageDetect,
        command_check: commandCheck,
        intent,
        cleaned_text: "",
        context_fixed_text: "",
        processed_text: "",
        applied_vocab: [],
        stages,
      });
      return;
    }

    // Determine text to process:
    // - If hybrid command with remainder_text (e.g., "send koro ami asbo" or "make it polite kal pathay dimu"), process remainder_text.
    // - If standalone "refine" / "translate_en" / "translate_bn" command without remainder_text, transform existingDraft!
    const textInputForPipeline =
      commandCheck.is_command && commandCheck.remainder_text
        ? commandCheck.remainder_text
        : commandCheck.is_command &&
            (routedCommand === "refine" ||
              routedCommand === "translate_en" ||
              routedCommand === "translate_bn") &&
            existingDraft
          ? existingDraft
          : transcript;

    // Step 4: Prompt 1 (Cleanup + Banglish-to-Bn)
    const cleanedText = await runPostProcessor(
      textInputForPipeline,
      languageDetect.primary,
      settings.language_mode,
      settings.custom_vocabulary
    );
    stages.push({
      stage: "Cleanup",
      status: "applied",
      detail:
        languageDetect.primary === "banglish" && settings.language_mode !== "banglish"
          ? "Fillers removed · Banglish → বাংলা"
          : "Fillers removed · Punctuation fixed",
    });

    // Step 5: Prompt 8 (Context Fix, optional)
    let workingText = cleanedText;
    let contextFixedText = cleanedText;
    if (settings.enable_context_fix) {
      contextFixedText = await runContextFix(
        cleanedText,
        recentMessages,
        new Date().toISOString()
      );
      workingText = contextFixedText;
      stages.push({
        stage: "Context Fix",
        status: "applied",
        detail:
          recentMessages.length > 0
            ? `Resolved with ${recentMessages.length} recent note(s)`
            : "Temporal & pronoun check",
      });
    } else {
      stages.push({
        stage: "Context Fix",
        status: "skipped",
        detail: "Disabled in settings",
      });
    }

    // Step 6: Prompt 2 (Refine)
    if (routedAction === "refine" || routedCommand === "refine") {
      const refineLang: "bn" | "en" =
        settings.language_mode === "english"
          ? "en"
          : settings.language_mode === "bangla"
            ? "bn"
            : containsBengaliScript(workingText) ||
                languageDetect.primary === "bn" ||
                languageDetect.primary === "banglish"
              ? "bn"
              : "en";

      workingText = await runToneRefiner(
        workingText,
        refineLang,
        settings.tone,
        settings.relationship,
        settings.custom_vocabulary
      );
      stages.push({
        stage: "Tone Refiner",
        status: "applied",
        detail: `${settings.tone} · ${settings.relationship}`,
      });
    } else {
      stages.push({
        stage: "Tone Refiner",
        status: "skipped",
        detail: "Not selected",
      });
    }

    // Step 7: Prompt 6 (Translate)
    const effectiveTargetLang: TargetLanguage =
      routedCommand === "translate_en"
        ? "en"
        : routedCommand === "translate_bn"
          ? "bn"
          : settings.target_language;

    if (
      routedAction === "translate" ||
      routedCommand === "translate_en" ||
      routedCommand === "translate_bn"
    ) {
      workingText = await runTranslate(
        workingText,
        languageDetect.primary,
        effectiveTargetLang,
        settings.tone
      );
      stages.push({
        stage: "Translate",
        status: "applied",
        detail: `${languageDetect.primary} → ${effectiveTargetLang}`,
      });
    } else {
      stages.push({
        stage: "Translate",
        status: "skipped",
        detail: "Not selected",
      });
    }

    // Step 8: Prompt 7 (Vocab Guard)
    if (settings.custom_vocabulary.length > 0) {
      workingText = await runVocabGuard(workingText, settings.custom_vocabulary);
      stages.push({
        stage: "Vocab Guard",
        status: "applied",
        detail: `Checked ${settings.custom_vocabulary.length} custom term(s)`,
      });
    } else {
      stages.push({
        stage: "Vocab Guard",
        status: "skipped",
        detail: "No custom terms",
      });
    }

    const appliedVocab = settings.custom_vocabulary.filter((term) =>
      workingText.toLowerCase().includes(term.toLowerCase())
    );

    res.json({
      blocked: false,
      safety,
      language_detect: languageDetect,
      command_check: commandCheck,
      intent,
      cleaned_text: cleanedText,
      context_fixed_text: contextFixedText,
      processed_text: workingText,
      applied_vocab: appliedVocab,
      stages,
    });
  } catch (err) {
    const { status, message } = getApiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/voice/banglish-to-bn", async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: "GEMINI_API_KEY is not configured in Settings > Secrets." });
    return;
  }

  try {
    const { text, customVocabulary = [] } = req.body as {
      text?: string;
      customVocabulary?: string[];
    };

    const trimmed = (text ?? "").trim();
    if (!trimmed) {
      res.status(400).json({ error: "Text is required for Banglish to Bengali conversion." });
      return;
    }

    let converted = await runBanglishToBengali(trimmed, customVocabulary);
    if (customVocabulary.length > 0) {
      converted = await runVocabGuard(converted, customVocabulary);
    }
    res.json({ text: converted });
  } catch (err) {
    const { status, message } = getApiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/voice/refine-tone", async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: "GEMINI_API_KEY is not configured in Settings > Secrets." });
    return;
  }

  try {
    const {
      text,
      language = "bn",
      tone = "polite",
      relationship = "unknown",
      customVocabulary = [],
    } = req.body as {
      text?: string;
      language?: "bn" | "en";
      tone?: TonePreset;
      relationship?: RelationshipType;
      customVocabulary?: string[];
    };

    const trimmed = (text ?? "").trim();
    if (!trimmed) {
      res.status(400).json({ error: "Text is required for tone refinement." });
      return;
    }

    let refined = await runToneRefiner(trimmed, language, tone, relationship, customVocabulary);
    if (customVocabulary.length > 0) {
      refined = await runVocabGuard(refined, customVocabulary);
    }
    res.json({ text: refined });
  } catch (err) {
    const { status, message } = getApiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/voice/speak", async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: "GEMINI_API_KEY is not configured in Settings > Secrets." });
    return;
  }

  try {
    const { text, voiceName = "Kore" } = req.body as {
      text?: string;
      voiceName?: string;
    };

    const trimmed = (text ?? "").trim();
    if (!trimmed) {
      res.status(400).json({ error: "Text is required for speech playback." });
      return;
    }

    const response = await withRetry(() =>
      ttsAi.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: trimmed,
                speechMetadata: {
                  style: "Clear, natural, articulate voice reader",
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      })
    );

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(502).json({ error: "No audio data was returned from Gemini TTS." });
      return;
    }

    res.json({
      audioBase64: base64Audio,
      mimeType: "audio/wav",
    });
  } catch (err) {
    const { status, message } = getApiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Magic Voice Writer running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
