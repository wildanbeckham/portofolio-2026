import { clamp, color, hump, mix, noise, shade, smax, smooth, tint } from "./sdf.mjs";
import { curve } from "./hair.mjs";
import { headLayer, onHead } from "./headspace.mjs";
import { luck } from "./hats.mjs";

/** Feathers and plumes, modelled barb by barb: a quill, and on both sides tufts that part, slant and droop. */

/** Bones of the small plume on a helmet, for the figure's `extras`. They stand up from the crown and lag when the head moves. */
export const plumeBones = [
  { name: "plume1", parent: "head", at: [0, .192, -.03], spring: { length: -.1, stiffness: .9, drag: .5, weight: 0 } },
  { name: "plume2", parent: "plume1", at: [0, .06, -.05], spring: { length: -.12, stiffness: .7, drag: .5, weight: 0 } },
];
/** Bones of one very long feather on a wide hat, pinned at the wearer's right. */
export const featherBones = [
  { name: "feather1", parent: "head", at: [-.088, .15, .01], spring: { length: -.16, stiffness: 1, drag: .5, weight: 0 } },
  { name: "feather2", parent: "feather1", at: [-.03, .09, -.1], spring: { length: -.16, stiffness: .8, drag: .5, weight: 0 } },
  { name: "feather3", parent: "feather2", at: [-.022, .012, -.13], spring: { length: -.16, stiffness: .62, drag: .5, weight: 0 } },
];

const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Feathers as one layer. Each of `feathers` is { path, side, width, soft, tufts, droop, bare }:
 * path: points from quill to tip in head millimetres; side: the way the broad side spreads; width: half its width.
 * soft 0 to 1: from a neat goose quill to a loose ostrich plume; tufts: how many on each side, 4 triangles each;
 * droop: millimetres their ends hang down; bare: share of the quill without barbs.
 * swing: names of the spring bones they hang on, from foot to tip.
 */
