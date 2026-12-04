import { useEffect, useRef, useState } from "react";
import { answersFor, civicsQuestions, today } from "../lib/content";
import { officerScenes } from "../lib/scenes";
import {
  interviewReport, interviewTurn, say, stopSpeaking, transcribe, unlockAudio, why,
  type InterviewReport, type TurnEval,
} from "../lib/api";
import { Recorder, unlockMicLevel } from "../lib/recorder";
import { useSettings } from "../lib/settings";
import { loadProgress, updateProgress, type InterviewResult } from "../lib/storage";
import { pick } from "../lib/english";
import { Bn, Header, Icon, MicButton, Pill, Segmented } from "../components/ui";

type Props = { back: () => void; openReadiness: () => void };
type Mode = "practice" | "real";
type Pace = "slow" | "normal";
type Line = { role: "officer" | "learner"; text: string };
type PartKey = "check_in" | "small_talk" | "application" | "have_you_ever" | "oath" | "civics";

const PARTS: { key: PartKey; label: string; bn: string; minutes: number }[] = [
  { key: "check_in", label: "Check-in and swearing in", bn: "চেক-ইন ও শপথ", minutes: 3 },
  { key: "small_talk", label: "Small talk", bn: "সাধারণ কথা", minutes: 3 },
  { key: "application", label: "About your application", bn: "আপনার আবেদন", minutes: 10 },
  { key: "have_you_ever", label: "“Have you ever…” questions", bn: "“আপনি কি কখনো…” প্রশ্ন", minutes: 5 },
  { key: "oath", label: "Oath and allegiance", bn: "শপথ ও আনুগত্য", minutes: 3 },
  { key: "civics", label: "Civics questions", bn: "নাগরিক জ্ঞানের প্রশ্ন", minutes: 5 },
];

const scene = (id: string) => officerScenes.find((s) => s.id === id)!;
const item = (id: string) => {
  const s = scene(id);
  return { prompt: s.prompt, exact: s.mode === "sensitive" || s.mode === "commitment" };
};

/** The interview plan. The app fixes what must be covered; Claude runs the conversation around it. */
function buildPlan(chosen: PartKey[], facts: Record<string, string>, focus: string[]) {
  const working = !/^\s*(no|not|none|retired|unemployed)/i.test(facts.work_where ?? "");
  const trips = Number((facts.trips_5y ?? "").match(/\d+/)?.[0] ?? (facts.trips_5y ? 1 : 0));
  const items: Record<PartKey, { prompt: string; exact?: boolean }[]> = {
    check_in: [item("notice"), item("green-card"), item("stand"), item("hand"), item("truth")],
    small_talk: [item("greeting"), { prompt: "Chat briefly and naturally: the weather, her day, her family, how she prepared for today." }],
    application: [
      ...focus.map((prompt) => ({ prompt: `${prompt} (she found this hard last time; ask it again)` })),
      ...["legal-name", "any-name", "birth-where", "birth-when", "status-date", "address", "move-in", "previous-address", "mail", "spouse", "children", "work-where"].map(item),
      ...(working ? [item("work-what")] : []),
      item("trips-count"),
      ...(trips > 0 ? ["trip-last", "trip-leave", "trip-return", "trip-length"].map(item) : []),
      item("update"),
      { prompt: "Ask natural follow-up questions about her answers (who she lives with, how long, what her family members do)." },
    ],
    have_you_ever: [{ prompt: "Say: \"Now I'm going to ask you some yes or no questions.\"" }, item("claim"), item("tax"), item("removed")],
    oath: [item("oath-willing"), item("review"), item("signature")],
    civics: pick(civicsQuestions.filter((q) => answersFor(q).gradable), 6).map((q) => ({
      prompt: `Civics: "${q.question}" (accepted: ${answersFor(q).answers.join("; ")})`,
    })),
  };
  return PARTS.filter((p) => chosen.includes(p.key)).map((p) => ({ part: p.key, minutes: p.minutes, items: items[p.key] }));
}

export function Interview({ back, openReadiness }: Props) {
  const [setup, setSetup] = useState<null | { mode: Mode; pace: Pace; parts: PartKey[]; useFacts: boolean; focus: string[] }>(null);
  const [runKey, setRunKey] = useState(0);
  if (!setup) return <Setup back={back} start={(s) => { setSetup({ ...s, focus: [] }); setRunKey((k) => k + 1); }} />;
  return (
    <Live
      key={runKey}
      {...setup}
      back={back}
      openReadiness={openReadiness}
      again={(focus) => { setSetup({ ...setup, focus }); setRunKey((k) => k + 1); }}
      reset={() => setSetup(null)}
    />
  );
}

