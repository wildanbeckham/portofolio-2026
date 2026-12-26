import { clamp, color, mix, noise, shade, smooth, tint } from "./sdf.mjs";

/** Clothes that are washed often and kept for long: patches sewn on by hand, and spots that never went out again. */

const thread = (d, run) => smooth(.0011, .0004, Math.abs(d)) * smooth(-.15, .25, Math.sin(run * 980));
/**
 * A sewn-on patch as a drawing in metres round (0, 0): draws on the colour c. wide, high: half its sides; turn: how
 * crooked it sits; hex: the other cloth; yarn: the thread.
 */
export const patch = ({ hex = "#6d6a58", wide = .026, high = .03, turn = .12, yarn = "#d9ccb0", seed = 1 } = {}) => {
  const cloth = color(hex), stitch = color(yarn), cs = Math.cos(turn), sn = Math.sin(turn);
  return (u, v, c) => {
    const a = u * cs + v * sn, b = v * cs - u * sn, edge = Math.max(Math.abs(a) - wide, Math.abs(b) - high) + .0014 * noise(a * 90 + seed, b * 90, seed);
    if (edge > .004) return;
    const light = c.reduce((sum, k) => sum + k, 0);
    if (edge < 0) tint(c, shade([...cloth], .94 + .1 * noise(a * 260, b * 260, seed)), .92 * smooth(0, -.0012, edge));
    shade(c, 1 - .3 * smooth(.0035, 0, Math.abs(edge))); // the turned-in edge throws a little shade
    tint(c, light > 1.9 ? shade([...stitch], .5) : stitch, .85 * thread(edge + .0042, Math.abs(a) > Math.abs(b) * wide / high ? b : a));
  };
};
/** Old spots of soy sauce, chilli and broth, in metres round (0, 0). How many of them, and how far they are spread. */
export const spots = ({ hex = "#3a2413", count = 9, reach = [.09, .12], size = .008, seed = 3, amount = .4 } = {}) => {
  const dark = color(hex), list = Array.from({ length: count }, (_, i) => { const p = (n) => (Math.sin((i + 1) * 127.1 * n + seed * 311.7) * 43758.5 % 1 + 1) % 1; return [(p(1) * 2 - 1) * reach[0], (p(2) * 2 - 1) * reach[1], size * mix(.35, 1, p(3) ** 2), mix(.4, 1, p(4))]; });
  return (u, v, c) => { for (const [a, b, r, deep] of list) { const d = Math.hypot(u - a, (v - b) * .8) - r * (1 + .4 * noise(u * 160, v * 160, seed)); if (d < .002) tint(c, dark, amount * deep * (.6 + .4 * smooth(-r * .5, 0, d)) * smooth(.0018, -.0008, d)); } };
};

/**
 * Sews drawings onto a finished layer. Each: { draw, at: [x, y, z], frame, side }: `at` in metres of an average adult in
 * the bind pose, or in the frame of a limb such as room.inThigh, room.inShin or room.inFore, seen from its front.
 * side: 1 only on his left, -1 only on his right.
 */
export function mended(room, layer, pieces) {
  const { unit, height, average } = room.figure, paint = layer.paint;
  layer.paint = (x, y, z, n, info) => {
    const c = paint(x, y, z, n, info), p = average ? [x, y, z] : [x / unit, height(y), z / unit];
    for (const { draw, at, frame, side = 0, round = .06 } of pieces) {
      if (side && Math.sign(x) !== side) continue;
      const q = frame ? frame(...p) : p; if (frame && q[2] < 0) continue;
      const u = Math.atan2(q[0], Math.max(q[2] + (frame ? 0 : .02), .001)) * round - Math.atan2(at[0], Math.max(at[2] + (frame ? 0 : .02), .001)) * round, v = q[1] - at[1];
      if (Math.abs(u) < .16 && Math.abs(v) < .16) draw(u, v, c);
    }
    return c.map((k) => clamp(k, 0, 1));
  };
  return layer;
}
