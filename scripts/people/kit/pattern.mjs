import { clamp, color, mix, smooth } from "./sdf.mjs";
import { armhole } from "./sleeves.mjs";

/** Woven patterns that follow the cloth, and buttons. A pattern is (x, y, z) => colour; garments take it as `pattern`. */

const wrap = (v) => ((v % 1) + 1) % 1;
/** The girth of a tube of cloth, rounded so that a pattern of this size meets itself at the back. */
const closing = (radius, size) => size * Math.max(Math.round(Math.PI * 2 * radius / size), 1) / (Math.PI * 2);

/**
 * Which thread runs here: [across, along] in metres of cloth. Trunk, sleeves and legs are separate pieces with their own lines, as if they were cut and sewn.
 * `size` is the pattern's width; it is needed to close it at the back.
 */
export function threads(room, size) {
  const { seam } = armhole(room), trunk = closing(.1327, size), arm = closing(.052, size), leg = closing(.075, size);
  return (x, y, z, piece = null) => {
    if (piece !== "leg" && Math.abs(x) > .11 && seam(x, y, z) > 0) { const p = room.inArm(x, y, z); return [Math.atan2(p[2], p[0]) * arm, room.downArm(x, y, z)]; }
    if (piece === "leg") { const p = room.inThigh(x, y, z); return [Math.atan2(p[0], p[2]) * leg, y]; }
    return [Math.atan2(x / .1327, z / .11) * trunk, y - .8 * Math.abs(z + .012) * smooth(1.36, 1.43, y)]; // over the shoulders the lines run on towards the seam on top
  };
}

/**
 * Checked cloth: warp and weft carry the same stripes, so squares are darkest where two bands cross.
 *   colors  [ground, band] or [ground, band, thin line], hex   size  metres from square to square
 *   band    share of the size that is band                     line  width of the thin line, as a share
 *   piece   "leg" for trousers and hose; shirts need nothing
 * The fifth argument of the pattern may be [across, along] for a piece with lines of its own, such as a collar.
 */
export function checks(room, o = {}) {
  const { colors = ["#d9cdb4", "#8a3b2f", "#2f3f58"], size = .034, band = .5, line = .1, piece: own = null } = o, [ground, wide, thin] = colors.map((hex) => color(hex)), run = threads(room, size), e = .0011 / size;
  const thread = (t) => {
    const p = Math.abs(wrap(t / size) - .5), c = [...ground], w = smooth(band / 2 + e, band / 2 - e, p); // the band lies in the middle of the square
    for (let i = 0; i < 3; i++) c[i] = mix(c[i], wide[i], w);
    if (thin) { const l = smooth(line / 2 + e, line / 2 - e, .5 - p); for (let i = 0; i < 3; i++) c[i] = mix(c[i], thin[i], l); }
    return c;
  };
  return (x, y, z, n, piece = own) => { const [u, v] = Array.isArray(piece) ? piece : run(x, y, z, piece), a = thread(u), b = thread(v); return a.map((c, i) => (c + b[i]) / 2); };
}

/** Stripes along the body or the limb. `colors` take turns, `size` is the width of one of them in metres. */
export function stripes(room, o = {}) {
  const { colors = ["#6f4f86", "#d8c28e"], size = .02, piece = "leg" } = o, list = colors.map((hex) => color(hex)), run = threads(room, size * list.length);
  return (x, y, z) => { const p = run(x, y, z, piece)[0] / size, i = Math.floor(p), f = p - i, at = (k) => list[((k % list.length) + list.length) % list.length], t = smooth(1 - .0012 / size, 1, f); return at(i).map((c, k) => mix(c, at(i + 1)[k], t)); };
}

/** Puts a pattern under a cloth's own ageing: `paint` was made for the colour `hex` and is tinted from there. */
export function printed(paint, hex, pattern) {
  if (!pattern) return paint;
  const base = color(hex);
  return (x, y, z, n, info) => { const c = paint(x, y, z, n, info), p = pattern(x, y, z, n); return c.map((v, i) => clamp(v * p[i] / Math.max(base[i], .02), 0, 1)); };
}

/** A row of buttons on the front of a garment: `heights` down the middle, `rise` the distance to the cloth. Returns a field for `extra`; `field.on` tells the paint where they are. */
export function buttons(heights, rise, { size = .0062, x: at = 0, high = .0026 } = {}) {
  const field = (x, y, z) => {
    if (z < 0 || Math.abs(x - at) > .03) return 9;
    let d = 9; for (const h of heights) d = Math.min(d, Math.hypot(x - at, y - h));
    if (d > .03) return d - size;
    const up = rise(x, y, z) - high * .6, out = Math.max(d - size + .0014, 0), over = Math.max(Math.abs(up) - high * .5, 0);
    return Math.hypot(out, over) - .0014;
  };
  field.on = (x, y, z) => field(x, y, z) < .0008;
  return field;
}
/** Evenly spread heights. */
export const spread = (from, to, count) => Array.from({ length: count }, (_, i) => mix(from, to, count === 1 ? 0 : i / (count - 1)));
