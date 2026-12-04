export interface Env {
  ASSETS: Fetcher;
  ANTHROPIC_API_KEY?: string;
  ELEVENLABS_API_KEY?: string;
  /** Optional overrides (Cloudflare dashboard → Variables). */
  ELEVENLABS_VOICE_ID?: string;
  /** Same as ELEVENLABS_VOICE_ID (the name used in the Cloudflare dashboard). */
  ELEVEN_LABS_VOICE?: string;
  ELEVENLABS_TTS_MODEL?: string;
  ELEVENLABS_STT_MODEL?: string;
  /** Daily study emails (see worker/daily.ts). */
  DAILY_LOG: DurableObjectNamespace<import("./daily").DailyLog>;
  RESEND_API_KEY?: string;
  /** Who gets the daily email. A secret, so the address stays out of the repo. */
  NOTIFY_EMAIL?: string;
  /** Optional sender, once a domain is verified in Resend. */
  EMAIL_FROM?: string;
}

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

export const fail = (status: number, error: string, detail?: string) => json({ error, detail }, status);
