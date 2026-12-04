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
export class Recorder {
  private rec: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private startedAt = 0;
  /** How long the last finished recording was, in milliseconds. */
  lastMs = 0;

  get recording() {
    return this.rec?.state === "recording";
  }

  async start() {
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
  }

  /** Finish the answer and turn the mic off. Resolves with the audio (empty if nothing was recorded). */
  stop(): Promise<Blob> {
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
