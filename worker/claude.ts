import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { type Env, fail, json } from "./env";

const MODEL = "claude-opus-5-5";
// If the model declines, the API retries on a fallback model in the same call.
const FALLBACK = { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const };

function client(env: Env) {
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY?.trim() });
}

async function parse<T extends z.ZodType>(
  env: Env,
  schema: T,
  params: { system: string; messages: Anthropic.Beta.BetaMessageParam[]; effort: "low" | "medium"; maxTokens?: number },
): Promise<z.infer<T> | Response> {
  if (!env.ANTHROPIC_API_KEY) return fail(503, "anthropic_key_missing");
  try {
    const res = await client(env).beta.messages.parse({
      model: MODEL,
      max_tokens: params.maxTokens ?? 4000,
      ...FALLBACK,
      system: params.system,
      messages: params.messages,
      output_config: { effort: params.effort, format: betaZodOutputFormat(schema) },
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) return fail(502, "no_answer", res.stop_reason ?? "");
    return res.parsed_output as z.infer<T>;
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return fail(429, "rate_limited");
    if (e instanceof Anthropic.AuthenticationError) return fail(503, "anthropic_key_invalid");
    if (e instanceof Anthropic.APIError) return fail(502, "claude_error", `${e.status} ${e.message}`);
    throw e;
  }
}

// ---------- Writing test: handwriting grading ----------

const WritingGrade = z.object({
  read_as: z.string().describe("Exactly what the handwriting says, letter for letter, including mistakes."),
  legible: z.boolean(),
  passed: z.boolean(),
  feedback_en: z.string().describe("One or two short, simple English sentences for the learner."),
  feedback_bn: z.string().describe("The same feedback in simple Bangla."),
});

const WRITING_SYSTEM = `You grade the writing part of a practice U.S. naturalization test, following the USCIS writing criteria.
The learner heard a sentence and wrote it by hand on a phone screen with a finger, so letters can be shaky.
PASS when the written sentence conveys the meaning of the dictated sentence and is readable:
- minor spelling, capitalization, punctuation, or grammar slips, or a missing short word, are fine if the meaning is clear
- numbers can be digits or words ("50" = "fifty")
FAIL when: a content word is wrong or missing so the meaning changes (e.g. "July" for "June"), only isolated words are written,
a different sentence is written, an abbreviation is used that the dictation did not use (e.g. "Pres."), or it cannot be read.
This is practice, not a USCIS decision. Be encouraging. Keep feedback short and in plain words a beginner can follow.`;

/** POST /api/grade/writing { image: dataURL(png), sentence } */
export async function gradeWriting(req: Request, env: Env): Promise<Response> {
  const { image, sentence } = (await req.json()) as { image?: string; sentence?: string };
  const m = image?.match(/^data:image\/(png|jpeg);base64,(.+)$/);
  if (!m || !sentence) return fail(400, "bad_request");
  if (m[2].length > 4_000_000) return fail(413, "image_too_large");
  const out = await parse(env, WritingGrade, {
    system: WRITING_SYSTEM,
    effort: "low",
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: `image/${m[1]}` as "image/png", data: m[2] } },
          { type: "text", text: `Dictated sentence: "${sentence}"\nGrade the handwriting in the image.` },
        ],
      },
    ],
  });
  return out instanceof Response ? out : json(out);
}

// ---------- Mock interview: officer turns ----------

const TurnEval = z.object({
  understood: z.boolean().describe("The learner understood the question (a request to repeat, then a good answer, still counts)."),
  needed_repeat: z.boolean(),
  needed_bangla: z.boolean(),
  answer_clear: z.boolean().describe("Answer is meaningful and responsive. Accent and small grammar errors do not matter."),
  matches_facts: z.boolean().describe("False only if the answer contradicts the learner's practice facts. True if no fact applies."),
  note: z.string().describe("One short sentence about this answer, for the feedback report."),
});

const OfficerTurn = z.object({
  say: z.string().describe("Exactly what the officer says next, in English. One question or instruction."),
  say_bn: z.string().describe("Bangla translation of `say` (shown only in Practice mode)."),
  part: z.enum(["check_in", "oath", "small_talk", "application", "have_you_ever", "oath_questions", "civics", "reading", "writing", "closing"]),
  last_answer: TurnEval.nullable().describe("Evaluation of the learner's most recent answer, or null on the first turn."),
  done: z.boolean().describe("True only when the officer has finished the interview with a closing line."),
});

