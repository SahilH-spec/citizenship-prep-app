import sentences from "../../content/sentences.json";

export const readingSentences: string[] = sentences.reading;
export const writingSentences: string[] = sentences.writing;

export function pick<T>(list: T[], n: number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

const SMALL = new Set(["a", "an", "the", "of", "in", "on", "to", "for", "is", "are", "do", "does", "we", "and", "here", "be", "was", "has", "have"]);
const words = (s: string) =>
  s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);

/**
 * Compare a reading transcript to the sentence. Content words must be present;
 * small words and accent do not matter (USCIS reading criteria).
 */
export function checkReading(sentence: string, transcript: string) {
  const said = new Set(words(transcript).map((w) => w.replace(/'s$/, "")));
  const content = words(sentence).filter((w) => !SMALL.has(w));
  const missed = content.filter((w) => !said.has(w.replace(/'s$/, "")) && !(w === "u.s" && said.has("us")));
  return { passed: missed.length === 0, missed };
}
