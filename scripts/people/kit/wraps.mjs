import { clamp, mix, noise, smax, smin, smooth } from "./sdf.mjs";
import { dye, even, grain, layOver, neckTube, softened } from "./cloth.mjs";
import { trunkWeights } from "./setin.mjs";
import { fade } from "./weigh.mjs";

/** What one throws over the shoulders: shawl, short cape, scarf, a towel. They move with `mantleBones`. */

/**
 * Two bones for cloth that lies on the shoulders: cloaks, shawls, short capes, fur. Put them into `extras`. When an arm
 * goes up such cloth follows only half way and slides towards the neck, so the arm comes out from under its edge.
 */
export const mantleBones = () => [["mantleL", 1], ["mantleR", -1]].map(([name, side]) => ({ name, parent: "chest", at: [.185 * side, .18, .003] }));

/** How wide somebody's shoulders are compared with the average adult's. */
const broad = (room) => room.joint("upperArmL")[0] / .185;
/** How far from the middle the axis of the upper arm is at a height, in the pose everybody is made in. */
const armSpan = (room) => { const [sx, sy] = room.joint("upperArmL"), [ex, ey] = room.joint("lowerArmL"); return (y) => sx + Math.max(sy - y, 0) * (ex - sx) / (sy - ey); };

/**
 * Weights for cloth on the shoulders. Without mantleBones() in the extras it stays with the trunk. `drape`: for a sheet that
 * is `spanning` the gap between trunk and arm; what is too much when the arm hangs is spread over its whole width.
 */
export function mantleWeights(room, drape = false) {
  const { order, unit, height } = room.figure, ids = ["mantleL", "mantleR"].map((name) => order.indexOf(name)), trunk = trunkWeights(room);
  if (ids[0] < 0) return trunk;
  const own = (x, y, z, out = new Map()) => { const id = ids[x >= 0 ? 0 : 1]; out.set(id, (out.get(id) ?? 0) + 1); return out; };
  const span = armSpan(room), k = broad(room), ramp = (t) => mix(clamp(t, 0, 1), smooth(0, 1, t), .5);
  return fade(trunk, own, (x, y) => { const ax = Math.abs(x) / unit, h = height(y); return (drape ? ramp((ax - .085 * k) / (Math.max(span(h), .2 * k) - .085 * k)) : smooth(.095, .215, ax)) * smooth(1.13, 1.34, h + 1.2 * Math.max(ax - .17, 0)); });
}

/**
 * What the layers in `on` and the bare shoulders look like from above, one calm surface. Below `fall`, the height of the
 * shoulder blades, cloth no longer follows the back into the waist but hangs straight down. bulge: how far it may stand out
 * where shoulder and arm melt together; without a limit that is a quarter of `soft`, a ledge all round the arm.
 */
export function shoulders(room, on, soft, fall = 1.24, bulge = 1) {
  // A loose garment also knows its trunk without the first centimetres of the sleeves; arms and sleeves come on their own here.
  const k = broad(room), shapes = [on ?? []].flat().map(({ name, shape }) => ({ ...shape, calm: shape.trunk ?? shape.calm, sleeve: /sleeve/.test(name) }));
  const lying = (x, y, z) => {
    // Far from the surface trunk, arms and garments only guess their distance: it is at least that to a roof over shoulder, chest and back.
    const above = Math.max((Math.abs(x) - .185) * .765 + (y - 1.41) * .643 - .075, (z > 0 ? (z - .05) * .94 + (y - 1.5) * .35 : (-z - .08) * .92 + (y - 1.52) * .4) - .04);
    let d = Math.max(smin(room.calmTorso(x, y, z), room.torso(x, y, z) + .005, .01), above), arm = Math.max(Math.min(room.armUpper(x, y, z), room.armLower(x, y, z)), above) + 1.2 * Math.max(.155 - Math.abs(x), 0);
    const near = Math.max(Math.min(d, arm) - .06, above - .022);
    for (const shape of shapes) { const c = (shape.ends ?? shape.cut)(x, y, z); if (c > (shape.calm ? .04 : .13)) continue; const o = (shape.calm ?? shape.loose ?? shape.outer)(x, y, z) + Math.max(c, 0) * (shape.calm ? 3 : .85) + (shape.calm ? Math.max(Math.abs(x) - .17, 0) * .9 : shape.sleeve ? Math.max(.17 - Math.abs(x), 0) * 1.6 : 0); if (shape.calm) d = Math.min(d, Math.max(o, above - .022)); else arm = Math.min(arm, Math.max(o, near)); }
    const both = smin(d, arm, soft), top = bulge < 1 ? smooth(-.01, .04, (Math.abs(x) - .185 * k) * .765 + (y - 1.41) * .643) : 0;
    return top ? mix(both, Math.max(both, Math.min(d, arm) - bulge), top) : both;
  };
  return (x, y, z) => { const d = lying(x, y, z); return y > fall || Math.abs(x) > .26 ? d : smin(d, lying(x, fall, z) + .1 * (fall - y) + 2 * Math.max(Math.abs(x) - .2, 0), .001 + .025 * smooth(0, .12, fall - y)); };
}
/**
 * Cloth has no armholes: between the breast and the middle of the arm a sheet runs straight from one to the other instead
 * of sinking into the armpit, where it would gape and tear as soon as the arm moves.
 */
