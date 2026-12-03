import { useState } from "react";
import { civicsQuestions } from "../lib/content";
import { speak } from "../lib/speech";

type Props = { back: () => void };

/** Skeleton flashcards. Spaced repetition and progress saving come in Step 1. */
export function CivicsStudy({ back }: Props) {
  const [i, setI] = useState(0);
  const [show, setShow] = useState(false);
  const q = civicsQuestions[i];
  const next = () => {
    setShow(false);
    setI((i + 1) % civicsQuestions.length);
  };

  return (
    <main className="screen">
      <button className="link" onClick={back}>← Back</button>
      <p className="muted">Question {q.id} of {civicsQuestions.length} · {q.topic}</p>
      <h2>{q.question}</h2>
      <button onClick={() => speak(q.question)}>Play question</button>
      {show ? (
        q.dynamic ? (
          <p className="panel">This answer depends on where you live and today's date. It will come from the Dallas location file.</p>
        ) : (
          <ul className="panel">{q.answers.map((a) => <li key={a}>{a}</li>)}</ul>
        )
      ) : (
        <button onClick={() => setShow(true)}>Show answer</button>
      )}
      <button className="primary" onClick={next}>Next</button>
    </main>
  );
}
