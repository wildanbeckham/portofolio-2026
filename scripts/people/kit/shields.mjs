import { color, clamp, dice, fbm, noise, shade, smooth, tint } from "./sdf.mjs";
import { hide } from "./cloth.mjs";
import { polish } from "./gear.mjs";
import { board, join, placed, ribbon, rim, star, turned } from "./parts.mjs";
import { held, piece, plank, settled } from "./props.mjs";

/** Shields: painted boards with a metal rim, scratched by use. A front faces +z, +y is up. */

/** Paint on boards: chipped at the rim, with scratches that show the wood. The back is bare wood. */
function painted({ hex, plan, lift, wood = "#7b5c3c", seed = 0, wear = 1, span = .3, field = null }) {
  const roll = dice(seed + 17), cuts = Array.from({ length: 13 }, () => { const a = -.95 + .5 * roll() + (roll() < .16 ? 1.5 : 0), l = .012 + .055 * roll() ** 1.6; return [(roll() * 2 - 1) * span * .8, (roll() * 2 - 1) * span * 1.2, Math.cos(a), Math.sin(a), l, .0006 + .0011 * roll()]; });
  const scratched = (x, y) => { let most = 0; for (const [u, v, c, s, l, w] of cuts) { const p = (x - u) * c + (y - v) * s, q = Math.abs((x - u) * -s + (y - v) * c); if (q < .006 && Math.abs(p) < l) most = Math.max(most, smooth(w * 1.8, w * .5, q / Math.sqrt(1 - (p / l) ** 2 + .001))); } return most; };
  const coat = color(hex), pale = shade([...coat], 1.45), bare = color("#a98a63"), dark = color("#241c15"), boards = plank(wood, { axis: "y", seed: seed + 3, wear: .3 });
  return (x, y, z, n, info) => {
    if (z - lift(x, y) < 0) return shade(boards(x, y, 0, n, info), .8);
    const c = shade([...coat], 1 + .16 * fbm(x * 14 + seed, y * 14, 2, 3) + .06 * noise(x * 90, y * 90, seed)), d = plan(x, y); field?.(c, x, y);
    tint(c, pale, .16 * smooth(.1, .4, noise(x * 9 + seed, y * 9, 6)) * wear);
    tint(c, bare, clamp(wear * (.9 * scratched(x, y) + .85 * smooth(.62, .74, noise(x * 70 + seed, y * 70, 3) * .8 + .62 * smooth(-.045, -.012, d) + .12 * info.edge)), 0, 1));
    return tint(c, dark, .4 * info.hollow);
  };
}
/**
 * How a shield sits on the arm. The game straps it to the forearm, whose hand points along -x on the left and +x on the
 * right; seen from there the elbow is 15 cm behind and the upper arm climbs past the rear edge. So the board is moved
 * towards the hand and its top leans away from the shoulder. That also makes a raised arm carry it upright.
 */
const onArm = (side, shift = .085) => ({ at: [-side * shift, -.02, .012], turn: [.34, 0, 0] });
/** Two leather loops on the back: a broad one round the forearm, a narrow one in the fist. */
const enarmes = (side, lift, shift = .085) => join(...[[.055, .056, -.118, .017], [-.171, .062, -.094, .0105]].map(([x, high, deep, wide]) => { const back = (y) => .006 + lift(x + shift, y + .02) + .35 * y; return ribbon([[side * x, -high * 1.25, back(-high * 1.25)], [side * x, -high, back(-high) * .5 + deep * .5], [side * x, 0, deep], [side * x, high, back(high) * .5 + deep * .5], [side * x, high * 1.25, back(high * 1.25)]], { wide, thick: .0019, across: [1, 0, 0], stations: 7 }); }));

/**
 * A kite shield strapped to the forearm: azure with a gold rim and the order's golden sun. 88 cm high. `hex` is the
 * paint, `metal` rim and sun; `quarter` a second colour for two of its quarters. For the paladin.
 */
export function kiteShield({ hand = "left", hex = "#35608a", metal = "#c79a45", quarter = null, size = 1, seed = 0 } = {}) {
  const grip = held(hand, "shield", { below: .54 * size, above: .34 * size }), rows = [[.335, .012], [.318, .108], [.272, .178], [.19, .229], [.07, .245], [-.08, .229], [-.23, .184], [-.36, .124], [-.47, .062], [-.535, .003]];
  const lift = (u, v) => .012 - 1.15 * u * u - .16 * v * v, face = board(rows, -.005, .005, { lift }), other = quarter && color(quarter), y = .085;
  const steel = polish(metal, { dirty: .7, bright: 1.3 });
  return {
    ...grip, layers: (room, bone = grip.bone, place = onArm(grip.side)) => [
      piece(room, { name: "shield", bone, place, size, surface: "leather", part: face, mm: 2.2, paint: painted({ hex, ...face, seed, field: other && ((c, u, v) => tint(c, other, smooth(-.002, .002, u * (v - y)))) }) }),
      piece(room, { name: "shield rim", bone, place, size, surface: "gold", mm: 1.7, paint: steel, part: join(rim(face, rows, -.0085, .0095, { wide: .0125, over: .0035 }), placed(star(.085, { high: .006 }), { at: [0, y, lift(0, y) + .005] }), turned([[-.002, .026], [.007, .0255], [.0155, .019], [.0205, .009], [.0215, 0]], { axis: "z", at: [0, y, lift(0, y) + .006], sides: 10 })) }),
      piece(room, { name: "shield straps", bone, size, surface: "leather", part: enarmes(grip.side, lift), reach: .009, paint: hide("#4b301d", { scuff: .4, seed: 9 }), mm: 2.6 }),
    ],
  };
}

