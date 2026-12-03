# Citizenship Prep

A private practice app for one learner preparing for the U.S. naturalization interview (2025 civics test, reading, writing, and a mock interview). Practice tool only, not legal advice.

- Frontend: React + Vite + TypeScript, installable PWA
- Backend: one Cloudflare Worker that serves the app and the `/api/*` routes
- Content: `content/` (2025 civics bank, official vocabulary lists, interview scenes), edited as data, not code

## Run locally

```bash
npm install
cp .dev.vars.example .dev.vars   # add keys locally; this file is git-ignored
npm run preview                  # builds, then serves app + API at http://localhost:8787
```

For fast UI work, run `npx wrangler dev` in one terminal and `npm run dev` in another.

## Deploy (no custom domain)

The app deploys to `https://citizenship-prep-app.<your-subdomain>.workers.dev`.

1. Deploys run through **Cloudflare Workers Builds** (the repo is connected in the Cloudflare dashboard). Every push to `main` builds and deploys.
2. **Worker secrets** (Cloudflare dashboard → Workers → citizenship-prep-app → Settings → Variables and Secrets), type "Secret":
   - `ANTHROPIC_API_KEY`
   - `ELEVENLABS_API_KEY`
   Check they are set: open `/api/health` on the deployed site.
3. **Lock it down:** Workers → citizenship-prep-app → Settings → Domains & Routes → enable Cloudflare Access on the `workers.dev` route, and allow only your family's email addresses. This stops strangers from spending API credits.

**Never commit API keys** to this repo, even though it is private.

## Build plan

See the project's step-by-step build plan. Current status: Step 1 done (civics flashcards with spaced repetition, mock test, progress on device, `content/location.json`). Next: Step 2, reading, writing pad, listening drills.

**Update `content/location.json`** after Jan 3, 2027 (new representative and Speaker) and after the Texas governor takes office. Entries with `"verified": false` are left out of mock tests until confirmed.