function spanning(room, lying) {
  const span = armSpan(room), breast = .105 * broad(room);
  return (x, y, z) => {
    const d = lying(x, y, z), ax = Math.abs(x), to = span(y), share = smooth(1.425, 1.385, y) * smooth(breast, breast + .035, ax) * smooth(to, to - .035, ax);
    if (share <= 0 || d > .1 && Math.abs(z) > .2) return d;
    return mix(d, Math.min(d, mix(lying(Math.sign(x) * breast, y, z), lying(Math.sign(x) * to, y, z), (ax - breast) / (to - breast))), share);
  };
}
/**
 * Where cloth thrown over the shoulders comes to lie: like `shoulders`, but without ledges and armpits. box: where it is,
 * see softened(). air: how far it stands off the arms at its edge, `reach` metres down; below it the arms swing to and fro.
 */
export function thrown(room, on, soft, box, air = 0, reach = .15) {
  const base = softened(spanning(room, shoulders(room, on, soft, 1.24, .005)), box), k = broad(room);
  return air ? (x, y, z) => base(x, y, z) - air * smooth(.02, reach, room.downArm(x, y, z)) * smooth(.12, .19, Math.abs(x) / k) : base;
}
/** Lays cloth from the shoulders over the layers in `on`. Sleeves keep away from it, or they come through when the arm swings. */
function throwOver(room, on, sheet) {
  const { cut } = sheet.shape, k = broad(room); sheet.shape.air = (x, y, z) => .018 * smooth(.08, .17, Math.abs(x) / k) * smooth(0, .06, -cut(x, y, z));
  layOver(on, sheet); return [sheet];
}
/** Under cloth on the shoulders the arm slides to and fro: what lies there may only be left out well inside its edge. */
export const sliding = (x) => mix(.02, .12, smooth(.12, .2, Math.abs(x)));
/** Metres past the edge of cloth that covers `reach` metres of the upper arm; it runs over into the edge on the trunk. */
export const onArm = (room, reach) => { const k = broad(room); return (x, y, z) => { const ax = Math.abs(x) / k; return ax < .12 ? -.1 : Math.max(room.downArm(x, y, z) - reach - .3 * smooth(.205, .13, ax), -.1); }; };

/**
 * A woven shawl round the shoulders whose ends cross on the chest. Needs mantleBones().
 * on: the layers it lies on. reach: metres down the upper arm. tail: height of its point behind. cross: where the ends meet
 * in front, and `ends` how low they hang; ends above `cross` leave it open. thick: 1 usual, 1.6 a heavy blanket.
 * roll: how much of it lies rolled up round the neck. ragged: depth of a frayed edge. print: a pattern(u, v, c).
 * air: how much further than usual it stands off the arms, for somebody who holds them forward.
 * drape: how deep its folds are. The mesh follows only a third of that, the rest lies in the texture, so no fold breaks into facets.
 */
