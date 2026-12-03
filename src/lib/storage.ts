/**
 * Progress saved on this phone only (localStorage). Nothing personal is sent to a server.
 * Every access is wrapped so the app still works in private browsing.
 */
const KEY = "citizenship-prep:v1";

export interface MockResult {
  date: string;
  mode: "mock" | "diagnostic";
  correct: number;
  wrong: number;
  asked: number;
  passed: boolean;
  missedIds: number[];
  /** Points: 1 per right answer, ½ when Bangla help was on. Pass at 12. */
  points?: number;
  bangla?: boolean;
  byTopic?: Record<string, { right: number; asked: number }>;
}

/** One English test set (up to 3 sentences; stops at the first pass, like the real test). */
export interface EnglishResult {
  date: string;
  passed: boolean;
  tries: number;
  bangla?: boolean;
  /** Words the officer may not hear (reading) or the last feedback (writing), for the practice plan. */
  notes?: string[];
}

export interface InterviewResult {
  date: string;
  mode: "practice" | "real";
  turns: number;
  understoodWithoutHelp: number;
  clear: number;
  mismatches: number;
  summary_en?: string;
  summary_bn?: string;
  practice_next?: { en: string; bn: string }[];
  bangla?: boolean;
  minutes?: number;
  moments?: { question: string; issue: string; better: string; tip_bn: string }[];
}

export interface Settings {
  name: string;
  /** Bangla help on every screen. Results made with it count less toward readiness. */
  bangla: boolean;
  interviewDate: string;
}

export interface Progress {
  /** Leitner box (1-5) per question id, plus the date the card is next due. */
  cards: Record<string, { box: number; due: string }>;
  mocks: MockResult[];
  reading: EnglishResult[];
  writing: EnglishResult[];
  interviews: InterviewResult[];
  /** Listening drill: scene id -> how she understood it last time. */
  listening: Record<string, "first" | "repeat" | "text">;
  /** Private N-400 practice facts. Stay on this phone; sent only to the interview officer when a mock interview runs. */
  facts: Record<string, string>;
  /** Extra application items she adds herself (label + answer). */
  customFacts: { label: string; value: string }[];
  settings: Settings;
  /** Last "what to practice next" from Claude, reused until her results change. */
  plan?: { key: string; items: { part: string; en: string; bn: string }[] };
}

const empty = (): Progress => ({
  cards: {}, mocks: [], reading: [], writing: [], interviews: [], listening: {}, facts: {}, customFacts: [],
  settings: { name: "", bangla: false, interviewDate: "" },
});

/** Load, change, and save in one step. */
export function updateProgress(change: (p: Progress) => Progress): Progress {
  const next = change(loadProgress());
  saveProgress(next);
  return next;
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const data = JSON.parse(raw);
    return { ...empty(), ...data, settings: { ...empty().settings, ...(data.settings ?? {}) } };
  } catch {
    return empty();
  }
}

export function saveProgress(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable: progress lasts for this visit only */
  }
}

/** Download a backup file of all progress. */
export function exportProgress() {
  const blob = new Blob([JSON.stringify(loadProgress(), null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `citizenship-progress-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Restore progress from a backup file. Returns false if the file is not a valid backup. */
export async function importProgress(file: File): Promise<boolean> {
  try {
    const data = JSON.parse(await file.text());
    if (typeof data !== "object" || !data.cards || !Array.isArray(data.mocks)) return false;
    saveProgress({ ...empty(), ...data });
    return true;
  } catch {
    return false;
  }
}
