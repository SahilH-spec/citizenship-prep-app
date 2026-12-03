/**
 * Bangla help for content that has no Bangla in the content pack (civics questions, officer lines).
 * Claude translates on first use; results are cached on the phone so each text is translated once.
 */
import { useEffect, useState } from "react";
import { translate } from "./api";

const KEY = "citizenship-prep:bn:v1";
let cache: Record<string, string> = {};
try {
  cache = JSON.parse(localStorage.getItem(KEY) ?? "{}");
} catch {
  cache = {};
}
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage full or blocked: keep in memory */
  }
};

export const cachedBn = (text: string) => cache[text];

/** Translate texts (and optionally explain a civics answer). Returns cached values when possible. */
export async function toBangla(texts: string[], explain?: { question: string; answer: string }) {
  const explainKey = explain ? `explain::${explain.question}` : "";
  const missing = texts.filter((t) => t && !cache[t]);
  if (missing.length || (explain && !cache[explainKey])) {
    const r = await translate(missing, explain);
    missing.forEach((t, i) => r.bn[i] && (cache[t] = r.bn[i]));
    if (explain && r.explain_bn) cache[explainKey] = r.explain_bn;
    save();
  }
  return { bn: texts.map((t) => cache[t] ?? ""), explain_bn: explain ? cache[explainKey] ?? "" : "" };
}

/** React hook: Bangla for the given texts while `on` is true. Empty strings until loaded or if it fails. */
export function useBangla(on: boolean, texts: string[], explain?: { question: string; answer: string }) {
  const key = texts.join("\u0001") + (explain ? `\u0002${explain.question}` : "");
  const [out, setOut] = useState<{ bn: string[]; explain_bn: string; failed?: boolean }>(() => ({
    bn: texts.map((t) => cache[t] ?? ""),
    explain_bn: explain ? cache[`explain::${explain.question}`] ?? "" : "",
  }));
  useEffect(() => {
    let live = true;
    setOut({ bn: texts.map((t) => cache[t] ?? ""), explain_bn: explain ? cache[`explain::${explain.question}`] ?? "" : "" });
    if (!on) return;
    toBangla(texts, explain).then(
      (r) => live && setOut(r),
      () => live && setOut((o) => ({ ...o, failed: true })),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, key]);
  return out;
}
