import type { ReactNode } from "react";
import { useSettings } from "../lib/settings";

const paths: Record<string, ReactNode> = {
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  book: <><path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z" /><path d="M5 18a2 2 0 0 1 2-2h11" /></>,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  pencil: <><path d="M4 20l4-1 11-11-3-3L5 16z" /><path d="M14 6l3 3" /></>,
  chat: <path d="M4 12a8 8 0 1 1 3.5 6.6L4 20l1.3-3.6A8 8 0 0 1 4 12z" />,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  stop: <rect x="7" y="7" width="10" height="10" rx="2" />,
  speaker: <><path d="M4 10v4h4l5 4V6L8 10z" /><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /></>,
  repeat: <><path d="M4 12a8 8 0 0 1 14-5.3L20 9" /><path d="M20 4v5h-5" /><path d="M20 12a8 8 0 0 1-14 5.3L4 15" /><path d="M4 20v-5h5" /></>,
  timer: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  play: <path d="M7 5l12 7-12 7z" fill="currentColor" />,
  ear: <><path d="M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-6 0" /><path d="M10 9a2 2 0 0 1 4 0" /></>,
  file: <><path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4M9 12h6M9 16h6" /></>,
  check: <path d="M5 12l5 5 9-10" />,
};

export function Icon({ name, size = 24 }: { name: keyof typeof paths | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {paths[name]}
    </svg>
  );
}

/** EN / বাং switch. Bangla help shows on every screen while it is on. */
export function BanglaToggle({ compact = false }: { compact?: boolean }) {
  const { bangla, set } = useSettings();
  return (
    <div className={`langtoggle${compact ? " compact" : ""}`} role="group" aria-label="Bangla help">
      <button className={!bangla ? "on" : ""} aria-pressed={!bangla} onClick={() => set({ bangla: false })}>EN</button>
      <button className={bangla ? "on" : ""} aria-pressed={bangla} onClick={() => set({ bangla: true })}>বাং</button>
    </div>
  );
}

/** Screen header: back arrow, title, optional right-side link, and the Bangla switch. */
export function Header({ title, back, right }: { title: string; back?: () => void; right?: ReactNode }) {
  return (
    <header className="hdr">
      {back && (
        <button className="iconbtn" onClick={back} aria-label="Back">
          <Icon name="back" />
        </button>
      )}
      <h1>{title}</h1>
      <div className="hdr-right">
        {right}
        <BanglaToggle compact />
      </div>
    </header>
  );
}

/** Bangla text, shown only while Bangla help is on. */
export function Bn({ children, className = "" }: { children: ReactNode; className?: string }) {
  const { bangla } = useSettings();
  if (!bangla || !children) return null;
  return <p className={`bn ${className}`}>{children}</p>;
}

/** Progress bar with an optional pass-line marker (percent). */
export function Bar({ value, line }: { value: number; line?: number }) {
  return (
    <div className="bar">
      <div style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      {line !== undefined && <span className="mark" style={{ left: `${line}%` }} />}
    </div>
  );
}

export function Pill({ children, filled }: { children: ReactNode; filled?: boolean }) {
  return <span className={`pill${filled ? " filled" : ""}`}>{children}</span>;
}

/** The big round microphone button. */
export function MicButton({ live, onClick, label, disabled }: { live?: boolean; onClick: () => void; label: string; disabled?: boolean }) {
  return (
    <div className="micwrap">
      <button className={`mic${live ? " live" : ""}`} onClick={onClick} disabled={disabled} aria-label={label}>
        <Icon name={live ? "stop" : "mic"} size={36} />
      </button>
      <p className="muted center">{label}</p>
    </div>
  );
}

/** Two-or-more option switch, like Study / Test. */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.value} className={o.value === value ? "on" : ""} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Note shown while Bangla help is on, explaining the score rule. */
export function BanglaScoreNote() {
  const { bangla } = useSettings();
  if (!bangla) return null;
  return <p className="note">বাংলা সাহায্য চালু · Bangla help is on, so this counts half toward readiness.</p>;
}
