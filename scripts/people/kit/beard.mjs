import { clamp, dice, hump, mix, noise, smooth } from "./sdf.mjs";
import { hairOf, normalOf, onto, unit } from "./hair.mjs";
import { tress } from "./groom.mjs";

/**
 * Eyebrows: small tufts, upright near the nose and lying down towards the temple, over the same brow in paint.
 *   thick 1, arch 1, height 0 and tilt 0 (millimetres; above 0 the outer end climbs), count: tufts to a side
 *   gap: { side: 1, at: .5, wide: .09 } leaves a bare spot, for a scar; at runs from the nose (0) to the temple (1)
 */
export function eyebrows(figure, body, { thick = 1, arch = 1, height = 0, tilt = 0, seed = 3, count = 11, gap = null, ...o } = {}) {
  const random = dice(seed), { skin } = body.head, locks = [];
  const face = (x, y, up) => { let z = 104; for (let i = 0; i < 12; i++) z -= skin(x, y, z) - up; return [x, y, z]; };
  const middle = (t) => 85.5 + height + arch * 6 * Math.sin(Math.PI * Math.pow(t, 1.3) * .86) + tilt * (t - .4) * 6;
  for (const side of [1, -1]) for (let i = 0; i < count; i++) {
    const t = i / (count - .4); if (gap && gap.side === side && Math.abs(t - gap.at) < gap.wide) continue;
    const l = mix(10, 12.5, smooth(0, .3, t)) * mix(1, .75, smooth(.5, 1, t)) * mix(.88, 1.12, random()), lean = mix(.75, .02, smooth(0, .34, t)) - .2 * smooth(.6, 1, t) + (random() - .5) * .16, x = mix(11.5, 46, t) - 1.5 * smooth(.2, 0, t), low = middle(t) - mix(2, .4, smooth(0, .35, t)) * thick + (random() - .5) * .9;
    const end = Math.min((x + Math.cos(lean) * l - 11) / 40, 1.04), rise = mix(low + Math.sin(lean) * l * thick, middle(Math.min(end, 1)) + .4 * thick, smooth(.05, .4, t));
    const points = [0, .5, 1].map((s) => { const [a, b, c] = face(x + Math.cos(lean) * l * s, mix(low, rise, s) + .5 * Math.sin(s * Math.PI), mix(-.2, .75, smooth(0, .5, s))); return [a * side, b, c]; }), half = mix(2.5, 1.7, smooth(.25, 1, t)) * thick;
    locks.push(tress({ id: i * 3 + (side > 0 ? 1 : 40), points, out: ([px]) => [px * .008, .3, 1], arch: .55, side: 3.6, thin: 7.5, rows: [0, .55, 1], width: (s) => half * mix(.8, 1, smooth(0, .3, s)) * mix(1, .6, smooth(.5, 1, s)) }));
  }
  hairOf(figure, body, { locks, name: "brows", ...o });
}

/**
 * Beards and moustaches: short tresses that grow out of the face's own skin, over a painted shadow of the same hairs, so
 * the edge is soft and uneven and no skin shows between. Every tress moves with the place it grows from, the upper lip or
 * the jaw, never with whatever it happens to hang over. Millimetres of the head.
 */

