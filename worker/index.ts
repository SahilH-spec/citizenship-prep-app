/**
 * Cloudflare Worker: serves the built app from ./dist (via the ASSETS binding)
 * and handles /api/* routes. API keys come from Worker secrets and never reach the browser.
 */
export interface Env {
  ASSETS: Fetcher;
  ANTHROPIC_API_KEY?: string;
  ELEVENLABS_API_KEY?: string;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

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

    // Planned routes (build plan Steps 2 and 3):
    //   POST /api/grade/writing   handwriting image -> Claude vision grade
    //   POST /api/stt             audio -> ElevenLabs Scribe v3 transcript
    //   POST /api/interview/token ElevenLabs agent session
    //   POST /api/interview/report transcript -> Claude feedback
    if (url.pathname.startsWith("/api/")) {
      return json({ error: "not_implemented", path: url.pathname }, 501);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