export function feathers(room, { feathers: list, hex, swing, name = "feather", seed = 1, fineness = 1.7, ...rest }) {
  const { toBind, fromBind } = onHead(room), { order } = room.figure, spots = [], triangles = [], base = color(hex), dark = shade(color(hex), .5), light = tint(shade(color(hex), 1.25), [.95, .78, .66], .06), pale = tint(color(hex), [.82, .68, .52], .55);
  const bones = swing.map((bone) => { const id = order.indexOf(bone); if (id < 0) throw new Error(`Put ${bone} into the extras of the figure`); return id; });
  const put = (at, t, u, half, n, f) => { spots.push({ at, t, u, half, n, f }); return spots.length - 1; };
  list.forEach(({ path, side, width, soft = .3, tufts = 14, droop = 0, bare = .08 }, f) => {
    const at = curve(path), long = Array.from({ length: 40 }, (_, i) => Math.hypot(...sub(at((i + 1) / 40), at(i / 40)))).reduce((a, b) => a + b);
    const axes = (t) => { const along = unit(sub(at(Math.min(t + .01, 1)), at(Math.max(t - .01, 0)))), s = unit(sub(side, along.map((v) => v * dot(side, along)))); return { along, s, n: cross(along, s) }; };
    const slant = mix(.95, .62, soft);
    const spot = (t, u, sign, fall = 0) => { // on the feather: t along the quill, u across it in millimetres
      const p = at(clamp(t, 0, 1)), { along, s, n } = axes(clamp(t, 0, 1)), past = Math.max(t - 1, 0) * long, curl = -(.0022 + .004 * soft) * u * u;
      return p.map((v, i) => v + s[i] * u * sign + n[i] * curl + along[i] * past - (i === 1 ? fall : 0));
    };
    const quill = [], rows = tufts + 1, stem = [];
    for (let i = 0; i < rows; i++) { const t = mix(bare, 1, i / tufts), { n } = axes(t); quill.push(put(at(t).map((v, c) => v + n[c] * .4), t, 0, width, n, f)); }
    for (const sign of [1, -1]) {
      const inner = []; // half way out the tufts still hold together
      const wide = (t) => { const s = (t - bare) / (1 - bare); return width * smooth(-.12, .22, s) * (1 - .82 * smooth(.6, 1.04, s)) * (sign > 0 ? 1 : .84); };
      for (let i = 0; i < rows; i++) { const t = mix(bare, 1, i / tufts), w = wide(t) * .5; inner.push(put(spot(t + w * slant / long, w, sign), t, w * sign, wide(t), axes(t).n, f)); }
      for (let i = 0; i < tufts; i++) {
        const odd = (k) => luck(i + 40 * f, k + (sign > 0 ? 0 : 9), seed), t0 = mix(bare, 1, i / tufts), t1 = mix(bare, 1, (i + 1) / tufts), t = (t0 + t1) / 2, w = wide(t) * (1 + (.16 + .2 * soft) * (odd(1) - .5)), way = slant * (1 + .3 * (odd(2) - .5));
        const fall = droop * (.6 + .8 * odd(3)) * (w / width), pinch = mix(.05, .13, soft), lift = soft * 5 * (odd(4) - .5), n = axes(t).n;
        const one = spot(mix(t0, t1, pinch) + w * way / long, w * .985, sign, fall), two = spot(mix(t1, t0, pinch * .5) + w * (way + .06) / long, w, sign, fall * .92);
        const a = put(one.map((v, c) => v + n[c] * lift), t0, w * sign, w, n, f), b = put(two.map((v, c) => v + n[c] * lift), t1, w * sign, w, n, f), [q0, q1, m0, m1] = [quill[i], quill[i + 1], inner[i], inner[i + 1]];
        for (const tri of [[q0, q1, m1], [q0, m1, m0], [m0, m1, b], [m0, b, a]]) triangles.push(sign > 0 ? tri : [tri[0], tri[2], tri[1]]);
      }
    }
    // The stem: a thin wedge at the foot, where barbs are missing. Further out it is painted on, and bends with the feather.
    for (const t of [0, bare * .5, bare + .05]) { const { s, n } = axes(t), r = mix(2.3, .8, t); stem.push([1, -1].map((k) => put(at(t).map((v, c) => v + s[c] * r * k + n[c] * 1.1), t, r * k * .4, 2.4, n, f))); }
    for (let i = 0; i < 2; i++) triangles.push([stem[i][0], stem[i][1], stem[i + 1][1]], [stem[i][0], stem[i + 1][1], stem[i + 1][0]]);
  });
  /** The nearest corner knows what is there; between corners its numbers are blended. */
  const cell = 14, bins = new Map(), key = (x, y, z) => `${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z / cell)}`;
  spots.forEach((s, i) => { const k = key(...s.at); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(i); });
  const memo = { x: NaN, y: NaN, z: NaN, t: 0, u: 0, half: 1, f: 0, h: 0 };
  const read = (x, y, z) => {
    if (memo.x === x && memo.y === y && memo.z === z) return memo;
    const near = []; for (let r = 1; r < 5 && near.length < 4; r++) { near.length = 0; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) for (const s of bins.get(key(x + i * cell, y + j * cell, z + k * cell)) ?? []) near.push([Math.hypot(...sub(spots[s].at, [x, y, z])), s]); }
    near.sort((a, b) => a[0] - b[0]); Object.assign(memo, { x, y, z, t: 0, u: 0, half: 0, h: 60 }); if (!near.length) return memo;
    let sum = 0, h = 0; const f = spots[near[0][1]].f; memo.f = f;
    for (const [d, i] of near.slice(0, 5)) { const s = spots[i]; if (s.f !== f) continue; const w = 1 / (d * d + 1); sum += w; memo.t += s.t * w; memo.u += s.u * w; memo.half += s.half * w; h += dot(sub([x, y, z], s.at), s.n) * w; }
    memo.t /= sum; memo.u /= sum; memo.half /= sum; memo.h = near[0][0] > 9 ? near[0][0] - 4 : h / sum; return memo;
  };
  const low = [0, 1, 2].map((c) => Math.min(...spots.map((s) => s.at[c])) - 4), high = [0, 1, 2].map((c) => Math.max(...spots.map((s) => s.at[c])) + 4);
  /** Lines of the barbs, slanting away from the quill. */
  const barbs = ({ t, u, f }) => { const l = list[f], q = t * 260 - Math.abs(u) * mix(.95, .62, l.soft ?? .3); return Math.sin(q * 2.1) + .6 * noise(q * .9, u > 0 ? 1 : 6, f + seed); };
  const layer = headLayer(room, {
    name, surface: "wool", triangles: triangles.length, fineness, reach: .6, bounds: [low, high], outer: (x, y, z) => read(x, y, z).h, cut: () => -30, boxed: true, open: true,
    paint(x, y, z) {
      const spot = read(x, y, z), { t, half, f } = spot, u = Math.abs(spot.u), c = shade([...base], .92 + .13 * barbs(spot) + .12 * noise(t * 11, spot.u > 0 ? 2 : 7, f + seed));
      tint(c, dark, .42 * smooth(.5, 0, u / Math.max(half, 1)) + .3 * smooth(.25, 0, t)); tint(c, light, .55 * smooth(.45, 1, u / Math.max(half, 1)) + .15 * smooth(.6, 1, t));
      return tint(c, pale, .7 * smooth(2.2, .8, u) * smooth(1, .6, t));
    },
    weigh: fromBind((x, y, z) => { const s = clamp(read(x, y, z).t, 0, 1) * bones.length - .5, i = clamp(Math.floor(s), 0, bones.length - 1), f = i === bones.length - 1 || s < 0 ? 0 : smooth(0, 1, s - i); return new Map(f > 0 ? [[bones[i], 1 - f], [bones[i + 1], f]] : [[bones[i], 1]]); }),
    ...rest,
  });
  layer.mesh = () => ({ positions: Float32Array.from(spots.flatMap((s) => toBind(s.at))), indices: Uint32Array.from(triangles.flat()) });
  layer.lit = (x, y, z, seen) => Math.max(seen, .72); // thin barbs let light through, and they swing away from what is near
  return layer;
}

