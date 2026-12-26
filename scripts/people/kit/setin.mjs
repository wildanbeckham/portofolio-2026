import { clamp, hump, mix, noise, profile, smin, smooth } from "./sdf.mjs";
import { crumple, dye, grain } from "./cloth.mjs";
import { swing } from "./weigh.mjs";

/** Weights of the trunk alone: a raised arm lifts the shoulder of a garment a little, never its side. */
export function trunkWeights(room) {
  const { order, unit, height } = room.figure, of = (name) => order.indexOf(name);
  const ids = Object.fromEntries(["hips", "spine", "chest", "neck", "shoulderL", "shoulderR"].map((name) => [name, of(name)]));
  return (x, y, z, out = new Map()) => {
    const add = (name, w) => { if (w > .0005) out.set(ids[name], (out.get(ids[name]) ?? 0) + w); };
    const h = height(y), ax = Math.abs(x) / unit, d = z / unit;
    const neck = smooth(1.45, 1.51, h + .4 * d) * smooth(.12, .07, ax), chest = smooth(1.15, 1.3, h), waist = smooth(.985, 1.12, h), left = 1 - neck;
    const collar = smooth(.05, .15, ax) * smooth(1.28, 1.41, h) * .8;
    add("neck", neck); add(`shoulder${x >= 0 ? "L" : "R"}`, left * chest * collar); add("chest", left * chest * (1 - collar));
    add("spine", left * (1 - chest) * waist); add("hips", left * (1 - chest) * (1 - waist));
    return out;
  };
}

/**
 * Weights of a loose garment with sleeves. The trunk of it and the sleeves ask the same function, so the seam between
 * them holds in every pose. soft: over how many metres an arm comes loose from the side.
 */
export function armedWeights(room, { soft = .06 } = {}) {
  const { figure } = room, { unit, order } = figure, half = ["L", "R"].map((side) => order.indexOf(`upperArm${side}.half`));
  const past = room.bind((x, y, z) => smin(room.armUpper(x, y, z), room.armLower(x, y, z), .03) - room.torso(x, y, z) - .003);
  const middle = (x, y, z, out = new Map()) => { const id = half[x >= 0 ? 0 : 1]; out.set(id, (out.get(id) ?? 0) + 1); return out; };
  return swing(room.weigh, middle, trunkWeights(room), (x, y, z) => smooth(-soft, soft * .15, past(x, y, z) / unit));
}

/** Bones that let the long lower side of a wide sleeve hang plumb and swing. Put them into `extras` with sleeves({ tip }). */
export const sleeveBones = () => [["bagL", "lowerArmL"], ["bagR", "lowerArmR"]].map(([name, parent]) => ({ name, parent, at: [0, -.2, -.05] }));

/** The calm shape of a sleeve: (x, y, z) => [metres down the arm from the shoulder, distance to it]. Options as in sleeves(). */
export function sleeveTube(room, o = {}) {
  const { wrist = .225, wide = .047, loose = .004, tip = 0 } = o || {}, slim = Math.max(room.body.slim, .92), bell = Math.max(wide - .05, 0);
  const upper = profile([[-.1, .05], [-.05, .058], [0, .064 * slim + loose], [.04, .066 * slim + loose], [.14, .0615 * slim + loose], [.285, .0555 * slim + loose], [.36, .054 * slim + loose]]);
  const lower = profile([[-.08, .0565 * slim + loose], [0, .0555 * slim + loose], [wrist * .5, mix(.0525 * slim + loose, wide, .36)], [wrist, wide], [wrist + .05 + tip, wide * mix(1.02, .8, Math.min(tip * 5, 1))]]);
  return (x, y, z) => {
    const u = room.inArm(x, y, z), f = room.inFore(x, y, z), s = -u[1], t = -f[1], sink = bell * .8 * smooth(0, wrist, t);
    const a = Math.max((Math.hypot(u[0], u[2]) - upper.at(clamp(s, -.1, .36))) * .97, s - .3);
    const b = Math.max((Math.hypot(f[0], f[2] + sink) - lower.at(clamp(t, -.08, wrist + .05 + tip))) * (bell ? .94 : .98), -t - .015);
    return [t > 0 ? .285 + t : s, smin(a, b, .04), t, u, f];
  };
}

