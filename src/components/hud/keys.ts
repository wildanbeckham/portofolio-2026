import { useEffect, useEffectEvent } from "react";

/** Form fields and open dialogs keep every key to themselves. */
const ownKeys = 'input, textarea, select, dialog, [role="textbox"]';

/** Enter and Space already press the button or link that has the focus. */
export function pressesControl(event: KeyboardEvent) {
  return (event.key === "Enter" || event.key === " ") && event.target instanceof HTMLElement && !!event.target.closest('button, a[href], [role="button"]');
}

/**
 * Game keys in lower case, while `on`. Return true for a key that was used: the browser then leaves
 * it alone, and so do the other listeners here. That way one press of E never does two things.
 */
export function useGameKeys(on: boolean, handle: (key: string, event: KeyboardEvent) => boolean) {
  const press = useEffectEvent((event: KeyboardEvent) => {
    const { target } = event;
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (target instanceof HTMLElement && (target.isContentEditable || target.closest(ownKeys))) return;
    if (handle(event.key.toLowerCase(), event)) event.preventDefault();
  });
  useEffect(() => {
    if (!on) return;
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [on]);
}
