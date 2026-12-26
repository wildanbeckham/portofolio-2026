import { clamp, color, hump, mix, noise, shade, smooth, tint } from "./sdf.mjs";
import { grain } from "./cloth.mjs";

/**
 * Eyes. The skin of the face only has the opening. Behind its edge lies a lid of its own, a piece of a ball around the
 * eye that carries the lashes. Closing turns every part of it by exactly the angle that brings its edge down onto the
 * lower lid, so nothing can shine through, at the corners as little as in the middle.
 */

/** Puts a point of the left eye's own ball (across, up, forward from its middle, in head millimetres) into the figure, on either side. */
const seat = (figure, body, side) => { const c = figure.at[side > 0 ? "eyeL" : "eyeR"], k = body.headScale; return (x, y, z) => [c.x + side * x * k, c.y + y * k, c.z + z * k]; };
/** Weights by the place across the eye: each column of the lid turns by its own share of the lid's bone. */
const hinged = (figure, body) => {
  const { ball, region: { lid } } = body.head, id = (name) => figure.order.indexOf(name);
  return (x, y, z, out = new Map()) => {
    const side = x >= 0 ? "L" : "R", s = lid.share(lid.span(Math.abs(x) / body.headScale - ball.x));
    // The half bone keeps the lid at its distance from the ball where head and lid share a point.
    for (const [bone, w] of s <= .5 ? [["head", 1 - 2 * s], [`lid${side}.half`, 2 * s]] : [[`lid${side}.half`, 2 - 2 * s], [`lid${side}`, 2 * s - 1]]) if (w > .001) out.set(id(bone), (out.get(id(bone)) ?? 0) + w);
    return out;
  };
};

/** The upper lids: thin sheets that wait behind the edge of the eye opening and slide down over the ball. */
export function lidLayer(figure, body, look) {
  const { head, headScale: k, headY } = body, { ball, region: { lid } } = head, columns = 10, rows = [0, .05, .3, .58, .86, 1.12];
  const tone = color(look.tone), hair = color(look.hair), skin = tint(shade([...tone], .84), [.4, .17, .11], .08), veins = tint(shade([...tone], .72), [.4, .16, .14], .2);
  const local = (x, y, z) => [Math.abs(x) / k - ball.x, (y - headY) / k - ball.y, z / k - ball.z];
  return {
    name: "lids", surface: "skin", open: true, boxed: true, cell: .001, triangles: columns * (rows.length - 1) * 4, weigh: hinged(figure, body),
    bounds: [[-.06, headY + .05 * figure.unit, .06 * figure.unit], [.06, headY + .09 * figure.unit, .1 * figure.unit]],
    mesh() {
      const positions = [], indices = [];
      for (const side of [1, -1]) {
        const put = seat(figure, body, side), base = positions.length / 3;
        for (let c = 0; c <= columns; c++) for (const up of rows) {
          const t = mix(.02, .985, .5 - .5 * Math.cos(c / columns * Math.PI)), dx = lid.across(t), r = lid.reach(dx), a = lid.edge(t) + up;
          positions.push(...put(dx, Math.sin(a) * r, Math.cos(a) * r));
        }
        const n = rows.length;
        for (let c = 0; c < columns; c++) for (let r = 0; r + 1 < n; r++) { const a = base + c * n + r, b = a + n; if (side > 0) indices.push(a, b, b + 1, a, b + 1, a + 1); else indices.push(a, b + 1, b, a, a + 1, b + 1); }
      }
      return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
    },
    field(x, y, z) { const [dx, dy, dz] = local(x, y, z); return (Math.hypot(dy, dz) - lid.reach(dx) + .12 * Math.abs(noise(dx * .35, dy * 1.5, x > 0 ? 3 : 8))) * k; },
    paint(x, y, z) {
      const [dx, dy, dz] = local(x, y, z), t = lid.span(dx), far = (Math.atan2(dy, dz) - lid.edge(t)) * lid.reach(dx);
      const c = shade([...skin], 1 + .08 * noise(dx * .5, dy * .5, 5));
      tint(c, veins, .4 * smooth(6, 1, far) + .25 * hump(t, .08, .3));
      return tint(c, shade([...hair], .7), .85 * smooth(1.1, .35, far));
    },
    // Shut, the lid runs from the shadow under the fold down into the light.
    lit(x, y, z) { const [dx, dy, dz] = local(x, y, z), t = lid.span(dx), from = lid.edge(t), turn = lid.share(t) * SHUT; return mix(.88, .42, smooth(.3, 1, (Math.atan2(dy, dz) - from) / Math.max(turn, .2)) ** 1.5); },
    eps: .0004, reach: .002, density: () => grain(.8),
  };
}

