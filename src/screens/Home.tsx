import { useEffect, useRef, useState } from "react";
import { checkHealth, reportDailyDone, type Health } from "../lib/api";
import { today } from "../lib/content";
import { isReady, parts, todayPlan, weakest } from "../lib/readiness";
import { useSettings } from "../lib/settings";
import { exportProgress, importProgress, loadProgress } from "../lib/storage";
import { BanglaToggle, Bar, Bn, Icon } from "../components/ui";

export type Screen = "civics" | "reading" | "writing" | "listening" | "facts" | "interview" | "readiness";
type Props = { go: (screen: Screen) => void };

export function Home({ go }: Props) {
  const settings = useSettings();
  const [progress, setProgress] = useState(loadProgress);
  const [msg, setMsg] = useState("");
  const [editName, setEditName] = useState(false);
  const [nameDraft, setNameDraft] = useState(settings.name);
  const file = useRef<HTMLInputElement>(null);
  const [health, setHealth] = useState<Health | "error" | null>(null);
  useEffect(() => {
    checkHealth().then(setHealth, () => setHealth("error"));
  }, []);

  const ps = parts(progress);
  const ready = isReady(ps);
  const focus = weakest(ps);
  const plan = todayPlan(progress);
  const allDone = plan.every((x) => x.done);
  useEffect(() => {
    reportDailyDone(today(), allDone);
  }, [allDone]);
  const name = settings.name || progress.facts.legal_name?.split(" ")[0] || "";
  const factCount = Object.values(progress.facts).filter((v) => v?.trim()).length + progress.customFacts.length;
  const aiOk = health && health !== "error" && health.anthropic === "works" && health.elevenlabs === "works";

  const restore = async (f?: File) => {
    if (!f) return;
    const ok = await importProgress(f);
    setMsg(ok ? "Progress restored." : "That file is not a progress backup.");
    if (ok) {
      setProgress(loadProgress());
      settings.set(loadProgress().settings);
    }
  };

  return (
    <main className="screen">
      <div className="row between">
        <div className="hello">
          <small>Citizenship Prep</small>
          {editName ? (
            <form className="row" onSubmit={(e) => { e.preventDefault(); settings.set({ name: nameDraft.trim() }); setEditName(false); }}>
              <input autoFocus value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder="Your first name" aria-label="Your first name" />
              <button className="primary" type="submit">Save</button>
            </form>
          ) : (
            <h1 onClick={() => setEditName(true)}>Hello{name ? `, ${name}` : ""}</h1>
          )}
          {!name && !editName && <button className="link small" onClick={() => setEditName(true)}>Add your name</button>}
        </div>
        <BanglaToggle />
      </div>
      <Bn>বাংলা সাহায্য চালু আছে। সাহায্য নিয়ে করা অনুশীলন প্রস্তুতিতে অর্ধেক গোনা হয়।</Bn>

      <button className="card" onClick={() => go("readiness")}>
        <div className="row between">
          <div>
            <p className="muted">Interview readiness</p>
            <h2>{ready ? "Ready" : "Not ready yet"}</h2>
          </div>
          <Icon name="next" />
        </div>
        <div className="minibars">
          {ps.map((x) => (
            <div key={x.key}>
              <div className="row between"><span>{x.key === "interview" ? "Interview" : x.label}</span><span>{Math.round(x.score)}%</span></div>
              <Bar value={x.score} />
            </div>
          ))}
        </div>
        {!ready && <p className="muted">Focus next: {focus.label}</p>}
      </button>

      <div className="tiles">
        <button className="tile" onClick={() => go("civics")}>
          <Icon name="book" />
          <span><b>Civics</b><span className="bn">নাগরিক জ্ঞান</span></span>
        </button>
        <button className="tile" onClick={() => go("reading")}>
          <Icon name="eye" />
          <span><b>Reading</b><span className="bn">পড়া</span></span>
        </button>
        <button className="tile" onClick={() => go("writing")}>
          <Icon name="pencil" />
          <span><b>Writing</b><span className="bn">লেখা</span></span>
        </button>
        <button className="tile dark" onClick={() => go("interview")}>
          <Icon name="chat" />
          <span><b>Mock interview</b><span className="bn">মক ইন্টারভিউ</span></span>
        </button>
      </div>
      <button className="listrow" onClick={() => go("listening")}>
        <Icon name="ear" />
        <span>Listening practice <span className="bn small">শোনার অনুশীলন</span></span>
        <Icon name="next" />
      </button>

      <section className="stack">
        <h3>Today’s plan</h3>
        <ul className="checks">
          {plan.map((x) => (
            <li key={x.en} className={x.done ? "done" : ""}>
              <span className="box">{x.done && <Icon name="check" size={14} />}</span>
              <span>{x.en}</span>
            </li>
          ))}
        </ul>
      </section>

      <hr className="sep" />

      <section className="stack">
        <h3>Back up and restore</h3>
        <p className="muted">Progress is saved only on this phone. Back it up to a file now and then.</p>
        <div className="row">
          <button onClick={exportProgress}>Back up</button>
          <button onClick={() => file.current?.click()}>Restore</button>
          <input ref={file} type="file" accept="application/json" hidden onChange={(e) => restore(e.target.files?.[0])} />
        </div>
        {msg && <p className="muted">{msg}</p>}
      </section>

      <button className="listrow" onClick={() => go("facts")}>
        <Icon name="file" />
        <span>
          Facts from my application
          <span className="muted small" style={{ display: "block" }}>{factCount ? `${factCount} saved on this phone` : "Add answers from your N-400"}</span>
        </span>
        <Icon name="next" />
      </button>

      <details>
        <summary>AI connection {health === null ? "…" : aiOk ? "✓ working" : "⚠ check"}</summary>
        {health === "error" ? (
          <p className="warn">Could not reach the app's server.</p>
        ) : health && (
          <div className="panel">
            <p>Claude (officer, grading, Bangla): <b>{health.anthropic ?? (health.anthropicKeySet ? "set" : "missing")}</b></p>
            <p>ElevenLabs (voice, speech to text): <b>{health.elevenlabs ?? (health.elevenlabsKeySet ? "set" : "missing")}</b></p>
            <p>Daily study email: <b>{health.dailyEmailSet ? "set" : "missing"}</b></p>
            <p className="muted">Voice ID: {health.voiceId}</p>
            {(health.anthropic !== "works" || health.elevenlabs !== "works") && (
              <p className="muted">Keys go in Cloudflare: Workers → citizenship-prep-app → Settings → Variables and Secrets (runtime), type Secret, named exactly ANTHROPIC_API_KEY and ELEVENLABS_API_KEY.</p>
            )}
          </div>
        )}
      </details>
    </main>
  );
}
