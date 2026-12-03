import { createContext, useContext, useState, type ReactNode } from "react";
import { loadProgress, updateProgress, type Settings } from "./storage";

interface Ctx extends Settings {
  set: (change: Partial<Settings>) => void;
}

const SettingsContext = createContext<Ctx | null>(null);

/** App-wide settings (name, Bangla help, interview date), saved on the phone. */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Settings>(() => loadProgress().settings);
  const set = (change: Partial<Settings>) => {
    const next = { ...s, ...change };
    setS(next);
    updateProgress((p) => ({ ...p, settings: next }));
  };
  return <SettingsContext.Provider value={{ ...s, set }}>{children}</SettingsContext.Provider>;
}

export function useSettings(): Ctx {
  const c = useContext(SettingsContext);
  if (!c) throw new Error("SettingsProvider missing");
  return c;
}
