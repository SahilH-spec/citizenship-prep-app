import { useEffect, useRef, useState } from "react";
import { answersFor, civicsQuestions, today } from "../lib/content";
import { officerScenes } from "../lib/scenes";
import { why, interviewReport, interviewTurn, say, stopSpeaking, transcribe, type InterviewReport, type TurnEval } from "../lib/api";
import { Recorder } from "../lib/recorder";
import { loadProgress, updateProgress, type InterviewResult } from "../lib/storage";
import { pick } from "../lib/english";

type Props = { back: () => void; openFacts: () => void };
type Mode = "practice" | "real";
type Line = { role: "officer" | "learner"; text: string };

const byId = (id: string) => officerScenes.find((s) => s.id === id)!;
const PART: Record<string, string> = {
  Arrival: "small_talk", "Truth oath": "oath", Documents: "check_in", Identity: "application", Eligibility: "application",
  Residence: "application", Family: "application", Work: "application", Travel: "application", Changes: "application",
  "Part 9": "have_you_ever", Oath: "oath_questions",
};

/** The interview order. The app decides the structure; Claude phrases it and reacts. */
function buildScript(facts: Record<string, string>) {
  const ids = ["notice", "stand", "hand", "truth", "greeting", "green-card", "legal-name", "any-name", "birth-where", "birth-when",
    "status-date", "address", "mail", "move-in", "previous-address", "spouse", "children"];
  const working = !/^\s*(no|not|none|retired|unemployed)/i.test(facts.work_where ?? "");
  if (working) ids.push("work-where", "work-what");
  else ids.push("work-where");
  ids.push("trips-count");
  const trips = Number((facts.trips_5y ?? "").match(/\d+/)?.[0] ?? (facts.trips_5y ? 1 : 0));
  if (trips > 0) ids.push("trip-last", "trip-leave", "trip-return", "trip-length");
  ids.push("update", "claim", "tax", "removed", "oath-willing");
  const script = ids.map((id) => {
    const s = byId(id);
    return { part: PART[s.topic] ?? "application", prompt: s.prompt, exact: s.mode === "sensitive" || s.mode === "commitment" };
  });
  const civics = pick(civicsQuestions.filter((q) => answersFor(q).gradable), 3);
  for (const q of civics) script.push({ part: "civics", prompt: `${q.question} (accepted: ${answersFor(q).answers.join("; ")})`, exact: false });
  script.push({ part: "closing", prompt: "Thank the applicant and end the interview.", exact: false });
  return script;
}

