import { clamp, color, mix, noise, shade, smax, smooth, tint } from "./sdf.mjs";
import { hide } from "./cloth.mjs";
import { polish } from "./gear.mjs";
import { beam, bent, cut, join, part, placed, ring, skinned, turned } from "./parts.mjs";
import { held, piece, timber, wound } from "./props.mjs";

/** Blades and poles. Every blade has two faces, two bevels and a fuller, so its edges catch the light. */

/** Clean steel: brushed along the blade, a little stained, bright along both edges. `wide(y)` is half the width there. */
function bladeSteel({ steel = "#c3c9cf", wide, seed = 0, dirty = .5, stain = .3, earth = null }) {
  const bright = polish(steel, { grime: "#5a5148", dirty, seed, bright: 1.15 }), edge = tint(color(steel), [1, 1, 1], .65), old = tint(color(steel), color("#4c453d"), .6), soil = color("#3d3020");
  return (x, y, z, n, info) => {
    const c = bright(x, y, z, n, info), w = wide(y);
    shade(c, 1 + .07 * noise(x * 60, y * 9 + seed, z * 420));
    tint(c, old, stain * smooth(.12, .5, noise(x * 30, y * 14 + seed, z * 60)));
    tint(c, edge, .7 * smooth(.0055, .001, w - Math.abs(z)));
    return earth === null ? c : tint(c, soil, .92 * smooth(.05, -.01, y - earth + .02 * noise(x * 40, y * 40, z * 60)));
  };
}
/**
 * A double-edged blade along +y from `from` to `to`. `rows` are [share of its length, half width], `fuller` the share
 * of the length its groove runs. The flat of it faces x, the edges face z.
 */
function doubleEdged({ from, to, rows, thick = .0028, fuller = .62, groove = .0075, bevel = .0105 }) {
  const long = to - from, wide = (y) => {
    const t = clamp((y - from) / long, 0, 1); let i = 0; while (i < rows.length - 2 && t > rows[i + 1][0]) i++;
    return mix(rows[i][1], rows[i + 1][1], clamp((t - rows[i][0]) / (rows[i + 1][0] - rows[i][0]), 0, 1));
  };
  const field = (x, y, z) => {
    const t = clamp((y - from) / long, 0, 1), w = wide(y), h = thick * mix(1.1, .62, t), ax = Math.abs(x), az = Math.abs(z);
    // From the flat down to the edge, which stays a little blunt: a knife's edge would show as teeth in the texture.
    const side = Math.min(bevel, w * .62), blunt = Math.min(.0009, h * .45), l = Math.hypot(side, h - blunt);
    const hollow = fuller ? .0013 * smooth(fuller + .02, fuller - .06, t) * Math.max(1 - (az / groove) ** 2, 0) : 0;
    const d = smax(ax - h + hollow, ((ax - blunt) * side + (az - w) * (h - blunt)) / l, .0004);
    return smax(d, from - y, .001);
  };
  // Six corners all the way down: two edges and the four lines where the bevels begin.
  const mesh = skinned([0, ...rows.slice(1, -1).flatMap(([t], i) => (i ? [t] : [t * .5, t])), 1].map((t) => {
    const y = from + t * long, w = wide(y), h = thick * mix(1.1, .62, t), side = Math.min(bevel, w * .62);
    return t === 1 ? Array.from({ length: 6 }, () => [0, y, 0]) : [[0, y, w], [h, y, w - side], [h, y, side - w], [0, y, -w], [-h, y, side - w], [-h, y, w - side]];
  }));
  return { part: part(field, mesh), wide };
}
/** Leather wound round a wooden grip from `a` to `b` along y, a little waisted. `r` is half its width. */
function windings(a, b, { r = .0135, waist = .1, pitch = .0085, sides = 8 } = {}) {
  const at = (y) => r * (1 + waist * Math.cos(clamp((y - a) / (b - a), 0, 1) * Math.PI * 2));
  return part((x, y, z) => smax((Math.hypot(x / .84, z) - at(y)) * .86 - .0009 * wound(y, Math.atan2(z, x), pitch), Math.max(a - y, y - b), .001),
    skinned([a, mix(a, b, .28), mix(a, b, .72), b].map((y) => ring(y, at(y) * .88, at(y) * 1.05, sides))));
}
/** A crossguard at height `y`, `half` wide to each side: slim in the middle of its arms, flared at the ends, bent by `bend` metres towards the blade. */
const crossguard = ({ y, half, bend = .01, thin = .0055, wide = .0095, end = .0092 }) => beam([-1, -.8, -.45, -.13, .13, .45, .8, 1].map((t) => { const a = Math.abs(t); return [t * half, a < .2 ? .0105 : mix(.0088, .0058, smooth(.2, 1, a)), a < .2 ? wide * .82 : mix(thin, end, smooth(.55, 1, a)), 0, y + bend * a * a]; }), { axis: "z", round: .0014 });
/** A wheel pommel with a raised button on both faces and the peened end of the tang underneath. */
const wheel = (y, r = .0245) => join(turned([[-.0148, 0], [-.0142, .0065], [-.0098, .0092], [-.0098, r * .72], [-.0072, r], [.0072, r], [.0098, r * .72], [.0098, .0092], [.0142, .0065], [.0148, 0]], { axis: "x", at: [0, y, 0], sides: 12 }), turned([[y - r - .009, .003], [y - r - .0045, .0062], [y - r + .003, .0062]], { sides: 6 }));

