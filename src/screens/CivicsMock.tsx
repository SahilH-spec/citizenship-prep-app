import { useEffect, useMemo, useState } from "react";
import { answersFor, civicsQuestions, civicsRules, today } from "../lib/content";
import type { CivicsQuestion } from "../lib/content";
import { speak } from "../lib/speech";
import { loadProgress, saveProgress, type MockResult } from "../lib/storage";
import { AnswerList } from "../components/AnswerList";

type Props = { mode: "mock" | "diagnostic"; back: () => void };

function pickQuestions(n: number): CivicsQuestion[] {
  // Only questions with a confirmed answer for today can be graded.
  const pool = civicsQuestions.filter((q) => answersFor(q).gradable);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n);
}

/**
 * Mock: like the real 2025 test, up to 20 questions, stops at 12 correct or 9 wrong.
 * Diagnostic: always all 20, for practice. The question is spoken, text hidden until she asks.
 */
export function CivicsMock({ mode, back }: Props) {
  const max = civicsRules.max_questions;
  const passAt = civicsRules.pass_after_correct;
  const failAt = civicsRules.stop_after_incorrect;
  const questions = useMemo(() => pickQuestions(max), [max]);
  const [i, setI] = useState(0);
  const [stage, setStage] = useState<"listen" | "check">("listen");
  const [showText, setShowText] = useState(false);
  const [correct, setCorrect] = useState(0);
  const [missed, setMissed] = useState<number[]>([]);
  const [result, setResult] = useState<MockResult | null>(null);
  const q = questions[i];

  useEffect(() => {
    if (q && stage === "listen" && !result) speak(q.question);
  }, [q, stage, result]);

  const mark = (ok: boolean) => {
    const c = correct + (ok ? 1 : 0);
    const m = ok ? missed : [...missed, q.id];
    const asked = i + 1;
    const stop = mode === "mock" ? c >= passAt || m.length >= failAt || asked >= max : asked >= max;
    setCorrect(c);
    setMissed(m);
    if (stop) {
      const r: MockResult = {
        date: today(), mode, correct: c, wrong: m.length, asked, passed: c >= passAt, missedIds: m,
      };
      const p = loadProgress();
      saveProgress({ ...p, mocks: [...p.mocks, r] });
      setResult(r);
    } else {
      setI(asked);
      setStage("listen");
      setShowText(false);
    }
  };

  if (result) {
    const missedQs = civicsQuestions.filter((x) => result.missedIds.includes(x.id));
    return (
      <main className="screen">
        <button className="link" onClick={back}>← Back</button>
        <h2>{result.passed ? "Passed" : "Not yet"}</h2>
        <p className="bn">{result.passed ? "পাস করেছেন" : "আরও অনুশীলন করুন"}</p>
        <p className={result.passed ? "pill filled" : "pill"}>
          {result.correct} correct · {result.wrong} wrong · {result.asked} asked
        </p>
        <p className="muted">The real test passes at {passAt} correct. Practice only, not a USCIS result.</p>
        {missedQs.length > 0 && (
          <>
            <h3>Practice these</h3>
            {missedQs.map((x) => (
              <details key={x.id} className="panel">
                <summary>{x.question}</summary>
                <AnswerList q={x} />
              </details>
            ))}
          </>
        )}
        <button className="primary" onClick={back}>Home</button>
      </main>
    );
  }

  return (
    <main className="screen">
      <button className="link" onClick={back}>← Stop test</button>
      <p className="muted">
        {mode === "mock" ? "Mock test" : "Practice: all 20"} · Question {i + 1} of up to {max} · {correct} correct · {missed.length} wrong
      </p>
      {showText || stage === "check" ? <h2>{q.question}</h2> : <h2 className="muted">Listen to the question.</h2>}
      <div className="row">
        <button onClick={() => speak(q.question)}>Repeat</button>
        {stage === "listen" && !showText && <button onClick={() => setShowText(true)}>Show text</button>}
      </div>
      {stage === "listen" ? (
        <>
          <p>Say your answer out loud, then check it.</p>
          <p className="bn">উত্তরটি জোরে বলুন, তারপর মিলিয়ে দেখুন।</p>
          <button className="primary" onClick={() => setStage("check")}>Check my answer</button>
        </>
      ) : (
        <>
          <AnswerList q={q} />
          <p>Did you say one of these?</p>
          <div className="row">
            <button onClick={() => mark(false)}>No</button>
            <button className="primary" onClick={() => mark(true)}>Yes</button>
          </div>
        </>
      )}
    </main>
  );
}