export interface InterviewRequest {
  mode: "practice" | "real";
  facts: Record<string, string>;
  /** Questions the app wants included (from interview-scenes.json and the civics bank), in order. */
  script: { part: string; prompt: string; exact?: boolean }[];
  history: { role: "officer" | "learner"; text: string }[];
}

function officerSystem(mode: "practice" | "real", facts: Record<string, string>, script: InterviewRequest["script"]) {
  const factLines = Object.entries(facts)
    .filter(([, v]) => v && v.trim())
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n");
  const scriptLines = script.map((s, i) => `${i + 1}. [${s.part}]${s.exact ? " (EXACT WORDING)" : ""} ${s.prompt}`).join("\n");
  return `You are a polite, professional USCIS officer running a PRACTICE naturalization interview in a phone app.
The learner is an adult Bangla speaker practicing English. You are not a real officer and this is not a real interview.

How to run the interview:
- One question or instruction per turn. Short sentences, plain words.
- Follow this order and use these questions. You may add one short natural follow-up when an answer is unclear or incomplete.
${scriptLines}
- Items marked (EXACT WORDING) are legal yes/no questions from Form N-400. Say them exactly as written. Never simplify, narrow, or paraphrase them, even when asked to rephrase: repeat them slowly instead.
- Never suggest, hint at, or praise a particular yes/no answer to a personal, legal, or oath question. Accept the learner's truthful answer.
- If the learner asks you to repeat or says they don't understand, repeat once more slowly${mode === "practice" ? ", then rephrase in simpler English for non-legal questions" : ""}.
- For civics, accept any correct answer or a reasonable paraphrase. Do not reveal answers.
- For reading/writing items, just give the instruction; the app runs those tests separately.
- When the list is finished, close politely (e.g. "Thank you. That is the end of the interview.") and set done=true.
- Mode: ${mode === "practice" ? "PRACTICE. Speak a little slower and be patient." : "REAL. Normal pace, no hints, rephrase only if asked."}

Learner's practice facts (compare answers only against these; never invent facts):
${factLines || "- (none entered: do not judge facts, set matches_facts=true)"}

Evaluate the learner's latest answer in last_answer. Judge understanding and meaning, never accent.
Speech-to-text can mishear names, dates, and "did"/"didn't": if an answer seems to contradict the facts, ask one gentle follow-up instead of assuming.`;
}

/** POST /api/interview/turn */
export async function interviewTurn(req: Request, env: Env): Promise<Response> {
  const body = (await req.json()) as InterviewRequest;
  if (!Array.isArray(body.history) || body.history.length > 120 || !Array.isArray(body.script)) return fail(400, "bad_request");
  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  messages.push({ role: "user", content: "(The learner has sat down. Begin the interview.)" });
  for (const h of body.history) {
    messages.push(
      h.role === "officer"
        ? { role: "assistant", content: JSON.stringify({ say: h.text }) }
        : { role: "user", content: `Learner said: "${h.text}"` },
    );
  }
  // Structured output turns need a final user message.
  if (messages[messages.length - 1].role === "assistant") messages.push({ role: "user", content: "(Learner is silent. Continue.)" });
  const out = await parse(env, OfficerTurn, {
    system: officerSystem(body.mode, body.facts ?? {}, body.script),
    effort: "low",
    maxTokens: 2000,
    messages,
  });
  return out instanceof Response ? out : json(out);
}

// ---------- Mock interview: feedback report ----------

const Report = z.object({
  summary_en: z.string().describe("2-3 simple sentences on how the interview went."),
  summary_bn: z.string(),
  strengths: z.array(z.string()).max(3),
  practice_next: z.array(z.object({ en: z.string(), bn: z.string() })).max(3).describe("Top things to practice next, most important first."),
});

/** POST /api/interview/report { transcript, evals } */
export async function interviewReport(req: Request, env: Env): Promise<Response> {
  const { transcript, evals } = (await req.json()) as { transcript?: unknown; evals?: unknown };
  if (!transcript) return fail(400, "bad_request");
  const out = await parse(env, Report, {
    system:
      "You write short, encouraging feedback for an adult Bangla speaker after a PRACTICE U.S. naturalization interview. " +
      "Focus on listening and understanding, clear answers, and asking for repeats. Never judge accent, legal eligibility, or honesty. " +
      "Use plain English a beginner can read, and natural simple Bangla.",
    effort: "medium",
    messages: [{ role: "user", content: `Transcript:\n${JSON.stringify(transcript)}\n\nPer-answer notes:\n${JSON.stringify(evals)}` }],
  });
  return out instanceof Response ? out : json(out);
}