export function Interview({ back, openFacts }: Props) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [facts] = useState(() => loadProgress().facts);
  const [script] = useState(() => buildScript(loadProgress().facts));
  const [history, setHistory] = useState<Line[]>([]);
  const [evals, setEvals] = useState<TurnEval[]>([]);
  const [bn, setBn] = useState("");
  const [showBn, setShowBn] = useState(false);
  const [showText, setShowText] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState("");
  const [ended, setEnded] = useState(false);
  const [report, setReport] = useState<InterviewReport | null>(null);
  const turnFlags = useRef({ repeats: 0, bangla: false });
  const rec = useRef(new Recorder());
  const officerLine = [...history].reverse().find((h) => h.role === "officer")?.text ?? "";

  useEffect(() => () => stopSpeaking(), []);

  const officer = async (hist: Line[]) => {
    setBusy(true);
    setError("");
    try {
      const t = await interviewTurn({ mode, facts, script, history: hist });
      if (t.last_answer) {
        const f = turnFlags.current;
        setEvals((e) => [...e, { ...t.last_answer!, needed_repeat: t.last_answer!.needed_repeat || f.repeats > 0, needed_bangla: t.last_answer!.needed_bangla || f.bangla }]);
      }
      turnFlags.current = { repeats: 0, bangla: false };
      const next = [...hist, { role: "officer" as const, text: t.say }];
      setHistory(next);
      setBn(t.say_bn);
      setShowBn(false);
      setShowText(false);
      setBusy(false);
      if (t.done || next.length > 90) {
        await say(t.say);
        return finish(next);
      }
      await say(t.say, { slow: mode === "practice" });
    } catch (e) {
      setBusy(false);
      setError(`The officer could not answer. Tap Try again. (${why(e)})`);
    }
  };

  const begin = (m: Mode) => {
    setMode(m);
  };
  useEffect(() => {
    if (mode && history.length === 0) officer([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const startRec = async () => {
    stopSpeaking();
    setError("");
    try {
      await rec.current.start();
      setRecording(true);
    } catch {
      setError("The microphone is not available. You can type your answer instead.");
      setTyping(true);
      setDraft("");
    }
  };
  const stopRec = async () => {
    setRecording(false);
    setBusy(true);
    try {
      setDraft(await transcribe(await rec.current.stop()));
    } catch (e) {
      setError(`Could not hear that. Try again, or type your answer. (${why(e)})`);
    }
    setBusy(false);
  };

  const send = () => {
    if (!draft?.trim()) return;
    const next = [...history, { role: "learner" as const, text: draft.trim() }];
    setHistory(next);
    setDraft(null);
    setTyping(false);
    officer(next);
  };

  const finish = async (hist: Line[]) => {
    setEnded(true);
    setBusy(true);
    let r: InterviewReport | null = null;
    try {
      r = await interviewReport({ transcript: hist, evals });
      setReport(r);
    } catch {
      setError("The feedback report could not be made, but your results are saved.");
    }
    setBusy(false);
    setEvals((all) => {
      const result: InterviewResult = {
        date: today(),
        mode: mode!,
        turns: all.length,
        understoodWithoutHelp: all.filter((e) => e.understood && !e.needed_bangla).length,
        clear: all.filter((e) => e.answer_clear).length,
        mismatches: all.filter((e) => !e.matches_facts).length,
        summary_en: r?.summary_en,
        summary_bn: r?.summary_bn,
        practice_next: r?.practice_next,
      };
      updateProgress((p) => ({ ...p, interviews: [...p.interviews, result] }));
      return all;
    });
  };

  // ---------- Setup ----------
  if (!mode) {
    const filled = Object.values(facts).filter((v) => v?.trim()).length;
    return (
      <main className="screen">
        <button className="link" onClick={back}>← Back</button>
        <h2>Mock interview</h2>
        <p className="bn">মক ইন্টারভিউ</p>
        <div className="panel">
          <p>A practice officer will talk with you about your application, ask “Have you ever…” questions, and 3 civics questions.</p>
          <p className="muted">About 15 minutes. Practice only: this is not USCIS.</p>
        </div>
        <p className={filled ? "muted" : "warn"}>
          {filled ? `${filled} application facts saved.` : "Add your application facts first so the officer can check your answers."}
        </p>
        <button onClick={openFacts}>{filled ? "Edit my facts" : "Add my facts"}</button>
        <button className="primary" onClick={() => begin("practice")}>Practice mode (slower, Bangla help)</button>
        <button onClick={() => begin("real")}>Real mode (normal speed, English only)</button>
      </main>
    );
  }

  // ---------- Feedback ----------
  if (ended) {
    const n = evals.length || 1;
    const understood = evals.filter((e) => e.understood && !e.needed_bangla).length;
    const clear = evals.filter((e) => e.answer_clear).length;
    const mism = evals.filter((e) => !e.matches_facts);
    return (
      <main className="screen">
        <button className="link" onClick={back}>← Home</button>
        <h2>Interview feedback</h2>
        <p className="muted">{mode === "real" ? "Real mode" : "Practice mode"} · Practice only, not a USCIS result.</p>
        {busy && <p className="muted">Writing your feedback…</p>}
        <div className="stats">
          <div><b>{Math.round((understood / n) * 100)}%</b><span>understood without help</span></div>
          <div><b>{Math.round((clear / n) * 100)}%</b><span>clear answers</span></div>
          <div><b>{mism.length}</b><span>answers to check</span></div>
        </div>
        {report && (
          <>
            <div className="panel"><p>{report.summary_en}</p><p className="bn">{report.summary_bn}</p></div>
            {report.strengths.length > 0 && (<><h3>Good</h3><ul>{report.strengths.map((s) => <li key={s}>{s}</li>)}</ul></>)}
            <h3>Practice next</h3>
            <ol>{report.practice_next.map((p) => <li key={p.en}>{p.en}<br /><span className="bn small">{p.bn}</span></li>)}</ol>
          </>
        )}
        {mism.length > 0 && (
          <div className="panel">
            <h3>Check these against your application</h3>
            <ul>{mism.map((e, k) => <li key={k}>{e.note}</li>)}</ul>
          </div>
        )}
        <details className="panel"><summary>Full conversation</summary>
          {history.map((h, k) => <p key={k}><b>{h.role === "officer" ? "Officer" : "You"}:</b> {h.text}</p>)}
        </details>
        {error && <p className="warn">{error}</p>}
        <button className="primary" onClick={back}>Home</button>
      </main>
    );
  }

  // ---------- Live ----------
  return (
    <main className="screen">
      <div className="row between">
        <button className="link" onClick={() => finish(history)}>End interview</button>
        <span className="muted">{mode === "real" ? "Real" : "Practice"} · {evals.length} answers</span>
      </div>
      <div className={`officer ${busy ? "thinking" : ""}`} aria-hidden>
        <svg viewBox="0 0 120 120" width="120" height="120">
          <circle cx="60" cy="42" r="22" fill="none" stroke="#000" strokeWidth="3" />
          <path d="M20 112c4-26 20-38 40-38s36 12 40 38" fill="none" stroke="#000" strokeWidth="3" />
          <path d="M52 74l8 12 8-12" fill="none" stroke="#000" strokeWidth="3" />
        </svg>
        <p className="muted">Practice officer</p>
      </div>
      {busy && !officerLine && <p className="muted">The officer is getting ready…</p>}
      {officerLine && (
        <>
          {showText || mode === "practice" ? <h2>{officerLine}</h2> : <h2 className="muted">Listen to the officer.</h2>}
          <div className="row">
            <button onClick={() => { turnFlags.current.repeats++; say(officerLine, { slow: mode === "practice" }); }}>Repeat</button>
            {mode === "real" && !showText && <button onClick={() => setShowText(true)}>Show text</button>}
            {mode === "practice" && (
              <button onClick={() => { turnFlags.current.bangla = true; setShowBn(true); }}>বাংলা</button>
            )}
          </div>
          {showBn && bn && <p className="panel bn">{bn}</p>}
        </>
      )}

      {draft !== null && !typing ? (
        <div className="panel">
          <p className="muted">You said:</p>
          <p><b>{draft || "(nothing heard)"}</b></p>
          <div className="row">
            <button onClick={() => { setDraft(null); startRec(); }}>Say again</button>
            <button onClick={() => setTyping(true)}>Fix text</button>
            <button className="primary" disabled={!draft} onClick={send}>Send</button>
          </div>
        </div>
      ) : typing ? (
        <div className="panel">
          <input value={draft ?? ""} onChange={(e) => setDraft(e.target.value)} placeholder="Type your answer" />
          <button className="primary" onClick={send}>Send</button>
        </div>
      ) : (
        officerLine && !busy && (
          recording
            ? <button className="primary mic live" onClick={stopRec}>■ Done speaking</button>
            : <button className="primary mic" onClick={startRec}>🎤 Answer</button>
        )
      )}
      {busy && officerLine && <p className="muted">…</p>}
      {mode === "practice" && <p className="muted small">Tip: you can say “Could you repeat the question, please?”</p>}
      {error && (<><p className="warn">{error}</p><button onClick={() => officer(history)}>Try again</button></>)}
    </main>
  );
}
