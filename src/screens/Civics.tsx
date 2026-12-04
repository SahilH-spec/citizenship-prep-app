import { useMemo, useRef, useState } from "react";
import { answersFor, civicsQuestions, civicsRules, today, type CivicsQuestion } from "../lib/content";
import { gradeCivics, transcribe, why } from "../lib/api";
import { useBangla } from "../lib/bangla";
import { localCivicsCheck } from "../lib/civicsCheck";
import { Recorder } from "../lib/recorder";
import { useSettings } from "../lib/settings";
import { speak } from "../lib/speech";
import { review, stats, studyQueue } from "../lib/srs";
import { loadProgress, updateProgress, type MockResult } from "../lib/storage";
import { CivicsList } from "./CivicsList";
import { Bar, Bn, Header, Icon, MicButton, Pill, Segmented } from "../components/ui";

type Props = { back: () => void };
type Tab = "study" | "list" | "test";

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(" And ", " & ");

/** Hear the question in the phone's own voice. Never automatic: civics is about memorizing. */
function SpeakButton({ text }: { text: string }) {
  return (
    <button className="iconbtn" onClick={() => speak(text, 0.9)} aria-label="Hear the question" title="Hear the question">
      <Icon name="speaker" />
    </button>
  );
}

export function Civics({ back }: Props) {
  const [tab, setTab] = useState<Tab>("study");
  const [testKey, setTestKey] = useState(0);
  return (
    <main className="screen">
      <Header title={tab === "test" ? "Civics test" : "Civics"} back={back} />
      <Segmented value={tab} onChange={setTab} options={[{ value: "study", label: "Flashcards" }, { value: "list", label: "All Q&A" }, { value: "test", label: "Test" }]} />
      {tab === "study" ? (
        <Study />
      ) : tab === "list" ? (
        <CivicsList />
      ) : (
        <Test key={testKey} again={() => setTestKey((k) => k + 1)} studyMissed={() => setTab("study")} />
      )}
    </main>
  );
}

// ---------------- Study ----------------

function Study() {
  const { bangla } = useSettings();
  const [p, setP] = useState(loadProgress);
  const [queue, setQueue] = useState(() => studyQueue(loadProgress()));
  const [show, setShow] = useState(false);
  const q = civicsQuestions.find((x) => x.id === queue[0]);
  const s = stats(p);
  const r = q ? answersFor(q) : null;
  const bn = useBangla(bangla && !!q, q ? [q.question] : [], q && show && r?.answers.length ? { question: q.question, answer: r.answers[0] } : undefined);

  const mark = (knew: boolean) => {
    if (!q) return;
    const next = updateProgress((x) => {
      const reviewed = review(x, q.id, knew);
      // With Bangla help on, a card can't reach "mastered" (box 4+) until she knows it in English alone.
      if (knew && bangla && reviewed.cards[q.id].box > 3) reviewed.cards[q.id] = { ...reviewed.cards[q.id], box: 3 };
      return reviewed;
    });
    setP(next);
    setShow(false);
    setQueue((old) => (knew ? old.slice(1) : [...old.slice(1), q.id]));
  };

  return (
    <>
      <div>
        <div className="row between muted"><span>Mastered</span><b style={{ color: "#000" }}>{s.mastered} of {s.total}</b></div>
        <Bar value={(s.mastered / s.total) * 100} />
      </div>

      {!q || !r ? (
        <div className="panel">
          <h3>Done for today</h3>
          <p>Come back tomorrow for the next cards, or take a test.</p>
          <Bn>আজকের কার্ড শেষ। কাল আবার আসুন।</Bn>
          <button onClick={() => setQueue(civicsQuestions.filter((x) => !p.cards[x.id]).slice(0, 10).map((x) => x.id))}>Study 10 more</button>
        </div>
      ) : (
        <>
          <section className="flash">
            <div className="row between">
              <Pill>{titleCase(q.section)}</Pill>
              <SpeakButton text={q.question} />
            </div>
            <h2>{q.question}</h2>
            {bangla && <p className="bn">{bn.bn[0] || (bn.failed ? "বাংলা পাওয়া যায়নি" : "…")}</p>}
            {show && (
              <>
                <hr />
                <p className="caps">Answer{q.required_count > 1 ? ` · give ${q.required_count}` : ""}</p>
                {r.answers.length ? <p className="answer">{r.answers[0]}</p> : <p className="warn">Answer not set yet.</p>}
                {r.answers.length > 1 && <p className="muted">Also accepted: {r.answers.slice(1).join(" · ")}</p>}
                {r.note && <p className={r.gradable ? "muted small" : "warn"}>{r.note}</p>}
                {bangla && (
                  <div className="panel">
                    <p className="caps">বাংলায় ব্যাখ্যা</p>
                    <p className="bn" style={{ color: "#000" }}>{bn.explain_bn || "…"}</p>
                  </div>
                )}
              </>
            )}
            <div className="spacer" />
            <button onClick={() => setShow(!show)}>{show ? "Hide answer" : "Show answer"}</button>
          </section>
          <div className="row">
            <button onClick={() => mark(false)}>Didn’t know</button>
            <button className="primary" onClick={() => mark(true)}>Knew it</button>
          </div>
          {bangla && <p className="note">With Bangla help on, cards can’t reach “mastered”. বাংলা ছাড়া জানলে তবেই “মাস্টার্ড”।</p>}
        </>
      )}
    </>
  );
}