export function shawl(room, o = {}) {
  const { on = [], name = "shawl", hex = "#5d6b3f", surface = "wool", reach = .13, tail = 1.04, cross = 1.27, ends = 1.06, thick = 1, roll = 1, ragged = .004, print = null, trim = null, seed = 3, triangles = 1300, under = [], drape = 1, air = 0 } = o;
  const box = [[-.36, Math.min(tail, ends) - .05, -.3], [.36, 1.56, .28]], base = thrown(room, on, .07, box, air, reach), lie = .013 * thick;
  const back = (x) => tail + 1.45 * Math.sqrt(x * x + .0016) - .058, front = (x) => ends + 1.25 * Math.sqrt((x + .03) ** 2 + .0016) - .05, sleeve = onArm(room, reach);
  const shape = (deep) => even((x, y, z) => {
    const s = base(x, y, z); if (s > .1) return s - .05;
    const ax = Math.abs(x), ring = Math.hypot(x * .8, z + .014), ahead = smooth(-.03, .05, z), up = smooth(.13, .07, ring) * smooth(1.36, 1.43, y);
    // Tension runs from the shoulders to the knot in front and to the point behind; between them the cloth hangs in bows.
    const focus = z > 0 ? cross - .06 : tail - .1, ray = Math.atan2(y - focus, ax + .03), far = Math.hypot(y - focus, ax), pull = Math.cos(ray * mix(15, 12, ahead) + 1.6 * noise(x * 4 + seed, y * 4, z * 4)) * smooth(.06, .16, far) * smooth(.5, .3, far);
    const bow = Math.cos((y + .55 * ax * ax / .2) * 58 + 2.4 * noise(x * 3, y * 3, z * 5 + seed)) * (1 - ahead) * smooth(1.4, 1.3, y);
    const rolled = roll * .016 * up * (1 + .35 * Math.sin((y * .8 - ring * .7) * 190 + 2 * noise(x * 7, y * 7, z * 7 + seed)));
    const lap = .0045 * smooth(-.002, .002, x + .55 * (y - cross) + .012) * ahead * smooth(cross + .09, cross + .05, y);
    return s - lie - deep * (.0062 * pull + .0042 * bow) - rolled - lap - .003 * noise(x * 9 + seed, y * 9, z * 9);
  });
  const fray = (x, y, z) => ragged * (noise(x * 40 + seed, y * 40, z * 40) + 1.3 * Math.max(0, noise(x * 11, y * 11 + seed, z * 11)));
  const cut = (x, y, z) => {
    const ax = Math.abs(x), low = mix(back(x), front(x), smooth(-.02, .03, z)) - y, arm = sleeve(x, y, z);
    const neck = .072 - Math.hypot(x * .8, z + .014), open = z > 0 && y > cross ? (y - cross) * .3 - ax : -.05;
    return smax(smax(low, arm, .05) + fray(x, y, z), Math.max(y > 1.36 ? neck : -.05, open), .006);
  };
  const make = (deep) => room.layer({
    name, surface, triangles, thick: .007 * Math.min(thick, 1.3), swell: .006, cell: .0038, round: .003, bounds: box, outer: shape(deep), cut, under, weigh: mantleWeights(room, true), hides: sliding,
    trim: trim && { hex: trim, wide: .02 }, paint: dye(hex, { wear: .2, vary: .16, seed, fade: .2, print: print && ((x, y, z, c) => print(z > 0 ? x : x + .5, y, c)) }), density: () => grain(2.8), ...o.layer,
  }), sheet = make(drape), calm = make(drape * .35);
  sheet.sculpt = calm.sculpt; sheet.inside = calm.inside;
  return throwOver(room, on, sheet);
}

/**
 * A short cape on the shoulders, such as the collar of a travelling coat or a doctor's mantle: round, open or closed in
 * front, with an even hem. Needs mantleBones(). reach: metres down the upper arm; drop: height of its hem in front and
 * behind; open: half the gap in front, 0 closed; folds: how many run down from the shoulders; stand: a collar of that height.
 * corner: how round its two front corners are, in metres. air: how much further than usual its hem stands off the arms,
 * so that an elbow swinging back does not come through.
 */
