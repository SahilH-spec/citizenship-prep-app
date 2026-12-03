/**
 * Cloudflare Worker: serves the built app from ./dist (ASSETS binding) and the /api/* routes.
 * API keys come from Worker secrets and never reach the browser.
 */
import { type Env, fail, json } from "./env";
import { stt, tts } from "./elevenlabs";
import { gradeWriting, interviewReport, interviewTurn } from "./claude";

type Handler = (req: Request, env: Env) => Promise<Response>;
const POST: Record<string, Handler> = {
  "/api/tts": tts,
  "/api/stt": stt,
  "/api/grade/writing": gradeWriting,
  "/api/interview/turn": interviewTurn,
  "/api/interview/report": interviewReport,
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return json({
        ok: true,
        anthropicKeySet: Boolean(env.ANTHROPIC_API_KEY),
        elevenlabsKeySet: Boolean(env.ELEVENLABS_API_KEY),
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
} satisfies ExportedHandler<Env>;
