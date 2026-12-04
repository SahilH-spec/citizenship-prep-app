/**
 * Microphone recording, one answer at a time.
 *
 * The mic is opened fresh for each answer and closed as soon as the answer is recorded.
 * Keeping it open while the officer's voice plays made Android Chrome switch the phone into
 * "call" audio mode and hand later recordings a muted or silent mic, so every answer after the
 * first came back as "no audio". It also moved the officer's voice to the quiet earpiece speaker.
 * Echo cancellation is off because nothing plays while she answers, and on Android it is what turns on
 * "call" mode. The browser remembers the permission, so it asks only once.
 */
/** Options for hands-free answers: the recording ends by itself when she stops talking. */
export interface AutoStop {
  /** Quiet time after speech that counts as "finished", in ms. */
  silenceMs: number;
  /** Give up if no speech starts within this time, in ms. */
  noSpeechMs: number;
  /** Longest answer, in ms. */
  maxMs: number;
  /** Called once when the answer is over (spoke = false if she never started talking). */
  onEnd: (spoke: boolean) => void;
}

let ctx: AudioContext | null = null;
/** Call from a tap (the Start button), so the phone lets the app measure the mic level later. */
export function unlockMicLevel() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") ctx.resume().catch(() => undefined);
  } catch {
    ctx = null;
  }
}

export class Recorder {
  private stopWatch: (() => void) | null = null;
  private rec: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private startedAt = 0;
  /** How long the last finished recording was, in milliseconds. */
  lastMs = 0;

  get recording() {
    return this.rec?.state === "recording";
  }

  async start(auto?: AutoStop) {
    this.cancel();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
    this.stream = stream;
    const rec = new MediaRecorder(stream);
    // Chunks belong to this recording only, so a late chunk from an old recording can never mix in.
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    (rec as MediaRecorder & { chunks?: Blob[] }).chunks = chunks;
    this.rec = rec;
    this.startedAt = Date.now();
    // Deliver data every second, so a long answer is never lost if the final chunk is late.
    rec.start(1000);
    if (auto) this.watch(stream, auto);
  }

  /**
   * Listens to the mic level. Speech = level clearly above the room's background noise.
   * After speech, a quiet stretch of `silenceMs` ends the answer. If level can't be measured,
   * nothing happens and she taps Done instead.
   */
  private watch(stream: MediaStream, auto: AutoStop) {
    if (!ctx) unlockMicLevel();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => undefined);
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    const t0 = Date.now();
    let floor = 0.01; // background noise estimate
    let voiced = 0; // ms of speech heard so far
    let lastVoice = 0;
    let ended = false;
    const end = (spoke: boolean) => {
      if (ended) return;
      ended = true;
      this.stopWatch?.();
      auto.onEnd(spoke);
    };
    const timer = setInterval(() => {
      if (ctx?.state !== "running") return;
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length);
      const now = Date.now();
      const loud = rms > Math.max(0.02, floor * 3);
      if (loud) {
        voiced += 100;
        lastVoice = now;
      } else {
        floor = floor * 0.95 + rms * 0.05; // follow the room noise slowly
      }
      const spoke = voiced >= 300;
      if (spoke && now - lastVoice >= auto.silenceMs) end(true);
      else if (!spoke && now - t0 >= auto.noSpeechMs) end(false);
      else if (now - t0 >= auto.maxMs) end(spoke);
    }, 100);
    this.stopWatch = () => {
      clearInterval(timer);
      try {
        src.disconnect();
      } catch {
        /* already gone */
      }
      this.stopWatch = null;
    };
  }

  /** Finish the answer and turn the mic off. Resolves with the audio (empty if nothing was recorded). */
  stop(): Promise<Blob> {
    this.stopWatch?.();
    const rec = this.rec as (MediaRecorder & { chunks?: Blob[] }) | null;
    this.rec = null;
    const stream = this.stream;
    this.stream = null;
    this.lastMs = this.startedAt ? Date.now() - this.startedAt : 0;
    return new Promise((resolve) => {
      const done = () => {
        stream?.getTracks().forEach((t) => t.stop());
        resolve(new Blob(rec?.chunks ?? [], { type: rec?.mimeType || "audio/webm" }));
      };
      if (!rec || rec.state === "inactive") return done();
      rec.onstop = done;
      rec.stop();
    });
  }

  /** Throw away a recording in progress and turn the mic off. */
  cancel() {
    this.stopWatch?.();
    const rec = this.rec;
    this.rec = null;
    if (rec && rec.state !== "inactive") {
      rec.ondataavailable = null;
      rec.onstop = null;
      rec.stop();
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }

  /** Turn the microphone off. */
  release() {
    this.cancel();
  }
}
