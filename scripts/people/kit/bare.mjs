import { clamp, color, fbm, hump, mix, noise, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { grain } from "./cloth.mjs";
import { averageLook } from "./skin.mjs";

/** Bare skin beyond head and forearms: a naked trunk with its shoulders, and paint on it. Bare feet are in feet.mjs. */

/**
 * Trunk, shoulders and arms down to the fingertips in one skin, for people with an open vest, a mantle on bare shoulders or
 * no shirt at all. It takes the place of the layer called "arms" from skinLayers, which it needs for the hands:
 *   const [head, arms] = skinLayers(figure, body, { tone }); figure.wear(head, bareTorso(room, arms, { tone }));
 *   low      where it ends below, hidden by belt or trousers. 1.3 leaves only shoulders and arms
 *   painted  (x, y, z) => 0..1, see bodyPaint; paint its colour
 */
export function bareTorso(room, arms, o = {}) {
  const { tone: hex = averageLook.tone, low = .985, painted = null, paint: colour = "#d3c8b2", hair = 0, triangles = 2700 } = o, { figure, body, unit } = room, { height, tall } = figure, far = body.wrist[0] + .2 * unit;
  const tone = color(hex), deep = shade(tint([...tone], [.35, .16, .1], .3), .74), flush = tint(shade([...tone], .95), [.7, .26, .18], .25), dark = color("#1d1511"), daub = color(colour);
  // The head brings neck and collar bones with it: a box of its own that is left open here, but for a finger's breadth that runs on a hair below it.
  const collar = (x, y) => Math.min(.114 * unit - Math.abs(x), y - tall(1.371)), end = (x, y) => tall(low) - y, under = (x, y) => .0008 * unit * smooth(-.011 * unit, -.006 * unit, collar(x, y));
  const skin = (x, y, z) => { const t = Math.min(body.torso(x, y, z), body.armUpper(x, y, z)) > .09 * unit ? 9 : smin(body.torso(x, y, z), body.armUpper(x, y, z), .045 * unit); return smin(t, arms.field(x, y, z), .008 * unit); };
  const down = room.fromBind(room.downArm);
  return {
    ...arms, name: "bare", weigh: room.weigh, triangles, cell: .0018 * unit, bounds: [[-far, Math.min(tall(low), arms.bounds[0][1]) - .01, -.2 * unit], [far, tall(1.5), .22 * unit]],
    field: (x, y, z) => { const d = skin(x, y, z); return Math.abs(d) > .03 * unit || Math.abs(x) > .3 * unit ? d : smax(d + under(x, y), Math.max(collar(x, y), end(x, y)), .001); },
    fine: skin, // shaded as if it went on, so no line shows where the head takes over
    paint(x, y, z, n, info) {
      const s = down(x, y, z), onArm = Math.abs(x) > .2 * unit && s > .2 ? smooth(.2, .25, s) : 0, h = height(y), ax = Math.abs(x) / unit;
      const c = shade([...tone], 1 + .1 * fbm(x * 40, y * 40, z * 40, 3));
      // Warm where blood is near the surface, darker in the furrow of the back and at the sides, hair on chest and belly.
      tint(c, flush, .35 * hump(h, 1.42, .08) * smooth(.1, .19, ax)); tint(c, deep, .3 * smooth(-.05, -.09, z / unit) * hump(ax, 0, .02));
      if (hair > 0 && z > 0) tint(c, dark, hair * .3 * (hump(ax, 0, .09) * hump(h, 1.31, .1) + hump(ax, 0, .02) * smooth(1.26, 1.2, h)) * smooth(.15, .6, noise(x * 380, y * 210, z * 380)));
      const own = onArm > 0 ? arms.paint(x, y, z, n, info) : c; for (let i = 0; i < 3; i++) c[i] = mix(c[i], own[i], onArm);
      return painted ? tint(c, daub, clamp(painted(x / unit, h, z / unit), 0, 1)) : c;
    },
    density: (x, y, z) => (Math.abs(x) > .3 * unit ? arms.density(x, y, z) : grain(z > 0 ? 2.8 : 4)),
  };
}

/**
 * Body paint put on with fingers: rings round the arms and strokes across the chest, worn thin in places. For the
 * `painted` option of bareTorso, or for `paint` of any skin.
 *   rings    [metres down the arm from the shoulder, width] each
 *   strokes  how many slanting strokes on either side of the breastbone
 */
export function bodyPaint(room, { rings = [[.085, .017], [.112, .008], [.345, .013], [.37, .013], [.395, .007]], strokes = 3, seed = 1 } = {}) {
  return (x, y, z) => {
    const s = room.downArm(x, y, z), ax = Math.abs(x), worn = smooth(-.55, .05, noise(x * 60 + seed, y * 60, z * 60) + .5 * noise(x * 210, y * 210, z * 210 + seed)); let on = 0;
    if (ax > .17 && s > .02) { const p = room.inArm(x, y, z), turn = Math.atan2(p[2], p[0]), at = s + .004 * noise(turn * 1.3, seed, x > 0 ? 2 : 8) + .0016 * noise(turn * 7, seed + 3, s * 30); for (const [m, w] of rings) on = Math.max(on, smooth(.5 * w + .0014, .5 * w - .0014, Math.abs(at - m))); }
    else if (z > 0) for (let i = 0; i < strokes; i++) { const along = (ax - .03) / .085, mid = 1.335 - i * .032 + .016 * along, wide = .0068 * Math.sqrt(clamp(4 * along * (1 - along), 0, 1)); on = Math.max(on, smooth(wide + .0014, wide - .0014, Math.abs(y - mid + .003 * noise(ax * 40, i + seed, x > 0 ? 1 : 5)))); }
    return on * worn * .92;
  };
}
