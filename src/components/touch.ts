/** The same question as in globals.css and hud.css. Some phones claim that a finger can hover, so nobody asks about that. */
export const isTouch = () => window.matchMedia("(pointer: coarse)").matches;
/** Nobody presses E on a touch screen: there the button across from the stick has a name. */
export function nameKey(text: string) {
  return isTouch() ? text.replace(/\bE( atau Interaksi)?\b/g, "Interaksi") : text;
}
