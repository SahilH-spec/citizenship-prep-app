import { useEffect, useState } from "react";
import { practicePlan, type PlanItem } from "../lib/api";
import { isReady, LINE, localPlan, parts, planKey, planSummary, type PartKey } from "../lib/readiness";
import { useSettings } from "../lib/settings";
import { loadProgress, updateProgress } from "../lib/storage";
import { Bar, Bn, Header, Pill } from "../components/ui";

type Props = { back: () => void; go: (part: PartKey) => void };

export function Readiness({ back, go }: Props) {
  const settings = useSettings();
  const [p] = useState(loadProgress);
  const ps = parts(p);
  const ready = isReady(ps);
  const passing = ps.filter((x) => x.passing).length;
  const key = planKey(p);
  const [items, setItems] = useState<PlanItem[] | null>(() => (p.plan?.key === key ? (p.plan.items as PlanItem[]) : null));
  const [loading, setLoading] = useState(false);
  const [editDate, setEditDate] = useState(false);

  useEffect(() => {
    if (items) return;
    const fallback = localPlan(p) as PlanItem[];
    if (ps.every((x) => x.sessions === 0)) {
      setItems(fallback);
      return;
    }
    setLoading(true);
    practicePlan(planSummary(p))
      .then((r) => {
        setItems(r.items);
        updateProgress((q) => ({ ...q, plan: { key, items: r.items } }));
      })
      .catch(() => setItems(fallback))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="screen">
      <Header title="Readiness" back={back} />

      <section className="card dark">
        <h2>{ready ? "Ready for the interview" : "Not ready yet"}</h2>
        <p>Ready means all 4 parts pass, 3 sessions in a row, without Bangla help. {passing} of 4 are passing.</p>
        <p className="bn">চারটি অংশেই পরপর ৩ বার পাস করলে আপনি প্রস্তুত।</p>
        {editDate ? (
          <div className="row">
            <input type="date" defaultValue={settings.interviewDate} onChange={(e) => settings.set({ interviewDate: e.target.value })} aria-label="Interview date" />
            <button onClick={() => setEditDate(false)}>Done</button>
          </div>
        ) : (
          <button className="link" style={{ color: "inherit" }} onClick={() => setEditDate(true)}>
            Interview date: {settings.interviewDate ? new Date(`${settings.interviewDate}T12:00`).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" }) : "not scheduled"}
          </button>
        )}
      </section>

      {ps.map((x) => (
        <section key={x.key} className="stack" style={{ gap: 6 }}>
          <div className="row between">
            <h3>{x.label}</h3>
            <Pill filled={x.passing}>{x.passing ? "Passing" : x.sessions ? "Below the line" : "Not started"}</Pill>
          </div>
          <Bar value={x.score} line={LINE} />
          <p className="muted">{x.detail}</p>
        </section>
      ))}

      <hr className="sep" />

      <section className="stack">
        <h3>What to practice next</h3>
        <Bn>এরপর কী অনুশীলন করবেন</Bn>
        {loading && <p className="muted">Looking at your results…</p>}
        {items && items.length === 0 && <p>Everything is passing. Keep practicing a little each day.</p>}
        {items && items.length > 0 && (
          <ol className="stack" style={{ paddingLeft: 20, margin: 0 }}>
            {items.map((it, i) => (
              <li key={i}>
                {it.en}
                <Bn className="small">{it.bn}</Bn>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="spacer" />
      {items && items[0] && (
        <button className="primary" onClick={() => go(items[0].part as PartKey)}>Start recommended practice</button>
      )}
    </main>
  );
}
