import { useRef, useState } from "react";
import { stats, studyQueue } from "../lib/srs";
import { exportProgress, importProgress, loadProgress } from "../lib/storage";
import { gates } from "./Readiness";

export type Screen = "study" | "mock" | "diagnostic" | "reading" | "writing" | "listening" | "facts" | "interview" | "readiness";
type Props = { go: (screen: Screen) => void };

export function Home({ go }: Props) {
  const [progress, setProgress] = useState(loadProgress);
  const [msg, setMsg] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const s = stats(progress);
  const dueToday = studyQueue(progress).length;
  const ready = gates(progress).filter((g) => g.passed).length;
  const lastMocks = progress.mocks.filter((m) => m.mode === "mock").slice(-3);

  const restore = async (f?: File) => {
    if (!f) return;
    const ok = await importProgress(f);
    setMsg(ok ? "Progress restored." : "That file is not a progress backup.");
    if (ok) setProgress(loadProgress());
  };

  return (
    <main className="screen">
      <h1>Citizenship Prep</h1>
      <p className="bn">নাগরিকত্ব পরীক্ষার প্রস্তুতি</p>

      <section className="panel">
        <h3>Civics</h3>
        <p>{s.mastered} of {s.total} questions learned well · {s.seen} started</p>
        <div className="bar"><div style={{ width: `${(s.mastered / s.total) * 100}%` }} /></div>
        {lastMocks.length > 0 && (
          <p className="muted">
            Last mock tests: {lastMocks.map((m) => `${m.correct}/${m.asked}${m.passed ? " ✓" : ""}`).join(" · ")}
          </p>
        )}
      </section>

      <button className="primary" onClick={() => go("study")}>Study flashcards ({dueToday} today)</button>
      <button onClick={() => go("mock")}>Mock civics test</button>
      <button onClick={() => go("diagnostic")}>Practice all 20 questions</button>

      <section className="panel">
        <h3>English</h3>
        <p className="bn">ইংরেজি পড়া, লেখা ও শোনা</p>
      </section>
      <button onClick={() => go("reading")}>Reading test</button>
      <button onClick={() => go("writing")}>Writing test</button>
      <button onClick={() => go("listening")}>Listening practice</button>

      <section className="panel">
        <h3>Interview</h3>
        <p className="bn">সাক্ষাৎকারের অনুশীলন</p>
      </section>
      <button className="primary" onClick={() => go("interview")}>Mock interview with the officer</button>
      <button onClick={() => go("facts")}>My N-400 answers</button>
      <button onClick={() => go("readiness")}>Am I ready? ({ready} of 4)</button>

      <section className="row">
        <button onClick={exportProgress}>Back up progress</button>
        <button onClick={() => file.current?.click()}>Restore</button>
        <input ref={file} type="file" accept="application/json" hidden onChange={(e) => restore(e.target.files?.[0])} />
      </section>
      {msg && <p className="muted">{msg}</p>}
    </main>
  );
}
