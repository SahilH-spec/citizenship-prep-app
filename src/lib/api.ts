/** Calls to the app's own Worker. Keys stay on the server. */
import { speak } from "./speech";

async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const e = (await r.json().catch(() => ({}))) as { error?: string; detail?: string };
    throw new Error([e.error ?? `HTTP ${r.status}`, e.detail].filter(Boolean).join(": ").slice(0, 300));
  }
  return r.json() as Promise<T>;
}

// One shared audio element. iPhones only allow sound from an element first played during a tap,
// so unlockAudio() is called from the "Start" button.
const player = typeof Audio !== "undefined" ? new Audio() : null;
/** A tiny silent WAV, built here so it is always valid. */
function silentWav(): string {
  const samples = 800; // 0.1 s at 8 kHz, 8-bit mono
  const b = new Uint8Array(44 + samples);
  const v = new DataView(b.buffer);
  const str = (o: number, t: string) => [...t].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + samples, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, "data"); v.setUint32(40, samples, true); b.fill(128, 44);
  return "data:audio/wav;base64," + btoa(String.fromCharCode(...b));
}
let stopCurrent: (() => void) | null = null;

export function unlockAudio() {
  if (!player) return;
  player.src = silentWav();
  player.play().catch(() => undefined);
}

/** Speak with the ElevenLabs voice; falls back to the phone's voice if that fails. Resolves when finished. */
export async function say(text: string, opts: { slow?: boolean } = {}): Promise<void> {
  stopSpeaking();
  try {
    if (!player) throw new Error("no audio");
    const r = await fetch("/api/tts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, slow: opts.slow }),
    });
    if (!r.ok) throw new Error("tts");
    const url = URL.createObjectURL(await r.blob());
    await new Promise<void>((resolve, reject) => {
      const done = () => {
        player.onended = player.onerror = null;
        URL.revokeObjectURL(url);
        stopCurrent = null;
        resolve();
      };
      stopCurrent = done;
      player.onended = done;
      player.onerror = done;
      player.src = url;
      player.play().catch(reject);
    });
  } catch {
    await new Promise<void>((resolve) => {
      stopCurrent = resolve;
      speak(text, opts.slow ? 0.75 : 0.9, resolve);
    });
  }
}

export function stopSpeaking() {
  player?.pause();
  window.speechSynthesis?.cancel();
  const s = stopCurrent;
  stopCurrent = null;
  s?.();
}

/** Transcribe a recording with ElevenLabs Scribe. */
export async function transcribe(audio: Blob): Promise<string> {
  const form = new FormData();
  const ext = audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm";
  form.append("audio", audio, `answer.${ext}`);
  const r = await fetch("/api/stt", { method: "POST", body: form });
  if (!r.ok) {
    const e = (await r.json().catch(() => ({}))) as { error?: string; detail?: string };
    throw new Error([e.error ?? `HTTP ${r.status}`, e.detail].filter(Boolean).join(": ").slice(0, 300));
  }
  return ((await r.json()) as { text: string }).text;
}

export interface WritingGrade {
  read_as: string;
  legible: boolean;
  passed: boolean;
  feedback_en: string;
  feedback_bn: string;
}
export const gradeWriting = (input: { image: string } | { text: string }, sentence: string) =>
  post<WritingGrade>("/api/grade/writing", { ...input, sentence });

export interface CivicsGrade {
  correct: boolean;
  feedback_en: string;
  feedback_bn: string;
}
export const gradeCivics = (body: { question: string; accepted: string[]; required_count: number; answer: string }) =>
  post<CivicsGrade>("/api/grade/civics", body);

export const readingTip = (body: { sentence: string; heard: string; missed: string[] }) =>
  post<{ tip_en: string; tip_bn: string }>("/api/grade/reading", body);

export const translate = (texts: string[], explain?: { question: string; answer: string }) =>
  post<{ bn: string[]; explain_bn: string | null }>("/api/bangla", { texts, explain });

export type PlanItem = { part: "civics" | "reading" | "writing" | "interview"; en: string; bn: string };
export const practicePlan = (summary: unknown) => post<{ items: PlanItem[] }>("/api/plan", { summary });

export interface TurnEval {
  understood: boolean;
  needed_repeat: boolean;
  needed_bangla: boolean;
  answer_clear: boolean;
  matches_facts: boolean;
  question?: string;
  note: string;
}
export interface OfficerTurn {
  heard_clearly: boolean;
  say: string;
  say_bn: string;
  part: string;
  last_answer: TurnEval | null;
  done: boolean;
}
export const interviewTurn = (body: unknown) => post<OfficerTurn>("/api/interview/turn", body);

export interface InterviewReport {
  summary_en: string;
  summary_bn: string;
  strengths: string[];
  moments: { question: string; issue: string; better: string; tip_bn: string }[];
  practice_next: { en: string; bn: string }[];
}
export const interviewReport = (body: unknown) => post<InterviewReport>("/api/interview/report", body);

export interface Health {
  anthropicKeySet: boolean;
  elevenlabsKeySet: boolean;
  dailyEmailSet?: boolean;
  voiceId: string;
  anthropic?: string;
  elevenlabs?: string;
}

/** Ask the Worker whether both keys are set and accepted. */
export async function checkHealth(): Promise<Health> {
  const r = await fetch("/api/health?check=1");
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json() as Promise<Health>;
}

/** Short technical reason for an error, shown in brackets so problems can be reported. */
export const why = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);

/** Tells the Worker today's plan is done, so the daily email goes out. Sent once per day per phone. */
export async function reportDailyDone(date: string, done: boolean) {
  const KEY = "citizenship-prep:daily-sent";
  if (!done) return;
  try {
    if (localStorage.getItem(KEY) === date) return;
    const r = await fetch("/api/daily/complete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ date }) });
    if (r.ok) localStorage.setItem(KEY, date);
  } catch {
    // Offline: try again next time the home screen opens.
  }
}
