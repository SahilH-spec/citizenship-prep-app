import { useMemo, useRef, useState } from "react";
import { pick, writingSentences } from "../lib/english";
import { gradeWriting, why, type WritingGrade } from "../lib/api";
import { today } from "../lib/content";
import { useSettings } from "../lib/settings";
import { speak } from "../lib/speech";
import { updateProgress } from "../lib/storage";
import { WritingPad, type WritingPadHandle } from "../components/WritingPad";
import { BanglaScoreNote, Bn, Header, Icon, Pill, Segmented } from "../components/ui";

type Props = { back: () => void; switchTo: () => void };
const PLAYS = 3;

/**
 * Writing test: she taps to hear the sentence (phone voice, never automatic, 3 plays),
 * writes it by hand or types it, and Claude grades it with the USCIS rules.
 */
export function WritingTest({ back, switchTo }: Props) {
  const { bangla } = useSettings();
  const set = useMemo(() => pick(writingSentences, 3), []);
  const [i, setI] = useState(0);
  const [plays, setPlays] = useState(0);
  const [how, setHow] = useState<"hand" | "type">("hand");
  const [typed, setTyped] = useState("");
  const [grade, setGrade] = useState<WritingGrade | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<null | boolean>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const pad = useRef<WritingPadHandle>(null);
  const sentence = set[i];

  const play = () => {
    if (plays >= PLAYS) return;
    setPlays(plays + 1);
    speak(sentence, plays === 0 ? 0.85 : 0.7);
  };

  const submit = async () => {
    if (how === "hand" && (!pad.current || pad.current.isEmpty())) return setError("Write the sentence first.");
    if (how === "type" && !typed.trim()) return setError("Type the sentence first.");
    setBusy(true);
    setError("");
    try {
      const g = await gradeWriting(how === "hand" ? { image: pad.current!.toDataURL() } : { text: typed }, sentence);
      setGrade(g);
      if (!g.passed) setNotes((n) => [...n, g.feedback_en]);
    } catch (e) {
      setError(`Could not check right now. Compare it yourself with the sentence below. (${why(e)})`);
      setGrade({ read_as: "", legible: true, passed: false, feedback_en: "", feedback_bn: "" });
    }
    setBusy(false);
  };

  const next = (ok: boolean) => {
    const tries = i + 1;
    if (ok || tries >= 3) {
      updateProgress((p) => ({ ...p, writing: [...p.writing, { date: today(), passed: ok, tries, bangla, notes }] }));
      setDone(ok);
    } else {
      setI(tries);
      setGrade(null);
      setPlays(0);
      setTyped("");
      pad.current?.clear();
    }
  };

  const header = <Header title="Writing test" back={back} right={<button className="link" onClick={switchTo}>Reading</button>} />;

  if (done !== null) {
    return (
      <main className="screen">
        {header}
        <h2>{done ? "Writing passed" : "Writing: not yet"}</h2>
        <Bn>{done ? "লেখা পাস হয়েছে।" : "আরও অনুশীলন করুন।"}</Bn>
        <BanglaScoreNote />
        <p className="muted">Practice only, not a USCIS result.</p>
        <div className="spacer" />
        <button className="primary" onClick={switchTo}>Go to the reading test</button>
        <button onClick={back}>Home</button>
      </main>
    );
  }

  return (
    <main className="screen">
      {header}
      <div className="row between"><b>Sentence {i + 1} of 3</b><span className="muted">Write 1 right to pass</span></div>
      <div className="segs">{[0, 1, 2].map((k) => <i key={k} className={k < i ? "done" : k === i ? "now" : ""} />)}</div>
      <div>
        <p><b>Listen, then write the sentence.</b></p>
        <Bn>শুনুন, তারপর বাক্যটি লিখুন।</Bn>
      </div>
      <button onClick={play} disabled={plays >= PLAYS} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
        <Icon name="play" size={16} /> Play sentence · {PLAYS - plays} {PLAYS - plays === 1 ? "play" : "plays"} left
      </button>
      <Segmented value={how} onChange={setHow} options={[{ value: "hand", label: "Write by hand" }, { value: "type", label: "Type" }]} />

      {how === "hand" ? (
        <div className="padbox">
          <WritingPad ref={pad} />
          <p className="muted small" style={{ textAlign: "right" }}>
            Write with your finger · <button className="link small" onClick={() => pad.current?.clear()}>Clear</button>
          </p>
        </div>
      ) : (
        <textarea value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type the sentence" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
      )}

      {grade && (
        <section className="panel">
          <div className="row between"><span className="muted">Feedback</span>{grade.read_as && <Pill filled={grade.passed}>{grade.passed ? "Passed" : "Almost"}</Pill>}</div>
          {grade.read_as && <p className="small">We read: “{grade.read_as}”</p>}
          {grade.feedback_en && <p>{grade.feedback_en}</p>}
          {grade.feedback_bn && <Bn>{grade.feedback_bn}</Bn>}
          <p className="small">The sentence was: <b>{sentence}</b></p>
          {grade.read_as ? (
            <button className="primary" onClick={() => next(grade.passed)}>{grade.passed || i >= 2 ? "Finish" : "Next sentence"}</button>
          ) : (
            <div className="row">
              <button onClick={() => next(false)}>Not correct</button>
              <button className="primary" onClick={() => next(true)}>I wrote it right</button>
            </div>
          )}
        </section>
      )}
      {error && <p className="warn">{error}</p>}
      <BanglaScoreNote />
      <div className="spacer" />
      {!grade && <button className="primary" disabled={busy} onClick={submit}>{busy ? "Checking…" : "Check my sentence"}</button>}
    </main>
  );
}
