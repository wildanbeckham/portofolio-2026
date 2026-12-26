import { hump, mix, noise, smax, smin, smooth } from "./sdf.mjs";
import { crumple } from "./cloth.mjs";
import { fade, relay } from "./weigh.mjs";

/**
 * Sleeves that are sewn in. Trunk and sleeve of a garment are two shapes that meet in a ring round the shoulder, the
 * armhole. The trunk stays with the ribs and the sleeve goes with the arm; the cloth in between is short and lies high
 * up in the armpit, so a raised arm opens it like a gusset instead of stretching a web from elbow to waist.
 * Every garment with sleeves uses `sewnIn` for its shape and `sleeveWeights` for its movement; what lies over it and
 * ends at the shoulder (vest, cuirass) stays clear of `armhole(room).seam`.
 */

/**
 * Where this person's armhole lies.
 *   under(x, y, z)  metres past the seam under the arm, along the cloth: positive on the sleeve, negative on the ribs
 *   seam(x, y, z)   the same all the way round, over the shoulder as well. For paint and stitches.
 *   snug(x, y, z)   1 right in the armpit, 0 from about seven centimetres away. Cloth lies close there.
 *   crease          the lowest point of the bare armpit, [x, y]
 */
export function armhole(room) {
  if (room.armhole) return room.armhole;
  const [jx, jy, jz] = room.joint("upperArmL"), arm = (x, y, z) => smin(room.armUpper(x, y, z), room.armLower(x, y, z), .03);
  const side = (y) => { let a = .02, b = .4; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (room.torso(m, y, jz) < 0) a = m; else b = m; } return a; };
  let crease = [jx - .017, jy - .07];
  for (let y = jy - .02; y > jy - .2; y -= .002) { const x = side(y); if (arm(x, y, jz) > 0) { crease = [x, y]; break; } }
  const lean = Math.sin(.7); // the angle between arm and ribs while the figure stands on the bench
  const under = (x, y, z) => (room.torso(x, y, z) - arm(x, y, z)) / lean;
  const seam = (x, y, z) => { const over = room.downArm(x, y, z) + .014 + .5 * Math.max(Math.abs(z - jz) - .02, 0); return -smax(-over, -under(x, y, z), .02); };
  const snug = (x, y, z) => { const dx = Math.abs(x) - crease[0], dy = y - crease[1]; return hump(Math.hypot(dx, dy * (dy > 0 ? 1.4 : 1), .55 * (z - jz)), 0, .1); };
  return (room.armhole = { under, seam, snug, crease, joint: [jx, jy, jz], arm });
}

/** The box around the trunk between two heights, `more` metres wider all round; `arms` lets it reach that far to the sides. A belly needs a deeper one. */
export function around(room, low, high, more = .05, arms = 0) {
  const far = (dx, dz) => { let most = 0; for (let y = Math.max(low, .84); y <= Math.min(high, 1.42) + .001; y += .06) for (let a = 0, b = .45, i = 0; i < 18; i++) { const m = (a + b) / 2; if (room.torso(dx * m, y, dz * m) < 0) a = m; else b = m; if (i === 17) most = Math.max(most, m); } return most || .16; };
  const side = Math.max(far(1, 0) + more, arms); return [[-side, low - .02, -far(0, -1) - more], [side, high + .02, far(0, 1) + more]];
}

/**
 * Joins the cloth on the trunk with that on the arm; both are distances. They meet in a crease high up in the armpit
 * and melt into each other over the shoulder, where `over` says how softly.
 */
export function sewnIn(room, trunk, sleeve, { over = .045, close = .8, ease = .004 } = {}) {
  const { snug, joint: [, jy] } = armhole(room);
  return (x, y, z) => {
    let t = trunk(x, y, z), a = sleeve(x, y, z);
    if (Math.min(t, a) > .1) return Math.min(t, a) - .02;
    const near = snug(x, y, z) * close;
    if (near > 0) { t = mix(t, room.torso(x, y, z) - ease, near); a = mix(a, Math.min(room.armUpper(x, y, z), room.armLower(x, y, z)) - ease, near); }
    return smin(t, a, mix(.01, over, smooth(jy - .055, jy + .03, y)));
  };
}

/**
 * How a garment with sleeves moves. The trunk stays with the ribs, the sleeve goes with the arm, and between them lie
 * a few centimetres on the bone that turns half way. `soft`: metres along the cloth, on the ribs and on the sleeve,
 * over which one hands over to the other. Under `plate` (one or all of the pauldrons, from the cap down) the sleeve moves
 * with the steel instead, and a hand's width beyond the lowest one too, so a swinging arm never cuts a rim.
 */
