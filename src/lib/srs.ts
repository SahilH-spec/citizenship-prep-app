/**
 * Leitner spaced repetition. "Knew it" moves a card up one box; "Didn't know" sends it back to box 1.
 * Higher boxes come back less often.
 */
import { civicsQuestions } from "./content";
import { today } from "./content";
import type { Progress } from "./storage";

const DAYS_BY_BOX = [0, 0, 1, 3, 7, 14]; // index = box (1-5)
export const NEW_PER_DAY = 10;

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function review(p: Progress, id: number, knewIt: boolean): Progress {
  const current = p.cards[id]?.box ?? 1;
  const box = knewIt ? Math.min(current + 1, 5) : 1;
  return { ...p, cards: { ...p.cards, [id]: { box, due: addDays(today(), DAYS_BY_BOX[box]) } } };
}

/** Today's study queue: cards due now (weakest first), then up to NEW_PER_DAY new cards in bank order. */
export function studyQueue(p: Progress): number[] {
  const t = today();
  const due = Object.entries(p.cards)
    .filter(([, c]) => c.due <= t)
    .sort((a, b) => a[1].box - b[1].box)
    .map(([id]) => Number(id));
  const fresh = civicsQuestions
    .map((q) => q.id)
    .filter((id) => !p.cards[id])
    .slice(0, NEW_PER_DAY);
  return [...due, ...fresh];
}

export function stats(p: Progress) {
  const seen = Object.keys(p.cards).length;
  const mastered = Object.values(p.cards).filter((c) => c.box >= 4).length;
  return { seen, mastered, total: civicsQuestions.length };
}
