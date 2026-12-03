import civics from "../../content/civics-2025.json";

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

export const civicsQuestions = (civics as { questions: CivicsQuestion[] }).questions;
export const civicsRules = (civics as { rules: { max_questions: number; pass_after_correct: number; stop_after_incorrect: number } }).rules;
