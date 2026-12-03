import { loadProgress, type Progress } from "../lib/storage";

type Props = { back: () => void };

interface Gate {
  key: string;
  label: string;
  bn: string;
  passed: boolean;
  detail: string;
  next: string;
}

/** Ready means the last 3 tries of each part all passed. Fewer than 3 tries is not ready yet. */
export function gates(p: Progress): Gate[] {
  const last3 = <T,>(list: T[]) => list.slice(-3);
  const allPass = <T,>(list: T[], ok: (x: T) => boolean) => list.length >= 3 && list.every(ok);

  const mocks = last3(p.mocks.filter((m) => m.mode === "mock"));
  const reading = last3(p.reading);
  const writing = last3(p.writing);
  const real = last3(p.interviews.filter((i) => i.mode === "real"));
  const interviewOk = (i: Progress["interviews"][number]) =>
    i.turns > 0 && i.understoodWithoutHelp / i.turns >= 0.8 && i.mismatches === 0;
  const score = (list: { passed: boolean }[]) => `${list.filter((x) => x.passed).length} of last ${list.length} passed`;

  return [
    {
      key: "civics", label: "Civics test", bn: "নাগরিক জ্ঞান",
      passed: allPass(mocks, (m) => m.passed),
      detail: mocks.length ? `${score(mocks)} · ${mocks.map((m) => `${m.correct}/${m.asked}`).join(", ")}` : "No mock tests yet",
      next: "Take a mock civics test",
    },
    {
      key: "reading", label: "Reading test", bn: "পড়া",
      passed: allPass(reading, (r) => r.passed),
      detail: reading.length ? score(reading) : "No reading tests yet",
      next: "Practice the reading test",
    },
    {
      key: "writing", label: "Writing test", bn: "লেখা",
      passed: allPass(writing, (w) => w.passed),
      detail: writing.length ? score(writing) : "No writing tests yet",
      next: "Practice the writing test",
    },
    {
      key: "interview", label: "Interview (Real mode)", bn: "সাক্ষাৎকার",
      passed: allPass(real, interviewOk),
      detail: real.length
        ? real.map((i) => `${Math.round((i.understoodWithoutHelp / Math.max(i.turns, 1)) * 100)}% understood${i.mismatches ? `, ${i.mismatches} to check` : ""}`).join(" · ")
        : "No Real-mode interviews yet",
      next: "Do a mock interview in Real mode",
    },
  ];
}

export function Readiness({ back }: Props) {
  const p = loadProgress();
  const list = gates(p);
  const ready = list.every((g) => g.passed);
  const latest = [...p.interviews].reverse().find((i) => i.practice_next?.length);
  const next = [
    ...list.filter((g) => !g.passed).map((g) => ({ en: g.next, bn: "" })),
    ...(latest?.practice_next ?? []),
  ].slice(0, 3);

  return (
    <main className="screen">
      <button className="link" onClick={back}>← Home</button>
      <h2>Am I ready?</h2>
      <p className="bn">আমি কি প্রস্তুত?</p>
      <p className={ready ? "pill filled" : "pill"}>{ready ? "Ready for the interview" : "Not ready yet"}</p>
      <p className="muted">Ready means the last 3 tries of every part passed. This is practice only, not a USCIS result.</p>

      {list.map((g) => (
        <section key={g.key} className="panel">
          <div className="row between">
            <h3>{g.label} <span className="bn small">{g.bn}</span></h3>
            <span className={g.passed ? "pill filled" : "pill"}>{g.passed ? "✓" : "…"}</span>
          </div>
          <p className="muted">{g.detail}</p>
        </section>
      ))}

      {next.length > 0 && (
        <section className="panel">
          <h3>Practice next</h3>
          <ul>
            {next.map((n) => (
              <li key={n.en}>{n.en}{n.bn && <span className="bn small"> · {n.bn}</span>}</li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
