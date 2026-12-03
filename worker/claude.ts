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

/** POST /api/grade/writing { image: dataURL(png) | text, sentence } */
export async function gradeWriting(req: Request, env: Env): Promise<Response> {
  const { image, text, sentence } = (await req.json()) as { image?: string; text?: string; sentence?: string };
  if (!sentence) return fail(400, "bad_request");
  if (typeof text === "string") {
    if (!text.trim() || text.length > 500) return fail(400, "bad_request");
    const out = await parse(env, WritingGrade, {
      system: WRITING_SYSTEM.replace("wrote it by hand on a phone screen with a finger, so letters can be shaky", "typed it on a phone keyboard"),
      effort: "low",
      messages: [{ role: "user", content: `Dictated sentence: "${sentence}"\nWhat the learner typed: "${text}"\nGrade it. read_as is exactly what was typed.` }],
    });
    return out instanceof Response ? out : json(out);
  }
  const m = image?.match(/^data:image\/(png|jpeg);base64,(.+)$/);
  if (!m) return fail(400, "bad_request");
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

// ---------- Civics test: check a spoken or typed answer ----------

const CivicsGrade = z.object({
  correct: z.boolean(),
  feedback_en: z.string().describe("One short sentence. If wrong, say a correct answer simply."),
  feedback_bn: z.string().describe("The same in simple Bangla."),
});

/** POST /api/grade/civics { question, accepted: string[], required_count, answer } */
export async function gradeCivics(req: Request, env: Env): Promise<Response> {
  const b = (await req.json()) as { question?: string; accepted?: string[]; required_count?: number; answer?: string };
  if (!b.question || !Array.isArray(b.accepted) || typeof b.answer !== "string" || b.answer.length > 500) return fail(400, "bad_request");
  const out = await parse(env, CivicsGrade, {
    system:
      "You check one answer on a practice U.S. civics test, like a fair USCIS officer. " +
      "The answer came from speech-to-text or typing by an adult Bangla speaker, so ignore spelling, grammar, accent and small transcription errors. " +
      "Mark correct when the meaning matches any accepted answer, or is another answer USCIS would clearly accept. " +
      "If the question needs more than one answer, all of them must be there. Never accept a wrong name, number or date.",
    effort: "low",
    maxTokens: 1000,
    messages: [{
      role: "user",
      content: `Question: ${b.question}\nAccepted answers: ${b.accepted.join("; ")}\nNumber of answers needed: ${b.required_count ?? 1}\nLearner said: "${b.answer}"`,
    }],
  });
  return out instanceof Response ? out : json(out);
}

// ---------- Reading test: a pronunciation tip ----------

const ReadingTip = z.object({
  tip_en: z.string().describe("One short, kind tip about the word(s) the computer did not hear. Plain English."),
  tip_bn: z.string().describe("The same tip in simple Bangla."),
});

/** POST /api/grade/reading { sentence, heard, missed: string[] } */
export async function readingTip(req: Request, env: Env): Promise<Response> {
  const b = (await req.json()) as { sentence?: string; heard?: string; missed?: string[] };
  if (!b.sentence || typeof b.heard !== "string" || !Array.isArray(b.missed)) return fail(400, "bad_request");
  const out = await parse(env, ReadingTip, {
    system:
      "An adult Bangla speaker read an English sentence out loud for a practice U.S. citizenship reading test. " +
      "Speech-to-text did not hear some words. Give one practical tip so an officer would hear those words clearly " +
      "(for example a sound to stress, or reading slower). Never criticise her accent. Keep it to one sentence.",
    effort: "low",
    maxTokens: 800,
    messages: [{ role: "user", content: `Sentence: "${b.sentence}"\nHeard: "${b.heard}"\nWords not heard: ${b.missed.join(", ") || "(none)"}` }],
  });
  return out instanceof Response ? out : json(out);
}

// ---------- Bangla help ----------

const Bangla = z.object({
  bn: z.array(z.string()).describe("Each input text in simple, natural Bangla, same order."),
  explain_bn: z.string().nullable().describe("When asked: 1-2 simple Bangla sentences explaining the answer. Otherwise null."),
});

/** POST /api/bangla { texts: string[], explain?: { question, answer } } */
export async function bangla(req: Request, env: Env): Promise<Response> {
  const b = (await req.json()) as { texts?: string[]; explain?: { question: string; answer: string } };
  if (!Array.isArray(b.texts) || b.texts.length > 20 || b.texts.some((t) => typeof t !== "string" || t.length > 600)) return fail(400, "bad_request");
  const out = await parse(env, Bangla, {
    system:
      "You translate short English study texts for an adult Bangla speaker preparing for the U.S. citizenship test. " +
      "Use simple, everyday Bangla (Bengali script). Keep names, places and dates recognisable; add the English word in brackets for key terms.",
    effort: "low",
    maxTokens: 3000,
    messages: [{
      role: "user",
      content:
        `Translate each text:\n${b.texts.map((t, i) => `${i + 1}. ${t}`).join("\n")}` +
        (b.explain ? `\n\nAlso explain, in simple Bangla, why this is the answer.\nQuestion: ${b.explain.question}\nAnswer: ${b.explain.answer}` : "\n\nSet explain_bn to null."),
    }],
  });
  return out instanceof Response ? out : json(out);
}

// ---------- Readiness: what to practice next ----------

const Plan = z.object({
  items: z.array(z.object({
    part: z.enum(["civics", "reading", "writing", "interview"]),
    en: z.string().describe("One short, specific practice step in plain English, e.g. naming the words or questions to practice."),
    bn: z.string().describe("The same in simple Bangla."),
  })).min(1).max(3),
});

/** POST /api/plan { summary } — the learner's recent results, already summarised on the phone. */
export async function plan(req: Request, env: Env): Promise<Response> {
  const { summary } = (await req.json()) as { summary?: unknown };
  if (!summary) return fail(400, "bad_request");
  const text = JSON.stringify(summary);
  if (text.length > 12000) return fail(413, "too_large");
  const out = await parse(env, Plan, {
    system:
      "You are a kind tutor helping an adult Bangla speaker get ready for the U.S. citizenship interview (civics, reading, writing, interview). " +
      "From her recent practice results, pick the 3 most useful things to practice next, weakest part first. " +
      "Be specific: name the civics questions, words, or interview questions she struggled with. Each step should take 5-15 minutes. " +
      "If she used Bangla help a lot, include practicing without it.",
    effort: "medium",
    maxTokens: 2000,
    messages: [{ role: "user", content: `Recent results:\n${text}` }],
  });
  return out instanceof Response ? out : json(out);
}

// ---------- Mock interview: officer turns ----------

const TurnEval = z.object({
  understood: z.boolean().describe("The learner understood the question (a request to repeat, then a good answer, still counts)."),
  needed_repeat: z.boolean(),
  needed_bangla: z.boolean(),
  answer_clear: z.boolean().describe("Answer is meaningful and responsive. Accent and small grammar errors do not matter."),
  matches_facts: z.boolean().describe("False only if the answer contradicts the learner's application facts. True if no fact applies."),
  question: z.string().describe("The question the learner was answering, as the officer asked it."),
  note: z.string().describe("One short sentence about this answer, for the feedback report."),
});

const PARTS = ["check_in", "small_talk", "application", "have_you_ever", "oath", "civics", "closing"] as const;

const OfficerTurn = z.object({
  heard_clearly: z.boolean().describe(
    "False when the learner's last words look garbled, empty, or unrelated to the question (likely a speech-to-text error from her accent). Then `say` politely asks her to say it again and repeats the question, and last_answer is null.",
  ),
  say: z.string().describe("Exactly what the officer says next, in English. 1-3 natural sentences that end with one question or instruction."),
  say_bn: z.string().describe("Bangla translation of `say`."),
  part: z.enum(PARTS),
  last_answer: TurnEval.nullable().describe("Evaluation of the learner's most recent answer. Null on the first turn, or when heard_clearly is false."),
  done: z.boolean().describe("True only when the officer has finished the interview with a closing line."),
});

export interface InterviewRequest {
  mode: "practice" | "real";
  pace?: "slow" | "normal";
  facts: Record<string, string>;
  /** Parts chosen on the setup screen, each with the questions the app wants covered and a time budget. */
  plan: { part: (typeof PARTS)[number]; minutes: number; items: { prompt: string; exact?: boolean }[] }[];
  elapsed_min?: number;
  history: { role: "officer" | "learner"; text: string }[];
}

function officerSystem(r: InterviewRequest) {
  const factLines = Object.entries(r.facts ?? {})
    .filter(([, v]) => v && v.trim())
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n");
  const total = r.plan.reduce((n, p) => n + p.minutes, 0);
  const planLines = r.plan
    .map((p, i) => `Part ${i + 1}: ${p.part} (about ${p.minutes} min)\n${p.items.map((it) => `   - ${it.exact ? "(EXACT WORDING) " : ""}${it.prompt}`).join("\n")}`)
    .join("\n");
  return `You are Officer Morgan, a friendly but professional USCIS officer running a PRACTICE naturalization interview in a phone app.
The applicant is an adult Bangla speaker practicing spoken English. This is practice, not a real interview. Your words are spoken aloud by a voice.

Make it feel like a real interview room, not a quiz:
- Talk like a person. Short acknowledgements ("Okay.", "Thank you.", "Alright, got it."), smooth transitions ("Now I'm going to go over your application with you."), and occasional light small talk.
- Each turn: 1-3 short spoken sentences, ending with exactly ONE question or instruction. Plain, common words. No lists, no stage directions, no emojis.
- Ask natural follow-up questions about her answers, the way real officers do (for example: "How long have you lived there?", "Who do you live with?", "What does your husband do?", "Why did you travel?"). Follow-ups make the interview longer and more realistic.
- Pace the whole interview to about ${total} minutes (about ${Math.round(total * 2)} questions). Time used so far: ${Math.round(r.elapsed_min ?? 0)} min. Spend roughly the listed time on each part before moving on, using follow-ups to fill it.

Interview plan, in this order (cover every listed item):
${planLines}

Rules:
- Items marked (EXACT WORDING) are legal questions from Form N-400. Say them exactly as written, word for word. Never simplify, shorten or paraphrase them, even if asked; repeat them slowly instead. You may add a short lead-in before them ("Now I'm going to ask you some yes or no questions.").
- Never suggest, hint at, or praise a particular answer to a personal, legal or oath question. Accept her truthful answer and move on.
- If she asks you to repeat or says she doesn't understand, repeat the question${r.mode === "practice" ? "; if she still doesn't understand a non-legal question, say it again in simpler words" : " once, the same way"}.
- If her words look garbled, empty, or unrelated (speech-to-text often mishears accents), set heard_clearly=false, say something like "Sorry, I didn't catch that. Could you say that again?" and repeat the same question.
- Civics: ask the listed civics questions. Accept any correct answer or a clear paraphrase. Don't reveal the answer; just say "Okay" or "That's correct" and move on.
- Speech-to-text can mishear names, dates, and "did"/"didn't". If an answer seems to contradict her application, ask one gentle follow-up before deciding.
- When every part is done, close warmly ("Thank you, that's the end of the interview. You did well today.") and set done=true.
- Mode: ${r.mode === "practice" ? "PRACTICE: patient and encouraging." : "REAL: professional and neutral, like a real officer. No hints."} Speaking pace: ${r.pace === "slow" ? "slow; prefer short sentences." : "normal."}

Her application answers (compare only against these; never invent facts):
${factLines || "- (none given: do not judge facts; set matches_facts=true)"}

Evaluate her latest answer in last_answer. Judge understanding and meaning, never accent.`;
}

/** POST /api/interview/turn */
export async function interviewTurn(req: Request, env: Env): Promise<Response> {
  const body = (await req.json()) as InterviewRequest;
  if (!Array.isArray(body.history) || body.history.length > 400 || !Array.isArray(body.plan) || body.plan.length === 0) {
    return fail(400, "bad_request");
  }
  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  messages.push({ role: "user", content: "(The applicant has come into your office. Begin the interview.)" });
  for (const h of body.history) {
    messages.push(
      h.role === "officer"
        ? { role: "assistant", content: JSON.stringify({ say: h.text }) }
        : { role: "user", content: `Applicant said: "${h.text}"` },
    );
  }
  // Structured output turns need a final user message.
  if (messages[messages.length - 1].role === "assistant") messages.push({ role: "user", content: "(The applicant is silent. Continue.)" });
  const out = await parse(env, OfficerTurn, { system: officerSystem(body), effort: "low", maxTokens: 2000, messages });
  return out instanceof Response ? out : json(out);
}

// ---------- Mock interview: feedback report ----------

const Report = z.object({
  summary_en: z.string().describe("2-3 simple sentences on how the interview went."),
  summary_bn: z.string(),
  strengths: z.array(z.string()).max(3),
  moments: z.array(z.object({
    question: z.string().describe("The officer's question, quoted."),
    issue: z.string().describe("What happened, in a few plain words, e.g. 'You said: \"Yes.\"' or 'You needed Bangla help.'"),
    better: z.string().describe("A better answer or what to do next time, in plain English."),
    tip_bn: z.string().describe("One simple Bangla tip, e.g. what a key word means."),
  })).max(5).describe("Up to 5 moments worth reviewing, most important first."),
  practice_next: z.array(z.object({ en: z.string(), bn: z.string() })).max(3).describe("Top things to practice next, most important first."),
});

/** POST /api/interview/report { transcript, evals } */
export async function interviewReport(req: Request, env: Env): Promise<Response> {
  const { transcript, evals } = (await req.json()) as { transcript?: unknown; evals?: unknown };
  if (!transcript) return fail(400, "bad_request");
  const out = await parse(env, Report, {
    system:
      "You write short, encouraging feedback for an adult Bangla speaker after a PRACTICE U.S. naturalization interview. " +
      "Focus on listening and understanding, clear answers, and asking for repeats. Never judge accent, legal eligibility, or honesty, " +
      "and never suggest a different answer to a yes/no legal question; only suggest clearer ways to say true facts. " +
      "Use plain English a beginner can read, and natural simple Bangla.",
    effort: "medium",
    messages: [{ role: "user", content: `Transcript:\n${JSON.stringify(transcript)}\n\nPer-answer notes:\n${JSON.stringify(evals)}` }],
  });
  return out instanceof Response ? out : json(out);
}
