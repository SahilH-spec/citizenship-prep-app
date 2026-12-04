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
   Check they work: on the Home screen, open "AI connection" at the bottom (or visit `/api/health?check=1`).
3. **Lock it down:** Workers → citizenship-prep-app → Settings → Domains & Routes → enable Cloudflare Access on the `workers.dev` route, and allow only your family's email addresses. This stops strangers from spending API credits.

**Never commit API keys** to this repo, even though it is private.

## Optional Worker variables

Set these as plain variables (not secrets) only if you want to change the defaults:

- `ELEVENLABS_VOICE_ID` (or `ELEVEN_LABS_VOICE`): the officer's voice. Set in `wrangler.jsonc` under `vars` (currently `OF8aycveTXJGiYWzf5IN`). To change it, edit that line.
- `ELEVENLABS_TTS_MODEL`: default `eleven_v4_turbo`.
- `ELEVENLABS_STT_MODEL`: default `scribe_v3`.

## Daily study email

When all 3 items in "Today's plan" are done, the app tells the Worker and you get a short "Daily study completed" email (once per day). At midnight Central, if that day was never completed, you get a "Daily study NOT completed" email with the date.

Setup (about 5 minutes):

1. Sign up at [resend.com](https://resend.com) with the same email that should get the messages, and create an API key.
2. In Cloudflare: Workers → citizenship-prep-app → Settings → Variables and Secrets (runtime), add two **Secrets**:
   - `RESEND_API_KEY`: the key from Resend.
   - `NOTIFY_EMAIL`: the address to email (must be the Resend account's email until you verify a domain in Resend). Kept as a secret so it is never in this repo.
3. Home → AI connection should then show "Daily study email: set".

The sender is `onboarding@resend.dev`, which needs no domain. To send from your own domain later, verify it in Resend and add a variable `EMAIL_FROM` such as `Citizenship Prep <study@yourdomain.com>`. Which days were completed is kept in a small Durable Object (`DAILY_LOG`) that Cloudflare creates on deploy. The midnight check runs on Cron Triggers at 05:00 and 06:00 UTC; only the one that is midnight in Central time (summer or winter) does anything.

## API routes (all served by the one Worker)

| Route | What it does |
|---|---|
| `GET /api/health` | Shows whether both keys are set |
| `POST /api/tts` | ElevenLabs voice for the officer (falls back to the phone's voice if it fails) |
| `POST /api/stt` | ElevenLabs Scribe speech to text |
| `POST /api/grade/writing` | Claude reads the handwriting pad and grades it like USCIS |
| `POST /api/interview/turn` | Claude plays the officer, one turn at a time |
| `POST /api/interview/report` | Claude writes the feedback after an interview |
| `POST /api/grade/civics` | Claude checks a spoken or typed civics answer |
| `POST /api/grade/reading` | Claude gives a tip when a reading word was not heard |
| `POST /api/bangla` | Claude translates questions and officer lines into Bangla (cached on the phone) |
| `POST /api/plan` | Claude picks "what to practice next" on the Readiness screen |
| `POST /api/daily/complete` | Marks today's study done and sends the "completed" email |

**Bangla help** is one switch (EN / বাং) on every screen. Anything done with it on counts half toward readiness, and only results without it can count as "passing".

**Civics** has three tabs: Flashcards (spaced review), All Q&A (all 128 questions and answers as one searchable list, with Bangla under each when the switch is on, translated as you scroll and cached), and Test.

**Voices:** civics has a speaker button (phone voice, never automatic). Reading has no voice. Writing has a "Play sentence" button (phone voice, 3 plays), because the writing test is dictation. Only the mock interview uses the ElevenLabs voice.

The mock interview is hands-free: the officer speaks, the mic turns on (right away in Real mode, after a 3-second countdown in Practice), and the answer is sent by itself when she stops talking (1.8 s of quiet in Real, 2.5 s in Practice). Tapping the mic sends it at once. If speech-to-text gets garbled words, the officer asks her to say it again. Sessions are planned at about 30 minutes across 6 parts.

The mock interview runs as: Scribe turns her answer into text, Claude decides what the officer says, and ElevenLabs speaks it. The app fixes the interview order (N-400 items, Part 9 "Have you ever" questions in exact wording, 3 civics questions), so Claude only phrases and checks.

## Privacy

Progress and the N-400 practice answers stay in the phone's storage (back up with the Home screen button). The N-400 answers are sent to `/api/interview/turn` only while a mock interview runs, and are not saved on the server. Never enter A-Number, SSN, or passport numbers.

## Build plan

All screens are built: civics flashcards and mock test, reading test, writing test with the handwriting pad, listening drills, N-400 practice answers, AI mock interview with feedback, and the readiness check.

**Civics uses the officeholders from Jan 20, 2027 on** (`study_from` in `content/location.json`), since her interview will be after that. Update the file after Jan 3, 2027 to confirm the Speaker,. Her new representative (Lance Gooden, TX-5) is confirmed. Entries with `"verified": false` are left out of mock tests until confirmed.
