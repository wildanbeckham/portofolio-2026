import { useEffect, useRef, useState, type PointerEvent } from "react";

/**
 * What the arrows are on a laptop. The knob follows the thumb, which may slide far beyond the ring, and he walks the same way:
 * at a stroll while it leans a little, at a run before it reaches the rim.
 */
export function Stick({ disabled, onLean }: { disabled: boolean; onLean: (x: number, y: number) => void }) {
  const ring = useRef<HTMLDivElement>(null);
  const thumb = useRef<number | null>(null);
  /** Which way it leaned when he last walked. */
  const last = useRef({ x: 0, y: 0 });
  const [knob, setKnob] = useState<{ x: number; y: number } | null>(null);

  // To the browser a thumb that lets go while it still moves has thrown the page, and the next tap, wherever it lands, only stops that.
  // It keeps out of it when the touch is refused, which React's own handler cannot do: it only listens passively.
  useEffect(() => {
    const { current } = ring;
    const refuse = (event: TouchEvent) => event.preventDefault();
    current?.addEventListener("touchstart", refuse, { passive: false });
    return () => current?.removeEventListener("touchstart", refuse);
  }, []);

  function lean(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerId !== thumb.current) return;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const [x, y] = [event.clientX - left - width / 2, event.clientY - top - height / 2];
    const away = Math.hypot(x, y) || 1;
    const far = Math.min(away / (width * .3), 1);
    setKnob({ x: x / away * far, y: y / away * far });
    // Nobody hits the exact middle, so there he still stands. Coming back to it the thumb slips a little too far, which must not turn him round.
    const slipped = last.current.x * x + last.current.y * y < 0;
    const effort = far < (slipped ? .35 : .2) ? 0 : Math.min(.3 + (far - .2) * 1.3, 1);
    if (effort) last.current = { x, y };
    onLean(x / away * effort, y / away * effort);
  }
  return <div ref={ring} className="game-stick" aria-hidden="true" data-off={disabled} data-held={knob !== null && !disabled}
    onPointerDown={(event) => {
      if (thumb.current !== null) return;
      thumb.current = event.pointerId;
      last.current = { x: 0, y: 0 };
      event.currentTarget.setPointerCapture(event.pointerId);
      lean(event);
    }}
    onPointerMove={lean}
    // However the touch ends: lifted, taken over by the system, or the page has gone.
    onLostPointerCapture={(event) => {
      if (event.pointerId !== thumb.current) return;
      thumb.current = null;
      setKnob(null);
      onLean(0, 0);
    }}><span style={knob && !disabled ? { translate: `${knob.x * 70}% ${knob.y * 70}%` } : undefined} /></div>;
}
