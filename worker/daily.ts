/**
 * Daily study emails.
 * - The app calls POST /api/daily/complete when today's plan is all done → "completed" email (once per day).
 * - A cron at midnight Central checks the day that just ended → "not completed" email if it was never marked done.
 * Which days are done is kept in a small Durable Object (no setup needed). Email goes through Resend.
 * The recipient comes from the NOTIFY_EMAIL secret, never from the repo.
 */
import { DurableObject } from "cloudflare:workers";
import { type Env, fail, json } from "./env";

const TZ = "America/Chicago";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Date (YYYY-MM-DD) and hour in Central time. */
function central(at: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const pretty = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" });

/** One record per day: when it was completed, and which emails were sent. */
export class DailyLog extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS days (date TEXT PRIMARY KEY, done_at TEXT, done_sent INTEGER DEFAULT 0, missed_sent INTEGER DEFAULT 0)");
  }

  get(date: string) {
    const rows = this.ctx.storage.sql.exec<{ done_at: string | null; done_sent: number; missed_sent: number }>(
      "SELECT done_at, done_sent, missed_sent FROM days WHERE date = ?", date).toArray();
    return rows[0] ?? null;
  }

  /** Marks the day done. Returns true the first time, so the email goes out once. */
  markDone(date: string): boolean {
    const row = this.get(date);
    if (row?.done_at) return false;
    this.ctx.storage.sql.exec(
      "INSERT INTO days (date, done_at) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET done_at = excluded.done_at", date, new Date().toISOString());
    return true;
  }

  setSent(date: string, kind: "done" | "missed") {
    const col = kind === "done" ? "done_sent" : "missed_sent";
    this.ctx.storage.sql.exec(`INSERT INTO days (date, ${col}) VALUES (?, 1) ON CONFLICT(date) DO UPDATE SET ${col} = 1`, date);
  }
}

const log = (env: Env) => env.DAILY_LOG.get(env.DAILY_LOG.idFromName("daily"));

async function sendEmail(env: Env, subject: string, text: string) {
  const key = env.RESEND_API_KEY?.trim();
  const to = env.NOTIFY_EMAIL?.trim();
  if (!key || !to) throw new Error("RESEND_API_KEY or NOTIFY_EMAIL is not set");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: env.EMAIL_FROM?.trim() || "Citizenship Test Prep <onboarding@resend.dev>",
      to: to.split(",").map((s) => s.trim()).filter(Boolean),
      subject,
      text,
    }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

/** POST /api/daily/complete {date} — the app calls this once today's plan is finished. */
export async function dailyComplete(req: Request, env: Env): Promise<Response> {
  const { date } = (await req.json().catch(() => ({}))) as { date?: string };
  const now = central(new Date()).date;
  // Only today or yesterday in Central time (a phone near midnight can be a little off).
  if (!date || !DATE.test(date) || (date !== now && date !== addDays(now, -1))) return fail(400, "bad_date");
  const stub = log(env);
  const first = await stub.markDone(date);
  const row = await stub.get(date);
  if (row?.done_sent) return json({ ok: true, emailed: false });
  try {
    await sendEmail(env, `Daily study completed: ${pretty(date)}`,
      `Daily study completed for Citizenship Test Prep on ${pretty(date)}.\n\nCivics cards, reading and writing, and interview practice are all done for today.`);
    await stub.setSent(date, "done");
    return json({ ok: true, emailed: true, first });
  } catch (e) {
    // The day still counts as done; only the email failed.
    return json({ ok: true, emailed: false, error: e instanceof Error ? e.message : String(e) });
  }
}

/** Cron: runs at 05:00 and 06:00 UTC; only the run that lands on midnight Central does anything. */
export async function midnightCheck(env: Env, at = new Date(), force = false) {
  const c = central(at);
  if (c.hour !== 0 && !force) return { skipped: true };
  const day = addDays(c.date, -1);
  const stub = log(env);
  const row = await stub.get(day);
  if (row?.done_at || row?.missed_sent) return { day, done: Boolean(row?.done_at), emailed: false };
  await sendEmail(env, `Daily study NOT completed: ${pretty(day)}`,
    `Daily study was not completed for Citizenship Test Prep on ${pretty(day)}.\n\nTomorrow's plan: study the civics cards, do 1 reading and 1 writing set, and practice the interview.`);
  await stub.setSent(day, "missed");
  return { day, done: false, emailed: true };
}