/** The three layers of any sword: blade, hilt, grip. `made` = { blade, metal, grip }: parts, or null for what is not there. */
const swordLayers = (room, made, { name = "sword", bone, size, place, steel, metal, hex, bladePaint = {}, metalPaint = {} }) => [
  made.blade && piece(room, { name: `${name} blade`, bone, size, place, surface: "steel", part: made.blade.part, paint: bladeSteel({ steel, wide: made.blade.wide, ...bladePaint }), mm: 1.7 }),
  piece(room, { name: `${name} hilt`, bone, size, place, surface: metalPaint.surface ?? "steel", part: made.metal, paint: polish(metal, { dirty: .8, bright: 1.35, ...metalPaint }), mm: 1.5 }),
  piece(room, { name: `${name} grip`, bone, size, place, surface: "leather", part: made.grip, paint: hide(hex, { scuff: .22, seed: 3 }), mm: 1.5 }),
].filter(Boolean);

const armingParts = () => ({
  blade: doubleEdged({ from: .06, to: .855, rows: [[0, .0245], [.55, .0205], [.86, .0155], [.955, .009], [1, .0004]] }),
  metal: join(crossguard({ y: .0585, half: .099 }), wheel(-.0785)), grip: windings(-.0565, .0545),
});
/**
 * The knight's everyday sword, 95 cm, for one hand: guard with flared ends, wheel pommel, leather grip. `hex` is the
 * leather, `metal` guard and pommel, `steel` the blade. For the traveler of the meadow and anyone with a shield.
 */
export function armingSword({ hand = "right", hex = "#4a2d1c", metal = "#8d8f92", steel = "#c3c9cf", size = 1 } = {}) {
  const grip = held(hand, "sword", { below: .11 * size, above: .86 * size });
  return { ...grip, layers: (room, bone = grip.bone) => swordLayers(room, armingParts(), { bone, size, hex, metal, steel }) };
}

/** Guard and pommel of a rich longsword: diamond ends, a collar where the blade begins, a pear-shaped pommel, a ring round the grip. */
const richHilt = (low) => join(
  crossguard({ y: .068, half: .108, bend: .006, thin: .0052, wide: .0105, end: .0062 }), turned([[-.0085, .0], [-.0085, .0062], [0, .0115], [.0085, .0062], [.0085, 0]], { axis: "z", at: [0, .074, .108], sides: 4 }), turned([[-.0085, 0], [-.0085, .0062], [0, .0115], [.0085, .0062], [.0085, 0]], { axis: "z", at: [0, .074, -.108], sides: 4 }),
  beam([[.0705, .0062, .0225], [.098, .0044, .0135], [.108, .0034, .003]], { axis: "y", round: .001 }),
  turned([[low - .062, .004], [low - .058, .0085], [low - .054, .0105], [low - .047, .0165], [low - .031, .0205], [low - .015, .0165], [low - .004, .0115], [low + .002, .0135], [low + .005, .0135]], { sides: 10 }),
  turned([[-.0575, .0158], [-.055, .0172], [-.05, .0172], [-.0475, .0158]], { sides: 10 }),
);
/**
 * A knight's longsword, 1.2 m, for one hand or two: dark steel with a gold hilt. The right hand sits under the
 * guard. For the knight.
 */
