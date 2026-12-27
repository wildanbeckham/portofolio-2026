// Does everything on the screen have a place of its own?
import assert from "node:assert/strict";

export const sizes = [[320, 740], [390, 844], [768, 900], [1024, 768], [1440, 900], [1366, 625], [844, 390], [667, 375]];

/** All parts of the HUD that can be seen right now, as named boxes. Runs in the page. */
function visibleBoxes() {
  const parts = {
    name: ".world-header h1", tool: ".world-tools button", objective: ".world-objective", tracker: ".quest-tracker", notice: ".notice", label: ".world-portal-labels button",
    hint: ".game-hint", arrow: ".game-dpad button", stick: ".game-stick", instructions: ".game-instructions", action: ".game-action-buttons button", panel: ".hud-bubble", menu: ".world-shortcuts", pause: ".game-pause-label",
  };
  return Object.entries(parts).flatMap(([name, selector]) => Array.from(document.querySelectorAll(selector))
    .filter((node) => node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && node.getClientRects().length)
    .map((node) => { const { left, top, right, bottom } = node.getBoundingClientRect(); return { name, left, top, right, bottom }; }));
}
const show = ({ name, left, top, right, bottom }) => `${name} ${[left, top, right, bottom].map(Math.round)}`;

/** Nothing hangs over an edge, nothing lies on top of something else, and nothing makes the page scroll. Returns what there is to see. */
export async function expectRoom(page, about) {
  // Whatever is fading in or out gets there first, however long a busy machine takes for it.
  await page.waitForFunction(() => document.getAnimations().every((motion) => !(motion instanceof CSSTransition) || motion.playState !== "running"));
  const boxes = await page.evaluate(visibleBoxes);
  const { width, height } = page.viewportSize();
  for (const [index, box] of boxes.entries()) {
    assert.ok(box.left >= -.5 && box.top >= -.5 && box.right <= width + .5 && box.bottom <= height + .5, `Inside the screen, ${about}: ${show(box)}`);
    for (const other of boxes.slice(index + 1)) {
      const [x, y] = [Math.min(box.right, other.right) - Math.max(box.left, other.left), Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top)];
      assert.ok(x <= 1 || y <= 1, `Nothing overlaps, ${about}: ${show(box)} and ${show(other)}`);
    }
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), `Nothing scrolls, ${about}`);
  return boxes.map(({ name }) => name);
}
