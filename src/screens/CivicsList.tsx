import { useEffect, useMemo, useRef, useState } from "react";
import { answersFor, civicsQuestions, type CivicsQuestion } from "../lib/content";
import { useBangla } from "../lib/bangla";
import { useSettings } from "../lib/settings";
import { speak } from "../lib/speech";
import { Bn, Icon } from "../components/ui";

/** Questions are translated a few at a time, only when that part of the list is on screen. */
const CHUNK = 8;

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(" And ", " & ");
const answerLine = (q: CivicsQuestion) => answersFor(q).answers.join("; ");

/** All 128 questions and answers as one list, grouped like the USCIS booklet. */
export function CivicsList() {
  const { bangla } = useSettings();
  const [find, setFind] = useState("");
  const shown = useMemo(() => {
    const f = find.trim().toLowerCase();
    if (!f) return civicsQuestions;
    return civicsQuestions.filter(
      (q) => String(q.id) === f || q.question.toLowerCase().includes(f) || answerLine(q).toLowerCase().includes(f),
    );
  }, [find]);

  const chunks: CivicsQuestion[][] = [];
  for (let i = 0; i < shown.length; i += CHUNK) chunks.push(shown.slice(i, i + CHUNK));

  return (
    <>
      <div>
        <p><b>All {civicsQuestions.length} civics questions</b></p>
        <Bn>সব প্রশ্ন ও উত্তর</Bn>
        <p className="muted small">2025 USCIS test. Answers for your officials are the ones after January 2027.</p>
      </div>
      <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a question or number" aria-label="Find a question" />
      {shown.length === 0 && <p className="muted">No question matches “{find}”.</p>}
      <div className="qlist">
        {chunks.map((c) => <Chunk key={c[0].id} qs={c} all={shown} bangla={bangla} />)}
      </div>
    </>
  );
}

function Chunk({ qs, all, bangla }: { qs: CivicsQuestion[]; all: CivicsQuestion[]; bangla: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!bangla || seen || !ref.current) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setSeen(true), { rootMargin: "400px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [bangla, seen]);

  const texts = qs.flatMap((q) => [q.question, answerLine(q)]).filter(Boolean);
  const bn = useBangla(bangla && seen, texts);
  const tr = (t: string) => (t ? bn.bn[texts.indexOf(t)] : "");

  return (
    <div ref={ref}>
      {qs.map((q) => {
        const prev = all[all.indexOf(q) - 1];
        const r = answersFor(q);
        return (
          <div key={q.id}>
            {(!prev || prev.section !== q.section) && <h3 className="qsection">{titleCase(q.section)}</h3>}
            {(!prev || prev.topic !== q.topic) && <p className="caps qtopic">{q.topic}</p>}
            <article className="qitem">
              <div className="row between" style={{ alignItems: "flex-start" }}>
                <p><b>{q.id}. {q.question}</b></p>
                <button className="iconbtn" onClick={() => speak(q.question, 0.9)} aria-label={`Hear question ${q.id}`}>
                  <Icon name="speaker" size={18} />
                </button>
              </div>
              {bangla && !bn.failed && <Bn className="small">{tr(q.question) || "…"}</Bn>}
              {q.required_count > 1 && <p className="muted small">Give {q.required_count} answers</p>}
              {r.answers.length ? (
                <ul className="qanswers">{r.answers.map((a) => <li key={a}>{a}</li>)}</ul>
              ) : (
                <p className="muted small">{r.note ?? "Look this answer up before the interview."}</p>
              )}
              {bangla && !bn.failed && r.answers.length > 0 && <Bn className="small">{tr(answerLine(q)) || "…"}</Bn>}
            </article>
          </div>
        );
      })}
    </div>
  );
}