export function capelet(room, o = {}) {
  const { on = [], name = "capelet", hex = "#2c2a28", surface = "wool", reach = .16, drop = 1.24, open = .008, folds = 13, deep = .015, stand = 0, corner = 0, air = 0, trim = null, ragged = 0, print = null, seed = 5, triangles = 1300, under = [], lie = .012 } = o;
  const box = [[-.38, drop - .06, -.32], [.38, 1.6, .3]], base = thrown(room, on, .08, box, air, reach), sleeve = onArm(room, reach), throat = neckTube(room, .015);
  const outer = even((x, y, z) => {
    const s = base(x, y, z); if (s > .1) return s - .05;
    const a = Math.atan2(x, z + .014), down = smooth(1.44, drop, y) + smooth(.05, .16, Math.abs(x)) * .5;
    const fold = Math.cos(a * folds + 1.8 * noise(Math.cos(a) * 2 + seed, Math.sin(a) * 2, y * 2)) * .5 + .5;
    const collar = stand ? smin(s - lie, Math.max(throat(x, z) - .1 * Math.max(y - 1.47, 0), y - 1.6), .02) : s - lie;
    return collar - deep * down * (fold ** 1.5 - .3) - .0025 * noise(x * 8 + seed, y * 8, z * 8);
  });
  const cut = (x, y, z) => {
    const ax = Math.abs(x), ring = Math.hypot(x * .8, z + .014), rim = 1.466 - .32 * (z + .014), fray = ragged * (noise(x * 14 + seed, 1, z * 14) + .8 * Math.max(0, noise(x * 40, seed, z * 40)));
    const low = smax(drop - .02 * smooth(.02, .1, z) - y, sleeve(x, y, z), .05) + fray, neck = stand ? y - rim - stand - 1.6 * Math.max(throat(x, z) - .012, 0) : y > 1.36 ? .072 - ring : -.05, gap = open && z > 0 ? open + .05 * Math.max(1.46 - y, 0) - ax : -.05;
    return corner ? smax(smax(low, gap, corner), neck, .005) : smax(low, Math.max(neck, gap), .005);
  };
  const sheet = room.layer({
    name, surface, triangles, thick: .0065, swell: .005, cell: .0038, round: .003, bounds: box, outer, cut, under, weigh: mantleWeights(room, true), hides: sliding,
    trim: trim && { hex: trim, wide: .018 }, paint: dye(hex, { wear: .16, vary: .1, seed, fade: .18, print: print && ((x, y, z, c) => print(Math.atan2(x, z + .014) * .2, y, c)) }), density: () => grain(2.8), ...o.layer,
  });
  return throwOver(room, on, sheet);
}

/** Bones for the hanging ends of a scarf. */
export const scarfBones = ({ side = 1, long = .32 } = {}) => [0, 1].map((k) => ({ name: `scarf${k + 1}`, parent: k ? "scarf1" : "chest", at: k ? [0, -long / 2, 0] : [.055 * side, .165, .125], spring: { length: long / 2 } }));

/**
 * A scarf wound round the neck, one end hanging down in front. on: what it lies on. fat: radius of the coil. long: length of the
 * end, 0 for none; it swings when scarfBones({ side, long }) are in the extras. side: 1 left, -1 right.
 */
