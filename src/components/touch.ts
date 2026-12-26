export const isTouch = () => window.matchMedia("(hover: none) and (pointer: coarse)").matches;
/** Nobody presses E on a touch screen: there the button beside the arrows has a name. */
export function nameKey(text: string) {
  return isTouch() ? text.replace(/\bE( atau Interaksi)?\b/g, "Interaksi") : text;
}
