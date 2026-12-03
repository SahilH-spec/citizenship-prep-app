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

export interface Progress {
  /** Leitner box (1-5) per question id, plus the date the card is next due. */
  cards: Record<string, { box: number; due: string }>;
  mocks: MockResult[];
}

const empty = (): Progress => ({ cards: {}, mocks: [] });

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
