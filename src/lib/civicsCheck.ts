/** Offline answer check, used only when Claude can't be reached. Lenient on spelling and small words. */
const SMALL = new Set(["the", "a", "an", "of", "and", "to", "in", "for", "is", "are", "was", "it", "they", "he", "she"]);
const norm = (s: string) =>
  s.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !SMALL.has(w));

function matchesOne(said: Set<string>, accepted: string) {
  const want = norm(accepted);
  if (!want.length) return false;
  const hit = want.filter((w) => said.has(w) || [...said].some((s) => s.length > 4 && (s.startsWith(w.slice(0, 5)) || w.startsWith(s.slice(0, 5)))));
  return hit.length / want.length >= 0.6;
}

export function localCivicsCheck(answer: string, accepted: string[], required = 1) {
  const said = new Set(norm(answer));
  const found = accepted.filter((a) => matchesOne(said, a)).length;
  return found >= required;
}