export function longsword({ hand = "right", hex = "#3a1d1c", metal = "#b98e45", steel = "#96a1aa", size = 1 } = {}) {
  const grip = held(hand, "sword", { below: .23 * size, above: .98 * size }), low = -.166;
  const made = () => ({ blade: doubleEdged({ from: .073, to: .985, rows: [[0, .0265], [.5, .0225], [.82, .0172], [.94, .0105], [1, .0004]], thick: .0031, fuller: .46, groove: .008 }), metal: richHilt(low), grip: windings(low + .004, .0635, { r: .0132, waist: .05, pitch: .0092 }) });
  return { ...grip, layers: (room, bone = grip.bone) => swordLayers(room, made(), { bone, size, hex, metal, steel, metalPaint: { surface: "gold", bright: 1.2 } }) };
}

/**
 * A great sword standing in the earth, 1.55 m of worn steel of which the point is buried. A prop by itself: `at` is the
 * spot on the ground (adult metres, in the person's own space: +x left, +z ahead), `turn` leans and turns it. It hangs
 * on a bone called `ground`. For the resting knight.
 */
export function greatSword({ at = [.62, 0, .1], turn = [.06, .5, -.09], hex = "#33271f", metal = "#a37d3f", steel = "#8b979b", size = 1, bone = "ground" } = {}) {
  const deep = .17, tip = 1.28, low = -.212; // the blade points down here, so everything is built upside down and turned over
  const blade = doubleEdged({ from: .075, to: tip, rows: [[0, .0315], [.45, .0275], [.8, .0215], [.93, .0135], [1, .0004]], thick: .0036, fuller: .4, groove: .0095, bevel: .013 });
  const metalwork = join(crossguard({ y: .072, half: .142, bend: .012, thin: .0068, wide: .013, end: .0125 }), beam([[.0735, .0075, .027], [.115, .0052, .0175], [.132, .004, .004]], { axis: "y" }), wheel(low - .0265, .0315), turned([[-.082, .0178], [-.079, .0195], [-.072, .0195], [-.069, .0178]], { sides: 10 }));
  const grip = windings(low, .0665, { r: .0152, waist: .06, pitch: .0105 }), lift = tip - deep, place = { at: [at[0], at[1], at[2]], turn: [turn[0] + Math.PI, turn[1], turn[2]] };
  const down = ({ part: p, wide }) => ({ part: placed(p, { at: [0, -lift, 0] }), wide: (y) => wide(y + lift) });
  return {
    bone, bones: bone === "ground" ? [{ name: "ground", parent: "hips", at: [0, -.95, 0] }] : [], style: {},
    layers: (room, on = bone) => [
      ...swordLayers(room, { blade: down(blade), metal: placed(metalwork, { at: [0, -lift, 0] }), grip: placed(grip, { at: [0, -lift, 0] }) }, { name: "great sword", bone: on, size, place, steel, metal, hex, bladePaint: { dirty: .9, stain: .6, seed: 4, earth: null }, metalPaint: { surface: "brass", dirty: 1.1 } }),
    ],
  };
}

