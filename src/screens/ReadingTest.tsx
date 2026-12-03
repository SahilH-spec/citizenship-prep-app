import { useEffect, useMemo, useRef, useState } from "react";
import { checkReading, pick, readingSentences } from "../lib/english";
import { readingTip, transcribe, why } from "../lib/api";
import { Recorder } from "../lib/recorder";
import { today } from "../lib/content";
import { useSettings } from "../lib/settings";
import { updateProgress } from "../lib/storage";
import { BanglaScoreNote, Bn, Header, MicButton, Pill } from "../components/ui";

type Props = { back: () => void; switchTo: () => void };
type Stage = "ready" | "recording" | "checking" | "result" | "done";

/** Show what was heard, underlining the words the officer might not hear. */
function Heard({ text, missed, sentence }: { text: string; missed: string[]; sentence: string }) {
  const sentenceWords = new Set(sentence.toLowerCase().replace(/[^a-z0-9' ]/g, " ").split(/\s+/));
  const miss = new Set(missed);
  return (
    <p className="heard">
      {text.split(/(\s+)/).map((w, i) => {
        const clean = w.toLowerCase().replace(/[^a-z0-9']/g, "");
        const odd = clean && !sentenceWords.has(clean) && miss.size > 0;
        return odd ? <u key={i}>{w}</u> : <span key={i}>{w}</span>;
      })}
    </p>
  );
}

/** Reading test: up to 3 sentences, pass with 1 read right. No voice on this screen. */
export function ReadingTest({ back, switchTo }: Props) {
  const { bangla } = useSettings();
  const set = useMemo(() => pick(readingSentences, 3), []);
  const [i, setI] = useState(0);
  const [stage, setStage] = useState<Stage>("ready");
  const [heard, setHeard] = useState("");
  const [missed, setMissed] = useState<string[]>([]);
  const [passed, setPassed] = useState(false);
  const [tip, setTip] = useState<{ tip_en: string; tip_bn: string } | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState("");
  const rec = useRef(new Recorder());
  const sentence = set[i];
  useEffect(() => () => rec.current.release(), []);

  const mic = async () => {
    setError("");
    if (stage !== "recording") {
      try {
        await rec.current.start();
        setStage("recording");
        setTip(null);
      } catch {
        setError("The microphone is not available. Allow microphone access and try again.");
      }
      return;
    }
    setStage("checking");
    try {
      const text = await transcribe(await rec.current.stop());
      const r = checkReading(sentence, text);
      setHeard(text);
      setMissed(r.missed);
      setPassed(r.passed);
      if (!r.passed) {
        setNotes((n) => [...n, ...r.missed]);
        readingTip({ sentence, heard: text, missed: r.missed }).then(setTip, () => undefined);
      }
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
      updateProgress((p) => ({ ...p, reading: [...p.reading, { date: today(), passed: ok, tries, bangla, notes }] }));
      setPassed(ok);
      setStage("done");
    } else {
      setI(tries);
      setStage("ready");
      setHeard("");
      setTip(null);
    }
  };

  const header = <Header title="Reading test" back={back} right={<button className="link" onClick={switchTo}>Writing</button>} />;

  if (stage === "done") {
    return (
      <main className="screen">
        {header}
        <h2>{passed ? "Reading passed" : "Reading: not yet"}</h2>
        <Bn>{passed ? "পড়া পাস হয়েছে।" : "আরও অনুশীলন করুন।"}</Bn>
        <BanglaScoreNote />
        <p className="muted">Practice only, not a USCIS result.</p>
        <div className="spacer" />
        <button className="primary" onClick={switchTo}>Go to the writing test</button>
        <button onClick={back}>Home</button>
      </main>
    );
  }

  return (
    <main className="screen">
      {header}
      <div className="row between"><b>Sentence {i + 1} of 3</b><span className="muted">Read 1 right to pass</span></div>
      <div className="segs">{[0, 1, 2].map((k) => <i key={k} className={k < i ? "done" : k === i ? "now" : ""} />)}</div>
      <div>
        <p><b>Read this sentence out loud.</b></p>
        <Bn>এই বাক্যটি জোরে পড়ুন। উত্তর দেবেন না।</Bn>
      </div>
      <div className="sentencecard">{sentence}</div>

      {stage === "result" && (
        <section className="panel">
          <div className="row between"><span className="muted">We heard</span>{heard && <Pill filled={passed}>{passed ? "Good" : "Almost"}</Pill>}</div>
          {heard ? <Heard text={heard} missed={missed} sentence={sentence} /> : <p className="muted">Nothing was heard.</p>}
          {heard && !passed && <p className="small">Not heard: <b>{missed.join(", ")}</b></p>}
          {tip && <p className="small">{tip.tip_en}</p>}
          {tip && <Bn className="small">{tip.tip_bn}</Bn>}
          <p className="muted small">Speech recognition can make mistakes. You or a helper decide.</p>
          <div className="row">
            <button onClick={() => finish(false)}>Not correct</button>
            <button className="primary" onClick={() => finish(true)}>I read it right</button>
          </div>
        </section>
      )}
      {error && <p className="warn">{error}</p>}
      <BanglaScoreNote />
      {stage !== "result" && (
        <MicButton
          live={stage === "recording"}
          onClick={mic}
          disabled={stage === "checking"}
          label={stage === "recording" ? "Tap when you finish reading" : stage === "checking" ? "Checking…" : "Tap, then read the sentence"}
        />
      )}
    </main>
  );
}
