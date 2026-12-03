/**
 * Readiness scoring. Each part's score is the average of its last 3 sessions (0-100).
 * A session done with Bangla help counts half, and never counts as "passing".
 * Ready = all 4 parts passing: their last 3 sessions all passed without Bangla help.
 */
import { civicsQuestions, today } from "./content";
import { studyQueue } from "./srs";
import type { Progress } from "./storage";

export type PartKey = "civics" | "reading" | "writing" | "interview";
export const LINE = 80;

export interface PartStatus {
  key: PartKey;
  label: string;
  bn: string;
  score: number;
  passing: boolean;
  sessions: number;
  detail: string;
  banglaUsed: boolean;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const half = (score: number, bangla?: boolean) => (bangla ? score / 2 : score);

export function parts(p: Progress): PartStatus[] {
  const mocks = p.mocks.filter((m) => m.mode === "mock").slice(-3);
  const reading = p.reading.slice(-3);
  const writing = p.writing.slice(-3);
  const interviews = p.interviews.slice(-3);

  const civicsScore = (m: (typeof mocks)[number]) => half(Math.min(100, (m.correct / 12) * 100), m.bangla);
  const engScore = (r: (typeof reading)[number]) => half(r.passed ? 100 : 0, r.bangla);
  const ivScore = (i: (typeof interviews)[number]) => half(i.turns ? (i.understoodWithoutHelp / i.turns) * 100 : 0, i.bangla);
  const allPass = <T,>(xs: T[], ok: (x: T) => boolean) => xs.length >= 3 && xs.every(ok);
  const anyBn = (xs: { bangla?: boolean }[]) => xs.some((x) => x.bangla);
  const bnNote = (xs: { bangla?: boolean }[]) => (anyBn(xs) ? " · Bangla help used (counts half)" : "");

  return [
    {
      key: "civics", label: "Civics", bn: "নাগরিক জ্ঞান",
      score: avg(mocks.map(civicsScore)),
      passing: allPass(mocks, (m) => m.passed && !m.bangla),
      sessions: mocks.length,
      detail: mocks.length ? `Last ${mocks.length} tests: ${mocks.map((m) => `${m.correct}`).join(", ")} right · need 12${bnNote(mocks)}` : "No tests yet",
      banglaUsed: anyBn(mocks),
    },
    {
      key: "reading", label: "Reading", bn: "পড়া",
      score: avg(reading.map(engScore)),
      passing: allPass(reading, (r) => r.passed && !r.bangla),
      sessions: reading.length,
      detail: reading.length ? `Passed ${reading.filter((r) => r.passed).length} of last ${reading.length} sets${bnNote(reading)}` : "No reading tests yet",
      banglaUsed: anyBn(reading),
    },
    {
      key: "writing", label: "Writing", bn: "লেখা",
      score: avg(writing.map(engScore)),
      passing: allPass(writing, (r) => r.passed && !r.bangla),
      sessions: writing.length,
      detail: writing.length ? `Passed ${writing.filter((r) => r.passed).length} of last ${writing.length} sets · need 3 of 3${bnNote(writing)}` : "No writing tests yet",
      banglaUsed: anyBn(writing),
    },
    {
      key: "interview", label: "Mock interview", bn: "মক ইন্টারভিউ",
      score: avg(interviews.map(ivScore)),
      passing: allPass(interviews, (i) => !i.bangla && i.mode === "real" && ivScore(i) >= LINE && i.mismatches === 0),
      sessions: interviews.length,
      detail: interviews.length
        ? `Understood and answered ${Math.round(avg(interviews.map((i) => (i.turns ? i.understoodWithoutHelp / i.turns : 0) * 100)))}% without help${bnNote(interviews)}${interviews.some((i) => i.mode !== "real") ? " · only Real mode counts as passing" : ""}`
        : "No mock interviews yet",
      banglaUsed: anyBn(interviews),
    },
  ];
}

export const isReady = (ps: PartStatus[]) => ps.every((x) => x.passing);
export const weakest = (ps: PartStatus[]) => [...ps].sort((a, b) => Number(a.passing) - Number(b.passing) || a.score - b.score)[0];

/** A short summary of recent results for Claude to turn into "what to practice next". */
export function planSummary(p: Progress) {
  const ps = parts(p);
  const missed = p.mocks.slice(-3).flatMap((m) => m.missedIds);
  const missedQs = [...new Set(missed)].slice(0, 10).map((id) => civicsQuestions.find((q) => q.id === id)?.question).filter(Boolean);
  const due = studyQueue(p).length;
  const iv = p.interviews.slice(-2);
  return {
    parts: ps.map((x) => ({ part: x.key, score: Math.round(x.score), passing: x.passing, sessions: x.sessions, detail: x.detail })),
    civics_missed_recently: missedQs,
    civics_cards_due_today: due,
    reading_words_not_heard: p.reading.slice(-3).flatMap((r) => r.notes ?? []).slice(0, 10),
    writing_feedback: p.writing.slice(-3).flatMap((r) => r.notes ?? []).slice(0, 5),
    interview_practice_next: iv.flatMap((i) => i.practice_next?.map((x) => x.en) ?? []),
    interview_moments: iv.flatMap((i) => i.moments?.map((m) => `${m.question} — ${m.issue}`) ?? []).slice(0, 6),
    bangla_help_on: p.settings.bangla,
  };
}

/** Cache key: changes whenever new results are saved. */
export const planKey = (p: Progress) =>
  [p.mocks.length, p.reading.length, p.writing.length, p.interviews.length, Object.keys(p.cards).length >> 3, today()].join(".");

/** Local backup plan when Claude can't be reached. */
export function localPlan(p: Progress) {
  const ps = parts(p).filter((x) => !x.passing).sort((a, b) => a.score - b.score);
  const steps: Record<PartKey, { en: string; bn: string }> = {
    civics: { en: `Civics: study today's ${studyQueue(p).length} cards, then take a test.`, bn: "নাগরিক জ্ঞান: আজকের কার্ডগুলো পড়ুন, তারপর একটি পরীক্ষা দিন।" },
    reading: { en: "Reading: do one reading set, slowly and clearly.", bn: "পড়া: ধীরে ও স্পষ্ট করে একটি পড়ার সেট করুন।" },
    writing: { en: "Writing: do one writing set. Start names with a capital letter.", bn: "লেখা: একটি লেখার সেট করুন। নামের প্রথম অক্ষর বড় হাতের লিখুন।" },
    interview: { en: "Interview: do a mock interview in Real mode, without Bangla help.", bn: "সাক্ষাৎকার: বাংলা সাহায্য ছাড়া আসল মোডে একটি মক ইন্টারভিউ দিন।" },
  };
  return ps.slice(0, 3).map((x) => ({ part: x.key, ...steps[x.key] }));
}

/** Today's plan on Home. */
export function todayPlan(p: Progress) {
  const t = today();
  return [
    { en: `Study ${Math.max(studyQueue(p).length, 0) || 10} civics cards`, done: studyQueue(p).length === 0 && Object.keys(p.cards).length > 0 },
    { en: "1 reading + 1 writing set", done: p.reading.some((r) => r.date === t) && p.writing.some((r) => r.date === t) },
    { en: "Interview practice", done: p.interviews.some((i) => i.date === t) },
  ];
}