/** The three parts of a round shield of radius `r`, a shallow dome of boards with a steel rim and a boss. */
function roundParts(r, { boss = true, sun = false } = {}) {
  const dome = .1 * r / .27, lift = (u, v) => -dome * (u * u + v * v) / (r * r) * .55 + .016, rows = [-1, -.94, -.78, -.5, -.17, .17, .5, .78, .94, 1].map((t) => [t * r, Math.sqrt(Math.max(1 - t * t, 0)) * r + (Math.abs(t) === 1 ? .004 : 0)]);
  const face = board(rows, -.0045, .0045, { columns: 6, lift }), disc = { plan: (u, v) => Math.hypot(u, v) - r, lift };
  const nails = Array.from({ length: 4 }, (_, i) => { const a = (i + .5) * Math.PI / 2, u = Math.sin(a) * r * .33, v = Math.cos(a) * r * .33; return turned([[-.001, .0058], [.0032, .0042], [.0045, 0]], { axis: "z", at: [u, v, lift(u, v) + .0045], sides: 5 }); });
  return { face: { ...face, ...disc }, metal: join(rim(disc, rows, -.0075, .008, { wide: .011, over: .003, stations: 28 }), sun && placed(star(r * .62, { points: 8, inner: .4, high: .004 }), { at: [0, 0, lift(0, 0) + .001] }), boss && turned([[0, r * .27], [.003, r * .262], [.0045, r * .2], [.016, r * .185], [.029, r * .13], [.036, r * .06], [.0375, 0]], { axis: "z", at: [0, 0, lift(0, 0) + .0035], sides: 12 }), ...boss ? nails : []), lift };
}
const roundLayers = (room, r, { name = "round shield", bone, place, size, hex, metal, quarter, sun, seed = 0, straps = 0 }) => {
  const { face, metal: iron, lift } = roundParts(r, { sun }), other = quarter && color(quarter);
  return [
    piece(room, { name, bone, place, size, surface: "leather", part: face, mm: 2.4, paint: painted({ hex, ...face, seed, wear: 1.15, field: (c, u, v) => { if (other) tint(c, other, smooth(-.002, .002, u * v)); shade(c, 1 - .35 * smooth(.0035, .0012, Math.abs(((u / .062 + 100.5) % 1) - .5) * .062)); } }) }),
    piece(room, { name: `${name} metal`, bone, place, size, surface: "steel", part: iron, paint: polish(metal, { dirty: .9, bright: 1.4 }), mm: 1.8 }),
    straps && piece(room, { name: `${name} straps`, bone, size, surface: "leather", part: enarmes(straps, lift, .095), reach: .009, paint: hide("#4b301d", { scuff: .4, seed: 9 }), mm: 2.6 }),
  ].filter(Boolean);
};
/**
 * A small round shield carried on the back. It lies on whatever is in `on` (pass the layers of cape, tunic, quiver
 * strap) and rides on the chest, so a cape under it needs `pinnedCape`. `y` is the height of its middle, `lean` how far
 * its top tips towards the neck, `roll` turns it. `off` hangs it so many metres further from the back, for a cape that
 * swings below its rim. Add a `strap` from gear.mjs to carry it. For traveler and squire.
 */
export function backShield(room, { r = .235, hex = "#8a2f2a", metal = "#9aa0a4", quarter = null, sun = false, y = 1.27, x = 0, lean = .1, roll = .35, off = 0, on = [], under = on, size = 1 } = {}) {
  const { lift } = roundParts(r), points = [[0, 0, lift(0, 0) - .006], ...[.35, .7, .97].flatMap((k) => Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2, u = Math.sin(a) * r * k, v = Math.cos(a) * r * k; return [u, v, lift(u, v) - .0085]; }))];
  const place = settled(room, { bone: "chest", at: [x, y - 1.23, -.2], turn: [lean, Math.PI, roll], way: [0, 0, 1], points, under, gap: .0015 + off, size });
  return roundLayers(room, r, { bone: "chest", place, size, hex, metal, quarter, sun });
}
/** Cape bones of which the first `stiff` are held by something that lies on them, such as a shield or a quiver. */
export const pinnedCape = (bones, stiff = 1) => bones.map((bone, i) => (i < stiff && bone.spring ? { ...bone, spring: { ...bone.spring, stiffness: 3, drag: .4 } } : bone));