/** Round steel spearhead on its socket, from y = 0 to `long`. The flat faces x. `wings` adds the two lugs of a boar spear. */
export function spearhead({ long = .25, wide = .026, wings = false } = {}) {
  const leaf = [[.3, .004], [.38, .55 * wide], [.48, wide], [.62, .86 * wide], [.84, .46 * wide], [1, .0004]], half = (y) => { const t = clamp(y / long, leaf[0][0], 1); let i = 0; while (i < leaf.length - 2 && t > leaf[i + 1][0]) i++; return mix(leaf[i][1], leaf[i + 1][1], (t - leaf[i][0]) / (leaf[i + 1][0] - leaf[i][0])); };
  const thick = (y) => mix(.0062, .0016, smooth(.3, .98, y / long));
  const head = part((x, y, z) => { const w = half(y), h = thick(y), l = Math.hypot(w, h); return Math.max((Math.abs(x) * w + (Math.abs(z) - w) * h) / l, long * .3 - y); }, skinned(leaf.map(([t]) => { const y = t * long, w = half(y), h = thick(y); return t === 1 ? Array.from({ length: 4 }, () => [0, y, 0]) : [[0, y, w], [h, y, 0], [0, y, -w], [-h, y, 0]]; })));
  const socket = turned([[-.03, .0172], [-.026, .0182], [-.018, .0182], [-.015, .0168], [long * .2, .012], [long * .36, .0068]], { sides: 8 });
  return join(head, socket, wings && beam([[-.034, .0018, .0045, 0, long * .13], [-.012, .0034, .0062, 0, long * .1], [.012, .0034, .0062, 0, long * .1], [.034, .0018, .0045, 0, long * .13]], { axis: "z" }));
}
/** A straight shaft of ash from `a` to `b` along y, `r` thick, tapering a little and never quite straight. */
export const shaft = (a, b, r = .0145, { sides = 7, crook = .003 } = {}) => bent(Array.from({ length: 6 }, (_, i) => { const t = i / 5; return [crook * Math.sin(t * 7.1 + 1) * Math.sin(t * Math.PI), mix(a, b, t), crook * Math.cos(t * 5.3) * Math.sin(t * Math.PI), r * mix(1.06, .92, t)]; }), { sides, stations: 6, steps: 20 });
/**
 * A spear with a leaf-shaped head, an iron shoe and a leather grip; 2.1 m, taller than whoever holds it. `reach`
 * is how far it stands out above and below the hand. For the squire.
 */
export function spear({ hand = "right", hex = "#8a6a45", steel = "#b9c0c6", wrap = "#4a3020", ribbon = null, below = .95, above = 1.18, size = 1 } = {}) {
  const grip = held(hand, "spear", { below: below * size, above: above * size }), top = above - .25;
  const pole = shaft(-below + .03, top + .06), wood = timber(hex, { run: (x, y, z) => [y, Math.atan2(z, x)], grip: [-.25, .25], wear: .5, seed: 2, dirt: 0 });
  const band = part((x, y, z) => smax(Math.hypot(x, z) - .0158 - .0009 * wound(y, Math.atan2(z, x), .009), Math.abs(y) - .075, .001), skinned([-.075, 0, .075].map((y) => ring(y, .0166, undefined, 8))));
  const iron = join(placed(spearhead({ wings: true }), { at: [0, top, 0] }), turned([[-below, .0016], [-below + .035, .0095], [-below + .09, .0168], [-below + .094, .0168]], { sides: 8 }));
  const rag = ribbon && join(...[[.4, .3], [-.5, .24]].map(([a, long], i) => placed(cut([[0, .006], [.018, .012], [.022, -long * .5], [.03, -long], [.012, -long * .93], [0, -long * .98], [-.004, -long * .5]], -.0009, .0009), { at: [Math.sin(a + i * 3) * .014, top - .025, Math.cos(a + i * 3) * .014], turn: [0, a + i * 3, .12] })));
  return {
    ...grip, layers: (room, bone = grip.bone) => [
      piece(room, { name: "spear shaft", bone, size, surface: "wood", part: pole, paint: wood, mm: 2.4 }),
      piece(room, { name: "spear grip", bone, size, surface: "leather", part: band, paint: hide(wrap, { scuff: .3, seed: 5 }), mm: 1.6 }),
      piece(room, { name: "spear head", bone, size, surface: "steel", part: iron, paint: polish(steel, { dirty: .7, bright: 1.25 }), mm: 1.6 }),
      rag && piece(room, { name: "spear ribbon", bone, size, surface: "linen", part: rag, paint: (() => { const c = color(ribbon); return (x, y) => shade([...c], 1 + .12 * noise(x * 90, y * 40, 3)); })(), mm: 2 }),
    ].filter(Boolean),
  };
}

/** Hilt and grip of a sheathed sword, moved so that the mouth of the scabbard lies at the origin. */
export function hiltOf(rich) {
  const over = (y) => ({ at: [0, y, 0], turn: [0, 0, Math.PI] }); // the blade points down into it
  if (!rich) { const { metal, grip } = armingParts(); return { metal: placed(metal, over(.0655)), grip: placed(grip, over(.0655)) }; }
  const low = -.166; return { metal: placed(richHilt(low), over(.0735)), grip: placed(windings(low + .004, .0635, { r: .0132, waist: .05, pitch: .0092 }), over(.0735)) };
}
