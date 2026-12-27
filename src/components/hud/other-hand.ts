import { useRef, type Touch, type TouchEvent } from "react";

/** Whoever slides further than this, or stays longer, did not mean to tap. In pixels and milliseconds. */
const steady = 15; const brief = 600;

/**
 * A browser only makes a click of a finger that is alone on the screen. While one thumb rests on the stick, the other hand would tap in
 * vain on "Lanjut" and on every other button. Spread over the whole game, this makes clicks of its taps as well.
 */
export function useOtherHand() {
  /** Where and when each finger landed. */
  const landed = useRef(new Map<number, { x: number; y: number; at: number }>());
  /** One of them rests: a thumb on the stick, or a finger that has lain still for longer than a tap. Two that land together pinch the page, and mean nothing they lie on. */
  const rests = useRef(false);
  /** How many milliseconds a finger has lain where it landed. NaN once it has slid away. */
  function lain({ identifier, clientX, clientY }: Touch, now: number) {
    const from = landed.current.get(identifier);
    return from && Math.hypot(clientX - from.x, clientY - from.y) <= steady ? now - from.at : NaN;
  }
  return {
    onTouchStart({ touches, changedTouches, timeStamp }: TouchEvent) {
      if (touches.length < 2) landed.current.clear();
      for (const { identifier, clientX, clientY } of Array.from(changedTouches)) landed.current.set(identifier, { x: clientX, y: clientY, at: timeStamp });
      rests.current = touches.length > 1 && Array.from(touches).some((touch) => (touch.target as Element).closest(".game-pad") || lain(touch, timeStamp) > brief);
    },
    onTouchEnd(event: TouchEvent) {
      if (!rests.current) return;
      for (const touch of Array.from(event.changedTouches)) {
        const { target, clientX, clientY } = touch;
        // When two lift at the same moment, each of their buttons hears of both.
        if (target !== event.target || !(lain(touch, event.timeStamp) <= brief)) continue;
        if (event.cancelable) event.preventDefault();
        target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX, clientY }));
      }
    },
  };
}