// ---------------- Test ----------------

interface Asked {
  id: number;
  right: boolean;
  points: number;
  said: string;
}

function pickQuestions(n: number): CivicsQuestion[] {
  const pool = civicsQuestions.filter((q) => answersFor(q).gradable);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n);
}

/** Like the real 2025 test: up to 20 questions, pass at 12 right, stop at 9 wrong. With Bangla help on, each right answer scores only ½ toward readiness. */
function Test({ again, studyMissed }: { again: () => void; studyMissed: () => void }) {
  const { bangla } = useSettings();
  const max = civicsRules.max_questions;
  const passAt = civicsRules.pass_after_correct;
  const failAt = civicsRules.stop_after_incorrect;
  const questions = useMemo(() => pickQuestions(max), [max]);
  const [done, setDone] = useState<Asked[]>([]);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<{ right: boolean; en: string; bn: string } | null>(null);
  const [result, setResult] = useState<MockResult | null>(null);
  const rec = useRef(new Recorder());
  const q = questions[done.length];
  const bn = useBangla(bangla && !!q, q ? [q.question] : []);
  const right = done.filter((a) => a.right).length;
  const wrong = done.filter((a) => !a.right).length;

  const finish = (all: Asked[]) => {
    rec.current.release();
    const pts = all.reduce((n, a) => n + a.points, 0);
    const byTopic: MockResult["byTopic"] = {};
    for (const a of all) {
      const sec = titleCase(civicsQuestions.find((x) => x.id === a.id)!.section);
      byTopic[sec] ??= { right: 0, asked: 0 };
      byTopic[sec].asked++;
      if (a.right) byTopic[sec].right++;
    }
    const r: MockResult = {
      date: today(), mode: "mock", correct: all.filter((a) => a.right).length, wrong: all.filter((a) => !a.right).length,
      asked: all.length, passed: all.filter((a) => a.right).length >= passAt, missedIds: all.filter((a) => !a.right).map((a) => a.id),
      points: pts, bangla, byTopic,
    };
    if (all.length) updateProgress((p) => ({ ...p, mocks: [...p.mocks, r] }));
    setResult(r);
  };

  const check = async (gaveUp = false) => {
    if (!q) return;
    const accepted = answersFor(q).answers;
    let right = false;
    let en = "";
    let bnText = "";
    if (!gaveUp && answer.trim()) {
      setBusy(true);
      try {
        const g = await gradeCivics({ question: q.question, accepted, required_count: q.required_count, answer });
        right = g.correct;
        en = g.feedback_en;
        bnText = g.feedback_bn;
      } catch {
        right = localCivicsCheck(answer, accepted, q.required_count);
      }
      setBusy(false);
    }
    if (!en) en = right ? "That's correct." : `A correct answer: ${accepted[0]}.`;
    setFeedback({ right, en, bn: bnText });
    setDone((d) => [...d, { id: q.id, right, points: right ? (bangla ? 0.5 : 1) : 0, said: answer }]);
  };

  const next = () => {
    setFeedback(null);
    setAnswer("");
    setError("");
    if (right >= passAt || wrong >= failAt || done.length >= max) finish(done);
  };

  const mic = async () => {
    setError("");
    if (!recording) {
      try {
        await rec.current.start();
        setRecording(true);
      } catch {
        setError("The microphone is not available. Type your answer instead.");
      }
      return;
    }
    setRecording(false);
    setBusy(true);
    try {
      setAnswer(await transcribe(await rec.current.stop()));
    } catch (e) {
      setError(`Could not hear that. Try again or type it. (${why(e)})`);
    }
    setBusy(false);
  };

  if (result) return <Results r={result} again={again} studyMissed={studyMissed} />;
  if (!q) return null;

  return (
    <>
      <div className="row between">
        <b>Question {done.length + (feedback ? 0 : 1)} of {max}</b>
        <span className="muted">{right} right · need {passAt}{bangla ? " · ½ score" : ""}</span>
      </div>
      <div className="dots">
        {questions.map((x, i) => <i key={x.id} className={done[i] ? (done[i].right ? "right" : "missed") : ""} />)}
      </div>
      <div className="legend"><span><i style={{ background: "#000" }} />Right</span><span><i style={{ background: "#8c8c8c" }} />Missed</span><span><i style={{ background: "#e6e6e6" }} />To go</span></div>

      <section className="stack">
        <div className="row between"><p className="caps">The officer asks</p><SpeakButton text={q.question} /></div>
        <h2>{q.question}</h2>
        {bangla && <p className="bn">{bn.bn[0] || "…"}</p>}
        {q.required_count > 1 && <p className="muted">Give {q.required_count} answers.</p>}
      </section>

      {feedback ? (
        <section className="panel">
          <div className="row between"><b>{feedback.right ? "Right" : "Missed"}</b><Pill filled={feedback.right}>{feedback.right ? (bangla ? "+½" : "+1") : "0"}</Pill></div>
          {done[done.length - 1]?.said && <p className="muted">You said: “{done[done.length - 1].said}”</p>}
          <p>{feedback.en}</p>
          {feedback.bn && <Bn>{feedback.bn}</Bn>}
          {!feedback.right && <p className="muted">Accepted: {answersFor(q).answers.join(" · ")}</p>}
          <button className="primary" onClick={next}>{right >= passAt || wrong >= failAt || done.length >= max ? "See results" : "Next question"}</button>
        </section>
      ) : (
        <>
          <MicButton live={recording} onClick={mic} disabled={busy} label={recording ? "Tap when you finish" : busy ? "Listening…" : "Tap and say your answer"} />
          <label className="field">
            <span className="muted small">Or type it</span>
            <input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Your answer" onKeyDown={(e) => e.key === "Enter" && answer.trim() && check()} />
          </label>
          {error && <p className="warn">{error}</p>}
          <div className="row">
            <button onClick={() => check(true)} disabled={busy}>I don’t know</button>
            <button className="primary" onClick={() => check()} disabled={busy || !answer.trim()}>{busy ? "Checking…" : "Check"}</button>
          </div>
          <p className="note">{bangla ? "Bangla help is on: right answers count ½. The real interview is English only." : "Bangla help is off, like the real interview."}</p>
          <button className="link" style={{ alignSelf: "center" }} onClick={() => finish(done)}>End test</button>
        </>
      )}
    </>
  );
}

