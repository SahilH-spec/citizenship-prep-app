import type { CivicsQuestion } from "../lib/content";
import { answersFor } from "../lib/content";

/** The accepted answers for a question, with a warning when a local answer is not confirmed. */
export function AnswerList({ q }: { q: CivicsQuestion }) {
  const r = answersFor(q);
  const need = q.required_count > 1 ? `Give ${q.required_count} answers.` : null;
  return (
    <div className="panel">
      {need && <p className="muted">{need}</p>}
      {r.answers.length > 0 ? (
        <ul>{r.answers.map((a) => <li key={a}>{a}</li>)}</ul>
      ) : (
        <p>Answer not set yet.</p>
      )}
      {q.sample_answers.length > 0 && !q.dynamic && (
        <p className="muted">Say: “{q.sample_answers.join(" ")}”</p>
      )}
      {r.note && <p className={r.gradable ? "muted" : "warn"}>{r.note}</p>}
    </div>
  );
}
