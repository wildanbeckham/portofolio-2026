import { clamp, color, fbm, hump, mix, noise, roundCone, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { curve } from "./hair.mjs";
import { dome, headLayer, overSkull, tipped, weathered } from "./headspace.mjs";
import { luck } from "./hats.mjs";

/** Hats of felt and cloth: a crown, a brim, a band. The witch, the bard, the plague doctor and the bakso seller wear them. */

const TAU = Math.PI * 2, wrap = (v, n) => ((v % n) + n) % n;

/**
 * The common part. crown: distance to the crown alone, reaching a little below y0; brim(a): how far the brim stands out
 * at an angle (0 in front, positive to the wearer's left); lie(r, a): height of the brim above y0, r millimetres out.
 * tilt, aside: how the hat sits, in degrees. The steep camera of the swamp sees the eyes as long as the front edge of
 * the brim lies above the line that rises from them by 35 degrees: 68 + .7 * (z - 85), in head millimetres.
 */
function brimmed(room, { name, surface, crown, oval: [rx, front, back], y0 = 110, brim, lie, join = 9, tilt = 8, aside = 0, top, thick = 4, relief, paint, trim, triangles, fineness = 2, bend = 5, cell = 2.7, swell = 4 }) {
  const tip = tipped(tilt, aside), cz = (front + back) / 2, rz = (front - back) / 2, most = Math.max(...Array.from({ length: 24 }, (_, i) => brim(i / 24 * TAU)));
  const reach = (x, z) => { const k = Math.hypot(x / rx, (z - cz) / rz) || 1e-3; return (k - 1) * Math.hypot(x, z - cz) / k; }, turn = (x, z) => Math.atan2(x, z - cz);
  const plate = (x, y, z) => { const r = Math.max(reach(x, z), 0), a = turn(x, z), e = 3, slope = (lie(r + e, a) - lie(Math.max(r - e, 0), a)) / (r > e ? 2 * e : r + e); return (y - y0 - lie(r, a)) / Math.hypot(1, slope); };
  // Where a cap has no brim its wall just ends, at a height of its own: a cut along the wall would leave a ragged hem.
  const has = (x, z) => smooth(0, 10, brim(turn(x, z)));
  const outer = (x, y, z) => smin(crown(x, y, z), smax(plate(x, y, z) + 60 * (1 - has(x, z)), -40, 2), join);
  const edge = (x, z) => reach(x, z) - Math.max(brim(turn(x, z)), 0);
  const cut = (x, y, z) => { const h = has(x, z); return Math.max(edge(x, z) - 20 * (1 - h), y0 - 3 - 45 * h - y, reach(x, z) < -1 ? y0 - 6 - y : -60); };
  const place = (x, y, z) => ({ r: reach(x, z), a: turn(x, z), out: -edge(x, z), on: crown(x, y, z) > 5 && reach(x, z) > 3 });
  const layer = headLayer(room, {
    name, surface, triangles, cell, thick, swell, round: 1.6, bend, fineness, bounds: [[-rx - most - 40, 30, back - most - 46], [rx + most + 40, top + 24, front + most + 40]], outer: overSkull(room, tip(outer)), cut: tip(cut),
    relief: relief && tip((x, y, z) => relief(x, y, z, place(x, y, z))), paint: tip((x, y, z, n, info) => paint(x, y, z, n, info, place(x, y, z))), trim: trim && { even: true, ...trim, ...trim.at && { at: tip((x, y, z) => trim.at(x, y, z, place(x, y, z))) } },
    hides: tip((x, y, z) => y > y0 + 6 && crown(x, y, z) < -8),
  });
  layer.lining = tip((x, y, z) => Math.max(y > y0 - 2 ? crown(x, y, z) + thick + 3 : -200, reach(x, z) + thick + 3 - Math.max(y0 - 16 - y, 0) * .45)); layer.conceals = tip((x, y) => y > y0 + 12);
  return { layer, tip, reach, turn, plate, outer };
}
/** Running stitches along a line: d across it, run along it. 0 to 1. */
const stitch = (d, run, pitch = 7, wide = 1.1) => { const s = Math.abs(wrap(run / pitch, 1) - .5) * pitch; return Math.max(1 - Math.hypot(Math.max(Math.abs(d) - .4, 0) / wide, Math.max(s - pitch * .24, 0) / 1), 0); };

/**
 * The witch's hat: a crown that has collapsed into folds, its tip bent over, on a wide crooked brim; patched and
 * stitched, mossy, with small mushrooms growing on it. Returns [hat, mushrooms] .
 * hex, patches: colours of cloth and patches; band: colour of the cord around it; brim: its width; high: height of the
 * crown (1 is about 21 cm); moss 0 to 1; mushrooms: colour of their light, or null; tilt, aside: how it sits.
 */
export function witchHat(room, o = {}) {
  const { hex = "#4a3a58", patches = ["#6a5a3c", "#5b4a72", "#4c5a40"], band = "#8a7448", brim = 112, high = 1, moss = .7, mushrooms = "#9fe8c0", tilt = 14, aside = -4, triangles = [1450, 520], seed = 2 } = o, w = room.body.face.width;
  const rx = 82 * w + 4, front = 102, back = -107, cz = (front + back) / 2, y0 = 110, k = high;
  const line = curve([[0, y0 - 16, cz], [0, y0 + 26, cz], [4, y0 + 82 * k, cz - 8], [-4, y0 + 140 * k, cz - 26], [-30, y0 + 184 * k, cz - 58], [-72, y0 + 192 * k, cz - 88], [-104, y0 + 160 * k, cz - 104]]), wide = curve([[1, 1, 0], [.95, .95, 0], [.72, .74, 0], [.5, .52, 0], [.31, .32, 0], [.17, .17, 0], [.045, .045, 0]]), steps = 26;
  const beads = Array.from({ length: steps + 1 }, (_, i) => ({ p: line(i / steps), r: wide(i / steps) })), rz = (front - back) / 2;
  const memo = { x: NaN, y: 0, z: 0, d: 0, t: 0, a: 0 };
  /** Distance to the crown, how far up its bent axis, and the angle around it. */
  const along = (x, y, z) => {
    if (memo.x === x && memo.y === y && memo.z === z) return memo;
    let best = 1e9;
    for (let i = 0; i < steps; i++) {
      const a = beads[i], b = beads[i + 1], e = b.p.map((v, c) => v - a.p[c]), l = e[0] ** 2 + e[1] ** 2 + e[2] ** 2, q = [x - a.p[0], y - a.p[1], z - a.p[2]], raw = (q[0] * e[0] + q[1] * e[1] + q[2] * e[2]) / l, f = clamp(raw, 0, 1);
      const off = q.map((v, c) => v - e[c] * f), dist = Math.hypot(...off), sx = rx * mix(a.r[0], b.r[0], f), sz = rz * mix(a.r[1], b.r[1], f), flat = Math.hypot(off[0], off[2]) || 1, r = mix((sx + sz) / 2, 1 / Math.hypot(off[0] / flat / sx, off[2] / flat / sz), clamp(flat / Math.max(dist, 1), 0, 1)), d = dist - r;
      if (d < best) { best = d; memo.t = (i + f) / steps; memo.a = Math.atan2(off[0], off[2]); }
    }
    Object.assign(memo, { x, y, z, d: best }); return memo;
  };
  const crown = (x, y, z) => {
    const { d, t, a } = along(x, y, z); if (d > 40) return d - 8;
    // Where it bends the cloth buckles into rings that never quite close.
    const s = t * 8 + .32 * Math.sin(a + 1) + 1.1 * noise(Math.cos(a) * 1.1 + seed, t * 4, Math.sin(a) * 1.1), soft = smooth(.16, .34, t) * smooth(1, .8, t) * (.55 + .8 * noise(t * 6 + seed, Math.cos(a), Math.sin(a) + 4));
    return (d - soft * (10 * (.5 + .5 * Math.cos(s * TAU)) ** 1.6 - 3) * mix(1, .45, t) + 3 * noise(x * .02, y * .025, z * .02 + seed) * smooth(.08, .3, t)) * .85;
  };
  const lie = (r, a) => { const f = r / brim; return 3 - .10 * r + 13 * f ** 1.6 * Math.cos(2 * a + .35) + 9 * f ** 1.4 * Math.cos(3 * a + 2.1 + seed) + 5 * f * noise(Math.cos(a) * 2.2, Math.sin(a) * 2.2, seed) + 42 * f * f * smooth(1.3, .1, Math.abs(a)); }; // turned up in front: she stoops, and is seen from above
  const width = (a) => brim * (1 + .07 * Math.cos(a * 2 + 1) + .05 * noise(Math.cos(a) * 2 + 3, Math.sin(a) * 2, seed)) + 2.5 * noise(a * 7, 1, seed) - 12 * hump(a, 2.2, .09);
  /** Patches: where they are, how large, and how far from their edge a place is. */
  const spots = [{ x: 58, y: y0 + 46, z: 62, u: 23, v: 19, turn: .3 }, { x: -96, z: 76, u: 26, v: 21, turn: -.5, flat: true }, { x: -40, y: y0 + 112, z: 24, u: 17, v: 21, turn: .2 }, { x: 118, z: -70, u: 27, v: 22, turn: .9, flat: true }, { x: 34, y: y0 + 40, z: -108, u: 24, v: 24, turn: -.2 }];
  const patch = (x, y, z, on) => {
    let best = { d: -30, i: 0, run: 0 };
    spots.forEach((s, i) => {
      if (Boolean(s.flat) !== on) return;
      const turned = s.turn, away = Math.hypot(x - s.x, z - s.z) + (s.flat ? 0 : .4 * Math.abs(y - s.y)); if (away > 70) return;
      const n = Math.hypot(s.x, s.z), p = s.flat ? x - s.x : ((x - s.x) * s.z - (z - s.z) * s.x) / n, q = s.flat ? z - s.z : y - s.y, u = p * Math.cos(turned) - q * Math.sin(turned), v = p * Math.sin(turned) + q * Math.cos(turned), d = Math.min(s.u - Math.abs(u), s.v - Math.abs(v)) + 2 * noise(u * .08, v * .08, i);
      if (d > best.d) best = { d, i, run: s.u - Math.abs(u) < s.v - Math.abs(v) ? v : u };
    });
    return best;
  };
  const across = (d, run) => { const s = Math.abs(wrap(run / 8, 1) - .5) * 8; return Math.max(1 - Math.hypot(Math.max(Math.abs(d) - 3.2, 0), Math.max(s - .7, 0)) / 1.1, 0); };
  const cloth = weathered(hex, { wear: .16, fade: .22, vary: .18, stain: .35 }), pieces = patches.map((p, i) => weathered(p, { seed: 7 + i, wear: .14 })), rope = color(band), thread = color("#b8a67e"), green = [color("#3f5230"), color("#71803f")], dark = color("#1c161f");
  const cord = (y, r) => (r < 14 ? Math.max(1 - Math.abs(y - y0 - 13) / 7.5, 0) : 0);
  const mossy = (x, y, z, r) => (moss ? clamp(moss * smooth(-.02, .22, fbm(x * .022 + seed, y * .024, z * .022, 4) + .14 * smooth(26, 2, Math.abs(r)) - .02) * 1.4, 0, 1) : 0);
  const { layer, tip } = brimmed(room, {
    name: "witch hat", surface: "wool", crown, oval: [rx, front, back], y0, brim: width, lie, tilt, aside, join: 14, top: y0 + 214 * k + 40, triangles: triangles[0], fineness: 2.1,
    relief(x, y, z, { r, a, out, on }) {
      const p = patch(x, y, z, on), damp = on ? mossy(x, y, z, r) : mossy(x, y, z, r) * smooth(y0 + 60, y0 + 10, y);
      return 1.5 * smooth(-.6, .8, p.d) + 1.3 * across(p.d - 1, p.run) + (on ? .9 * stitch(out - 7, a * 200) : 0) + (cord(y, r) > 0 && !on ? 4.5 * Math.sqrt(cord(y, r)) * (.72 + .28 * Math.abs(Math.sin(a * 24 + y * .35))) : 0) + damp * (1.5 + 2 * fbm(x * .1, y * .1, z * .1, 3));
    },
    paint(x, y, z, n, info, { r, a, out, on }) {
      const p = patch(x, y, z, on), c = p.d > 0 ? pieces[p.i % pieces.length](x, y, z, n, info) : cloth(x, y, z, n, info);
      tint(c, dark, .55 * info.hollow + .25 * smooth(8, 0, out)); tint(c, thread, .85 * smooth(.2, .6, across(p.d - 1, p.run)) + (on ? .5 * stitch(out - 7, a * 200) : 0));
      if (!on && cord(y, r) > .05) { c.splice(0, 3, ...shade([...rope], .62 + .45 * Math.abs(Math.sin(a * 24 + y * .35)))); }
      const damp = (on ? mossy(x, y, z, r) : mossy(x, y, z, r) * smooth(y0 + 60, y0 + 10, y)) * smooth(-.15, .3, n[1]);
      return damp > 0 ? tint(c, tint([...green[0]], green[1], clamp(.5 + 1.2 * fbm(x * .07, y * .07, z * .07, 2), 0, 1)), damp * .95) : c;
    },
  });
  if (!mushrooms) return [layer];
  // Little clusters where it stays damp: on the brim, against the crown, one high up in a fold.
  const seat = (r, a) => { const k_ = Math.cos(a) ** 2 / rz ** 2 + Math.sin(a) ** 2 / rx ** 2, at = 1 / Math.sqrt(k_) + r; return [Math.sin(a) * at, y0 + lie(r, a), Math.cos(a) * at + cz]; };
  const grown = [[24, .74, 1.25], [36, .92, .9], [17, .95, .72], [31, .56, .62], [70, 1.12, .7], [82, 1.02, .5], [28, -1.5, 1], [41, -1.34, .7], [19, -1.72, .55], [64, 2.75, .9], [52, 2.95, .6]].map(([r, a, s], i) => { const p = seat(r, a), lean = [(luck(i, 1, seed) - .5) * 9, (luck(i, 2, seed) - .5) * 9]; return { p, s, tip: [p[0] + lean[0] + Math.sin(a) * 4, p[1] + 21 * s, p[2] + lean[1] + Math.cos(a) * 4] }; });
  const fungi = grown.map(({ p, s, tip: q }) => ({ q, s, stem: roundCone([p[0], p[1] + 2.6 * s - 1, p[2]], q, 2.6 * s, 1.7 * s) })); // rooted in the brim, never through it
  const one = ({ q, s, stem }, x, y, z) => { const u = x - q[0], v = y - q[1], t = z - q[2], away = Math.hypot(u, v + 8 * s, t) - 26 * s; if (away > 14) return away; const r = Math.hypot(u, t), cap = smax(Math.hypot(r / 1.0, (v + 2 * s) * 1.12) - 11.5 * s, smax(-v - 1.5 * s, -(Math.hypot(r, (v + 7 * s) * 1.1) - 10 * s), 1), 1.2); return smin(cap, stem(x, y, z), 1.6); };
  const field = (x, y, z) => { let d = 60; for (const f of fungi) d = Math.min(d, one(f, x, y, z)); return d; }, light = color(mushrooms), pale = tint(color(mushrooms), [1, 1, .94], .6), foot = color("#cbbf9d");
  const caps = headLayer(room, {
    name: "mushrooms", surface: "glow", strength: 1, triangles: triangles[1], cell: 1.7, round: .5, bend: 2.5, reach: 3, fineness: 2.2, bounds: [[-rx - brim, 60, back - brim], [rx + brim, y0 + 90, front + brim]], outer: tip(field), naked: true,
    paint: tip((x, y, z, n, info) => { let best = fungi[0], least = 1e9; for (const f of fungi) { const d = Math.hypot(x - f.q[0], y - f.q[1], z - f.q[2]) / f.s; if (d < least) { least = d; best = f; } } const v = (y - best.q[1]) / best.s, r = Math.hypot(x - best.q[0], z - best.q[2]) / best.s; return v < -2.5 && r < 6 ? shade([...foot], .8 + .25 * info.light) : tint(shade([...light], .92 + .1 * noise(x * .3, y * .3, z * .3)), pale, smooth(9, 0, r) * .7 + (v < 1 ? .3 : 0)); }),
  });
  return [layer, caps];
}

/**
 * A wide felt hat for someone who wants to be looked at: a soft crown leaning to one side, the brim pinned up at the
 * wearer's right, a band with a gold pin. Add longFeather(room) with featherBones. Returns [hat, pin].
 * hex, band, pin: colours; brim: its width; tilt, aside: how it sits.
 */
export function bardHat(room, o = {}) {
  const { hex = "#6f4f86", band = "#3c2a4c", pin = "#c79a4a", brim = 98, tilt = 11, aside = 5, triangles = 1350, seed = 4 } = o, w = room.body.face.width;
  const rx = 82 * w + 4, front = 102, back = -107, y0 = 110, bowl = dome({ y0: y0 + 18, high: 74, oval: [rx + 5, front + 2, back - 6] });
  const crown = (x, y, z) => { const lean = smooth(y0 + 10, y0 + 90, y), d = bowl(x - 15 * lean, y + .1 * x * lean, z + 6 * lean), a = Math.atan2(x, z); return d + 5 * Math.exp(-(((y - y0 - 6) / 13) ** 2)) - 5 * lean * smooth(1, .4, lean) * noise(Math.cos(a) * 1.8, y * .03, Math.sin(a) * 1.8 + seed) + 11 * Math.exp(-(((x - 12) / 26) ** 2)) * smooth(y0 + 60, y0 + 96, y) * smooth(-90, 10, z); };
  /** The right side is folded up against the crown. */
  const up = (a) => Math.exp(-(((a + 1.62) / .62) ** 2)), lie = (r, a) => { const f = r / brim; return 3 - .05 * r + up(a) * 86 * f ** 1.35 - 11 * f * f * Math.exp(-(((a - 1.6) / .8) ** 2)) + 7 * f ** 1.5 * Math.cos(2 * a) + 5 * f * noise(Math.cos(a) * 1.9 + 2, Math.sin(a) * 1.9, seed); };
  const cloth = weathered(hex, { wear: .08, fade: .1, stain: .12 }), ribbon = color(band), dark = shade(color(hex), .35), { layer, tip } = brimmed(room, {
    name: "bard hat", surface: "wool", crown, oval: [rx, front, back], y0, brim: (a) => brim * (1 + .06 * Math.cos(2 * a) - .2 * up(a)), lie, tilt, aside, join: 7, top: y0 + 110, triangles, fineness: 2.1,
    relief: (x, y, z, { a, out, on }) => (on ? 1.6 * hump(out, 4, 4) + .7 * stitch(out - 10, a * 190, 5) : 2 * smooth(y0 + 24, y0 + 22, y) * smooth(y0 + 4, y0 + 6, y) + .6 * noise(a * 9, y * .3, 1) * smooth(y0 + 24, y0 + 22, y)),
    paint: (x, y, z, n, info, { on }) => { const c = cloth(x, y, z, n, info); if (!on && y < y0 + 23 && y > y0 + 3) c.splice(0, 3, ...shade([...ribbon], .85 + .25 * Math.abs(Math.sin(y * .9)))); return tint(c, dark, .55 * info.hollow); },
    trim: { hex: pin, wide: 5 },
  });
  const at = [-rx - 5, y0 + 15, 14], gold = color(pin), badge = headLayer(room, {
    name: "hat pin", surface: "gold", triangles: 110, cell: 1.6, round: .8, reach: 3, bounds: [[at[0] - 22, at[1] - 26, at[2] - 26], [at[0] + 14, at[1] + 26, at[2] + 26]], outer: tip((x, y, z) => { const r = Math.hypot(y - at[1], z - at[2]), a = Math.atan2(y - at[1], z - at[2]); return Math.min(smax(r - 11 - 2 * Math.cos(a * 8), Math.abs(x - at[0]) - 2.6, 1.2), Math.hypot(x - at[0] + 2.4, r) - 5.4); }), paint: (x, y, z, n, info) => shade([...gold], .75 + .5 * info.edge - .4 * info.hollow),
  });
  return [layer, badge];
}

/**
 * The flat black hat of a plague doctor: a low crown with a sharp edge, a wide stiff brim, a band with a small buckle,
 * dust on top. Returns [hat]. hex, band, buckle: colours; brim: its width; high: height of the crown in mm.
 */
export function flatHat(room, o = {}) {
  const { hex = "#1d1e22", band = "#3a3532", buckle = "#8f7a48", brim = 96, high = 88, tilt = 10, aside = 0, roomy = 0, dusty = .34, triangles = 1050, seed = 6 } = o, w = room.body.face.width;
  const rx = 84 * w + 4 + roomy, front = 103 + roomy, back = -108 - roomy, cz = (front + back) / 2, rz = (front - back) / 2, y0 = 112;
  const crown = (x, y, z) => { const s = 1 + .05 * smooth(y0, y0 + high, y), side = (Math.hypot(x / (rx * s), (z - cz) / (rz * s)) - 1) * Math.min(rx, rz), r = Math.hypot(x, z - cz); return smax(side, y - y0 - high - 2.4 * noise(x * .02, z * .02, seed) + 3.5 * smooth(70, 10, r), 7) + 1.6 * noise(x * .02, y * .03, z * .02); };
  const lie = (r, a) => { const f = r / brim; return 3 - .03 * r + 5 * f ** 1.7 * Math.cos(2 * a) + 4 * f * noise(Math.cos(a) * 1.7, Math.sin(a) * 1.7, seed); }, cloth = weathered(hex, { wear: .08, fade: .1, dirt: "#6d6558", stain: .1 }), ribbon = color(band), metal = color(buckle), dust = color("#7b7262");
  const clasp = (x, y, z) => (z < 0 ? 0 : smooth(1, 0, Math.abs(Math.max(Math.abs(x) / 1.15, Math.abs(y - y0 - 15)) - 10) - 1.8));
  return [brimmed(room, {
    name: "flat hat", surface: "leather", crown, oval: [rx, front, back], y0, brim: (a) => brim * (1 + .03 * noise(Math.cos(a) * 2, Math.sin(a) * 2, seed)), lie, tilt, aside, join: 6, top: y0 + high, triangles, fineness: 2.2,
    relief: (x, y, z, { a, out, on }) => (on ? 1.4 * hump(out, 3, 3) + .6 * stitch(out - 9, a * 190, 5) : 2.2 * smooth(y0 + 27, y0 + 25, y) * smooth(y0 + 4, y0 + 6, y) + 2.2 * clasp(x, y, z)) + .5 * noise(x * .12, y * .12, z * .12),
    paint(x, y, z, n, info, { on }) { const c = cloth(x, y, z, n, info); if (!on && y < y0 + 26 && y > y0 + 4) c.splice(0, 3, ...(clasp(x, y, z) > .4 ? shade([...metal], .8 + .4 * info.edge) : shade([...ribbon], .9))); return tint(c, dust, clamp(dusty * smooth(.3, .9, n[1]) * smooth(-.15, .35, fbm(x * .02, y * .02, z * .02, 3)) + .1 * info.edge, 0, .5)); },
  }).layer];
}

/**
 * A cap with a bent peak, faded by years of sun: six panels with sewn seams, a button, a strap behind. Returns [cap].
 * hex: its colour when new; faded 0 to 1; badge: colour of the round patch in front, or null; peak: its length.
 */
export function peakedCap(room, o = {}) {
  const { hex = "#a34a36", faded = .7, badge = "#e0d2ad", peak = 64, tilt = 10, aside = 3, triangles = 1000, seed = 8 } = o, w = room.body.face.width;
  const rx = 81 * w + 3, front = 101, back = -105, y0 = 104, bowl = dome({ y0, high: 90, oval: [rx, front, back] }), cz = (front + back) / 2;
  const crown = (x, y, z) => { const a = Math.atan2(x, z - cz); return bowl(x, y, z) - 3 * smooth(.9, .2, Math.abs(a)) * smooth(y0, y0 + 40, y) * smooth(y0 + 90, y0 + 60, y) + 2.4 * noise(x * .03, y * .035, z * .03 + seed) * smooth(y0 + 10, y0 + 40, y); };
  const wide = 1.02, shape = (a) => { const f = clamp(1 - (a / wide) ** 2, 0, 1); return peak * f ** .42; }, lie = (r, a) => 1.5 - .1 * r - 25 * (a / wide) ** 2 * smooth(0, 40, r);
  const sun = tint(color(hex), color("#d8cbb0"), .5 * faded), cloth = weathered("#" + sun.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0")).join(""), { fade: .3 * faded, wear: .2 * faded, vary: .1, stain: .22 * faded }), deep = shade(color(hex), .8), thread = color("#d9ccb0"), mark = badge && color(badge);
  const panel = (x, y, z) => { const a = Math.atan2(x, z - cz) + TAU / 12, s = wrap(a / (TAU / 6), 1) - .5; return Math.min(Math.abs(s + .5), Math.abs(s - .5)) * TAU / 6 * Math.max(Math.hypot(x, z - cz), 12); }, disc = (x, y, z) => (z < 40 ? 99 : Math.hypot(x, y - y0 - 38) - 21);
  return [brimmed(room, {
    name: "cap", surface: "twill", crown, oval: [rx, front, back], y0, brim: (a) => (Math.abs(a) < wide ? shape(a) : -1.5), lie, tilt, aside, join: 3, top: y0 + 92, triangles, cell: 2.3, thick: 3.6, swell: 3.4, fineness: 1.9,
    relief: (x, y, z, { a, out, on }) => (on ? .8 * stitch(wrap(out, 11) - 5.5, a * 170, 5) + 1.2 * hump(out, 2, 2.5) : -1.2 * hump(panel(x, y, z), 0, 1.6) + .8 * stitch(panel(x, y, z) - 5, y, 5) + 1.2 * smooth(.8, -.8, disc(x, y, z)) + 1.4 * smooth(y0 + 9, y0 + 7, y) + 4 * Math.sqrt(Math.max(1 - ((x * x + (z - cz) ** 2) / 90), 0)) * (y > y0 + 70 ? 1 : 0)),
    paint(x, y, z, n, info, { a, out, on }) {
      const c = cloth(x, y, z, n, info), shaded = smooth(.7, .1, n[1]) * (1 - .4 * faded); tint(c, deep, .4 * shaded + .5 * info.hollow); tint(c, thread, .45 * (on ? stitch(wrap(out, 11) - 5.5, a * 170, 5) : stitch(panel(x, y, z) - 5, y, 5)) + .3 * info.edge * faded);
      if (mark && !on && disc(x, y, z) < 0) { const d = disc(x, y, z), q = [x, y - y0 - 38], bowl_ = Math.max(Math.hypot(q[0], q[1] - 3) - 12, q[1] - 2) < 0, balls = [[-5.5, 5], [5.5, 5], [0, 7.5]].some(([u, v]) => Math.hypot(q[0] - u, q[1] - v) < 4.4); c.splice(0, 3, ...tint([...mark], deep, .3 * faded * (.5 + noise(x * .2, y * .2, 3)))); if (d > -2.6 || bowl_ || balls) tint(c, bowl_ ? color("#2f4f73") : color("#6b3a28"), .78 - .3 * faded); }
      return c;
    },
  }).layer];
}