/** Where beard hair grows, 0 to 1, for each cut. ax is the distance from the middle of the face. */
const areas = (body) => {
  const { mouth, half } = body.head.region, { chinDrop: drop } = body.head.face, bare = (ax, y) => 1 - .85 * hump(Math.hypot((ax - half * .72) / 9, (y + 19) / 6.5), 0, 1); // the bare spots beside the soul patch
  const lip = (x, y) => smooth(-.4, 2.6, mouth.line(x) - mouth.low(x) - y); // starts below the lower lip
  const beside = (ax, x, y) => (ax > half - 3 ? Math.max(smooth(half + 1.5, half + 7, ax), lip(x, y)) : lip(x, y));
  return {
    full: (x, y, z) => { const ax = Math.abs(x), high = mix(-2, 38, smooth(30, 62, ax)) + 26 * smooth(62, 69, ax) * smooth(36, 20, z) + 3 * noise(x * .1, y * .1, 4); return smooth(high + 5, high - 13, y) * smooth(-66 - drop, -52 - drop, y + .1 * z) * smooth(-3, 11, z - 9 * smooth(-14, 6, y) - .5 * Math.max(-12 - y, 0) - .16 * Math.max(y - 30, 0) + 3 * noise(y * .1, z * .1, x)) * beside(ax, x, y) * bare(ax, y); },
    chin: (x, y, z) => { const ax = Math.abs(x); return smooth(27, 17, ax + .12 * (y + 30)) * lip(x, y) * smooth(-62 - drop, -50 - drop, y) * smooth(40, 58, z) * bare(ax, y) * (y > -23 ? smooth(11, 6, ax) : 1); },
  };
};
const downs = {
  full: (p) => [-.004 * p[0], -1, mix(.42, .12, smooth(-20, -50, p[1])) + .5 * smooth(-46, -58, p[1])],
  chin: (p) => [-.045 * p[0], -1, .2 + .5 * smooth(-46, -58, p[1])], // the sides run together into a point
};

/**
 * Facial hair in the person's hair tones.
 *   moustache: { length: 15, wide: 1, thick: 1, droop: .5, curl: 0, count: 26 } wide counts in half mouths; curl turns the tips up
 *   beard: { cut: "full" | "chin", length: 18, chin: 30, lift: .5, wide: 6, count: 90 } millimetres on the cheeks and on the chin; lift: how far it stands off
 * Returns ink(x, y, z), how dark the skin below is painted (skinLayers takes it as `beard`).
 */
