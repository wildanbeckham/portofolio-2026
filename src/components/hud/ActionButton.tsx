import type { ReactNode } from "react";

/** A finger acts as soon as it lands, also while the other thumb is on the stick. No click may come on top of that, neither the browser's nor that of useOtherHand(). Mouse, keys and screen readers only make the click. */
export function ActionButton({ disabled, onAct, children }: { disabled: boolean; onAct: () => void; children: ReactNode }) {
  return <button type="button" disabled={disabled} onClick={onAct}
    onTouchStart={() => { if (!disabled) onAct(); }}
    onTouchEnd={(event) => { event.stopPropagation(); if (event.cancelable) event.preventDefault(); }}>{children}</button>;
}
