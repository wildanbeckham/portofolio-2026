import { clamp, color, ellipsoid, fbm, hump, loft, mix, noise, roundCone, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { dye, grain, hide, stitches } from "./cloth.mjs";
import { averageLook } from "./skin.mjs";

/** Bare feet, sandals and soft shoes. Boots are in garments.mjs, steel shoes in armour.mjs. */

/** The bone frame of the foot for both sides, in millimetres of an adult's foot: toes at +z, the inner side at -x, the ground at y = -85.5. */
const inFootOf = (room) => { const k = 1000 / room.body.footSize; return (x, y, z) => { const p = room.inFoot(x, y, z); return [p[0] * k, p[1] * 1000, p[2] * k]; }; };

/**
 * Bare feet and shins up to `top` (a height on an average adult). `tone` must be the one given to skinLayers. `worn` is
 * the dust of a life without shoes; `hair` on the shins, 0 for women and children. `calf` 0 to 1 gives a shin in full
 * view more shape: fuller behind, the edge of the bone in front. `soft`: how gently the shin runs into the foot, in metres.
 */
export function bareFeet(room, o = {}) {
  const { tone: hex = averageLook.tone, top = .42, worn = .6, hair = room.body.shape.woman > .5 || room.body.shape.young > .5 ? 0 : .5, calf = 0, soft = .018, triangles = 1500 } = o;
  const tone = color(hex), flush = tint(shade([...tone], .94), [.66, .24, .18], .3), pale = tint(shade([...tone], 1.12), [.95, .78, .6], .3), deep = shade(tint([...tone], [.35, .16, .1], .3), .7), dust = color("#8d7452");
  const place = inFootOf(room), old = room.body.shape.old;
  const skin = (x, y, z) => {
    const d = smin(smin(room.legLower(x, y, z), room.foot(x, y, z), soft), room.legUpper(x, y, z), .035); if (d > .02) return d;
    const [px, py, pz] = place(x, y, z), [sx, , sz] = calf && y > .1 ? room.inShin(x, y, z) : [0, 0, 0];
    const full = calf && y > .1 ? calf * (.009 * hump(y, .335, .15) * smooth(.012, -.03, sz) + .0016 * hump(sx, -.006, .011) * smooth(.01, .03, sz) * smooth(.12, .2, y)) : 0;
    // Tendons run over the instep to the toes, and end at the ankle.
    let up = 0; for (const [a, b] of [[-14, -27], [-7, -4], [0, 12], [6, 26]]) up = Math.max(up, Math.exp(-(((px - mix(a, b, clamp((pz - 20) / 90, 0, 1))) / 2.6) ** 2)));
    return d - .001 * mix(.7, 1.6, old) * up * smooth(20, 45, pz) * smooth(122, 100, pz) * smooth(-62, -50, py) * smooth(26, -4, py) - full;
  };
  return room.layer({
    name: "feet", surface: "skin", boxed: true, naked: true, triangles, cell: .0015, still: 1, reach: .006, bounds: [[-.24, -.004, -.12], [.24, top + .01, .24]], outer: skin, cut: (x, y) => y - top,
    paint(x, y, z, n, { hollow }) {
      const c = shade([...tone], .97 + .1 * fbm(x * 40, y * 40, z * 40, 3)), [, py, pz] = place(x, y, z);
      const sole = smooth(-66, -78, py) * smooth(-.1, -.6, n[1]);
      tint(c, pale, .6 * sole); tint(c, flush, .4 * smooth(132, 160, pz) + .3 * hump(Math.hypot((py + 50) / 26, (pz + 62) / 26), 0, 1));
      tint(c, deep, .3 * hump(Math.hypot((py + 8) / 16, pz / 18), 0, 1) + .25 * hump(y, .5, .05));
      tint(c, color("#1d1511"), hair * .2 * smooth(.14, .2, y) * smooth(.2, .6, noise(x * 400, y * 210, z * 400)));
      tint(c, shade(tint([...tone], [.93, .74, .66], .5), 1.04), .85 * room.body.toenails(x * room.unit, room.figure.tall(y), z * room.unit));
      tint(c, dust, worn * clamp(.75 * smooth(.035, 0, y + .012 * noise(x * 90, 1, z * 90)) + .5 * hollow * smooth(.1, .04, y), 0, .8));
      return c;
    },
    density: (x, y) => grain(y < .09 ? 1.7 : 3.2), lenses: [[room.joint("footL")[0], .02, room.joint("footL")[2] + .15, .05, .8]], ...o.layer,
  });
}

/** The outline of a sole seen from above, in the millimetres of the foot: negative inside. `grow` widens it. */
const soleLine = loft([[-84, 14, 24, -24], [-72, 27, 32, -32], [-40, 33, 38, -36], [10, 32, 40, -30], [60, 38, 42, -37], [105, 46, 47, -45], [140, 42, 42, -44], [165, 32, 24, -40], [186, 14, 4, -34]].map(([z, , out, inn]) => [z, 50, out, inn, 2]), { cap: 8 });
/** Positive outside of the plan of the foot. The loft is laid on its side: its length runs along z, its depth across. */
const plan = (px, pz) => soleLine(0, pz, px);

/** Rubber sandals: a thick sole and a strap in a Y from between the toes ("thong"), or two broad bands ("bands"). They go over bareFeet. */
export function sandals(room, o = {}) {
  const { hex = "#2f5a8c", sole = "#e6dcc6", kind = "thong", triangles = 520, thick = 13 } = o, place = inFootOf(room);
  const strapColor = color(hex), upper = color(sole), k = .001 * room.body.footSize;
  const skin = (x, y, z) => room.foot(x, y, z), side = (px) => (px < 0 ? 1 : 0);
  const slab = (px, py, pz) => { const lift = 5 * smooth(120, 180, pz); return smax(plan(px, pz) - 3.5, Math.abs(py + 85.5 + thick / 2 - lift) - thick / 2, 3); };
  const band = (px, py, pz) => {
    if (kind === "bands") return Math.min(Math.abs(pz - 88 - .12 * px) - 17, Math.abs(pz - 28) - 13);
    // From the plug between the first two toes both straps run back to the sides of the sole.
    const t = clamp((128 - pz) / 74, 0, 1), mid = mix(-14, side(px) ? -40 : 38, t ** .8);
    return Math.max(Math.abs(px - mid) * .8 - mix(4.5, 9, t), pz - 133, 48 - pz);
  };
  const field = (x, y, z) => {
    const [px, py, pz] = place(x, y, z); if (py > 40) return .05;
    const s = slab(px, py, pz) * k, on = skin(x, y, z), b = band(px, py, pz) * .001;
    const strap = smax(Math.abs(on - .0028) - .0022, Math.max(b, (-88 - py) * .001), .0012);
    const plug = kind === "thong" ? roundCone([-14.5, -50, 129], [-14.5, -88, 129], 3.6, 3)(px, py, pz) * .001 : 9;
    return Math.min(s, strap, plug);
  };
  return room.layer({
    name: "sandals", surface: "gloves", triangles, cell: .0018, naked: true, still: 1, outer: field, cut: () => -1, bounds: [[-.24, -.022, -.13], [.24, .1, .25]],
    paint(x, y, z, n, info) {
      const [px, py, pz] = place(x, y, z), s = slab(px, py, pz) * k;
      if (s < .0008) { const c = py > -87 ? shade([...upper], .94 + .1 * noise(px * .2, py, pz * .2)) : shade([...strapColor], .85); tint(c, [.25, .19, .13], .55 * smooth(1.2, .3, Math.hypot((px + 2) / 32, (pz - 112) / 34)) * (py > -87 ? .5 : 0) + .35 * info.hollow); return c; }
      return shade([...strapColor], .95 + .2 * info.edge - .25 * info.hollow);
    },
    density: () => grain(2.4), ...o.layer,
  });
}

/**
 * Soft leather shoes without a heel, close to the foot. `height` is where they end: .1 is a slipper, .17 covers the
 * ankle, .3 is a soft boot whose top slouches. `point` stretches the toe in millimetres, `laced` ties them in front.
 */
export function softShoes(room, o = {}) {
  const { hex = "#6a4a2f", sole = "#3a2a1c", height = .13, point = 6, laced = height > .11 && height < .24, triangles = height > .2 ? 760 : 560, over = null } = o, place = inFootOf(room);
  const tip = ellipsoid([-6, -66, 150], [31, 19 - .1 * point, 34 + point]), heel = ellipsoid([0, -50, -36], [35, 40, 44]), side = roundCone([18, -64, -10], [22, -67, 105], 25, 22), inner = roundCone([-14, -58, -10], [-16, -66, 110], 24, 21);
  const body = (x, y, z) => {
    const [px, py, pz] = place(x, y, z); let d = smin(smin(tip(px, py, pz), heel(px, py, pz), 26), smin(side(px, py, pz), inner(px, py, pz), 20), 22) * .001;
    d = smin(d, room.foot(x, y, z) - .005, .012);
    return smax(d, (-84 - py) * .001, .003) + .0018 * hump(noise(pz * .07 + 2 * noise(px * .02, 0, 1), px * .01, 2), 0, .4) * hump(pz, 92, 34) * smooth(-60, -40, py); // creases over the ball
  };
  const shaft = (x, y, z) => {
    const [sx, sy, sz] = room.inShin(x, y, z), a = Math.atan2(sz, sx), own = x > 0 ? 3 : 7, tall = smooth(.16, .28, height);
    return room.legLower(x, y, z) - .006 - .004 * smooth(height - .05, height, y) - tall * (.004 * smooth(.1, .2, y) + .0055 * hump(y, .15, .07) * (.5 + .5 * Math.sin(sy * 150 + a + 1.4 * noise(Math.cos(a) + own, Math.sin(a), sy * 9))));
  };
  const plate = (x, y, z) => { const [px, py, pz] = place(x, y, z); return smax(plan(px, pz) - 1.5 - .25 * point * smooth(120, 190, pz), Math.abs(py + 83) - 2.6, 1.6) * .001; };
  const outer = (x, y, z) => smin(body(x, y, z), shaft(x, y, z), .03);
  const [fx, , fz] = room.joint("footL"), lace = (x, y, z) => {
    if (!laced || z < fz || y < .06 || y > height) return 9;
    const [px, , pz] = place(x, y, z), run = pz * .6 - (y - .06) * 700, row = Math.abs(((run / 14) % 1 + 1) % 1 - .5) * 14;
    return Math.hypot(Math.max(Math.abs(px + 4) - 12, 0), Math.max(row - 0, 0)) * .001 + Math.abs(outer(x, y, z) - .0006) - .0018;
  };
  const leather = hide(hex, { scuff: .6, seed: 17, dirt: .6, dirtTop: .1 }), under = color(sole), thread = color("#c2a071");
  const edge = (x, y, z) => height - .012 * smooth(.0, .06, z - fz) * (height < .15 ? 1 : 0) - y;
  return room.layer({
    name: "shoes", surface: "boots", triangles, cell: .0022, still: 1, hides: .012, bounds: [[-.24, -.004, -.13], [.24, height + .01, .26]], outer, cut: (x, y, z) => -edge(x, y, z), under: over ? [over] : [],
    extra: (x, y, z) => Math.min(plate(x, y, z), lace(x, y, z)),
    paint(x, y, z, n, info) {
      if (plate(x, y, z) < .0006) return shade([...under], .9 + .5 * info.edge);
      if (lace(x, y, z) < .0008) return shade([...thread], .75);
      const c = leather(x, y, z, n, info), [px] = place(x, y, z);
      tint(c, thread, .5 * stitches(edge(x, y, z), Math.atan2(z - fz, Math.abs(x) - fx) * .05, .006, .007));
      return tint(c, shade([...under], 1.2), .35 * hump(px, -3, 1.3) * (z < fz ? 1 : 0)); // the seam at the heel
    },
    density: () => grain(2.5), ...o.layer,
  });
}

/** Stockings or foot wraps: snug cloth from the toes to `top`. */
export function socks(room, o = {}) {
  const { hex = "#8c8170", top = .3, triangles = 420 } = o;
  return room.layer({
    name: "socks", surface: "wool", triangles, bounds: [[-.24, -.004, -.12], [.24, top + .01, .24]], outer: (x, y, z) => smin(room.legLower(x, y, z), room.foot(x, y, z), .03) - .0035, cut: (x, y) => Math.max(y - top, .003 - y), paint: dye(hex, { wear: .2, dirt: "#5a4a34", dirtTop: .1 }), density: () => grain(3), ...o.layer,
  });
}