/**
 * A small plume for a helmet: a few soft feathers in a metal socket. Needs plumeBones in the figure's extras.
 * hex: its colour; size: 1 is about 17 cm; at: the socket on the crown in head millimetres; count: feathers, about
 * 100 triangles each; fall: how much lower than usual the tips hang behind the helmet, in millimetres; metal: colour of
 * the socket. Returns [plume, socket].
 */
export function plume(room, o = {}) {
  const { hex = "#8f1d24", size: k = 1, at: [px, py, pz] = [0, 193, -30], count = 3, fall = 0, metal = "#b98a3c", seed = 2 } = o, base = color(metal);
  const list = Array.from({ length: count }, (_, i) => {
    const s = i - (count - 1) / 2, a = Math.abs(s);
    return { width: (31 - 4 * a) * k, soft: 1, tufts: 11, droop: 15 * k, bare: .07, side: [-1, .35 * s, -.15 * s], path: [[px, py + 6, pz], [px + s * 5 * k, py + (50 - 3 * a) * k, pz - 6 * k], [px + s * 15 * k, py + (84 - 10 * a) * k, pz - 44 * k], [px + s * 26 * k, py + (74 - 14 * a) * k - fall * .3, pz - 98 * k], [px + s * 32 * k, py + (30 - 12 * a) * k - fall, pz - 134 * k]] };
  });
  return [feathers(room, { feathers: list, hex, swing: ["plume1", "plume2"], name: "plume", seed }), headLayer(room, {
    name: "socket", surface: "brass", triangles: 90, cell: 1.8, round: .6, reach: 3, bounds: [[px - 14, py - 14, pz - 14], [px + 14, py + 24, pz + 14]],
    outer: (x, y, z) => { const r = Math.hypot(x - px, z - pz + (y - py) * .12), v = y - py; return smax(r - 5.4 - 5 * smooth(4, -8, v) - 1.2 * hump(v, 15, 3), Math.max(v - 18, -10 - v), 1.5); }, paint: (x, y, z, n, info) => shade([...base], .75 + .5 * info.edge - .3 * info.hollow),
  })];
}

/**
 * One very long feather for a wide hat, pinned at the wearer's right and sweeping back over the brim. Needs
 * featherBones in the extras. long: 1 is about 45 cm; width: half its width in mm; at: where the quill goes in.
 */
export function longFeather(room, o = {}) {
  const { hex = "#a3262a", long: k = 1, width = 32, at: [px, py, pz] = [-88, 150, 10], tufts = 24, seed = 4 } = o;
  return feathers(room, { hex, seed, swing: ["feather1", "feather2", "feather3"], feathers: [{ width, soft: .6, tufts, droop: 7, bare: .1, side: [.55, -.8, -.25], path: [[px + 8, py - 24, pz + 30], [px - 12, py + 44 * k, pz - 14 * k], [px - 40, py + 104 * k, pz - 100 * k], [px - 64, py + 112 * k, pz - 216 * k], [px - 74, py + 52 * k, pz - 330 * k]] }] });
}

