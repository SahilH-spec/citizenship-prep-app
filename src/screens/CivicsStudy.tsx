import { useMemo, useState } from "react";
import { civicsQuestions } from "../lib/content";
import { speak } from "../lib/speech";
import { review, studyQueue } from "../lib/srs";
import { loadProgress, saveProgress } from "../lib/storage";
import { AnswerList } from "../components/AnswerList";

type Props = { back: () => void };

/** Flashcards with spaced repetition. Missed cards come back today; known cards come back later. */
export function CivicsStudy({ back }: Props) {
  const [progress, setProgress] = useState(loadProgress);
  const [queue, setQueue] = useState(() => studyQueue(loadProgress()));
  const [show, setShow] = useState(false);
  const [done, setDone] = useState(0);
  const q = useMemo(() => civicsQuestions.find((x) => x.id === queue[0]), [queue]);

  const answer = (knewIt: boolean) => {
    if (!q) return;
    const next = review(progress, q.id, knewIt);
    saveProgress(next);
    setProgress(next);
    // A missed card goes to the back of today's queue so she sees it again this session.
    setQueue(knewIt ? queue.slice(1) : [...queue.slice(1), q.id]);
    setShow(false);
    setDone(done + 1);
  };

  if (!q) {
    return (
      <main className="screen">
        <button className="link" onClick={back}>← Back</button>
        <h2>Done for today</h2>
        <p className="bn">আজকের অনুশীলন শেষ</p>
        <p>You reviewed {done} cards. New cards and missed cards will be ready tomorrow.</p>
        <button className="primary" onClick={back}>Home</button>
      </main>
    );
  }

  return (
    <main className="screen">
      <button className="link" onClick={back}>← Back</button>
      <p className="muted">Question {q.id} · {q.topic} · {queue.length} left today</p>
      <h2>{q.question}</h2>
      <button onClick={() => speak(q.question)}>Play question</button>
      {show ? (
        <>
          <AnswerList q={q} />
          <div className="row">
            <button onClick={() => answer(false)}>Didn't know</button>
            <button className="primary" onClick={() => answer(true)}>Knew it</button>
          </div>
        </>
      ) : (
        <button className="primary" onClick={() => setShow(true)}>Show answer</button>
      )}
    </main>
  );
}