// ---------------- Setup ----------------

function Setup({ back, start }: { back: () => void; start: (s: { mode: Mode; pace: Pace; parts: PartKey[]; useFacts: boolean }) => void }) {
  const [mode, setMode] = useState<Mode>("practice");
  const [pace, setPace] = useState<Pace>("slow");
  const [parts, setParts] = useState<PartKey[]>(PARTS.map((p) => p.key));
  const [useFacts, setUseFacts] = useState(true);
  const factCount = Object.values(loadProgress().facts).filter((v) => v?.trim()).length;
  const minutes = PARTS.filter((p) => parts.includes(p.key)).reduce((n, p) => n + p.minutes, 0);
  const pickMode = (m: Mode) => {
    setMode(m);
    setPace(m === "practice" ? "slow" : "normal");
  };
  const toggle = (k: PartKey) => setParts((ps) => (ps.includes(k) ? ps.filter((x) => x !== k) : [...ps, k]));

  return (
    <main className="screen">
      <Header title="Mock interview" back={back} />
      <h3>Mode</h3>
      <div className="modes">
        <button className={`mode${mode === "practice" ? " on" : ""}`} onClick={() => pickMode("practice")}>
          <b>Practice</b>
          <span className="small">Patient officer, repeat anytime, Bangla help</span>
          <span className="bn small">অনুশীলন</span>
        </button>
        <button className={`mode${mode === "real" ? " on" : ""}`} onClick={() => pickMode("real")}>
          <b>Real</b>
          <span className="small">Like the real interview, English only, no hints</span>
          <span className="bn small">আসল পরীক্ষা</span>
        </button>
      </div>

      <h3>Officer’s speed</h3>
      <Segmented value={pace} onChange={setPace} options={[{ value: "slow", label: "Slower" }, { value: "normal", label: "Normal" }]} />

      <h3>Parts to practice</h3>
      <div className="partlist">
        {PARTS.map((p) => (
          <label key={p.key}>
            <input type="checkbox" checked={parts.includes(p.key)} onChange={() => toggle(p.key)} />
            <span>{p.label}<Bn className="small">{p.bn}</Bn></span>
            <span className="muted">{p.minutes} min</span>
          </label>
        ))}
      </div>

      <label className="switch">
        <div>
          <b>Use my application answers</b>
          <p className="muted small">
            {factCount ? `Officer checks your answers match the ${factCount} facts saved on this phone.` : "No application facts saved yet. Add them from Home → Facts from my application."}
          </p>
        </div>
        <input type="checkbox" checked={useFacts && factCount > 0} disabled={!factCount} onChange={(e) => setUseFacts(e.target.checked)} />
      </label>

      <p className="muted small">How it works: the officer speaks, then the microphone turns on after 3 seconds. Answer, then tap the button to send. Say “Can you repeat that?” anytime.</p>
      <Bn className="small">অফিসার কথা বলার ৩ সেকেন্ড পর মাইক চালু হবে। উত্তর দিয়ে বোতামে চাপুন।</Bn>
      <div className="spacer" />
      <button className="primary" disabled={!parts.length} onClick={() => { unlockAudio(); unlockMicLevel(); start({ mode, pace, parts, useFacts: useFacts && factCount > 0 }); }}>
        Start interview · about {minutes} min
      </button>
    </main>
  );
}

// ---------------- Live interview ----------------

type Phase = "thinking" | "speaking" | "countdown" | "listening" | "transcribing" | "typing" | "error";