export function facialHair(figure, body, room, { seed = 3, moustache = null, beard = null, name = "beard" } = {}) {
  const random = dice(seed), { skin, region: { mouth, half } } = body.head, { headScale: k, headY } = body, tresses = [], all = areas(body);
  const nose = 31 - (body.head.face.noseLength - 1) * 26 - 13.5;
  const hold = (root) => room.weigh(root[0] * k, root[1] * k + headY, root[2] * k);
  /** Finds the skin from outside, straight towards the middle of the head. */
  const land = (turn, y) => { const d = [Math.sin(turn), 0, Math.cos(turn)]; let r = 135; for (let i = 0; i < 26; i++) { const s = skin(d[0] * r, y, d[2] * r); if (s < .05) break; r -= s * .85; if (r < 20) return null; } return [d[0] * r, y, d[2] * r]; };
  /** Lets a tress fall from its root: off the skin at first, then where it is combed and down, never into the face. */
  const fall = (root, way, length, lift, height, curl = 0, hug = 99) => {
    const steps = length > 24 ? 5 : 3, n = normalOf(skin, root), points = [onto(skin, root, -.5)]; let at = root;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps, to = unit(way(at, t)), d = unit(to.map((v, c) => v + n[c] * lift * (1 - t) + (c === 1 ? curl * t * t : 0)));
      at = at.map((v, c) => v + d[c] * length / steps); const least = height * smooth(0, .6, t) + .3, off = skin(...at); if (off < least) at = onto(skin, at, least); else if (off > least + hug) at = onto(skin, at, least + hug);
      points.push(at);
    }
    return points;
  };
  const add = (points, root, half0, { end = .5, ...more } = {}) => { const one = tress({ id: tresses.length, points, out: (p) => normalOf(skin, p), open: true, side: 4.5, arch: .9, rows: [0, .6, 1], width: (t) => half0 * mix(.7, 1, smooth(0, .3, t)) * mix(1, end, smooth(.45, 1, t)), ...more }); one.hold = hold(root); tresses.push(one); };

  let shadow = () => 0;
  if (beard) {
    const { cut = "full", length = 18, chin = 30, lift = .5, count = 90, thick = 4, wide = 6 } = beard, area = all[cut], way = downs[cut], reach = cut === "full" ? 1.62 : .62;
    shadow = area;
    let made = 0;
    for (let i = 0; made < count && i < count * 12; i++) {
      const full = i % 4 > 0, turn = (((i * .7548776662) % 1) * 2 - 1) * (full ? reach : .5), y = full ? mix(60, -62, (i * .5698402909 + .3) % 1) : mix(-24, -60, (i * .5698402909 + .3) % 1); if (cut === "chin" && y > -8) continue; // every fourth on the chin, where the beard is longest
      const root = land(turn, y), a = root ? area(...root) : 0; if (a < (cut === "chin" ? .5 : .2) || random() > .35 + a) continue;
      made++; const low = smooth(26, 10, Math.abs(root[0])) * smooth(-14, -34, root[1]), share = random(), long = mix(length, chin, low) * mix(.5, 1, a) * mix(.62, 1.08, share) * (cut === "chin" ? mix(1.15, .6, smooth(3, 22, Math.abs(root[0]))) : 1), wild = [(random() - .5) * .22, 0, (random() - .5) * .22];
      add(fall(root, (p) => way(p).map((v, c) => v + wild[c]), long, lift * mix(.35, 1.1, share), mix(1.4, thick, a) * mix(.6, 1, smooth(8, 26, long)) * mix(.4, 1, share), 0, mix(1.5, 40, smooth(.2, .8, low))), root, Math.min(mix(mix(wide * .7, wide, a), 8.4, low * smooth(18, 34, long)), long * .2) * mix(.85, 1.15, random()), { thin: clamp(long * .7, 10, 20), end: mix(.5, .8, low) });
    }
  }
  if (moustache) {
    const { length = 15, wide = 1, thick = 1, droop = .5, curl = 0, count = 26 } = moustache, span = half * wide;
    const top = (ax) => mix(nose, mouth.line(ax) + 5, smooth(6, span + 2, ax) ** 1.3), low = (ax) => mouth.line(ax) + mouth.top(ax) + .6;
    const before = shadow; shadow = (x, y, z) => { const ax = Math.abs(x); return Math.max(before(x, y, z), z > 70 ? smooth(span + 5, span - 4, ax) * smooth(top(ax) + 1.5, top(ax) - 3, y) * smooth(low(ax) - 2.5, low(ax) + .5, y) * mix(1, .55, hump(x, 0, 2.6)) : 0); };
    for (const side of [1, -1]) for (let i = 0; i < count / 2; i++) {
      const s = (i + .5) / (count / 2), row = i % 2, x = mix(2.2, span, s ** .9) + (random() - .5) * 1.5, y = mix(low(x), Math.max(top(x), low(x) + 1.5), row ? .85 : .35) + (random() - .5) * 1.2; let z = 122; for (let j = 0; j < 22; j++) z -= skin(x * side, y, z);
      const root = [x * side, y, z], away = mix(.25, 1, s), long = length * mix(.72, 1.15, s) * mix(.85, 1.15, random());
      add(fall(root, (p, t) => [side * away, -mix(1.1, droop, s) + (curl ? curl * smooth(.35, 1, t) * s * 2.4 : 0), .12 - .5 * s], long, .45 * thick, mix(1.4, 2.6, row) * thick), root, mix(3.6, 3, s) * mix(.85, 1.15, random()), { thin: Math.max(long * .6, 8), side: 5.5 });
    }
  }
  hairOf(figure, body, { locks: tresses, name, bright: .3 });
  return { ink: (x, y, z) => clamp(shadow(x, y, z), 0, 1) * mix(.42, .8, smooth(-.5, .4, noise(x * .9, y * .5, z * .9) + .5 * noise(x * .25, y * .2, z * .25))) }; // hairs, not a coat of paint
}