export function sleeveWeights(room, { soft = [.012, .05], plate = null } = {}) {
  const { figure, unit } = room, { height, order } = figure, { under, joint: [, jy] } = armhole(room), hole = room.bind((x, y, z) => under(x, y, z)), reach = room.fromBind(room.downArm);
  const id = (name) => order.indexOf(name), bones = Object.fromEntries(["L", "R"].map((s) => [s, { arm: id(`upperArm${s}`), half: id(`upperArm${s}.half`), fore: id(`lowerArm${s}`), bend: id(`lowerArm${s}.half`), hand: id(`hand${s}`), girdle: id(`shoulder${s}`) }]));
  const chest = id("chest"), steel = plate ? [plate].flat() : [];
  const above = room.fromBind((x, y, z) => { const a = room.inArm(x, y, z); return smooth(2.2, 1.5, Math.abs(Math.atan2(a[2], a[0] + .012))); }); // such plates are open towards the armpit
  const base = room.weigh, sleeve = (x, y, z, out = new Map()) => {
    const h = height(y), low = smooth(jy + .015, jy - .03, h) * smooth(1.08, 1.13, h);
    if (low <= 0) return base(x, y, z, out);
    const at = hole(x, y, z) / unit, mine = new Map(); base(x, y, z, mine);
    const b = bones[x >= 0 ? "L" : "R"], limb = [b.arm, b.half, b.fore, b.bend, b.hand], on = limb.reduce((s, i) => s + (mine.get(i) ?? 0), 0);
    const [stay, half, go] = relay(smooth(-soft[0], soft[1], at) * smooth(-.06, .02, reach(x, y, z)));
    // The trunk's own share keeps its proportions, and so does the arm's below the shoulder.
    const next = new Map(), add = (i, w) => { if (w > .0005) next.set(i, (next.get(i) ?? 0) + w); };
    const rest = 1 - on, past = (mine.get(b.fore) ?? 0) + (mine.get(b.bend) ?? 0) + (mine.get(b.hand) ?? 0), own = (mine.get(b.arm) ?? 0) + past;
    if (rest > .02) for (const [i, w] of mine) { if (!limb.includes(i)) add(i, stay * w / rest); } else add(chest, stay);
    add(b.half, half);
    if (own > .02) { add(b.arm, go * (mine.get(b.arm) ?? 0) / own); for (const i of [b.fore, b.bend, b.hand]) add(i, go * (mine.get(i) ?? 0) / own); } else add(b.arm, go);
    for (const [i, w] of next) out.set(i, (out.get(i) ?? 0) + w * low);
    if (low < 1) for (const [i, w] of mine) out.set(i, (out.get(i) ?? 0) + w * (1 - low));
    return out;
  };
  // First the wide reach of the lowest plate, then each its own; where two overlap the lower lies inside and has the last word.
  return [...steel.slice(-1), ...steel].reduce((weigh, top, i) => {
    const beyond = room.bind(top.shape.cut), [from, to] = i === 0 ? [.05, 0] : [.004, -.006];
    return fade(weigh, top.weigh, (x, y, z) => smooth(from, to, beyond(x, y, z) / unit) * smooth(-.004, .008, hole(x, y, z) / unit) * above(x, y, z));
  }, sleeve);
}

/**
 * The cloth on the arm, as a distance. `to` is where it ends, in metres from the shoulder joint: elbow .285, wrist .54.
 *   ease   how far it stands off, `wide` how much more it does at its end
 *   loose  depth of the folds, 1 is a linen shirt and 0 a stocking
 *   pile   how much cloth is pushed together above the end, as over a roll or a tight cuff
 */
export function sleeve(room, { to = .54, ease = .012, wide = .004, loose = 1, pile = 1, seed = 1 } = {}) {
  return (x, y, z) => {
    const a = smin(room.armUpper(x, y, z), room.armLower(x, y, z), .03); if (a > .12) return a - .03;
    const s = room.downArm(x, y, z), p = room.inArm(x, y, z), turn = Math.atan2(p[2], p[0]), own = seed + (x > 0 ? 1.3 : 4.1);
    const grown = ease + wide * smooth(.05, to, s), front = smooth(-.4, .8, Math.sin(turn));
    // Cloth folds where it has to: in the crook of the elbow, above whatever holds its end, and where the armpit pulls.
    const crook = hump(s, .285, .085) * mix(.35, 1, front) * smooth(.3, .42, to), stack = pile * hump(s, to - .05, .055); // it blouses over the cuff and slips in under it
    const deep = .0014 + .0062 * crook + .0052 * stack;
    let d = a - grown - loose * (.0035 * stack + deep * crumple(s, turn, .038, own));
    // A few long pulls twist down from the shoulder.
    d -= loose * .0042 * smooth(.05, .55, noise(Math.cos(turn - s * 7) * 1.5 + own, Math.sin(turn - s * 7) * 1.5, s * 5)) * hump(s, mix(.05, to, .45), .16);
    return d;
  };
}