function Results({ r, again, studyMissed }: { r: MockResult; again: () => void; studyMissed: () => void }) {
  const [all, setAll] = useState(false);
  const missed = civicsQuestions.filter((x) => r.missedIds.includes(x.id));
  const shown = all ? missed : missed.slice(0, 2);
  const study = () => {
    // Put missed cards first in today's study queue.
    updateProgress((p) => {
      const cards = { ...p.cards };
      for (const id of r.missedIds) cards[id] = { box: 1, due: today() };
      return { ...p, cards };
    });
    studyMissed();
  };
  return (
    <>
      <p className="bigscore">{r.correct}<small> / {r.asked}</small></p>
      <div className="center"><Pill filled={r.passed}>{r.passed ? (r.bangla ? "Passed with Bangla help" : "Passed · need 12") : "Not yet · need 12"}</Pill></div>
      <Bn className="center">{r.passed ? "আপনি পাস করেছেন! ভুল প্রশ্নগুলো আরও অনুশীলন করুন।" : "এখনও পাস হয়নি। ভুল প্রশ্নগুলো আবার পড়ুন।"}</Bn>
      {r.bangla && <p className="note">Bangla help was on, so this test counts half toward readiness ({r.points} points). Take one without it to count fully.</p>}
      <section className="stack">
        <h3>By topic</h3>
        {Object.entries(r.byTopic ?? {}).map(([t, v]) => (
          <div key={t}>
            <div className="row between"><span>{t}</span><span>{v.right} of {v.asked}</span></div>
            <Bar value={(v.right / v.asked) * 100} />
          </div>
        ))}
      </section>
      {missed.length > 0 && (
        <section className="stack">
          <hr className="sep" />
          <h3>You missed</h3>
          {shown.map((x) => (
            <div key={x.id}>
              <p className="muted">{x.question}</p>
              <b>{answersFor(x).answers[0]}</b>
            </div>
          ))}
          {missed.length > 2 && !all && <button className="link" onClick={() => setAll(true)}>+ {missed.length - 2} more</button>}
        </section>
      )}
      <div className="spacer" />
      {missed.length > 0 && <button className="primary" onClick={study}>Study the {missed.length} I missed</button>}
      <button onClick={again}>Take another test</button>
    </>
  );
}
