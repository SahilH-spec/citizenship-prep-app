import { useMemo, useRef, useState } from "react";
import { checkReading, pick, readingSentences } from "../lib/english";
import { why, transcribe } from "../lib/api";
import { Recorder } from "../lib/recorder";
import { today } from "../lib/content";
import { updateProgress } from "../lib/storage";

type Props = { back: () => void };
type Stage = "ready" | "recording" | "checking" | "result" | "done";

/** Reading test: up to 3 sentences, stops at the first one read correctly. */
export function ReadingTest({ back }: Props) {
  const set = useMemo(() => pick(readingSentences, 3), []);
  const [i, setI] = useState(0);
  const [stage, setStage] = useState<Stage>("ready");
  const [heard, setHeard] = useState("");
  const [missed, setMissed] = useState<string[]>([]);
  const [passed, setPassed] = useState(false);
  const [error, setError] = useState("");
  const rec = useRef(new Recorder());
  const sentence = set[i];

  const start = async () => {
    setError("");
    try {
      await rec.current.start();
      setStage("recording");
    } catch {
      setError("The microphone is not available. Allow microphone access and try again.");
    }
  };

  const stop = async () => {
    setStage("checking");
    try {
      const text = await transcribe(await rec.current.stop());
      const r = checkReading(sentence, text);
      setHeard(text);
      setMissed(r.missed);
      setPassed(r.passed);
    } catch (e) {
      setHeard("");
      setMissed([]);
      setPassed(false);
      setError(`Could not check the recording. A helper can decide below. (${why(e)})`);
    }
    setStage("result");
  };

  const finish = (ok: boolean) => {
    const tries = i + 1;
    if (ok || tries >= 3) {
      updateProgress((p) => ({ ...p, reading: [...p.reading, { date: today(), passed: ok, tries }] }));
      setPassed(ok);
      setStage("done");
    } else {
      setI(tries);
      setStage("ready");
      setHeard("");
    }
  };

  if (stage === "done") {
    return (
      <main className="screen">
        <button className="link" onClick={back}>← Back</button>
        <h2>{passed ? "Reading passed" : "Reading: not yet"}</h2>
        <p className="bn">{passed ? "পড়া পাস হয়েছে" : "আরও অনুশীলন করুন"}</p>
        <p className="muted">Practice only, not a USCIS result.</p>
        <button className="primary" onClick={back}>Home</button>
      </main>
    );
  }

  return (
    <main className="screen">
      <button className="link" onClick={back}>← Back</button>
      <p className="muted">Reading test · Sentence {i + 1} of up to 3</p>
      <p>Read this sentence out loud. Do not answer it.</p>
      <p className="bn">বাক্যটি জোরে পড়ুন। উত্তর দেবেন না।</p>
      <h2 className="sentence">{sentence}</h2>

      {stage === "ready" && <button className="primary mic" onClick={start}>🎤 Start reading</button>}
      {stage === "recording" && <button className="primary mic live" onClick={stop}>■ Stop</button>}
      {stage === "checking" && <p className="muted">Checking…</p>}
      {stage === "result" && (
        <>
          <div className="panel">
            {heard && <p>We heard: “{heard}”</p>}
            {heard && (passed ? <p><b>All the important words were there.</b></p> : <p>Missed: <b>{missed.join(", ")}</b></p>)}
            <p className="muted">Speech recognition can make mistakes. You or a helper decide.</p>
          </div>
          <div className="row">
            <button onClick={() => finish(false)}>Not correct</button>
            <button className="primary" onClick={() => finish(true)}>I read it correctly</button>
          </div>
        </>
      )}
      {error && <p className="warn">{error}</p>}
    </main>
  );
}