/** Three turns of cloth stacked on each other, a solid ring for `extra`: the cuff of a sleeve that was rolled up. `at` is its middle, `wide` its length. */
export function rolledCuff(room, { at = .205, wide = .046, thick = .0225, seed = 2 } = {}) {
  return (x, y, z) => {
    const p = room.inArm(x, y, z), turn = Math.atan2(p[2], p[0]), own = seed + (x > 0 ? 0 : 4), a = Math.min(room.armUpper(x, y, z), room.armLower(x, y, z));
    const s = -p[1] - at + .005 * Math.cos(turn + .7) + .0022 * noise(turn * 1.1, own, 0); // it sits a little crooked
    const soft = .0016 * noise(Math.cos(turn) * 1.7, Math.sin(turn) * 1.7 + own, s * 12);
    // The last turn covers the one before it almost to the end.
    const over = smax(a - thick - soft - .002 * smooth(wide * .5, -wide * .5, s), Math.abs(s + .004) - wide * .5 + .004, .007);
    const inner = smax(a - thick + .0042 - soft, Math.abs(s - wide * .5 + .004) - .0075, .005);
    return smax(smin(over, inner, .0015), .0045 - a, .002);
  };
}

/** A sewn cuff that closes round the wrist: a flat band `wide` metres long that ends at `to`. Give the result of `sleeve` as `cloth`. */
export function cuffed(room, cloth, { to = .53, wide = .042, stand = .0085 } = {}) {
  return (x, y, z) => {
    const d = cloth(x, y, z); if (d > .05) return d;
    const s = room.downArm(x, y, z), a = Math.min(room.armUpper(x, y, z), room.armLower(x, y, z)); if (s < to - wide - .04) return d;
    return smin(d, smax(a - stand, to - wide - s, .003), .0025);
  };
}

/**
 * For cloth that hangs over both thighs at once: between them it belongs to both, so it spans like a curtain and does not
 * tear in the middle. A wide skirt may come close to the hands; it still goes with the legs.
 */
export function lapWeights(room, weigh, wide = .075) {
  const { figure, unit } = room, limb = room.bind((x, y, z) => Math.min(room.armUpper(x, y, z), room.armLower(x, y, z), room.hand(x, y, z)));
  const arms = new Set(figure.order.flatMap((name, i) => (/^(shoulder|upperArm|lowerArm|hand|fingers|thumb)[LR]/.test(name) ? [i] : [])));
  const pairs = ["upperLeg*", "upperLeg*.half", "lowerLeg*", "lowerLeg*.half"].map((name) => ["L", "R"].map((side) => figure.order.indexOf(name.replace("*", side))));
  return (x, y, z, out = new Map()) => {
    let own = weigh(x, y, z); const left = smooth(-wide, wide, x / unit);
    if (figure.height(y) < 1.06 && limb(x, y, z) / unit > .045) for (let i = 0, at = x; i < 7 && [...own.keys()].some((bone) => arms.has(bone)); i++) { at *= .84; own = weigh(at, y, z); }
    for (const [l, r] of pairs) { const sum = (own.get(l) ?? 0) + (own.get(r) ?? 0); if (sum > 0) { own.set(l, sum * left); own.set(r, sum * (1 - left)); } }
    for (const [i, w] of own) out.set(i, (out.get(i) ?? 0) + w);
    return out;
  };
}

/** The layers in `tops` as a garment with sleeves should see them: vests, breast plates and belts (`trunk: true`) press on what lies under them, but not on the sleeve beside them. */
export function besideArm(room, tops) {
  const { under } = armhole(room);
  return tops.map((top) => (top.trunk ? { ...top, shape: { ...top.shape, cut: (x, y, z) => { const c = top.shape.cut(x, y, z); return c > .02 ? c : Math.max(c, under(x, y, z) * 2 - .004); } } } : top));
}

/** Everything on the arm that a sleeve ending at `to` leaves bare: positive past its end. Elsewhere far away. */
export const sleeveEnd = (room, to) => { const { under } = armhole(room); return (x, y, z) => (under(x, y, z) > -.005 && Math.abs(x) > .11 ? room.downArm(x, y, z) - to : -.1); };