export function scarf(room, o = {}) {
  const { on = [], hex = "#8a3b2e", surface = "wool", fat = .027, long = .32, side = 1, rise = 0, print = null, trim = null, seed = 7, triangles = 620, under = [] } = o;
  const { order } = room.figure, base = shoulders(room, on, .05), collars = [on].flat().map(({ shape }) => shape), swings = order.includes("scarf1");
  const collar = (x, y, z) => { let d = 9; for (const shape of collars) d = Math.min(d, (shape.loose ?? shape.outer)(x, y, z) + 2 * Math.max(shape.cut(x, y, z), 0)); return d; };
  const coil = (x, y, z, turn) => {
    const a = Math.atan2(x, z + .014), level = 1.452 + rise - .034 * Math.cos(a) + turn * (.012 + .012 * Math.sin(a + 1.2)), wide = .078 + .006 * Math.cos(2 * a) - turn * .006;
    // It rests on whatever collar is there: a little wider than its own ring round the neck, never much.
    const own = Math.hypot(x, z + .014) - wide, q = Math.max(Math.min(own, collar(x, y, z) - fat * .7), own - .032), h = y - level, twist = Math.atan2(h, q) * 2 + a * 3 + turn * 2;
    return Math.hypot(q, h * .8) - fat * (.86 + .1 * noise(Math.cos(a) * 2 + seed, Math.sin(a) * 2, turn)) - .0035 * Math.cos(twist * 1.5 + 2 * noise(x * 14, y * 14, z * 14 + seed));
  };
  const top = 1.43 + rise, low = 1.43 - long, strip = (x, y) => .036 * (1 + .12 * Math.sin(y * 21 + seed)) - Math.abs(x - side * (.052 + .02 * smooth(top, low, y)));
  const end = (x, y, z) => { if (!long || z < 0 || y > top + .03) return 9; const q = base(x, y, z) - .014 - .004 * Math.cos((x - side * .05) * 150 + 3 * y), s = Math.max(-strip(x, y), low + .004 * Math.sin(x * 420) - y); return smax(Math.abs(q) - .0045, s, .003); };
  const field = (x, y, z) => (y < 1.32 ? end(x, y, z) : smin(smin(coil(x, y, z, 1), coil(x, y, z, -1), .006), end(x, y, z), .006));
  const trunk = trunkWeights(room), { height } = room.figure, bones = swings ? [order.indexOf("scarf1"), order.indexOf("scarf2")] : null;
  const weigh = !bones ? trunk : (x, y, z, out = new Map()) => {
    const h = height(y), go = z > 0 ? smooth(1.42, 1.37, h) : 0, next = smooth(top - long / 2 + .03, top - long / 2 - .03, h);
    for (const [id, w] of trunk(x, y, z)) out.set(id, (out.get(id) ?? 0) + w * (1 - go));
    if (go > 0) for (const [id, w] of [[bones[0], go * (1 - next)], [bones[1], go * next]]) if (w > .0005) out.set(id, (out.get(id) ?? 0) + w);
    return out;
  };
  const layer = room.layer({
    name: "scarf", surface, triangles, cell: .0032, round: .002, bounds: [[-.15, Math.min(low, 1.36) - .03, -.17], [.15, 1.54, .26]], outer: field, cut: () => -.1, hides: .02, under, weigh,
    paint: dye(hex, { wear: .2, vary: .14, seed, fade: .18, print: print && ((x, y, z, c) => (y < 1.38 ? print(x, y - low, c) : print(Math.atan2(x, z + .014) * .09, y, c))) }), trim: trim && { hex: trim, wide: .03, at: (x, y) => (y < 1.36 ? y - low : 1) }, density: () => grain(2.6), ...o.layer,
  });
  return [layer];
}

/** A small towel over one shoulder. on: what it lies on. side: 1 left, -1 right. low: how far its ends reach down, in front and behind. */
export function towel(room, o = {}) {
  const { on = [], hex = "#cfc4ab", side = 1, at = .118, half = .055, low = [1.2, 1.24], stripe = "#8a4034", seed = 9, triangles = 420 } = o, base = shoulders(room, on, .04);
  const outer = even((x, y, z) => { const s = base(x, y, z); return s > .1 ? s - .03 : s - .012 - .0045 * Math.cos((x * side - at) * 118 + 2.2 * noise(1, y * 6, z * 6 + seed)) - .002 * noise(x * 20, y * 20, z * 20); });
  const end = (x, y, z) => mix(low[1], low[0], smooth(-.02, .02, z)) + .006 * Math.sin(x * 30 + seed) - y;
  const cut = (x, y, z) => smax(Math.abs(x * side - at - .008 * Math.sin(y * 9)) - half, end(x, y, z), .006);
  const band = (x, y, z, c) => { const d = -end(x, y, z); if (d < .06) { const t = Math.min(Math.abs(d - .022) - .005, Math.abs(d - .038) - .0025); if (t < 0) for (let i = 0; i < 3; i++) c[i] = mix(c[i], [parseInt(stripe.slice(1, 3), 16), parseInt(stripe.slice(3, 5), 16), parseInt(stripe.slice(5, 7), 16)][i] / 255, .8); } };
  const sheet = room.layer({ name: "towel", surface: "linen", triangles, thick: .006, swell: .004, cell: .0032, round: .0028, bounds: [[Math.min(side * (at - half), side * (at + half)) - .02, Math.min(...low) - .03, -.26], [Math.max(side * (at - half), side * (at + half)) + .02, 1.56, .24]], outer, cut, weigh: mantleWeights(room), paint: dye(hex, { wear: .1, vary: .1, seed, print: band }), density: () => grain(2.4), ...o.layer });
  layOver(on, sheet); return [sheet];
}
