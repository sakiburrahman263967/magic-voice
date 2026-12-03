import { SamplePrompt } from "../types";

export const DEFAULT_CUSTOM_VOCABULARY: string[] = [
  "Webix Solution",
  "Tanvir",
  "Mirpur 12",
  "Gulshan 2",
  "COD",
  "Pathao",
  "bKash",
];

export const SAMPLE_PROMPTS: SamplePrompt[] = [
  {
    id: "self-correct-bn",
    label: "Banglish Self-Correction",
    category: "Banglish",
    transcript:
      "kal na na porhshu bikal 5-tay Mirpur 12 te ashbo, ar tanbir ke bKash e taka ta pathay dimu",
    hint: "Cleans hesitation, converts to বাংলা, and fixes Tanvir & Mirpur 12",
  },
  {
    id: "customer-bn",
    label: "Customer Delivery Note",
    category: "Banglish",
    transcript: "bhai parcel ta kal pathay dimu, COD 1200 taka, phone ta charge e dio",
    hint: "Polite customer refinement with COD preserved",
  },
  {
    id: "boss-bn",
    label: "Boss Report Request",
    category: "Banglish",
    transcript: "webix solution er report ta aj e lagbe, meeting ta shift hoyeche tomorrow 3 PM e",
    hint: "Formal boss refinement preserving Webix Solution",
  },
  {
    id: "english-messy",
    label: "Messy English Dictation",
    category: "English",
    transcript:
      "so umm I was like thinking we could maybe meet tomorrow at Gulshan 2 at like 5 PM with tanbir",
    hint: "Removes fillers while enforcing Gulshan 2 and Tanvir",
  },
  {
    id: "hybrid-send",
    label: "Hybrid Command + Text",
    category: "Command",
    transcript: "send koro ami 5 tay Mirpur 12 te asbo",
    hint: "Extracts remainder text, processes it, and sends",
  },
  {
    id: "cmd-refine",
    label: "Voice Command: Refine",
    category: "Command",
    transcript: "bhadro kore bol",
    hint: "Refines the current draft politely",
  },
  {
    id: "cmd-translate-en",
    label: "Voice Command: Translate EN",
    category: "Command",
    transcript: "english e translate koro",
    hint: "Translates the current draft into natural English",
  },
  {
    id: "cmd-clear",
    label: "Voice Command: Clear",
    category: "Command",
    transcript: "clear koro",
    hint: "Clears active editor content",
  },
];

export interface VoiceCommandSpec {
  command:
    | "send"
    | "clear"
    | "delete_last"
    | "cancel"
    | "refine"
    | "translate_en"
    | "translate_bn";
  title: string;
  banglaTriggers: string[];
  englishTriggers: string[];
  banglishTriggers: string[];
  effect: string;
}

export const VOICE_COMMANDS: VoiceCommandSpec[] = [
  {
    command: "send",
    title: "Send Draft",
    banglaTriggers: ["পাঠাও", "সেন্ড করো"],
    englishTriggers: ["send it", "send now"],
    banglishTriggers: ["pathao", "send koro"],
    effect: "Processes any remainder text and commits the draft to Sent History.",
  },
  {
    command: "clear",
    title: "Clear Editor",
    banglaTriggers: ["মুছে ফেলো", "ক্লিয়ার"],
    englishTriggers: ["clear", "delete all"],
    banglishTriggers: ["clear koro", "muche felo"],
    effect: "Clears all text from the active output editor and raw transcript box.",
  },
  {
    command: "delete_last",
    title: "Delete Last Line",
    banglaTriggers: ["শেষটা মুছো"],
    englishTriggers: ["delete that", "delete last"],
    banglishTriggers: ["last ta muche felo"],
    effect: "Removes the most recently appended sentence or utterance from the draft.",
  },
  {
    command: "cancel",
    title: "Cancel Dictation",
    banglaTriggers: ["বাতিল", "ক্যানসেল"],
    englishTriggers: ["cancel", "never mind"],
    banglishTriggers: ["cancel koro", "thak"],
    effect: "Stops active capture and discards the current pending transcript.",
  },
  {
    command: "refine",
    title: "Make Polite / Refine",
    banglaTriggers: ["ভদ্র করে বলো"],
    englishTriggers: ["make it polite"],
    banglishTriggers: ["bhadro kore bol"],
    effect: "Rewrites the current draft (or remainder text) using the selected Tone & Relationship.",
  },
  {
    command: "translate_en",
    title: "Translate to English",
    banglaTriggers: ["ইংরেজিতে অনুবাদ"],
    englishTriggers: ["translate to English"],
    banglishTriggers: ["english e translate koro"],
    effect: "Translates the current draft (or remainder text) into natural English.",
  },
  {
    command: "translate_bn",
    title: "Translate to Bangla",
    banglaTriggers: ["বাংলায় অনুবাদ"],
    englishTriggers: ["translate to Bangla"],
    banglishTriggers: ["bangla te bolo"],
    effect: "Translates the current draft (or remainder text) into natural spoken Bangla.",
  },
];
