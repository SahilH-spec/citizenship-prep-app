import { type Env, fail } from "./env";

const API = "https://api.elevenlabs.io/v1";
// Defaults can be changed without code via Worker variables.
const DEFAULT_VOICE = "JBFqnCBsd6RMkjVDRZzb"; // voice used in ElevenLabs docs examples; set ELEVENLABS_VOICE_ID to change
const DEFAULT_TTS_MODEL = "eleven_v4_turbo"; // low latency
const DEFAULT_STT_MODEL = "scribe_v3";

/** POST /api/tts  { text, slow? } → audio/mpeg */
export async function tts(req: Request, env: Env): Promise<Response> {
  if (!env.ELEVENLABS_API_KEY) return fail(503, "elevenlabs_key_missing");
  const { text, slow } = (await req.json()) as { text?: string; slow?: boolean };
  if (!text || text.length > 600) return fail(400, "bad_text");
  const voice = (env.ELEVENLABS_VOICE_ID || env.ELEVEN_LABS_VOICE || DEFAULT_VOICE).trim();
  const r = await fetch(`${API}/text-to-speech/${voice}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": env.ELEVENLABS_API_KEY.trim(), "content-type": "application/json" },
    body: JSON.stringify({
      text,
      model_id: env.ELEVENLABS_TTS_MODEL || DEFAULT_TTS_MODEL,
      voice_settings: { stability: 0.6, similarity_boost: 0.75, speed: slow ? 0.8 : 0.95 },
    }),
  });
  if (!r.ok) return fail(502, "tts_failed", await r.text());
  return new Response(r.body, { headers: { "content-type": "audio/mpeg" } });
}

/** POST /api/stt  multipart { audio } → { text } using ElevenLabs Scribe. */
export async function stt(req: Request, env: Env): Promise<Response> {
  if (!env.ELEVENLABS_API_KEY) return fail(503, "elevenlabs_key_missing");
  const form = await req.formData();
  const audio = form.get("audio");
  if (!(audio instanceof File) || audio.size === 0) return fail(400, "no_audio");
  if (audio.size > 10 * 1024 * 1024) return fail(413, "audio_too_large");
  const out = new FormData();
  out.append("file", audio, audio.name || "answer.webm");
  out.append("model_id", env.ELEVENLABS_STT_MODEL || DEFAULT_STT_MODEL);
  out.append("language_code", "en");
  out.append("tag_audio_events", "false");
  const r = await fetch(`${API}/speech-to-text`, {
    method: "POST",
    headers: { "xi-api-key": env.ELEVENLABS_API_KEY.trim() },
    body: out,
  });
  if (!r.ok) return fail(502, "stt_failed", await r.text());
  const data = (await r.json()) as { text?: string };
  return new Response(JSON.stringify({ text: (data.text ?? "").trim() }), {
    headers: { "content-type": "application/json" },
  });
}
