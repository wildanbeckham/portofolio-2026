import { box, clamp, color, ellipsoid, hump, noise, roundCone, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { grain, hide, stitches } from "./cloth.mjs";
import { around } from "./sleeves.mjs";
import { rigid } from "./weigh.mjs";

/** Belts, straps, pouches and the small metal that holds them together. */

/** Metal paint: the colour lives in the polish, grime collects in the corners. */
export function polish(hex, { grime = "#3a2c1c", dirty = .6, seed = 0, bright = 1.25 } = {}) {
  const base = color(hex), dark = color(grime), light = shade([...base], bright).map((v) => Math.min(v, .92));
  return (x, y, z, n, info) => {
    const c = shade([...base], 1 + .08 * noise(x * 40 + seed, y * 40, z * 40));
    tint(c, light, clamp(info.edge * 1.2, 0, 1) * .8);
    return tint(c, dark, dirty * clamp(info.hollow * 1.3 - .12, 0, 1));
  };
}
/** Bends a flat outline onto a surface: `plan` is the distance in the plane, `rise` the distance to the surface. */
const slab = (plan, rise, half, soft) => smax(plan, Math.abs(rise) - half, soft);
const oblong = (x, y, w, h, r) => { const a = Math.abs(x) - w + r, b = Math.abs(y) - h + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };

/** Distance to whatever lies outermost of the layers in `on`, where they are; far away elsewhere. */
const topOf = (on) => (x, y, z) => { let d = 9; for (const { shape } of on) d = Math.min(d, Math.max(shape.outer(x, y, z), shape.cut(x, y, z) - .004)); return d; };

/**
 * A wide belt with a brass buckle whose loose end hangs down over the layers in `on`, such as a vest and a shirt tail.
 * `round`: a loose garment it gathers, instead of lying on the body; robe({ belt: {} }) does that by itself.
 */
export function belt(room, o = {}) {
  const { hex = "#40291a", metal = "#b58a48", y0 = 1.004, half = .0195, ease = .0265, tail = .15, x0 = .004, triangles = 170, on = [], round = null } = o, below = topOf(on);
  const middle = (x, z) => y0 + .03 * x - .06 * Math.max(z, 0);
  const outer = round ? (x, y, z) => round.shape.trunk(x, y, z) - .008 : (x, y, z) => room.torso(x, y, z) - ease;
  const cut = (x, y, z) => Math.abs(y - middle(x, z)) - half;
  const keeper = (x, y, z) => (z < 0 ? 9 : slab(Math.max(Math.abs(x - x0 - .046) - .006, Math.abs(y - middle(x, z)) - half - .0025), outer(x, y, z), .0036, .0015));
  const leather = hide(hex, { scuff: .6, seed: 12 }), thread = color("#a98a5c");
  const strap = room.layer({
    name: "belt", trunk: true, surface: "leather", triangles, cell: .0026, round: .0018, thick: .0055, swell: .003, bounds: around(room, y0 - .035, y0 + .03, .045), outer, cut, hides: .013, bend: .004, extra: keeper,
    paint(x, y, z, n, info) {
      const c = leather(x, y, z, n, info), e = -cut(x, y, z);
      if (e > 0) tint(c, thread, .5 * stitches(e, Math.atan2(z, x) * .15, .0045, .008));
      const holes = z > 0 && x < x0 - .02 && x > x0 - .1 ? hump(Math.hypot(((x - x0 + .09) % .018) - .009, y - middle(x, z)), 0, .0026) : 0;
      return tint(c, [.05, .03, .02], holes);
    },
    density: (x, y, z) => grain(z > 0 ? 2 : 4), ...o.layer,
  });
  const frame = (x, y, z) => {
    if (z < 0) return 9;
    const yy = y - middle(x, z), px = x - x0, rise = outer(x, y, z) - .0035;
    return Math.min(slab(Math.abs(oblong(px, yy, .0235, .0255, .006)) - .0034, rise, .0026, .0016), slab(oblong(px + .001, yy, .0235, .0024, .002), rise - .003 - .0016 * smooth(-.02, .01, px), .0019, .0014));
  };
  const buckle = small(room, "buckle", metal, frame, [[-.035, y0 - .05, .06], [.045, y0 + .04, around(room, y0, y0, .045)[1][2]]], 150, room.weigh);
  if (!tail) return [strap, buckle];
  // The loose end comes out over the belt and falls down the front of the thigh, a thin tongue with a layer of its own.
  const middleOf = (y) => x0 + .062 + .014 * Math.sin(clamp((y0 - y) / tail, 0, 1.2) * 2.4), aside = (x, y) => Math.abs(x - middleOf(y));
  // Stiff leather falls straight from the belt, over a belly it hangs clear of the thigh.
  let front = null; const falls = (y, z) => { if (front === null) for (front = .3; front > .05 && outer(x0 + .062, y0 - .01, front) > 0;) front -= .002; return z - front - .004 + .16 * Math.max(y0 - y, 0) + .6 * Math.max(y - y0 + .01, 0); };
  const end = room.layer({
    name: "belt end", surface: "leather", naked: true, triangles: 70, cell: .002, round: .0012, thick: .004, bounds: [[x0 + .035, y0 - tail - .01, .02], [x0 + .115, y0 + .03, around(room, y0, y0, .07)[1][2]]],
    outer: (x, y, z) => smin(smin(Math.min(room.torso(x, y, z) - ease - .0065 * smooth(y0 - .05, y0 - .01, y), room.leg(x, y, z) - .026), below(x, y, z) - .0065, .012), falls(y, z), .012),
    cut: (x, y, z) => Math.max(.03 - z, aside(x, y) - .0145, y - y0 - .013, y0 - tail + .55 * aside(x, y) - y),
    paint(x, y, z, n, info) { return tint(leather(x, y, z, n, info), thread, .5 * stitches(.0145 - aside(x, y), y, .0035, .008)); },
    bend: .004, density: () => grain(2.2), weigh: rigid(room.figure, { hips: .8, upperLegL: .2 }), // a lifted thigh swallows it; bent along with the hip it would crumple
  });
  return [strap, buckle, end];
}

/** A solid little part, usually metal. */
export function small(room, name, hex, field, bounds, triangles, weigh, extra = {}) {
  return room.layer({
    name, surface: "brass", triangles, cell: .0014, bounds, outer: field, cut: () => -1, naked: true, weigh, paint: polish(hex), density: () => grain(1.1), bend: .0012, ...extra,
  });
}

/** A strap that runs over one shoulder to the other hip, taut like a real one: it follows a plane. `on`: garments it lies on, close at every place; without them it spans the body at `ease`. */
export function strap(room, o = {}) {
  const { hex = "#4b301d", from = [-.108, 1.46], to = [.168, .985], half = .0165, ease = .0275, metal = "#b58a48", triangles = 260, under = [], on = [], low = .995 } = o, below = topOf(on);
  const l = Math.hypot(to[0] - from[0], to[1] - from[1]), nx = -(to[1] - from[1]) / l, ny = (to[0] - from[0]) / l;
  const across = (x, y, z) => (x - from[0]) * nx + (y - from[1]) * ny - .10 * z + .012 * hump(z, .13, .1);
  const outer = on.length ? (x, y, z) => below(x, y, z) - .0065 : (x, y, z) => room.stiff(x, y, z) - ease;
  const cut = (x, y, z) => Math.max(Math.abs(across(x, y, z)) - half, low - y); // the end is tucked under the belt
  const leather = hide(hex, { scuff: .65, seed: 21 }), thread = color("#b3925f");
  const run = (x, y) => ((x - from[0]) * -ny + (y - from[1]) * nx); // metres down the strap
  const band = room.layer({
    name: "strap", trunk: true, surface: "leather", triangles, cell: .0026, round: .0018, thick: .0045, swell: .003, naked: true, press: .0085, bend: .004, bounds: around(room, .96, 1.53, .05), outer, cut, under,
    paint(x, y, z, n, info) { const c = leather(x, y, z, n, info), e = half - Math.abs(across(x, y, z)); return tint(c, thread, .7 * stitches(e, y * 1.15, .004, .007)); },
    density: (x, y, z) => grain(z > 0 ? 1.9 : 4), ...o.layer,
  });
  const at = -.235; // how far down the chest the buckle sits
  const frame = (x, y, z) => { if (z < 0) return 9; const v = run(x, y) - (o.buckleAt ?? at), u = across(x, y, z), rise = outer(x, y, z) - .003; return Math.min(slab(Math.abs(oblong(u, v, .0215, .015, .005)) - .003, rise, .0024, .0015), slab(oblong(u, v, .0022, .0145, .002), rise - .0026, .0017, .0013)); };
  const c = [from[0] - ny * (o.buckleAt ?? at), from[1] + nx * (o.buckleAt ?? at)];
  return [band, small(room, "strap buckle", metal, frame, [[c[0] - .035, c[1] - .035, .06], [c[0] + .035, c[1] + .035, around(room, c[1], c[1], .05)[1][2]]], 110, room.weigh)];
}

/** A small pouch with a flap, hung from the belt. `at` is where its back rests, `out` the way it faces. It is pushed out until it clears the layers in `on`. */
export function pouch(room, o = {}) {
  const { hex = "#7a5231", at: near = [-.128, .93, .082], out = [-.62, .78], size = 1, triangles = 230, y0 = 1.004, on = [] } = o;
  const l = Math.hypot(...out), nx = out[0] / l, nz = out[1] / l, at = [...near], below = topOf(on);
  if (on.length) for (let i = 0, d; i < 12 && (d = Math.min(...[-.04, -.01, .02].map((dy) => below(at[0], at[1] + dy * size, at[2])))) < .001; i++) { const step = Math.max(.001 - d, .0006); at[0] += nx * step; at[2] += nz * step; }
  const local = (x, y, z) => { const px = x - at[0], py = y - at[1], pz = z - at[2]; return [(px * nz - pz * nx) / size, py / size, (px * nx + pz * nz) / size]; };
  const body = (u, v, w) => {
    const sag = smooth(.03, -.04, v), side = .034 + .006 * sag;
    const d = box([0, -.002, .014], [side, .042, .012 + .008 * sag], .012)(u, v, w);
    return d - .0022 * noise(u * 50, v * 38, w * 50) * smooth(.03, -.01, v);
  };
  const flapEdge = (u, v) => -.006 - .012 * (1 - (u / .036) ** 2) - v; // rounded lower edge
  const flap = (u, v, w) => smax(smax(Math.abs(body(u, v, w) - .0022) - .0017, flapEdge(u, v), .0015), .006 - w - (v > .036 ? .03 : 0), .0015);
  const loops = (u, v, w) => { const d = box([0, .055, .012], [.0085, .03, .0105], .004)(Math.abs(u) - .021, v, w); return smax(d, -box([0, .055, .009], [.02, .027, .0065], .003)(Math.abs(u) - .021, v, w), .001); };
  const thong = (u, v, w) => Math.min(ellipsoid([0, -.012, .0405], [.0085, .0042, .0042])(u, v, w), roundCone([0, -.012, .037], [.003, -.036, .038], .0016, .0014)(u, v, w));
  const field = (x, y, z) => { const [u, v, w] = local(x, y, z); if (Math.max(Math.abs(u), Math.abs(v)) > .12) return .05; return Math.min(body(u, v, w), flap(u, v, w), loops(u, v, w), thong(u, v, w)) * size; };
  const leather = hide(hex, { scuff: .7, seed: 31 }), dark = hide("#4a2f1c", { scuff: .5, seed: 5 }), horn = color("#cdb98f"), thread = color("#d0ae78");
  const r = .1 * size;
  return room.layer({
    name: "pouch", surface: "leather", triangles, cell: .0021, naked: true, outer: field, cut: () => -1, bounds: [[at[0] - r, at[1] - .06, at[2] - r], [at[0] + r, y0 + .035, at[2] + r]],
    paint(x, y, z, n, info) {
      const [u, v, w] = local(x, y, z);
      if (thong(u, v, w) < .001) return shade([...horn], .75 + .35 * info.edge);
      if (loops(u, v, w) < .001) return dark(x, y, z, n, info);
      const c = leather(x, y, z, n, info);
      return tint(c, thread, .7 * stitches(-flapEdge(u, v), u * 1.1, .0055, .006) * (flap(u, v, w) < .001 ? 1 : 0));
    },
    weigh: rigid(room.figure, { hips: .8, "upperLeg*": .2 }), density: () => grain(1.8), ...o.layer,
  });
}
