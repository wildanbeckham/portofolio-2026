import { clamp, color, noise, smooth, tint } from "./sdf.mjs";

/**
 * Printed and woven patterns. A pattern is a function (u, v, c) that dyes the colour c in place: u runs round the
 * garment and v up from the hem, both in metres along the cloth, so lines stay straight along the weave whatever the
 * folds do. Give one to `print` of robe(), longSkirt(), apron() or shawl(). A texel is about two millimetres, so motifs
 * smaller than three centimetres turn to dust.
 */
const wrap = (x) => x - Math.floor(x), soft = .06;

/** Batik kawung: four seeds round a cross, in rows. size: width of one motif. */
export function kawung({ light = "#e2cda0", dark = "#4a2c18", size = .046 } = {}) {
  const seed = color(light), ground = color(dark);
  return (u, v, c) => {
    // Every seed is an almond between two crossings of a slanted grid.
    const a = (u + v) / size, b = (u - v) / size, along = (p) => Math.abs(wrap(p) - .5) * 2, i = Math.floor(a) + Math.floor(b);
    const [l, w] = i % 2 === 0 ? [along(a), along(b)] : [along(b), along(a)];
    const almond = 1 - Math.hypot(l / .84, w / .5), slit = 1 - Math.hypot(l / .5, w / .1), dot = .16 - Math.hypot(1 - l, 1 - w);
    tint(c, ground, 1); tint(c, seed, Math.max(smooth(-soft, soft, almond) * (1 - .85 * smooth(-soft * 2, soft * 2, slit)), smooth(-soft, soft, dot)));
  };
}

/** Batik parang: slanting rows of running knives between thin lines. size: distance of two rows. */
export function parang({ light = "#e6d6b0", dark = "#1d2740", accent = "#7a4a26", size = .058 } = {}) {
  const pale = color(light), ground = color(dark), brown = color(accent);
  return (u, v, c) => {
    const across = (u + v) / Math.SQRT2 / size, along = (u - v) / Math.SQRT2 / size, row = Math.floor(across), t = wrap(across), s = wrap(along * 1.5 + row * .5);
    // One knife: a drop that swings over to the next row.
    const bend = s - .5 - .28 * Math.sin((t - .5) * Math.PI), knife = .3 * Math.sin(clamp((t - .1) / .8, 0, 1) * Math.PI) ** .7 - Math.abs(bend), eye = .1 - Math.hypot(bend * .8, t - .62);
    const line = .07 - Math.min(t, 1 - t);
    tint(c, ground, 1); tint(c, brown, smooth(-.05, .05, knife - .07)); tint(c, pale, smooth(-.05, .05, .055 - Math.abs(knife - .03))); tint(c, pale, smooth(-.04, .04, eye)); tint(c, pale, smooth(-.03, .03, line));
  };
}

/** Stripes that run down the cloth, thin and thick by turns. widths: their places and widths within one repeat, 0 to 1. */
export function stripes({ hex = "#d8c39a", size = .07, widths = [[.2, .09], [.42, .03], [.52, .03]], amount = .85 } = {}) {
  const dye = color(hex);
  return (u, v, c) => { const t = wrap(u / size); for (const [at, wide] of widths) tint(c, dye, amount * smooth(wide / 2 + .012, wide / 2 - .012, Math.abs(t - at))); };
}

/** A woven check of two threads. */
export function checks({ hex = "#c9b48a", second = "#7a2f28", size = .09 } = {}) {
  const a = color(hex), b = color(second);
  return (u, v, c) => { const s = wrap(u / size), t = wrap(v / size); for (const p of [s, t]) { tint(c, a, .4 * smooth(.16, .13, Math.abs(p - .3))); tint(c, b, .55 * smooth(.035, .02, Math.abs(p - .72))); } };
}

/**
 * A printed border over the hem: a row of peaks (tumpal) between two bands. high: its height; hex: ground; light: drawing.
 * inner: a pattern for the cloth above it.
 */
export function border({ hex = "#6b2a24", light = "#e2c88e", high = .12, size = .055, inner = null } = {}) {
  const ground = color(hex), pale = color(light);
  return (u, v, c) => {
    if (v > high) { inner?.(u, v, c); return; }
    const t = v / high, peak = 1 - Math.abs(wrap(u / size) - .5) * 2, body = .26 + .56 * peak; // from the lower band up to a point
    tint(c, ground, 1);
    const line = (d, w) => smooth(w, w * .35, Math.abs(d));
    tint(c, pale, Math.max(line(t - .97, .035), line(t - .06, .04), line(t - .2, .035), .95 * line(t - body, .07), t < body && t > .26 ? .8 * line(t - .26 - (body - .26) * .55, .05) : 0, t > body + .08 && t < .92 ? smooth(.13, .07, Math.hypot(wrap(u / size + .5) - .5, (t - .72) * high / size)) : 0));
  };
}

/** Old embroidery or a painted device: any drawing in metres, fading where the cloth is worn. shape(u, v) is a distance. */
export function device({ hex = "#d9a93f", shape, worn = .25, seed = 1 }) {
  const dye = color(hex);
  return (u, v, c) => { const d = shape(u, v); if (d < .004) tint(c, dye, smooth(.0012, -.0012, d) * (1 - worn * smooth(.1, .5, noise(u * 40 + seed, v * 40, seed)))); };
}

