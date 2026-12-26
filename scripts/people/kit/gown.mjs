import { clamp, color, hump, mix, noise, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { crumple, dye, even, grain, torn } from "./cloth.mjs";
import { hangOn, pleats, robeWeights } from "./robe.mjs";
import { armedWeights } from "./setin.mjs";

/** The hanging point of each sleeve turns about the wrist, so it falls plumb from there when the arm goes up. */
export const gownBones = ({ wrist = .185 } = {}) => [["bagL", "lowerArmL"], ["bagR", "lowerArmR"]].map(([name, parent]) => ({ name, parent, at: [0, -wrist, -.05] }));

/**
 * A long gown of thin cloth, cut in one piece with its sleeves, so no seam shows on the shoulder: gathered along a wide
 * neckline, drawn in at the waist by a ribbon, long folds down to the ground, and sleeves that fit the upper arm and
 * open from the elbow into one long point. Needs robeBones() with the same hem and gownBones() with the same sleeve in the extras. Returns [gown].
 *   waist, hem: heights; ease: air over the body; slim: metres it is drawn in at the waist, never into the skin; full: how much the skirt widens
 *   folds, deep, soft, gather: the skirt, see pleats; bodice: { folds, deep } the gathers above the ribbon; ink: how dark the paint is in the valleys
 *   neck: [half its width, how far it reaches down in front, and behind] in metres, measured level from the middle of the neck
 *   sleeve: { ease, wrist: how far down the forearm it ends above, wide: radius there, tip: how much longer it hangs below, ragged }
 *   ribbon: hex of the band round the waist or null; edge: hex of the braid along neck and sleeves or null; ragged: tears of the hem
 */
export function gown(room, o = {}) {
  const { hex = "#c3cbc8", surface = "linen", waist = 1.115, hem = .05, ease = .0065, cinch = .004, slim = .02, full = 1.05, folds = 12, deep = .032, soft = .14, gather = .3, ink = .34, neck = [.132, .084, .08], ribbon = "#7d9296", edge = "#9fb0b2", ragged = .07, dirt = null, seed = 1, triangles = 3400 } = o;
  const { ease: snug = .0065, wrist = .185, wide = .08, tip = .24, ragged: worn = .04 } = o.sleeve ?? {}, { folds: many = 11, deep: high = .013 } = o.bodice ?? {}, { figure } = room, { order, unit, height } = figure;
  const cloth = hangOn(room, { hem, waist, belted: true, cinch, ease, full, blouse: 0 }), { center } = cloth, around = (x, z) => Math.atan2(x, z - center);
  const trunk = (x, y, z) => { const d = cloth.field(x, y, z), k = slim * hump(y, waist, .15); return k > 0 && d < .06 ? mix(d, smin(d + k, room.torso(x, y, z) - ease, .012), smooth(0, .3, k / slim)) : d; };
  // The skirt falls from the ribbon; above it, gathers rise from the ribbon and others hang from the neckline, and both die away on the breast.
  const fold = pleats({ count: folds, deep, top: waist - .008, hem, soft, seed, gather }), rise = pleats({ count: many, deep: high, top: waist + .013, hem: 1.36, soft: .2, seed: seed + 2, gather: .55 }), hang = pleats({ count: many, deep: high, top: 1.445, hem: 1.2, soft: .2, seed: seed + 5, gather: .6 });
  // In the middle of the front the cloth has the most room, and the deepest folds of all would look like a stain there.
  const folded = (a, y, rim = 1) => (y < waist ? fold(a, y) * (1 - .5 * hump(a, 0, .5) * smooth(waist - .55, waist - .3, y)) : rise(a, y) * smooth(1.3, 1.2, y) + hang(a, y) * smooth(1.2, 1.29, y) * mix(.3, 1, smooth(0, .05, rim)));
  /** On the sleeve: metres down the forearm, distance to the calm cloth, and how far round the lower side of a lifted arm. */
  const bell = (x, y, z) => {
    const f = room.inFore(x, y, z), t = -f[1], open = clamp((t + .05) / (wrist + .05), 0, 1), full_ = mix(.0385, wide, open ** 1.5), sink = Math.max(full_ - .045, 0), r = full_ * mix(1, .5, smooth(wrist + .03, wrist + tip, t)), back = f[2] + sink; // in front it always clears the arm
    return { t, f, back, d: (Math.hypot(f[0], back) - r) * .9, under: -back / Math.max(Math.hypot(f[0], back), .008) };
  };
  const arm = (x, y, z) => {
    const s = room.downArm(x, y, z); if (Math.abs(x) < .1 || s < -.09) return 9;
    const own = seed + (x > 0 ? 1.3 : 4.1), u = room.inArm(x, y, z), turn = Math.atan2(u[2], u[0]), { t, f, back, d } = bell(x, y, z), crook = hump(s, .26, .07) * smooth(-.6, .6, Math.sin(turn));
    const tight = smin(room.armUpper(x, y, z), room.armLower(x, y, z), .03) - snug - .004 * smooth(.05, .25, s) - .0045 * crook * (crumple(s, turn, .034, own) - .4) - .0045 * smooth(.02, .5, noise(Math.cos(turn) * 1.7 + own, Math.sin(turn) * 1.7, s * 5)) * hump(s, .13, .15);
    const flow = smooth(-.02, wrist, t), way = Math.atan2(back, f[0]), wave = Math.cos(way * 4 + own + 2.4 * t) + .6 * Math.cos(way * 7 - own - 3 * t);
    return mix(tight, d - .0085 * flow * wave, smooth(-.05, .05, t)); // one tube that opens, without a seam at the elbow
  };
  /** Metres inside the hole for neck and shoulders. */
  const throat = (x, y, z) => { if (y < 1.3) return -.08; const dz = z + .012, k = Math.hypot(x / neck[0], dz / neck[dz > 0 ? 1 : 2]); return (1 - k) * .085; };
  const outer = even((x, y, z) => {
    let t = trunk(x, y, z); const s = y > .5 ? arm(x, y, z) : 9; if (Math.min(t, s) > .1) return Math.min(t, s) - .04;
    if (t < .1) {
      const rim = -throat(x, y, z); if (rim < .05) t = mix(t, room.torso(x, y, z) - ease, smooth(.05, .008, rim)); // a neckline that stands off would show the dark inside
      const free = Math.min(smooth(-.01, .05, s), 1); t -= folded(around(x, z), y, -throat(x, y, z)) * free;
      if (ribbon) t = mix(t, trunk(x, y, z) - .0035, smooth(.0135, .0115, Math.abs(y - waist)) * free);
    }
    return smin(t, s, mix(.016, .03, smooth(1.3, 1.42, y)));
  });
  const lowest = (x, z) => { const a = around(x, z); return hem + .006 * Math.cos(a * 2 + seed) + torn(ragged, Math.cos(a), Math.sin(a), seed); };
  const past = (x, y, z) => { // metres past the end of the sleeve
    if (Math.abs(x) < .2 || y < .4) return -.1;
    const { t, under, f, d } = bell(x, y, z), side = x > 0 ? 1 : 4; if (t < 0 || d > .024) return -.1; // further out it is the skirt beside it
    return (t - wrist - tip * smooth(-.4, .95, under) + worn * (noise(under * 2 + side, f[0] * 14, seed) + 1.6 * Math.max(noise(under * 3.5, side, f[0] * 24) - .1, 0))) * .55;
  };
  const cut = (x, y, z) => smax(throat(x, y, z), Math.max(past(x, y, z), Math.abs(x) > .3 ? -.1 : lowest(x, z) - y), .004);
  const sleeved = armedWeights(room), hung = robeWeights(room, { above: sleeved }), bags = ["bagL", "bagR"].map((name) => order.indexOf(name));
  const weigh = (x, y, z, out = new Map()) => {
    const X = x / unit, Y = height(y); if (Math.abs(X) < .25 || Y < .5 || bags[0] < 0) return hung(x, y, z, out);
    const { t, under, d } = bell(X, Y, z / unit); if (d > .03) return hung(x, y, z, out);
    const go = Math.max(smooth(wrist - .11, wrist + .02, t) * smooth(-.1, .7, under), smooth(wrist + .005, wrist + .05, t)); // the change is short, or the cloth between arm and point would turn inside out
    if (go < 1) for (const [id, w] of sleeved(x, y, z)) out.set(id, (out.get(id) ?? 0) + w * (1 - go));
    if (go > 0) { const id = bags[X >= 0 ? 0 : 1]; out.set(id, (out.get(id) ?? 0) + go); }
    return out;
  };
  const dyed = dye(hex, { wear: .1, dirt, dirtTop: hem + .7, vary: .05, seed: seed + 3, fade: .06 }), band = ribbon && color(ribbon);
  const sheet = room.layer({
    name: "gown", surface, triangles, thick: .0055, swell: .007, cell: .004, round: .0026, bounds: [[-.86, hem - .05, -.42], [.86, 1.56, .36]], outer, cut, weigh, reach: .011,
    lenses: [[...room.joint("upperArmL"), .1, .8], [...room.joint("handL"), .17, 1]], // where cloth bends when the arm comes down, and where the point changes from the arm to its own bone
    hides: (x, y) => (y < .7 ? .2 : .014), trim: edge && { hex: edge, wide: .0085, even: true, at: (x, y, z) => Math.min(-throat(x, y, z), -past(x, y, z) / .55) },
    paint(x, y, z, n, info) {
      const c = dyed(x, y, z, n, info), free = Math.abs(x) < .3 ? smooth(-.01, .05, y > .5 ? arm(x, y, z) : 9) : 0, up = Math.abs(y - waist);
      // Light hardly reaches into a fold of thin cloth, and a ghost's own light hides what little shade is left; so some of it is painted.
      const depth = free * folded(around(x, z), y) / (y < waist ? deep : high); shade(c, 1 - ink * smooth(.05, -.4, depth) * smooth(.012, .03, up) + .06 * smooth(.2, .5, depth));
      if (band && Math.abs(x) < .2 && up < .016) { tint(c, shade([...band], .92 + .25 * info.edge + .1 * noise(x * 30, y * 300, z * 30)), smooth(.0128, .0116, up)); shade(c, 1 - .35 * hump(up, .013, .0016)); }
      return c;
    },
    density: (x, y) => grain(y > 1.15 ? 2.8 : 3.8), ...o.layer,
  });
  Object.assign(sheet.shape, { trunk, center, radius: cloth.radius });
  return [sheet];
}
