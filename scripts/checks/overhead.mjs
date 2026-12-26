// What floats above the world gives way to the visitor: he is never hidden behind a label, and a line stays inside the picture.
import assert from "node:assert/strict";
import { Visitor } from "./visitor.mjs";

/** Looks at every speech bubble on every frame, and keeps what is wrong with it. Runs in the page. */
function overhear() {
  const heard = window.heard = { lines: 0, wrong: [] };
  const speaking = new Set();
  const look = () => {
    for (const bubble of document.querySelectorAll(".world-bubbles p")) {
      if (bubble.dataset.on !== "true") { speaking.delete(bubble); continue; }
      if (!speaking.has(bubble)) { speaking.add(bubble); heard.lines++; }
      const { left, right, width } = bubble.getBoundingClientRect();
      const tail = width / 2 - (parseFloat(bubble.style.getPropertyValue("--aside")) || 0);
      if (left < 0 || right > innerWidth) heard.wrong.push(`"${bubble.textContent}" hangs over the edge: ${left.toFixed()} to ${right.toFixed()}`);
      if (tail < 12 || tail > width - 12) heard.wrong.push(`"${bubble.textContent}" has lost its tail: ${tail.toFixed()} of ${width.toFixed()}`);
    }
    requestAnimationFrame(look);
  };
  look();
}

export async function overhead(stage) {
  const walk = async ({ map, station, front, behind, past }, size) => {
    const visitor = await Visitor.arrive(stage, { map, ...size });
    await visitor.page.evaluate(overhear);
    const label = visitor.page.locator(".world-portal-labels button").filter({ hasText: station });
    await visitor.walk(front, { within: .7 });
    await label.waitFor({ state: "visible", timeout: 5000 });
    await visitor.walk(behind, { within: .7 });
    await label.waitFor({ state: "hidden", timeout: 5000 });
    await visitor.walk(front, { within: .7 });
    await label.waitFor({ state: "visible", timeout: 5000 });
    for (const point of past) await visitor.walk(point, { within: .7 });
    const { lines, wrong } = await visitor.page.evaluate(() => window.heard);
    assert.ok(lines > 0, `Somebody has said something, ${map}`);
    assert.deepEqual(wrong.slice(0, 5), [], `Every line stays inside the picture, ${map}`);
    await visitor.leave();
  };
  await Promise.all([
    walk({ map: "swamp", station: "ALTAR", front: { x: -1.6, z: 2.8 }, behind: { x: -1.4, z: -4.4 }, past: [{ x: -3.4, z: -1.6 }, { x: 3.4, z: -1.8 }] }, { width: 390, height: 844, touch: true }),
    walk({ map: "meadow", station: "KSATRIA", front: { x: -1.2, z: 3.4 }, behind: { x: -3, z: -7.6 }, past: [{ x: 6, z: 1 }, { x: 8.6, z: 1.4 }] }, { width: 1440, height: 900 }),
  ]);
}
