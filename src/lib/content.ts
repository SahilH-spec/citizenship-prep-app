import civics from "../../content/civics-2025.json";
import location from "../../content/location.json";

/** One question from content/civics-2025.json (field names kept as the content pack defines them). */
export interface CivicsQuestion {
  id: number;
  question: string;
  topic: string;
  section: string;
  official_answers: string[];
  answers: string[];
  sample_answers: string[];
  required_count: number;
  answer_mode: string;
  /** Non-null when the answer depends on location or the interview date (senators, governor, President...). */
  dynamic: { key: string; verification_url: string; checked_on: string } | null;
}

interface LocationEntry {
  from?: string;
  until?: string;
  answers: string[];
  verified: boolean;
  expected?: boolean;
  note?: string;
  source?: string;
}

export const civicsQuestions = (civics as unknown as { questions: CivicsQuestion[] }).questions;
export const civicsRules = (civics as unknown as {
  rules: { max_questions: number; pass_after_correct: number; stop_after_incorrect: number };
}).rules;

const loc = location as { study_from?: string; answers: Record<string, LocationEntry[]> };
const locationAnswers = loc.answers;

/** Her interview will be after the January 2027 changes, so study the new officeholders. */
export function studyDate(): string {
  const t = today();
  return loc.study_from && loc.study_from > t ? loc.study_from : t;
}

export interface ResolvedAnswer {
  answers: string[];
  /** False when the answer is not confirmed for today; such questions are left out of mock tests. */
  gradable: boolean;
  note?: string;
}

/** Local date as YYYY-MM-DD, so entries switch over at local midnight. */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The answers to study and grade against for a question on a given date. */
export function answersFor(q: CivicsQuestion, date = studyDate()): ResolvedAnswer {
  if (!q.dynamic) return { answers: q.answers, gradable: true };
  const entry = (locationAnswers[q.dynamic.key] ?? []).find(
    (e) => (!e.from || date >= e.from) && (!e.until || date < e.until),
  );
  if (!entry || entry.answers.length === 0) {
    return { answers: [], gradable: false, note: entry?.note ?? "This answer has not been looked up yet." };
  }
  return { answers: entry.answers, gradable: entry.verified || !!entry.expected, note: entry.note };
}
