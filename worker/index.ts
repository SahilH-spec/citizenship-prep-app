/**
 * Cloudflare Worker: serves the built app from ./dist (ASSETS binding) and the /api/* routes.
 * API keys come from Worker secrets and never reach the browser.
 */
import { type Env, fail, json } from "./env";
import { stt, tts } from "./elevenlabs";
import { dailyComplete, midnightCheck } from "./daily";
import { bangla, gradeCivics, gradeWriting, interviewReport, interviewTurn, plan, readingTip } from "./claude";

/** Free read-only calls that show whether each key works. Never returns the keys. */
async function checkKeys(env: Env) {
  const probe = async (url: string, headers: Record<string, string>) => {
    try {
      const r = await fetch(url, { headers });
      return r.ok ? "works" : `rejected (${r.status}): ${(await r.text()).slice(0, 200)}`;
    } catch (e) {
      return `unreachable: ${e instanceof Error ? e.message : String(e)}`;
    }
  };
  return {
    anthropic: env.ANTHROPIC_API_KEY
      ? await probe("https://api.anthropic.com/v1/models?limit=1", { "x-api-key": env.ANTHROPIC_API_KEY.trim(), "anthropic-version": "2023-06-01" })
      : "missing",
    elevenlabs: env.ELEVENLABS_API_KEY
      ? await probe("https://api.elevenlabs.io/v1/models", { "xi-api-key": env.ELEVENLABS_API_KEY.trim() })
      : "missing",
  };
}

type Handler = (req: Request, env: Env) => Promise<Response>;
const POST: Record<string, Handler> = {
  "/api/tts": tts,
  "/api/stt": stt,
  "/api/grade/writing": gradeWriting,
  "/api/grade/civics": gradeCivics,
  "/api/grade/reading": readingTip,
  "/api/bangla": bangla,
  "/api/plan": plan,
  "/api/interview/turn": interviewTurn,
  "/api/interview/report": interviewReport,
  "/api/daily/complete": dailyComplete,
};

export { DailyLog } from "./daily";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      // ?check=1 also tries each key with a free, read-only call, so a wrong key shows up here.
      const deep = url.searchParams.has("check");
      return json({
        ok: true,
        anthropicKeySet: Boolean(env.ANTHROPIC_API_KEY),
        elevenlabsKeySet: Boolean(env.ELEVENLABS_API_KEY),
        dailyEmailSet: Boolean(env.RESEND_API_KEY && env.NOTIFY_EMAIL),
        voiceId: env.ELEVENLABS_VOICE_ID || env.ELEVEN_LABS_VOICE || "default",
        ...(deep ? await checkKeys(env) : {}),
      });
    }

    if (url.pathname.startsWith("/api/")) {
      const handler = POST[url.pathname];
      if (!handler) return fail(404, "not_found");
      if (request.method !== "POST") return fail(405, "method_not_allowed");
      try {
        return await handler(request, env);
      } catch (e) {
        return fail(500, "server_error", e instanceof Error ? e.message : String(e));
      }
    }

    return env.ASSETS.fetch(request);
  },

  /** Midnight Central: email if the day that just ended was not completed. */
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(midnightCheck(env, new Date(controller.scheduledTime)).then((r) => console.log("midnight check", r)));
  },
} satisfies ExportedHandler<Env>;