/** Upper lashes: a dark line along the edge of the lid that ends in single hairs. It keeps the eye readable from afar. */
export function lashLayer(figure, body, { length = 1, steps = 9 } = {}) {
  const positions = [], uvs = [], indices = [], ends = [], { region: { lid } } = body.head;
  for (const side of [1, -1]) {
    const base = positions.length / 3, put = seat(figure, body, side);
    for (let i = 0; i <= steps; i++) {
      const t = mix(.05, .985, i / steps), dx = lid.across(t), r = lid.reach(dx), a = lid.edge(t), long = length * mix(1, 3.1, smooth(.05, .8, t)) * mix(1, .8, smooth(.9, 1, t)), away = smooth(.4, 1, t), rise = a + .12;
      const rows = [[dx, Math.sin(a + .085) * (r + .25), Math.cos(a + .085) * (r + .25)], [dx, Math.sin(a - .012) * (r + .5), Math.cos(a - .012) * (r + .5)]], [, y, z] = rows[1];
      rows.push([dx + away * long * .6, y + long * (Math.sin(rise) * .55 + .3 * away), z + long * Math.cos(rise) * mix(.95, .62, away)]);
      rows.forEach(([px, py, pz], n) => { positions.push(...put(px, py, pz)); uvs.push((side > 0 ? 3 : 31) / 64 + dx * 1.6 / 64, 0); ends.push(n < 2 ? 99 : 1.5); });
    }
    for (let i = 0; i < steps; i++) for (const a of [base + i * 3, base + i * 3 + 1]) indices.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
  }
  return { name: "lashes", surface: "hair", positions: Float32Array.from(positions), uvs: Float32Array.from(uvs), indices: Uint32Array.from(indices), ends, weigh: hinged(figure, body) };
}

/**
 * Eyeballs are modelled, not carved: a smooth cap with the slight bulge of the cornea. Their uv is the place
 * on the iris, which the game's shader paints with depth and a wet highlight.
 */
export function eyeLayer(figure, body, rings = 5, spokes = 14) {
  const positions = [], uvs = [], indices = [], k = body.headScale, { ball } = body.head;
  for (const side of [1, -1]) {
    const base = positions.length / 3, center = figure.at[side > 0 ? "eyeL" : "eyeR"];
    for (let r = 0; r <= rings; r++) for (let s = 0; s < (r ? spokes : 1); s++) {
      const a = (r / rings) ** 1.1 * 1.5, turn = (s + (r % 2) * .5) / spokes * Math.PI * 2, bulge = 1 + BULGE * Math.max(1 - (a / .5) ** 2, 0);
      const x = Math.sin(a) * Math.cos(turn), y = Math.sin(a) * Math.sin(turn), z = Math.cos(a);
      positions.push(center.x + x * ball.r * bulge * k, center.y + y * ball.r * bulge * k, center.z + z * ball.r * bulge * k);
      uvs.push(.5 + x * .5, .5 + y * .5);
    }
    const at = (r, s) => base + (r ? 1 + (r - 1) * spokes + ((s + spokes) % spokes) : 0);
    for (let s = 0; s < spokes; s++) indices.push(at(0, 0), at(1, s), at(1, s + 1));
    for (let r = 1; r < rings; r++) for (let s = 0; s < spokes; s++) {
      const shift = r % 2; // odd rings are turned half a step
      const a = at(r, s), b = at(r, s + 1), c = at(r + 1, s + (shift ? 1 : 0)), d = at(r + 1, s + (shift ? 0 : -1));
      indices.push(a, d, c, a, c, b);
    }
  }
  return { name: "eyes", surface: "eye", positions: Float32Array.from(positions), uvs: Float32Array.from(uvs), indices: Uint32Array.from(indices), weigh: (x, y, z, out = new Map()) => { out.set(figure.order.indexOf(x >= 0 ? "eyeL" : "eyeR"), 1); return out; } };
}
/** How far the clear dome of the eye stands out, as a share of the ball. */
export const BULGE = .035;

/**
 * The edges of an eye, relative to its middle, in millimetres of the head. `t` runs from the inner corner to the outer.
 * SHUT is how far the game turns the lid's bone to close it (motion/gaze.ts).
 */
export const SHUT = .85;
/** Lids for the face `f`, laid over the eyeball: the line of each edge, open and shut. */
export function shapeLids(f, ball) {
  const size = f.eyeSize, wide = 14.4 * size * f.eyeWide;
  const lid = {
    inner: -wide, outer: wide,
    across: (t) => mix(-wide, wide, t), span: (dx) => clamp((dx + wide) / (2 * wide), 0, 1),
    middle: (t) => size * mix(-1.9 + f.eyeInner, .5 + f.eyeTilt * 2, t),
    up: (t) => lid.middle(t) + size * 6.4 * f.eyeOpen * Math.pow(Math.sin(Math.PI * Math.pow(t, .84 + f.eyePeak * .3)), .72) - size * f.eyeHood * 2.2 * smooth(.45, 1, t),
    down: (t) => lid.middle(t) - size * 4.7 * f.eyeOpen * (1 - .55 * (f.eyeLift ?? 0)) * Math.pow(Math.sin(Math.PI * Math.pow(t, 1.22)), .8),
    /** Depth of the opening's floor in front of the middle of the eye: the red corner by the nose, and the outer one. */
    floor: (t) => size * mix(6.8, 2.2, t),
    /** How far the lid keeps from the axis it turns around. */
    reach(dx) { const r = ball.r * (1 + BULGE) + .5; return Math.sqrt(Math.max(r * r - dx * dx, (lid.floor(lid.span(dx)) + .35) ** 2)); },
    /** Where its edge waits while the eye is open, and how much of the bone's turn takes it onto the lower lid. */
    edge(t) { return Math.asin(clamp((lid.up(t) - .5) / lid.reach(lid.across(t)), -1, 1)); },
    share(t) { return clamp((lid.edge(t) - Math.asin(clamp((lid.down(t) - .35) / lid.reach(lid.across(t)), -1, 1))) / SHUT, 0, 1); },
  };
  return lid;
}
