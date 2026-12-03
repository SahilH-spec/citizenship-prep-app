import { useState } from "react";
import { officerScenes, repairScenes } from "../lib/scenes";
import { say } from "../lib/api";
import { loadProgress, updateProgress } from "../lib/storage";

type Props = { back: () => void };

/**
 * Ear-to-meaning drill: the officer line is spoken with the text hidden.
 * She notes whether she understood the first time, after a repeat, or only with text.
 */
export function Listening({ back }: Props) {
  const [order] = useState(() => {
    const seen = loadProgress().listening;
    // Weakest first: never seen, then "text", then "repeat", then "first".
    const rank = (id: string) => ({ undefined: 0, text: 1, repeat: 2, first: 3 })[String(seen[id]) as "text"] ?? 0;
    return [...officerScenes].sort((a, b) => rank(a.id) - rank(b.id));
  });
  const [i, setI] = useState(0);
  const [plays, setPlays] = useState(0);
  const [showText, setShowText] = useState(false);
  const [tab, setTab] = useState<"listen" | "repair">("listen");
  const s = order[i % order.length];

  const play = async (slow = false) => {
    setPlays((n) => n + 1);
    await say(s.prompt, { slow });
  };

  const record = (how: "first" | "repeat" | "text") => {
    updateProgress((p) => ({ ...p, listening: { ...p.listening, [s.id]: how } }));
    setI(i + 1);
    setPlays(0);
    setShowText(false);
  };

  return (
    <main className="screen">
      <button className="link" onClick={back}>← Back</button>
      <div className="row">
        <button className={tab === "listen" ? "primary" : ""} onClick={() => setTab("listen")}>Listen</button>
        <button className={tab === "repair" ? "primary" : ""} onClick={() => setTab("repair")}>Asking for help</button>
      </div>

      {tab === "repair" ? (
        <>
          <p>Practice these sentences out loud. It is OK to ask the officer for help.</p>
          <p className="bn">অফিসারের কাছে সাহায্য চাওয়া ঠিক আছে।</p>
          {repairScenes.map((r) => (
            <div key={r.id} className="panel">
              <p className="muted">{r.prompt}</p>
              <p><b>“{r.alternate}”</b></p>
              <button onClick={() => say(r.alternate ?? "")}>▶ Hear it</button>
            </div>
          ))}
        </>
      ) : (
        <>
          <p className="muted">{s.topic} · Listen for: {s.listen_for}</p>
          <p>Listen to the officer. Answer out loud, as yourself.</p>
          <p className="bn">অফিসারের কথা শুনুন। নিজের মতো করে উত্তর দিন।</p>
          <div className="row">
            <button className="primary" onClick={() => play()}>▶ {plays ? "Play again" : "Play"}</button>
            <button onClick={() => play(true)}>Slower</button>
          </div>
          {showText ? (
            <div className="panel">
              <p><b>{s.prompt}</b></p>
              {s.alternate && <p className="muted">Another way to say it: {s.alternate}</p>}
              <p className="muted">The officer wants: {s.expected_response_type}</p>
            </div>
          ) : (
            <button onClick={() => setShowText(true)}>Show the words</button>
          )}
          {plays > 0 && (
            <>
              <p>Did you understand?</p>
              <div className="stack">
                <button className="primary" onClick={() => record(showText ? "text" : plays > 1 ? "repeat" : "first")}>
                  {showText ? "Only with the words" : plays > 1 ? "Yes, after hearing it again" : "Yes, the first time"}
                </button>
                <button onClick={() => setShowText(true)}>No, show me the words</button>
              </div>
            </>
          )}
        </>
      )}
    </main>
  );
}
