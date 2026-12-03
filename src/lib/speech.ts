/** Read text aloud with the phone's built-in voice (free, no API). */
export function speak(text: string, rate = 0.9, onEnd?: () => void) {
  if (!("speechSynthesis" in window)) {
    onEnd?.();
    return;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = rate;
  if (onEnd) u.onend = u.onerror = () => onEnd();
  window.speechSynthesis.speak(u);
}
