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
}

/** One English test set (up to 3 sentences; stops at the first pass, like the real test). */
export interface EnglishResult {
  date: string;
  passed: boolean;
  tries: number;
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
}

const empty = (): Progress => ({ cards: {}, mocks: [], reading: [], writing: [], interviews: [], listening: {}, facts: {} });

/** Load, change, and save in one step. */
export function updateProgress(change: (p: Progress) => Progress): Progress {
  const next = change(loadProgress());
  saveProgress(next);
  return next;
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...empty(), ...JSON.parse(raw) } : empty();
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
