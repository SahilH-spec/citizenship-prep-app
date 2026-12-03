import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

export interface WritingPadHandle {
  clear: () => void;
  isEmpty: () => boolean;
  toDataURL: () => string;
}

/** A finger/stylus writing area. Exports a white-background PNG for grading. */
export const WritingPad = forwardRef<WritingPadHandle>(function WritingPad(_, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = useRef(false);

  const reset = () => {
    const c = canvas.current!;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.clientWidth * ratio;
    c.height = c.clientHeight * ratio;
    const ctx = c.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.clientWidth, c.clientHeight);
    // Guide lines like lined paper
    ctx.strokeStyle = "#E6E6E6";
    ctx.lineWidth = 1;
    for (let y = 60; y < c.clientHeight; y += 60) {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(c.clientWidth - 8, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    drawn.current = false;
  };

  useEffect(reset, []);

  useImperativeHandle(ref, () => ({
    clear: reset,
    isEmpty: () => !drawn.current,
    toDataURL: () => canvas.current!.toDataURL("image/png"),
  }));

  useEffect(() => {
    const c = canvas.current!;
    const ctx = c.getContext("2d")!;
    let down = false;
    const pos = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top] as const;
    };
    const onDown = (e: PointerEvent) => {
      down = true;
      c.setPointerCapture(e.pointerId);
      const [x, y] = pos(e);
      ctx.beginPath();
      ctx.moveTo(x, y);
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const [x, y] = pos(e);
      ctx.lineTo(x, y);
      ctx.stroke();
      drawn.current = true;
    };
    const onUp = () => (down = false);
    c.addEventListener("pointerdown", onDown);
    c.addEventListener("pointermove", onMove);
    c.addEventListener("pointerup", onUp);
    c.addEventListener("pointercancel", onUp);
    return () => {
      c.removeEventListener("pointerdown", onDown);
      c.removeEventListener("pointermove", onMove);
      c.removeEventListener("pointerup", onUp);
      c.removeEventListener("pointercancel", onUp);
    };
  }, []);

  return <canvas ref={canvas} className="pad" aria-label="Writing area" />;
});
