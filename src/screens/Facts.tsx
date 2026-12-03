import { useState } from "react";
import { loadProgress, updateProgress } from "../lib/storage";
import { Header } from "../components/ui";

type Props = { back: () => void };

/** Fields match the interview questions. No ID numbers (A-Number, SSN, passport) on purpose. */
export const FACT_FIELDS: { key: string; label: string; bn: string; hint?: string }[] = [
  { key: "legal_name", label: "Current legal name", bn: "বর্তমান আইনি নাম" },
  { key: "other_names", label: "Other names used (or “none”)", bn: "অন্য নাম" },
  { key: "birth_date", label: "Date of birth", bn: "জন্ম তারিখ" },
  { key: "birth_place", label: "Place of birth (city, country)", bn: "জন্মস্থান" },
  { key: "lpr_date", label: "Permanent resident since (date)", bn: "গ্রিন কার্ড পাওয়ার তারিখ" },
  { key: "address_current", label: "Where you live now (city is enough)", bn: "বর্তমান ঠিকানা", hint: "You can practice with only the city." },
  { key: "address_moved_in", label: "When you moved there", bn: "কবে এসেছেন" },
  { key: "address_previous", label: "Where you lived before", bn: "আগের ঠিকানা" },
  { key: "mailing_same", label: "Mail comes to the same address? (yes/no)", bn: "চিঠি কি একই ঠিকানায় আসে?" },
  { key: "marital_status", label: "Marital status", bn: "বৈবাহিক অবস্থা" },
  { key: "children_under_18", label: "Number of children under 18", bn: "১৮ বছরের কম বয়সী সন্তান" },
  { key: "work_where", label: "Where you work now (or “not working”)", bn: "কোথায় কাজ করেন" },
  { key: "work_what", label: "What you do at work", bn: "কী কাজ করেন" },
  { key: "trips_5y", label: "Trips outside the U.S. in the last 5 years (number)", bn: "গত ৫ বছরে বিদেশ ভ্রমণ" },
  { key: "trip_last", label: "Most recent trip: country, leave date, return date", bn: "সর্বশেষ ভ্রমণ" },
  { key: "changes_since_filing", label: "Anything changed since you filed?", bn: "আবেদনের পর কিছু বদলেছে?" },
];

export function Facts({ back }: Props) {
  const [facts, setFacts] = useState(() => loadProgress().facts);
  const [custom, setCustom] = useState(() => loadProgress().customFacts);
  const [saved, setSaved] = useState(false);

  const save = () => {
    updateProgress((p) => ({ ...p, facts, customFacts: custom.filter((c) => c.label.trim() || c.value.trim()) }));
    setSaved(true);
  };
  const editCustom = (i: number, change: Partial<{ label: string; value: string }>) => {
    setSaved(false);
    setCustom(custom.map((c, k) => (k === i ? { ...c, ...change } : c)));
  };

  return (
    <main className="screen">
      <Header title="My application" back={back} />
      <p className="bn">আমার আবেদনের তথ্য</p>
      <div className="panel">
        <p>Fill in only what you want to practice. Check it against your filed N-400.</p>
        <p className="muted">
          Saved only on this phone. During a mock interview these answers are sent to the practice officer so it can check your answers.
          Do not enter ID numbers.
        </p>
      </div>
      {FACT_FIELDS.map((f) => (
        <label key={f.key} className="field">
          <span>{f.label}</span>
          <span className="bn small">{f.bn}</span>
          <input
            value={facts[f.key] ?? ""}
            onChange={(e) => {
              setSaved(false);
              setFacts({ ...facts, [f.key]: e.target.value });
            }}
            placeholder={f.hint}
          />
        </label>
      ))}
      <h3>More items from my application</h3>
      <p className="muted small">Add anything else from your N-400 you want the officer to ask about, like your spouse's name, your job title, or a trip.</p>
      {custom.map((c, i) => (
        <div key={i} className="panel">
          <input value={c.label} onChange={(e) => editCustom(i, { label: e.target.value })} placeholder="What it is (e.g. Spouse's name)" />
          <input value={c.value} onChange={(e) => editCustom(i, { value: e.target.value })} placeholder="Your answer" />
          <button className="link" onClick={() => { setSaved(false); setCustom(custom.filter((_, k) => k !== i)); }}>Remove</button>
        </div>
      ))}
      <button onClick={() => { setSaved(false); setCustom([...custom, { label: "", value: "" }]); }}>+ Add an item</button>
      <button className="primary" onClick={save}>{saved ? "Saved ✓" : "Save"}</button>
      <button onClick={() => { setFacts({}); setCustom([]); updateProgress((p) => ({ ...p, facts: {}, customFacts: [] })); }}>Delete all facts</button>
    </main>
  );
}