function Live(props: {
  mode: Mode; pace: Pace; parts: PartKey[]; useFacts: boolean; focus: string[];
  back: () => void; openReadiness: () => void; again: (focus: string[]) => void; reset: () => void;
}) {
  const { mode, pace, parts, useFacts, focus } = props;
  const settings = useSettings();
  const [facts] = useState(() => {
    const p = loadProgress();
    if (!useFacts) return {};
    const extra = Object.fromEntries(p.customFacts.filter((c) => c.label.trim() && c.value.trim()).map((c) => [c.label, c.value]));
    return { ...p.facts, ...extra };
  });
  const [plan] = useState(() => buildPlan(parts, loadProgress().facts, focus));
  const [history, setHistory] = useState<Line[]>([]);
  const [evals, setEvals] = useState<TurnEval[]>([]);
  const [line, setLine] = useState<{ say: string; say_bn: string; part: string } | null>(null);
  const [phase, setPhase] = useState<Phase>("thinking");
  const [count, setCount] = useState(3);
  const [showBn, setShowBn] = useState(false);
  const [showText, setShowText] = useState(mode === "practice");
  const [lastSaid, setLastSaid] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [ended, setEnded] = useState<null | { report: InterviewReport | null; result: InterviewResult }>(null);
  const [finishing, setFinishing] = useState(false);
  const started = useRef(Date.now());
  const flags = useRef({ repeats: 0, bangla: false });
  const rec = useRef(new Recorder());
  const run = useRef(0); // bumps to cancel a pending countdown / playback chain
  const micOk = useRef(true);
  const histRef = useRef<Line[]>([]);
  const evalsRef = useRef<TurnEval[]>([]);
  const banglaUsed = useRef(settings.bangla);

  useEffect(() => {
    if (settings.bangla) banglaUsed.current = true;
  }, [settings.bangla]);
  useEffect(() => {
    officer([]);
    return () => {
      run.current++;
      stopSpeaking();
      rec.current.release();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const elapsedMin = () => (Date.now() - started.current) / 60000;
  const partIndex = line ? plan.findIndex((p) => p.part === line.part) : -1;
  const partInfo = PARTS.find((p) => p.key === line?.part);

  /** Officer speaks, then the mic turns on by itself (see listen). */
  const speakThenListen = async (text: string, slow: boolean) => {
    const my = ++run.current;
    if (rec.current.recording) {
      rec.current.cancel();
      // Give the phone a moment to leave mic mode, so the voice plays from the loud speaker.
      await new Promise((r) => setTimeout(r, 400));
      if (my !== run.current) return;
    }
    rec.current.cancel();
    setPhase("speaking");
    await say(text, { slow });
    if (my !== run.current) return;
    await listen(my);
  };

  /**
   * The mic turns on (after a 3-second countdown in Practice; right away in Real) and the answer
   * is sent by itself when she stops talking. Also used to try again when no sound was recorded.
   */
  const listen = async (my: number) => {
    if (!micOk.current) return setPhase("typing");
    if (mode === "practice") {
      setPhase("countdown");
      for (let n = 3; n > 0; n--) {
        setCount(n);
        await new Promise((r) => setTimeout(r, 1000));
        if (my !== run.current) return;
      }
    }
    try {
      await rec.current.start({
        // A pause this long after speaking means she is done. Practice allows longer thinking pauses.
        silenceMs: mode === "practice" ? 2500 : 1800,
        noSpeechMs: mode === "practice" ? 20000 : 12000,
        maxMs: 90000,
        onEnd: (spoke) => {
          if (my === run.current) doneSpeaking(spoke);
        },
      });
      if (my !== run.current) return rec.current.cancel();
      setPhase("listening");
    } catch {
      micOk.current = false;
      setError("The microphone is not available, so type your answers instead.");
      setPhase("typing");
    }
  };

  const officer = async (hist: Line[]) => {
    run.current++;
    setPhase("thinking");
    setError("");
    try {
      const t = await interviewTurn({ mode, pace, facts, plan, elapsed_min: elapsedMin(), history: hist });
      if (t.last_answer && t.heard_clearly !== false) {
        const f = flags.current;
        const e = { ...t.last_answer, needed_repeat: t.last_answer.needed_repeat || f.repeats > 0, needed_bangla: t.last_answer.needed_bangla || f.bangla };
        evalsRef.current = [...evalsRef.current, e];
        setEvals(evalsRef.current);
        flags.current = { repeats: 0, bangla: false };
      }
      const next = [...hist, { role: "officer" as const, text: t.say }];
      histRef.current = next;
      setHistory(next);
      setLine({ say: t.say, say_bn: t.say_bn, part: t.part });
      setShowBn(false);
      setShowText(mode === "practice");
      if (settings.bangla) flags.current.bangla = true;
      if (t.done || next.length > 300) {
        await say(t.say, { slow: pace === "slow" });
        return finish();
      }
      await speakThenListen(t.say, pace === "slow");
    } catch (e) {
      setPhase("error");
      setError(`The officer could not answer. (${why(e)})`);
    }
  };

  const send = (text: string) => {
    const clean = text.trim() || "(no words heard)";
    setLastSaid(text.trim());
    const next = [...histRef.current, { role: "learner" as const, text: clean }];
    histRef.current = next;
    setHistory(next);
    setTyped("");
    officer(next);
  };

  /** She taps when she has finished answering: transcribe and send right away. */
  const doneSpeaking = async (spoke = true) => {
    run.current++;
    setPhase("transcribing");
    const my = run.current;
    try {
      const audio = await rec.current.stop();
      if (!spoke) {
        setError("I didn't hear an answer. The mic is on again, so answer when you're ready.");
        return listen(++run.current);
      }
      // Nothing recorded (mic silent or tapped too fast): ask her to answer again without using an officer turn.
      const text = audio.size < 1500 || rec.current.lastMs < 700 ? "" : await transcribe(audio);
      if (my !== run.current) return;
      if (!text.trim()) {
        setError("I didn't hear any sound. Please answer again.");
        return listen(++run.current);
      }
      setError("");
      send(text);
    } catch (e) {
      setError(`Could not hear that. (${why(e)})`);
      setPhase("error");
    }
  };

  const repeat = (slow: boolean) => {
    if (!line) return;
    flags.current.repeats++;
    stopSpeaking();
    speakThenListen(line.say, slow || pace === "slow");
  };

  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    run.current++;
    stopSpeaking();
    rec.current.release();
    const all = evalsRef.current;
    let report: InterviewReport | null = null;
    try {
      report = await interviewReport({ transcript: histRef.current, evals: all });
    } catch {
      /* results still saved */
    }
    const result: InterviewResult = {
      date: today(),
      mode,
      turns: all.length,
      understoodWithoutHelp: all.filter((e) => e.understood && !e.needed_bangla && !e.needed_repeat).length,
      clear: all.filter((e) => e.answer_clear).length,
      mismatches: all.filter((e) => !e.matches_facts).length,
      summary_en: report?.summary_en,
      summary_bn: report?.summary_bn,
      practice_next: report?.practice_next,
      moments: report?.moments,
      bangla: banglaUsed.current,
      minutes: Math.round(elapsedMin()),
    };
    if (all.length) updateProgress((p) => ({ ...p, interviews: [...p.interviews, result] }));
    setEnded({ report, result });
  };

  if (ended) return <Feedback {...ended} history={history} evals={evals} mode={mode} openReadiness={props.openReadiness} again={props.again} reset={props.reset} />;

  const showBangla = settings.bangla || showBn;
  const status =
    phase === "thinking" ? "Officer is thinking…" :
    phase === "speaking" ? "Officer is speaking" :
    phase === "countdown" ? "Your turn in…" :
    phase === "listening" ? "Listening to you" :
    phase === "transcribing" ? "Sending your answer…" : "";

  return (
    <main className="screen">
      <div className="row between">
        <Pill filled>{mode === "practice" ? "Practice" : "Real"}</Pill>
        <span className="muted small" style={{ flex: 1, padding: "0 8px" }}>
          {partInfo ? `Part ${partIndex + 1} of ${plan.length} · ${partInfo.label}` : "Starting…"} · {Math.round(elapsedMin())} min
        </span>
        <button className="link" onClick={finish} disabled={finishing}>End</button>
      </div>

      <div className={`officer${phase === "speaking" ? "" : " idle"}`}>
        <svg viewBox="0 0 120 120" width="110" height="110" aria-hidden>
          <circle cx="60" cy="38" r="20" fill="none" stroke="#000" strokeWidth="2.5" />
          <path d="M22 112c3-26 19-40 38-40s35 14 38 40" fill="none" stroke="#000" strokeWidth="2.5" />
          <path d="M52 72l8 12 8-12M60 84v28" fill="none" stroke="#000" strokeWidth="2.5" />
        </svg>
        {phase === "countdown" ? (
          <span className="countdown">{count}</span>
        ) : (
          <span className="status">{phase === "speaking" && <span className="wave"><i /><i /><i /><i /></span>}{status}</span>
        )}
        {finishing && <span className="status">Writing your feedback…</span>}
      </div>

      {line && (
        showText ? (
          <p className="question">{line.say}</p>
        ) : (
          <button className="link" onClick={() => { setShowText(true); flags.current.repeats++; }}>Show the words</button>
        )
      )}
      {line && showBangla && line.say_bn && (
        <div className="panel"><p className="bn" style={{ color: "#000" }}>{line.say_bn}</p><p className="muted small">Answer in English.</p></div>
      )}

      {line && (
        <div className="tools">
          <button onClick={() => repeat(false)} disabled={phase === "thinking" || phase === "transcribing"}><Icon name="repeat" size={20} />Repeat</button>
          <button onClick={() => repeat(true)} disabled={phase === "thinking" || phase === "transcribing"}><Icon name="timer" size={20} />Slower</button>
          <button className={showBangla ? "on" : ""} onClick={() => { setShowBn(true); flags.current.bangla = true; banglaUsed.current = true; }}><Icon name="globe" size={20} />বাংলা</button>
        </div>
      )}

      {lastSaid && phase !== "listening" && <p className="said">You said: “{lastSaid}”</p>}
      {error && <p className="warn">{error}</p>}
      {phase === "error" && (
        <div className="row">
          <button onClick={() => officer(histRef.current)}>Try again</button>
          {line && <button onClick={() => speakThenListen(line.say, pace === "slow")}>Answer again</button>}
        </div>
      )}

      {phase === "typing" ? (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); send(typed); }}>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type your answer" autoFocus />
          <button className="primary" type="submit">Send</button>
        </form>
      ) : (
        <MicButton
          live={phase === "listening"}
          disabled={phase !== "listening"}
          onClick={() => doneSpeaking()}
          label={phase === "listening" ? "Listening… it sends when you stop talking. Tap to send now." : "Say “Can you repeat that?” anytime"}
        />
      )}
    </main>
  );
}

