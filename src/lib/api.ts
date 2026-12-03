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

let current: HTMLAudioElement | null = null;

/** Speak with the ElevenLabs voice; falls back to the phone's voice if that fails. Resolves when finished. */
export async function say(text: string, opts: { slow?: boolean } = {}): Promise<void> {
  current?.pause();
  try {
    const r = await fetch("/api/tts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, slow: opts.slow }),
    });
    if (!r.ok) throw new Error("tts");
    const url = URL.createObjectURL(await r.blob());
    const audio = new Audio(url);
    current = audio;
    await new Promise<void>((resolve) => {
      audio.onended = audio.onerror = () => {
        URL.revokeObjectURL(url);
        resolve();
      };
      audio.play().catch(() => resolve());
    });
  } catch {
    await new Promise<void>((resolve) => speak(text, opts.slow ? 0.75 : 0.9, resolve));
  }
}

export function stopSpeaking() {
  current?.pause();
  window.speechSynthesis?.cancel();
}

/** Transcribe a recording with ElevenLabs Scribe. */
export async function transcribe(audio: Blob): Promise<string> {
  const form = new FormData();
  const ext = audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm";
  form.append("audio", audio, `answer.${ext}`);
  const r = await fetch("/api/stt", { method: "POST", body: form });
  if (!r.ok) throw new Error("stt");
  return ((await r.json()) as { text: string }).text;
}

export interface WritingGrade {
  read_as: string;
  legible: boolean;
  passed: boolean;
  feedback_en: string;
  feedback_bn: string;
}
export const gradeWriting = (image: string, sentence: string) => post<WritingGrade>("/api/grade/writing", { image, sentence });

export interface TurnEval {
  understood: boolean;
  needed_repeat: boolean;
  needed_bangla: boolean;
  answer_clear: boolean;
  matches_facts: boolean;
  note: string;
}
export interface OfficerTurn {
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
  practice_next: { en: string; bn: string }[];
}
export const interviewReport = (body: unknown) => post<InterviewReport>("/api/interview/report", body);

export interface Health {
  anthropicKeySet: boolean;
  elevenlabsKeySet: boolean;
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