/**
 * Sleeves that are set in: a tube of their own from inside the shoulder of the garment to the cuff.
 * wrist: how far down the forearm they reach in metres (.235 is the wrist, .1 pushed up). wide: radius at the cuff, .047
 * straight, .075 wide. loose: extra radius along the whole arm. creases: 0 smooth, 1 usual. cuff: depth of a turned-back
 * cuff in metres, 0 for none. tip: how much longer its lower side is; with sleeveBones() it hangs from a lifted arm.
 * ragged: depth of the tears at the cuff. Drawn as a sheet, so one can look into a wide one.
 */
export function sleeves(room, o = {}) {
  const { hex = "#2b302d", surface = "wool", triangles = 1100, seed = 1, wrist = .225, wide = .047, creases = 1, cuff = 0, drop = .035, tip = 0, ragged = 0, under = [], dirt = null } = o;
  const bell = Math.max(wide - .05, 0), tube = sleeveTube(room, o);
  const outer = (x, y, z) => {
    const [down, d, t, u, f] = tube(x, y, z); if (d > .06) return d - .015;
    const side = x > 0 ? seed : seed + 5, a = Math.atan2(u[2], u[0]);
    // Creases meet in the crook of the elbow, long pulls run down from the shoulder, and spare length sits on the wrist.
    const crook = hump(down, .285, .095) * smooth(-.9, .5, Math.sin(a)), stack = hump(t, wrist - .045, .07);
    const long = noise(Math.cos(a) * 1.5 + side, Math.sin(a) * 1.5, down * 4.5);
    return d + creases * (.0062 * crook * (1 - crumple(down, a, .042, side)) + .0035 * stack * (1 - crumple(down, a, .03, side + 2)) - .0065 * smooth(-.05, .5, long) * hump(down, .2, .16)) - (bell ? bell * .22 * smooth(.25, 1, t / wrist) * Math.cos(Math.atan2(f[2], f[0]) * 5 + side) : 0) - (cuff ? .0045 * smooth(cuff + .0015, cuff - .0015, wrist - t) : 0) + .007 * smooth(drop + .001, drop - .006, down);
  };
  const behind = (f) => { const z = f[2] + bell * .8; return -z / Math.max(Math.hypot(f[0], z), .01); }; // 1 on the lower side of a lifted forearm
  const cut = (x, y, z) => {
    const [down, , t, , f] = tube(x, y, z), a = Math.atan2(f[2] + bell * .8, f[0]);
    const torn = ragged && ragged * (.8 * noise(Math.cos(a) * 2 + seed, Math.sin(a) * 2, x > 0 ? 1 : 4) + 1.4 * Math.max(0, noise(Math.cos(a) * 6, Math.sin(a) * 6 + seed, x > 0 ? 2 : 5)));
    return Math.max((t - wrist - .003 * Math.sin(a * 2) - tip * smooth(-.35, .95, behind(f)) + torn) * (tip ? .6 : 1), drop - .045 - down, .03 - Math.abs(x));
  };
  const arm = armedWeights(room), { order, unit, height } = room.figure, bags = ["bagL", "bagR"].map((name) => order.indexOf(name));
  const weigh = bags[0] < 0 ? arm : (x, y, z, out = new Map()) => {
    const f = room.inFore(x / unit, height(y), z / unit), t = -f[1], go = Math.max(smooth(wrist - .11, wrist + .02, t) * smooth(-.1, .7, behind(f)), smooth(wrist + .01, wrist + .05, t));
    if (go < 1) for (const [id, w] of arm(x, y, z)) out.set(id, (out.get(id) ?? 0) + w * (1 - go));
    if (go > 0) { const id = bags[x >= 0 ? 0 : 1]; out.set(id, (out.get(id) ?? 0) + go); }
    return out;
  };
  return room.layer({
    name: "sleeves", surface, triangles, thick: .0055, swell: .006, cell: .0036, round: .0026, bounds: [[-.62 - tip * .7, .84 - tip * .8, -.2 - bell * 2], [.62 + tip * .7, 1.5, .16 + bell]], outer, cut, weigh, under,
    paint: dye(hex, { wear: .12, dirt, vary: .1, seed: seed + 9, fade: .16 }), density: () => grain(3), ...o.layer,
  });
}