// ---------------- Feedback ----------------

function Feedback({ report, result, history, mode, openReadiness, again, reset }: {
  report: InterviewReport | null; result: InterviewResult; history: Line[]; evals: TurnEval[]; mode: Mode;
  openReadiness: () => void; again: (focus: string[]) => void; reset: () => void;
}) {
  const n = Math.max(result.turns, 1);
  const pct = (x: number) => `${Math.round((x / n) * 100)}%`;
  const moments = report?.moments ?? [];
  return (
    <main className="screen">
      <Header title="How it went" back={reset} />
      <div>
        <h2 style={{ fontSize: 40 }}>{result.understoodWithoutHelp} of {result.turns}</h2>
        <p>questions understood and answered without help</p>
        <p className="muted small">{mode === "real" ? "Real mode" : "Practice mode"} · {result.minutes ?? 0} min · practice only, not a USCIS result</p>
        {result.bangla && <p className="note">Bangla help was used, so this counts half toward readiness.</p>}
      </div>
      <div className="stats">
        <div><b>{pct(result.understoodWithoutHelp)}</b><span>Understood</span></div>
        <div><b>{pct(result.clear)}</b><span>Clear answers</span></div>
        <div><b>{pct(result.turns - result.mismatches)}</b><span>Matched application</span></div>
      </div>
      {!report && <p className="muted">The written feedback could not be made, but your results are saved.</p>}
      {report && (
        <div className="panel">
          <p>{report.summary_en}</p>
          <Bn>{report.summary_bn}</Bn>
        </div>
      )}
      {moments.length > 0 && (
        <section className="stack">
          <h3>Moments to review</h3>
          {moments.map((m, i) => (
            <div key={i} className="moment">
              <q>{m.question}</q>
              <span>{m.issue}</span>
              <span>Better: {m.better}</span>
              <span className="bn">{m.tip_bn}</span>
            </div>
          ))}
        </section>
      )}
      <details>
        <summary>Full conversation</summary>
        <div className="stack">
          {history.map((h, i) => <p key={i} className={h.role === "officer" ? "" : "muted"}><b>{h.role === "officer" ? "Officer" : "You"}:</b> {h.text}</p>)}
        </div>
      </details>
      <div className="spacer" />
      {moments.length > 0 && <button className="primary" onClick={() => again(moments.map((m) => m.question))}>{moments.length === 1 ? "Practice this again" : `Practice these ${moments.length} again`}</button>}
      <button onClick={openReadiness}>See my readiness</button>
    </main>
  );
}
