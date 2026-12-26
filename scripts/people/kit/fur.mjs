import { clamp, color, hump, mix, noise, shade, smax, smooth, tint } from "./sdf.mjs";
import { dye, even, grain, layOver } from "./cloth.mjs";
import { mantleWeights, onArm, sliding, thrown } from "./wraps.mjs";

/** Fur: thick, clumped, tongue over tongue like shingles, each lock coming to a point. */

const TAU = Math.PI * 2, hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

/**
 * Locks of fur, as [how high they stand from 0 to 1, how far along their length from root to tip]. a: the angle round
 * the body, run: metres down the fur. count: how many lie side by side round the body, long: length of one.
 */
export function locks(a, run, { count = 44, long = .08, seed = 1 } = {}) {
  let best = 0, tip = 0;
  for (const [n, l, k] of [[count, long, 1], [Math.round(count * 1.37), long * .8, 7]]) {
    const place = a / TAU * n + .35 * Math.sin(run * 31 + k), i = Math.floor(place), own = ((i % n) + n) % n;
    const t = run / l + hash(own, seed + k), row = Math.floor(t), s = t - row, lean = (hash(own, row + seed) - .5) * .7 * s, q = Math.abs(place - i - .5 - lean * .5) * 2;
    const high = smooth(0, .75, s) * smooth(1, .93, s) * clamp((1.04 - .72 * s ** 2.2 - q) * 2.4, 0, 1) * (.65 + .35 * hash(own + 3, row + k));
    if (high > best) { best = high; tip = s; }
  }
  return [best, tip];
}

/**
 * A heavy pelt round the shoulders, thick and clumped. Needs mantleBones(). on: the layers it lies on. reach: metres down
 * the upper arm; drop: height of its lower edge in front and behind; open: half the gap at the throat; thick: how far
 * it stands off; long: length of a lock; hex: the roots, second: the tips, streak: a paler strip down the back or null.
 * tufts: how many pointed clumps the lower edge ends in, 0 for a fine ragged edge. With tufts the mesh is one calm pelt
 * and the locks lie in the texture alone, `relief` of their height; the game's shader draws the single hairs (as it does
 * the fibres of wood): a cleaner outline, and half the file. rim: how thick it still is on the arms, a share of thick.
 */
export function furMantle(room, o = {}) {
  const { on = [], hex = "#2a1f18", second = "#6b5440", streak = "#8d7a62", reach = .14, drop = [1.25, 1.2], open = .03, thick = .024, long = .08, count = 56, strands = .22, tufts = 0, relief = .5, rim = .5, seed = 17, triangles = 2000, under = [] } = o;
  const lead = [on].flat()[0], box = [[-.4, Math.min(...drop) - .1, -.34], [.4, 1.58, .3]], base = thrown(room, on, .06, box), sleeve = onArm(room, reach), angle = (x, z) => Math.atan2(x, z + .014), run = (x, y, z) => (1.5 - y) * .86 + Math.hypot(x * .8, z + .014) * .62;
  const ruff = (x, y, z) => { const ring = Math.hypot(x * .8, z + .014); return .022 * smooth(.15, .085, ring) * smooth(1.34, 1.42, y); };
  const pelt = (x, y, z) => {
    const s = base(x, y, z); if (s > .13) return s - .07;
    return s - thick * mix(.75, rim, smooth(.13, .2, Math.abs(x))) - ruff(x, y, z) - (tufts ? thick * (.12 + .07 * noise(x * 11 + seed, y * 11, z * 11)) : 0);
  };
  const field = (x, y, z) => {
    const s = pelt(x, y, z); if (s > .055) return s;
    const [high] = locks(angle(x, z), run(x, y, z), { count, long, seed }), fine = noise(angle(x, z) * 34, y * 7, z * 7 + seed);
    return s - (tufts ? relief * thick * .3 * (high - .5) : thick * .3 * high) - .0016 * fine * (tufts ? relief : 1);
  };
  const outer = even(field);
  // Clumps of long hair at the edge, no two alike in length, width and place; short ones hang between the long ones.
  const row = (a, n, most, k) => {
    let far = 0; const p = a / TAU * n + .6 * noise(Math.cos(a) * 2 + seed, Math.sin(a) * 2, k);
    for (let i = Math.floor(p) - 1; i < Math.floor(p) + 2; i++) { const own = (i % n + n) % n, t = Math.abs(p - i - .5 - .6 * (hash(own, k) - .5)) / (.42 + .34 * hash(own, k + 1)); if (t < 1) far = Math.max(far, most * (.22 + .78 * hash(own, k + 2) ** 1.7) * (1 - t) ** .85); }
    return far;
  };
  const clumps = (a) => Math.max(row(a, tufts, .084, seed), row(a, Math.round(tufts * 1.8), .04, seed + 5));
  const cut = tufts ? (x, y, z) => {
    const a = angle(x, z), ring = Math.hypot(x * .8, z + .014), tip = clumps(a), low = mix(drop[1], drop[0], smooth(-.03, .05, z)) - y;
    const gap = open && z > 0 ? open + .22 * Math.max(1.44 - y, 0) - Math.abs(x) - .007 * Math.sin(y * 74 + (x > 0 ? 1 : 3)) : -.05;
    return smax(smax(low, sleeve(x, y, z), .05) - tip + .014, Math.max(y > 1.36 ? .07 - ring : -.05, gap), .012);
  } : (x, y, z) => {
    const a = angle(x, z), [high] = locks(a, .055 + .02 * Math.sin(a * 5), { count: count * 1.4 | 0, long: .075, seed: seed + 3 }), tongues = .024 * (high - .4) + .008 * noise(Math.cos(a) * 9, Math.sin(a) * 9, seed);
    const low = mix(drop[1], drop[0], smooth(-.03, .05, z)) - y, ring = Math.hypot(x * .8, z + .014), gap = open && z > 0 ? open + .22 * Math.max(1.44 - y, 0) - Math.abs(x) - tongues * .4 : -.05;
    return smax(smax(low, sleeve(x, y, z), .05) - tongues, Math.max(y > 1.36 ? .07 - ring : -.05, gap), .008);
  };
  const tips = color(second), pale = streak && color(streak);
  const make = (shape) => room.layer({
    name: "fur", ...(tufts ? { surface: "wood", fibre: [0, 1, 0] } : { surface: "wool" }), triangles, thick: thick * .5, swell: thick * .3, cell: .0055, round: .006, still: .1, bounds: box, outer: shape, cut, under, weigh: lead?.name === "cloak" ? lead.weigh : mantleWeights(room, true), hides: (x) => .055 + sliding(x),
    paint: dye(hex, {
      wear: 0, vary: .22, seed, fade: .05, print: (x, y, z, c) => {
        const [high, tip] = locks(angle(x, z), run(x, y, z), { count, long, seed });
        tint(c, tips, .75 * smooth(.25, 1, tip) * high); shade(c, .5 + .75 * high);
        if (pale) tint(c, pale, .55 * hump(x, 0, .05) * smooth(.02, -.03, z) * high);
        shade(c, 1 + strands * noise(angle(x, z) * 46, y * 9, z * 9 + seed));
      },
    }), density: () => grain(tufts ? 3 : 2.2), ...o.layer,
  });
  const sheet = make(outer);
  if (tufts) { const calm = make(even(pelt)); sheet.sculpt = calm.sculpt; sheet.inside = calm.inside; }
  layOver(on, sheet); return [sheet];
}
