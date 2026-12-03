import { useMemo, useRef, useState } from "react";
import { pick, writingSentences } from "../lib/english";
import { why, gradeWriting, say, type WritingGrade } from "../lib/api";
import { today } from "../lib/content";
import { updateProgress } from "../lib/storage";
import { WritingPad, type WritingPadHandle } from "../components/WritingPad";

type Props = { back: () => void };

/** Writing test: the sentence is spoken, she writes it on the pad, Claude reads and grades it. */
export function WritingTest({ back }: Props) {
  const set = useMemo(() => pick(writingSentences, 3), []);
  const [i, setI] = useState(0);
  const [grade, setGrade] = useState<WritingGrade | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<null | boolean>(null);
  const pad = useRef<WritingPadHandle>(null);
  const sentence = set[i];

  const submit = async () => {
    if (!pad.current || pad.current.isEmpty()) return setError("Write the sentence first.");
    setBusy(true);
    setError("");
    try {
      setGrade(await gradeWriting(pad.current.toDataURL(), sentence));
    } catch (e) {
      setError(`Could not check the writing right now. Compare it yourself with the sentence below. (${why(e)})`);
      setGrade({ read_as: "", legible: true, passed: false, feedback_en: "", feedback_bn: "" });
    }
    setBusy(false);
  };

  const next = (ok: boolean) => {
    const tries = i + 1;
    if (ok || tries >= 3) {
      updateProgress((p) => ({ ...p, writing: [...p.writing, { date: today(), passed: ok, tries }] }));
      setDone(ok);
    } else {
      setI(tries);
      setGrade(null);
      pad.current?.clear();
    }
  };

  if (done !== null) {
    return (
      <main className="screen">
        <button className="link" onClick={back}>← Back</button>
        <h2>{done ? "Writing passed" : "Writing: not yet"}</h2>
        <p className="bn">{done ? "লেখা পাস হয়েছে" : "আরও অনুশীলন করুন"}</p>
        <p className="muted">Practice only, not a USCIS result.</p>
        <button className="primary" onClick={back}>Home</button>
      </main>
    );
  }

  return (
    <main className="screen">
      <button className="link" onClick={back}>← Back</button>
      <p className="muted">Writing test · Sentence {i + 1} of up to 3</p>
      <p>Listen, then write the sentence you hear.</p>
      <p className="bn">শুনুন, তারপর বাক্যটি লিখুন।</p>
      <div className="row">
        <button className="primary" onClick={() => say(sentence)}>▶ Play sentence</button>
        <button onClick={() => say(sentence, { slow: true })}>Slower</button>
      </div>
      <WritingPad ref={pad} />
      {!grade ? (
        <div className="row">
          <button onClick={() => pad.current?.clear()}>Clear</button>
          <button className="primary" disabled={busy} onClick={submit}>{busy ? "Checking…" : "Check my writing"}</button>
        </div>
      ) : (
        <>
          <div className="panel">
            <p>The sentence was: <b>{sentence}</b></p>
            {grade.read_as && <p>We read: “{grade.read_as}”</p>}
            {grade.feedback_en && <p>{grade.feedback_en}</p>}
            {grade.feedback_bn && <p className="bn">{grade.feedback_bn}</p>}
            {grade.read_as && <p className={grade.passed ? "pill filled" : "pill"}>{grade.passed ? "Passed" : "Not passed"}</p>}
          </div>
          <div className="row">
            {grade.read_as ? (
              <button className="primary" onClick={() => next(grade.passed)}>{grade.passed || i >= 2 ? "Finish" : "Next sentence"}</button>
            ) : (
              <>
                <button onClick={() => next(false)}>Not correct</button>
                <button className="primary" onClick={() => next(true)}>I wrote it correctly</button>
              </>
            )}
          </div>
        </>
      )}
      {error && <p className="warn">{error}</p>}
    </main>
  );
}
