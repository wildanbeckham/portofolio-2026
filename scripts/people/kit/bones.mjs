import { clamp, color, ellipsoid, fbm, mix, noise, roundCone, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { grain } from "./cloth.mjs";
import { curve } from "./hair.mjs";
import { rod, skinned, together } from "./parts.mjs";

/**
 * A skeleton of true bones, in millimetres of an adult 1.75 m tall. Limb bones are written in the frame of their joint
 * (left side: +x outside, +z ahead, down along -y), the trunk in standing height above the ground. Every bone hangs on
 * one joint, so nothing ever bends; vertebrae share their two neighbours evenly and stay stiff as well.
 *   figure.wear(...skeleton(figure), ...skull(figure));
 */

/* ---------- shapes ---------- */
const ball = (x, y, z, r) => (a, b, c) => Math.sqrt((a - x) ** 2 + (b - y) ** 2 + (c - z) ** 2) - r;
const egg = ellipsoid;
/** A smooth shaft through points of [x, y, z, radius], without a bulge where they meet. */
function rods(points) {
  if (points.length === 2) return roundCone(points[0], points[1], points[0][3], points[1][3]);
  const at = curve(points), count = (points.length - 1) * 4, dots = Array.from({ length: count + 1 }, (_, i) => at(i / count)), parts = dots.slice(1).map((b, i) => { const a = dots[i], u = [0, 1, 2].map((c) => b[c] - a[c]); return [...a.slice(0, 3), ...u, 1 / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2 || 1e-9), a[3], b[3] - a[3]]; });
  return (x, y, z) => { let d = 1e9; for (const [ax, ay, az, ux, uy, uz, l, r, dr] of parts) { const px = x - ax, py = y - ay, pz = z - az, t = clamp((px * ux + py * uy + pz * uz) * l, 0, 1), a = px - ux * t, b = py - uy * t, c = pz - uz * t, e = Math.sqrt(a * a + b * b + c * c) - r - dr * t; if (e < d) d = e; } return d; };
}
const melt = (k, ...list) => (x, y, z) => { let d = list[0](x, y, z); for (let i = 1; i < list.length; i++) d = smin(d, list[i](x, y, z), k); return d; };
const less = (k, solid, ...tools) => (x, y, z) => { let d = solid(x, y, z); for (const tool of tools) d = smax(d, -tool(x, y, z), k); return d; };
const twin = (f) => (x, y, z) => f(Math.abs(x), y, z);

/** A flat band along a curve, such as a rib: points of [x, y, z], `high` and `thick` half its section, upright. */
function band(points, high, thick) {
  const at = curve(points.map((p) => [...p.slice(0, 3), 0])), count = (points.length - 1) * 4, dots = Array.from({ length: count + 1 }, (_, i) => at(i / count));
  const parts = dots.slice(1).map((b, i) => { const a = dots[i], u = [0, 1, 2].map((c) => b[c] - a[c]), l = Math.hypot(...u) || 1e-9; return [...a.slice(0, 3), ...u, 1 / (l * l), ...u.map((v) => v / l)]; });
  return (x, y, z) => {
    let best = 1e12, hit = null, ox = 0, oy = 0, oz = 0;
    for (const part of parts) { const px = x - part[0], py = y - part[1], pz = z - part[2], t = clamp((px * part[3] + py * part[4] + pz * part[5]) * part[6], 0, 1), a = px - part[3] * t, b = py - part[4] * t, c = pz - part[5] * t, d = a * a + b * b + c * c; if (d < best) { best = d; hit = part; ox = a; oy = b; oz = c; } }
    const far = Math.sqrt(best); if (far > high * 3) return far - high;
    // What of the way points up the band, and what across it.
    const dx = hit[7], dy = hit[8], dz = hit[9], n = Math.hypot(dx * dy, 1 - dy * dy, dz * dy) || 1, u = (-ox * dx * dy + oy * (1 - dy * dy) - oz * dz * dy) / n, w = Math.sqrt(Math.max(best - u * u, 0)), p = u / high, q = w / thick, k = Math.hypot(p, q);
    return k < .05 ? -thick : k * (k - 1) / Math.hypot(p / high, q / thick);
  };
}

/**
 * The skin of a long bone: rays from its axis find the surface, ring after ring, so knobs and hollows keep their place
 * with few triangles. `path` points of [x, y, z] inside the bone, `rings` places along it from 0 to 1, `cap` adds a ring to each round end,
 * `shut` says whether the first and the last end are closed at all: what is stuck in a neighbour needs no lid, and
 * "flat" puts one without a dome on a bone of four sides.
 */
export function wrapped(field, path, { sides = 6, rings = 6, cap = true, turn = 0, shut = [true, true] } = {}) {
  const line = rod(path.map((p) => [...p.slice(0, 3), 0]), { steps: Math.max((path.length - 1) * 6, 12) }), list = Array.isArray(rings) ? rings : Array.from({ length: rings }, (_, i) => i / (rings - 1));
  const reach = (from, way) => { let r = 0; for (let i = 0; i < 60; i++) { const d = field(from[0] + way[0] * r, from[1] + way[1] * r, from[2] + way[2] * r); if (d > -.02) break; r += Math.max(-d * .92, .04); } return from.map((v, c) => v + way[c] * r); };
  const around = (t, tilt = 0) => {
    const c = line.at(t), [s, b] = line.frame(Math.min(t, .999)), d = [s[1] * b[2] - s[2] * b[1], s[2] * b[0] - s[0] * b[2], s[0] * b[1] - s[1] * b[0]], k = Math.cos(tilt), h = Math.sin(tilt);
    return Array.from({ length: sides }, (_, i) => { const a = (i + turn) / sides * Math.PI * 2; return reach(c, [0, 1, 2].map((n) => (s[n] * Math.cos(a) + b[n] * Math.sin(a)) * k + d[n] * h)); });
  };
  const lid = ([p, , , q]) => [p, p, q, q];
  // Which way the frame's third axis points decides which end is which.
  const a = line.at(0), z = line.at(.05), [s, b] = line.frame(0), d = [s[1] * b[2] - s[2] * b[1], s[2] * b[0] - s[0] * b[2], s[0] * b[1] - s[1] * b[0]], ahead = Math.sign((z[0] - a[0]) * d[0] + (z[1] - a[1]) * d[1] + (z[2] - a[2]) * d[2]) || 1;
  const { positions, indices } = skinned([...shut[0] ? [around(list[0], -ahead * Math.PI / 2), ...cap ? [around(list[0], -ahead * .72)] : []] : [], ...list.map((t) => around(t)), ...shut[1] === "flat" ? [lid(around(list.at(-1)))] : shut[1] ? [...cap ? [around(list.at(-1), ahead * .72)] : [], around(list.at(-1), ahead * Math.PI / 2)] : []], { caps: false });
  // An open hose has no volume that tells inside from outside, so the clay is asked.
  let votes = 0;
  for (let i = 0; i < indices.length; i += 3) { const [p, q, r] = [0, 1, 2].map((e) => positions[indices[i + e]]), n = [0, 1, 2].map((c) => (q[(c + 1) % 3] - p[(c + 1) % 3]) * (r[(c + 2) % 3] - p[(c + 2) % 3]) - (q[(c + 2) % 3] - p[(c + 2) % 3]) * (r[(c + 1) % 3] - p[(c + 1) % 3])), l = Math.hypot(...n) || 1, m = p.map((v, c) => (v + q[c] + r[c]) / 3); votes += Math.sign(field(...m.map((v, c) => v + n[c] / l)) - field(...m.map((v, c) => v - n[c] / l))); }
  return { positions, indices: votes < 0 ? indices.map((_, i) => indices[i - i % 3 + [0, 2, 1][i % 3]]) : indices };
}

/* ---------- bones become layers ---------- */
/** Where the joints of the trunk stand in an average adult, for bones written in standing height. */
const standing = { hips: [0, 950, 0], spine: [0, 1060, -5], chest: [0, 1230, -15], neck: [0, 1480, -20], head: [0, 1565, 0], "shoulder*": [25, 1415, 0], jaw: [0, 1595, 12] };
/**
 * Puts parts on their joints. A part: { bone, field, mesh, at, far, pair, on, tone }: `at` and `far` a ball around it,
 * `on` other bones it shares with, { name: share }, `tone` a number the paint may use. Returns { list, field, which, weigh, mesh, bounds }.
 */
export function laid(figure, parts) {
  const { unit } = figure, mm = unit / 1000, list = [];
  for (const part of parts) for (const side of part.pair ? [1, -1] : [part.side ?? 1]) {
    const name = part.bone.replace("*", side > 0 ? "L" : "R"), world = figure.person.bone(name).matrixWorld.elements, m = figure.inverse(name), [ox, oy, oz] = part.standing ? standing[part.bone] : [0, 0, 0];
    const out = (x, y, z) => { const a = side * (x - ox) * mm, b = (y - oy) * mm, c = (z - oz) * mm; return [world[0] * a + world[4] * b + world[8] * c + world[12], world[1] * a + world[5] * b + world[9] * c + world[13], world[2] * a + world[6] * b + world[10] * c + world[14]]; };
    const into = (x, y, z) => [side * (m[0] * x + m[4] * y + m[8] * z + m[12]) / mm + ox, (m[1] * x + m[5] * y + m[9] * z + m[13]) / mm + oy, (m[2] * x + m[6] * y + m[10] * z + m[14]) / mm + oz];
    const shares = Object.entries(part.on ?? { [part.bone]: 1 }).map(([bone, w]) => { const id = figure.order.indexOf(bone.replace("*", side > 0 ? "L" : "R")); if (id < 0) throw new Error(`Unknown bone ${bone}`); return [id, w]; });
    list.push({ ...part, side, mid: out(...part.at), far: part.far * mm, into, out, shares, field: (x, y, z) => { const p = into(x, y, z); return part.field(p[0], p[1], p[2]) * mm; } });
  }
  let hit = 0;
  const field = (x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < list.length; i++) { const { mid, far, field } = list[i], away = Math.sqrt((x - mid[0]) ** 2 + (y - mid[1]) ** 2 + (z - mid[2]) ** 2) - far; if (away >= d) continue; const e = away > .03 ? away : field(x, y, z); if (e < d) { d = e; hit = i; } }
    return d;
  };
  const which = (x, y, z) => { field(x, y, z); return list[hit]; }, low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
  for (const { mid, far } of list) for (let c = 0; c < 3; c++) { low[c] = Math.min(low[c], mid[c] - far - .004); high[c] = Math.max(high[c], mid[c] + far + .004); }
  return {
    list, field, which, bounds: [low, high], weigh: (x, y, z, sum = new Map()) => { for (const [id, w] of which(x, y, z).shares) sum.set(id, (sum.get(id) ?? 0) + w); return sum; },
    mesh: () => { const all = together(...list.map(({ mesh, out, side }) => { const made = mesh(); return { positions: made.positions.map((p) => out(...p)), indices: side > 0 ? made.indices : made.indices.map((_, i, all) => all[i - i % 3 + [0, 2, 1][i % 3]]) }; })); return { positions: Float32Array.from(all.positions.flat()), indices: Uint32Array.from(all.indices) }; },
  };
}
/** Old bone: ivory where hands and weather rub it, brown where the marsh has soaked in, green where it never dries. */
export function bonePaint(set, { hex = "#cfc19f", stain = "#7c6442", dark = "#221a12", moss = "#5b683b", green = .5, seed = 0, shy = 1 } = {}) {
  const ivory = color(hex), pale = tint(shade([...ivory], 1.12), [1, .97, .88], .3), brown = color(stain), deep = color(dark), wet = color(moss);
  return (x, y, z, n, info) => {
    const part = set.which(x, y, z), p = part.into(x, y, z), large = fbm(x * 9 + seed, y * 9, z * 9, 2), fine = noise(x * 60, y * 60, z * 60), knob = part.knob?.(...p) ?? 0, c = shade([...ivory], .97 + .22 * large + .06 * fine + (part.tone ?? 0));
    tint(c, brown, clamp(.34 * smooth(-.05, .45, large + .25 * fine) + .42 * knob * (.7 + .8 * fine) + .3 * smooth(.62, .2, info.light), 0, .8));
    tint(c, pale, .6 * smooth(.4, .95, info.edge) * (1 - .6 * knob));
    const split = smooth(.035, .006, Math.abs(noise(x * 21 + seed, y * 7, z * 21) + .3 * noise(x * 70, y * 24, z * 70))) * smooth(.12, .4, noise(x * 8, y * 6 + seed, z * 8)); tint(c, deep, .5 * split);
    tint(c, deep, shy * clamp(.85 * smooth(.45, 1, info.hollow) + .6 * smooth(.3, .1, info.light), 0, .9)); // `shy`: how black the depths may be
    const damp = noise(x * 17 + seed, y * 17, z * 17) + .5 * noise(x * 45, y * 45, z * 45) + .3 * n[1] + .5 * smooth(.35, .02, y); return tint(c, shade([...wet], .8 + .5 * fine), .75 * green * smooth(.25, .75, damp));
  };
}
/** Fine relief of bone: long grain on the shafts, pores at the joints. */
const worn = (set) => (x, y, z) => { const d = set.field(x, y, z); if (Math.abs(d) > .008) return d; const part = set.which(x, y, z), k = part.knob?.(...part.into(x, y, z)) ?? 0; return d + .0006 * (1 + k) * noise(x * 44, y * 44, z * 44); };
/** A layer of bones. With `triangles` it is cut from the clay, without it every bone brings its own skin. */
export const boneLayer = (figure, name, parts, { triangles, cell = .0026, mm = 1.7, paint, ...more } = {}) => { const set = laid(figure, parts); return { name, surface: "gloves", cell: cell * figure.unit, bounds: set.bounds, field: set.field, fine: worn(set), weigh: set.weigh, paint: bonePaint(set, paint), density: () => grain(mm), reach: .005, boxed: true, ...triangles ? { triangles } : { mesh: set.mesh }, set, ...more }; };

/* ---------- arms ---------- */
const ends = (top, bottom, wide = 30) => (x, y) => Math.max(smooth(top - wide, top, y), smooth(bottom + wide, bottom, y));
function arm({ arms }) {
  const L = 285 * arms, F = 255 * arms, humerus = less(4, melt(7,
    ball(0, 0, 0, 23.5), rods([[4, -4, 0, 17], [17, -34, 0, 12.8], [13, -100, 1, 10.6], [6, -L * .66, 1, 10.2], [1, -L + 52, 0, 11]], 6), ball(23, -7, 3, 12.5), ball(9, -13, 18, 8.5),
    rods([[1, -L + 56, 0, 9], [-27, -L + 15, -3, 7.4]]), rods([[1, -L + 56, 0, 9], [24, -L + 15, -1, 7.2]]), rods([[-17, -L, 1, 12.4], [2, -L, 2, 9.4], [14, -L, 5, 11.2]], 3), egg([-2, -L + 26, -1], [20, 26, 6.5])), egg([-4, -L + 22, -15], [10, 11, 9]), egg([-3, -L + 18, 15], [9, 9, 8]));
  const ulna = less(2.5, melt(6, rods([[-6, 13, -19, 11.5], [-6, -8, -19, 10], [-6, -30, -8, 10.6], [-3, -F * .5, -15, 7], [-2, -F + 22, -18, 6]], 7), ball(-6, -19, 8, 8), ball(-2, -F + 13, -19, 8.4), ball(-3, -F, -25, 3.6)), rods([[-24, 0, 2, 14], [22, 0, 3, 14]]));
  const radius = melt(5, egg([14, -20, 6], [11.5, 6, 11.5]), rods([[13, -26, 5, 7], [11, -46, 5, 7.2], [15, -F * .5, 14, 7], [6, -F + 46, 16, 8.4], [1, -F + 16, 13, 10]], 6), egg([0, -F + 13, 12], [10.5, 12, 18]), ball(1, -F - 2, 27, 4.4));
  return [
    { bone: "upperArm*", pair: true, field: humerus, knob: ends(-6, -L + 12), at: [2, -L / 2, 0], far: L / 2 + 28, mesh: () => wrapped(humerus, [[6, -4, 1], [16, -36, 0], [12, -100, 1], [5, -L * .66, 1], [0, -L + 48, 0], [-2, -L + 4, 1]], { sides: 7, rings: [0, .1, .22, .45, .72, .86, 1] }) },
    { bone: "lowerArm*", pair: true, field: ulna, knob: ends(-4, -F + 12), at: [-4, -F / 2 + 8, -10], far: F / 2 + 26, mesh: () => wrapped(ulna, [[-6, 12, -20], [-6, -12, -19], [-6, -34, -9], [-3, -F * .5, -15], [-2, -F + 10, -19]], { sides: 5, rings: [0, .16, .3, .45, .75, .93, 1] }) },
    { bone: "lowerArm*", pair: true, field: radius, knob: ends(-20, -F + 14), at: [7, -F / 2 - 6, 10], far: F / 2 + 12, mesh: () => wrapped(radius, [[14, -18, 6], [12, -46, 5], [15, -F * .5, 14], [5, -F + 46, 16], [0, -F + 8, 13]], { sides: 5, rings: [0, .12, .26, .52, .8, .94, 1] }) },
  ];
}

/* ---------- hands ---------- */
const fingers = [[27.5, -85, [42, 24, 19], .05, 0, 1], [8.5, -88, [46, 28, 20], .012, .02, 2.5], [-11, -84, [42, 26, 20], -.03, .05, 1], [-29, -76, [33, 19, 17], -.085, .1, -2]];
/** Joints of one finger from knuckle to tip, curled as the kit's own hands rest. */
const joints = ([z, y, lengths, splay, more], curl) => { let p = [1, y, z], bend = curl * .45 + more; const list = [p]; for (const l of lengths) { p = [p[0] - Math.sin(bend) * l, p[1] - Math.cos(bend) * Math.cos(splay) * l, p[2] + Math.sin(splay) * l]; list.push(p); bend += curl * 1.15 + more * .5; } return list; };
/** A small bone between two joints: thick at its ends, a little apart from its neighbours. */
function small(a, b, base, waist, head, { sides = 5, gap = 1.1, rings = [0, .28, .68, 1], ...more }) {
  const l = Math.hypot(...a.map((v, i) => b[i] - v)), at = (t) => a.map((v, i) => mix(v, b[i], t)), field = rods([[...at((gap + base * .9) / l), base], [...at(.3), waist], [...at(.68), waist * .97], [...at(1 - (gap + head * .95) / l), head]]);
  return { ...more, field, at: at(.5), far: l / 2 + base, tone: -.02, knob: null, mesh: () => wrapped(field, [at((gap + base * .48) / l), at(.35), at(.7), at(1 - (gap + head * .5) / l)], { sides, rings, cap: false }) };
}
function hand({ curl = .24 }) {
  const carpals = [[0, -7, 14, 9.6], [1, -6, 1, 9.2], [1, -8, -12, 8.6], [-7, -13, -16, 5.4], [-3, -22, 21, 8.8], [1, -22, 11, 8.4], [2, -22, 0, 9.4], [0, -22, -13, 9]].map(([x, y, z, r]) => egg([x, y, z], [r * .92, r, r]));
  const wrist = melt(1.6, ...carpals), thumb = [[-4, -28, 22], [-12, -61, 43], [-16, -89, 56], [-18, -111, 63]], bases = [[0, -30, 13], [1, -31, 3], [0, -31, -7], [-2, -29, -16]];
  return [
    { bone: "hand*", pair: true, field: wrist, at: [0, -16, 2], far: 32, tone: -.05, mesh: () => wrapped(wrist, [[-1, -13, 16], [0, -14, 0], [-1, -15, -13]], { sides: 8, rings: [0, .33, .66, 1] }) },
    ...fingers.flatMap((finger, i) => { const [knuckle, a, b, c] = joints(finger, curl), slim = i === 3 ? .88 : 1; return [
      small(bases[i], [finger[5], ...knuckle.slice(1)], 6.4 * slim, 4.3 * slim, 6.8 * slim, { bone: "hand*", pair: true, gap: .2 }), small(knuckle, a, 6.1 * slim, 4.2 * slim, 5.2 * slim, { bone: "hand*", on: { "fingers*": 1 }, pair: true, gap: .3 }),
      small(a, b, 5.4 * slim, 3.7 * slim, 4.6 * slim, { gap: .3, bone: "hand*", on: { "fingers*.again": 1 }, pair: true, rings: [0, .5, 1] }), small(b, c, 4.7 * slim, 3.2 * slim, 3.6 * slim, { gap: .3, bone: "hand*", on: { "fingers*.again": 1 }, pair: true, sides: 4, rings: [0, .55, 1] }),
    ]; }),
    small(thumb[0], thumb[1], 7.2, 5, 7, { gap: .3, bone: "hand*", on: { "thumb*": 1 }, pair: true }), small(thumb[1], thumb[2], 6.7, 4.7, 5.8, { gap: .3, bone: "hand*", on: { "thumb*": 1 }, pair: true, rings: [0, .5, 1] }), small(thumb[2], thumb[3], 5.8, 3.9, 4.4, { gap: .3, bone: "hand*", on: { "thumb*": 1 }, pair: true, rings: [0, .55, 1] }),
  ];
}

/* ---------- legs ---------- */
function leg({ legs }) {
  // Both knuckles of the thigh are round about the joint, so that shin and kneecap lie against them however far the knee bends.
  const T = 420 * legs, S = 415 * legs, femur = less(4, melt(9,
    ball(0, 0, 0, 23.5), rods([[4, -3, 0, 14], [40, -24, -2, 14.5]]), egg([52, -13, -6], [13, 21, 17]), ball(22, -58, -13, 8), rods([[45, -46, -2, 16], [34, -T * .3, 6, 13.6], [23, -T * .55, 9, 13], [11, -T + 74, 5, 15.5], [3, -T + 34, 1, 20]], 8),
    egg([-20, -T + 1, -3], [15, 26, 28]), egg([21, -T + 1, -3], [15, 26, 28])), rods([[1, -T + 40, 34, 9], [1, -T + 4, 36, 10], [1, -T - 26, 25, 10], [1, -T - 34, -4, 8]], 4), rods([[1, -T - 18, -30, 9], [1, -T + 14, -36, 11]]));
  // The shin holds the ankle bone like a fork: a hollow roof above it, a knuckle on each side.
  const tibia = less(2, melt(7, egg([0, -40, -2], [37, 11, 25]), egg([0, -52, 0], [27, 18, 20]), ball(2, -68, 17, 8.5), rods([[0, -62, 2, 18.5], [-3, -S * .32, 4, 13.6], [-4, -S * .6, 1, 11.4], [-4, -S + 62, -5, 12], [-3, -S + 32, -2, 18.5], [-3, -S + 26, -1, 18.5]], 8), rods([[-20, -S + 26, -2, 9.5], [-23, -S - 4, 1, 7.4]])), (x, y, z) => Math.max(Math.hypot(y + S, z) - 18.6, Math.abs(x) - 16));
  const fibula = melt(4, ball(35, -58, -17, 9), rods([[34, -66, -17, 6.4], [32, -100, -17, 5], [31, -S * .6, -14, 5.2], [27, -S + 40, -8, 6.4], [24, -S + 4, -4, 8.4], [23, -S - 10, -3, 6.6]], 4)), patella = melt(5, egg([0, 9, 32], [20, 14, 8.6]), egg([0, -6, 32], [12, 15, 8]));
  return [
    { bone: "upperLeg*", pair: true, field: femur, knob: ends(-8, -T + 22, 40), at: [16, -T / 2, 0], far: T / 2 + 46, mesh: () => wrapped(femur, [[12, -8, -1], [44, -30, -2], [36, -T * .3, 6], [24, -T * .55, 9], [11, -T + 74, 5], [1, -T + 34, -2], [0, -T + 2, -4]], { sides: 8, rings: [0, .1, .2, .3, .55, .74, .87, 1] }) },
    { bone: "lowerLeg*.half", pair: true, field: patella, knob: () => .45, at: [0, 4, 32], far: 26, mesh: () => wrapped(patella, [[0, 14, 32], [0, -12, 32]], { sides: 6, rings: [0, 1] }) },
    { bone: "lowerLeg*", pair: true, field: tibia, knob: ends(-44, -S + 30, 36), at: [0, -S / 2 - 16, 0], far: S / 2 + 8, mesh: () => wrapped(tibia, [[0, -40, -1], [0, -64, 2], [-3, -S * .32, 4], [-4, -S * .6, 1], [-4, -S + 60, -5], [-7, -S + 28, -2]], { sides: 7, rings: [0, .13, .24, .45, .68, .87, 1] }) },
    { bone: "lowerLeg*", pair: true, field: fibula, knob: ends(-52, -S + 14), at: [31, -S / 2 - 28, -12], far: S / 2 - 8, mesh: () => wrapped(fibula, [[35, -56, -17], [32, -102, -17], [31, -S * .6, -14], [27, -S + 40, -8], [24, -S + 2, -4]], { sides: 4, rings: [0, .2, .5, .84, 1] }) },
  ];
}

/* ---------- feet ---------- */
function foot() {
  const ankle = melt(5, (x, y, z) => smax(Math.hypot(y, z) - 16.4, Math.abs(x) - 14, 4), rods([[0, -13, -6, 13], [-3, -14, 8, 12], [-7, -22, 19, 11.6]], 5));
  const heel = melt(6, egg([3, -58, -45], [15, 25, 17]), rods([[4, -50, -38, 15], [6, -46, -12, 14.4], [13, -48, 4, 12]], 6), egg([1, -34, -10], [15, 7.4, 17]));
  const instep = melt(2.2, egg([-9, -31, 38], [17, 13, 8]), egg([19, -49, 31], [12, 13, 17]), egg([-17, -38, 55], [10, 14, 11]), egg([-4, -33, 55], [7, 10, 10]), egg([8, -38, 53], [8, 11, 11]));
  const rays = [[[-17, -40, 62], [-20, -74, 113], 10.5, 6.6, 10.6], [[-5, -36, 63], [-5, -75, 121], 7.6, 4.2, 7.4], [[7, -41, 61], [8, -76, 117], 7.4, 4, 7], [[17, -50, 54], [21, -77, 110], 7.4, 4, 6.8], [[28, -58, 42], [34, -78, 101], 7.6, 4.3, 6.8]];
  const tips = [[[-21, -77, 143], [-22, -79, 166]], [[-6, -73, 146], [-7, -80, 166]], [[10, -74, 140], [10, -80, 159]], [[24, -75, 131], [25, -80, 149]], [[37, -77, 119], [38, -80, 135]]];
  return [
    { bone: "foot*", pair: true, field: ankle, knob: () => .5, at: [-2, -10, 4], far: 38, mesh: () => wrapped(ankle, [[0, -5, -12], [-1, -7, 2], [-7, -20, 18]], { sides: 8, rings: [0, .33, .66, 1] }) },
    { bone: "foot*", pair: true, field: heel, knob: () => .5, at: [6, -52, -24], far: 46, mesh: () => wrapped(heel, [[4, -58, -48], [4, -50, -30], [6, -45, -12], [13, -48, 4]], { sides: 7, rings: [0, .3, .62, 1] }) },
    { bone: "foot*", pair: true, field: instep, at: [0, -42, 46], far: 38, tone: -.04, mesh: () => wrapped(instep, [[-10, -34, 40], [0, -39, 44], [14, -46, 42]], { sides: 8, rings: [0, .5, 1] }) },
    ...rays.map(([a, b, base, waist, head]) => small(a, b, base, waist, head, { bone: "foot*", pair: true, gap: .2 })),
    ...tips.flatMap(([a, b], i) => { const big = i === 0; return [small(rays[i][1], a, big ? 9 : 6, big ? 5.6 : 3.4, big ? 7.6 : 4.6, { bone: "foot*", on: { "toes*": 1 }, pair: true, gap: big ? 6 : 4, rings: [0, .5, 1] }), small(a, b, big ? 8 : 4.8, big ? 5 : 3, big ? 6 : 3.7, { bone: "foot*", on: { "toes*": 1 }, pair: true, sides: 4, rings: [0, .6, 1], gap: .6 })]; }),
  ];
}

/* ---------- trunk ---------- */
/** Middle of every vertebral body from the first of the neck to the last of the loins: [y, z], and how wide it is. */
const column = [[1579, -8, 15], [1563, -12, 10], [1547, -16, 10], [1531, -20, 10.5], [1515, -25, 11], [1499, -31, 11.5], [1481, -38, 12.5], [1459, -46, 13.5], [1436, -53, 14], [1412, -59, 14], [1387, -64, 14.5], [1362, -67, 15], [1336, -69, 15.5], [1310, -69, 16], [1283, -67, 17], [1255, -63, 17.5], [1226, -57, 18.5], [1196, -51, 19.5], [1165, -45, 20.5], [1133, -38, 21.5], [1101, -33, 22.5], [1068, -31, 23], [1035, -33, 23.5], [1003, -40, 24]];
/** Which joints carry a vertebra: two neighbours at most, the same for the whole bone. */
function carriers(y) { const stops = [[950, "hips"], [1075, "spine"], [1215, "chest"], [1455, "chest"], [1520, "neck"], [1572, "head"]]; for (let i = 1; i < stops.length; i++) { const [low, a] = stops[i - 1], [high, b] = stops[i]; if (y <= high) { const t = clamp((y - low) / (high - low), 0, 1); return a === b ? { [a]: 1 } : { [a]: 1 - t, [b]: t }; } } return { head: 1 }; }
function spine({ cloaked = false } = {}) {
  const chest = column.slice(7, 19), nothing = () => ({ positions: [], indices: [] });
  return column.flatMap(([y, z, r], i) => {
    const above = column[i - 1] ?? [y + 14, z], below = column[i + 1] ?? [y - 30, z - 6], up = (above[0] - y) / 2, down = (y - below[0]) / 2, neck = i < 7, loin = i > 18, hidden = cloaked && !neck && !loin, on = carriers(y), lean = (above[1] - below[1]) / (above[0] - below[0]), deep = neck ? .78 : .84, tall = (up + down) * .4;
    // A drum with a waist, on a darker, thinner cushion that reaches into its neighbour.
    const drum = (x, a, b) => { const h = a - y, m = b - z - lean * h, q = Math.hypot(x, m / deep), side = q - r * (.86 + .14 * smooth(.2, 1, Math.abs(h) / tall)); return Math.max(smax(side, Math.abs(h) - tall, 2.5) * .9, -99); }, cushion = (x, a, b) => { const h = a - y, m = b - z - lean * h; return Math.max(Math.hypot(x, m / deep) - r * .84, h - up - 7, -h - down - 7) * .9; };
    const back = loin ? 58 : neck ? 34 + (i === 6 ? 12 : 0) : 50, fall = loin ? -6 : neck ? -9 : -26 + Math.abs(i - 13) * 2, spike = rods([[0, y, z - r * .7, 6], [0, y + fall * .5, z - r * .7 - back * .45, 4.4], [0, y + fall, z - back, loin ? 6 : 4]], 3), wing = rods([[r * .5, y + 1, z - r * .75, 5.5], [r + (loin ? 23 : neck ? 9 : 14), y + (loin ? 3 : 1), z - r - (loin ? 6 : neck ? 0 : 14), 4]]), arch = rods([[0, y, z - r * .9, neck ? 8 : 9], [0, y - 2, z - r - 8, 7]]);
    const body = melt(3, drum, arch), field = (x, a, b) => Math.min(body(x, a, b), cushion(x, a, b)), base = { bone: "chest", standing: true, on, at: [0, y, z], far: r + 14 }, sides = loin ? 8 : 6, edge = tall / (up + down + 10);
    // One hose through the whole chest will do under a cloak: the clay below still tells the light about every drum.
    const hose = () => wrapped((x, a, b) => { const at = chest.findIndex((c, n) => n === chest.length - 1 || a > (c[0] + chest[n + 1][0]) / 2), [Y, Z, R] = chest[at]; return Math.hypot(x, (b - Z - (a - Y) * .1) / .84) - R * .98; }, chest.map((c) => [0, c[0], c[1]]), { sides: 6, turn: .5, rings: 21, cap: false });
    const list = [{ ...base, field, tone: 0, knob: (x, a) => (Math.abs(a - y) > tall - .6 ? 1 : .25), mesh: hidden ? i === 7 ? hose : nothing : () => wrapped(field, [[0, y - down - 5, z - lean * (down + 5)], [0, y, z], [0, y + up + 5, z + lean * (up + 5)]], { sides, turn: .5, rings: loin ? [0, .5 - edge * 1.02, .5 - edge * .7, .5 + edge * .7, .5 + edge * 1.02, 1] : [0, .5 - edge * 1.02, .5 + edge * 1.02, 1], cap: false }) }];
    if (i && !hidden) list.push({ ...base, field: spike, at: [0, y + fall / 2, z - back / 2 - 4], far: back / 2 + 14, tone: -.03, mesh: () => wrapped(spike, [[0, y, z - r * .8], [0, y + fall * .5, z - r * .7 - back * .45], [0, y + fall * .96, z - back + 1]], { sides: 4, rings: [0, .5, 1], cap: false, shut: [false, true] }) });
    if (!hidden) list.push({ ...base, field: wing, pair: true, at: [r * .75 + 8, y, z - r], far: 30, tone: -.03, mesh: () => wrapped(wing, [[r * .6, y + 1, z - r * .8], [r + (loin ? 22 : neck ? 8 : 13), y + 1, z - r - (loin ? 6 : neck ? 0 : 13)]], { sides: 4, rings: [0, 1], cap: false, shut: [false, true] }) });
    return list;
  });
}
/** Twelve ribs of the left side: vertebra [y, z], how far back, out and down each one swings, where its bone ends in front, and where its gristle meets the breastbone. */
const ribs = [
  [1459, -46, -76, 54, -8, [31, 1424, 34], [[14, 1410, 47]]], [1436, -53, -88, 84, -18, [46, 1389, 63], [[9, 1380, 67]]], [1412, -59, -96, 105, -28, [56, 1354, 82], [[9, 1350, 81]]], [1387, -64, -100, 119, -36, [63, 1319, 94], [[9, 1323, 88]]],
  [1362, -67, -102, 129, -43, [69, 1285, 101], [[42, 1288, 101], [9, 1300, 93]]], [1336, -69, -103, 136, -49, [77, 1250, 101], [[52, 1246, 105], [8, 1279, 97]]], [1310, -69, -102, 140, -54, [88, 1215, 97], [[60, 1206, 106], [30, 1238, 107], [6, 1262, 99]]],
  [1283, -67, -100, 142, -59, [102, 1184, 84], [[82, 1177, 96], [58, 1196, 105]]], [1255, -63, -96, 140, -62, [113, 1156, 66], [[98, 1151, 80], [80, 1168, 94]]], [1226, -57, -91, 134, -63, [122, 1130, 42], [[112, 1127, 58], [97, 1143, 78]]], [1196, -51, -84, 119, -54, [120, 1122, -8], null], [1165, -45, -76, 88, -38, [86, 1124, -52], null],
];
function cage() {
  const list = ribs.flatMap(([y, z, back, wide, drop, end, gristle], i) => {
    const short = i > 9, path = i < 11 ? [[8, y + 4, z - 5], [36, y, z - 22], [wide * .62, y + drop * .3, back], [wide * .93, y + drop * .68, mix(back, end[2], .22)], [wide, y + drop, mix(back, end[2], .5)], ...short ? [] : [[mix(wide, end[0], .42), mix(y + drop, end[1], .5), mix(back, end[2], .82)]], end] : [[8, y + 4, z - 5], [36, y - 2, z - 22], [wide * .7, y + drop * .55, back + 2], end];
    const high = i === 0 ? 7.6 : i < 2 ? 6.6 : 6, bone = band(path, high, 3.5), mid = [wide * .5, y + drop * .7, (back + end[2]) / 2], far = Math.max(...path.map((p) => Math.hypot(...p.map((v, c) => v - mid[c])))) + 9;
    const out = [{ bone: "chest", standing: true, pair: true, field: bone, knob: (x, a, b) => smooth(22, 4, Math.hypot(x - end[0], a - end[1], b - end[2])), at: mid, far, mesh: () => wrapped(bone, path, { sides: 4, turn: .5, rings: Array.from({ length: i === 11 ? 5 : i > 9 ? 6 : 8 }, (_, n) => .015 + .97 * (n / (i === 11 ? 4 : i > 9 ? 5 : 7)) ** .92), cap: false, shut: [false, gristle ? "flat" : true] }) }];
    if (gristle) { const last = path.at(-2), long = Math.hypot(...end.map((v, c) => last[c] - v)), points = [end.map((v, c) => mix(v, last[c], 6 / long)), ...gristle], strip = band(points, 5.4, 3.6), center = points[points.length >> 1]; out.push({ bone: "chest", standing: true, pair: true, field: strip, tone: -.16, knob: () => .9, at: center, far: Math.max(...points.map((p) => Math.hypot(...p.map((v, c) => v - center[c])))) + 8, mesh: () => wrapped(strip, points, { sides: 4, turn: .5, rings: Math.max(points.length, 2) + (points.length > 2 ? 1 : 0), cap: false, shut: [false, i > 6 && "flat"] }) }); }
    return out;
  });
  const board = [[0, 1416, 47, 25], [0, 1396, 57, 22], [0, 1376, 71, 13], [0, 1345, 84, 15], [0, 1300, 96, 17], [0, 1268, 102, 12], [0, 1238, 101, 5]], plate = (x, y, z) => { let i = 0; while (i < board.length - 2 && y < board[i + 1][1]) i++; const [, a, p, w] = board[i], [, b, q, v] = board[i + 1], t = clamp((y - a) / (b - a), 0, 1), half = mix(w, v, t), m = z - mix(p, q, t); return smax(smax(Math.abs(x) - half, Math.abs(m + .012 * x * x * .5) - 5, 4), Math.max(y - 1421 + .02 * Math.max(18 - Math.abs(x), 0) ** 2 * .6, 1234 - y), 3) * .9; };
  list.push({ bone: "chest", standing: true, field: plate, knob: () => .4, at: [0, 1328, 78], far: 104, mesh: () => wrapped(plate, board.map(([, y, z]) => [0, y, z]), { sides: 8, turn: .5, rings: [.02, .17, .33, .5, .67, .83, .98], cap: false }) });
  return list;
}
/** Collarbone, and the shoulder blade with its spine, cup and hook. */
function girdle() {
  const collar = rods([[17, 1409, 45, 11], [34, 1413, 50, 8.4], [62, 1419, 45, 6.6], [98, 1430, 22, 6.2], [132, 1438, -4, 7], [156, 1437, -18, 7.4]], 5);
  const A = [70, 1432, -86], B = [90, 1262, -104], C = [148, 1404, -32], sub = (p, q) => p.map((v, i) => v - q[i]), cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], n = (() => { const v = cross(sub(B, A), sub(C, A)), l = Math.hypot(...v); return v.map((c) => c / l); })(), edges = [[A, B], [B, C], [C, A]].map(([p, q]) => { const v = cross(sub(q, p), n), l = Math.hypot(...v); return [p, v.map((c) => c / l)]; });
  const blade = (x, y, z) => { const p = [x, y, z], h = (x - A[0]) * n[0] + (y - A[1]) * n[1] + (z - A[2]) * n[2]; let side = -99; for (const [q, m] of edges) side = smax(side, (p[0] - q[0]) * m[0] + (p[1] - q[1]) * m[1] + (p[2] - q[2]) * m[2], 12); return smax(side, Math.abs(h - .0016 * Math.max(-side, 0) ** 2 * .4) - 3.4, 3); };
  const scapula = less(3, melt(5, blade, rods([[92, 1264, -102, 6.5], [128, 1345, -66, 5.5], [152, 1392, -30, 8]], 6), rods([[72, 1398, -92, 5], [106, 1420, -96, 6], [146, 1442, -66, 7], [172, 1440, -30, 7.5], [166, 1439, -12, 6]], 5), egg([156, 1406, -15], [9, 20, 15]), rods([[146, 1416, -22, 7.5], [142, 1428, 2, 6.4], [156, 1420, 20, 5.4]], 4)), ball(185, 1410, -12, 25));
  return { thin: [{ bone: "shoulder*", standing: true, pair: true, field: collar, knob: ends(0, 0, 1) && ((x) => Math.max(smooth(40, 18, x), smooth(138, 156, x))), at: [88, 1424, 16], far: 90, mesh: () => wrapped(collar, [[14, 1409, 45], [34, 1413, 50], [62, 1419, 45], [98, 1430, 22], [132, 1438, -4], [158, 1437, -18]], { sides: 5, rings: [0, .2, .42, .62, .82, 1] }) }], thick: [{ bone: "shoulder*", standing: true, pair: true, field: scapula, knob: (x) => smooth(140, 158, x), at: [118, 1355, -48], far: 122 }] };
}
/** Hip bones and sacrum, with sockets for the thighs, the wings, and the two windows below. */
function pelvis() {
  const crest = (z) => 1046 - 42 * ((z + 16) / 66) ** 2, wing = twin((x, y, z) => {
    // Part of a bowl, thick along its rim, that narrows down to the socket.
    const px = x + 6, py = y - 1012, pz = z - 34, k = Math.hypot(px / 132, py / 128, pz / 122), g = Math.hypot(px / 132 ** 2, py / 128 ** 2, pz / 122 ** 2) || 1, bowl = k * (k - 1) / g, rim = y - crest(z), low = 944 + .55 * Math.max(z - 10, 0) + .5 * Math.max(-z - 30, 0) - y;
    return smax(Math.abs(bowl) - 3.6 - 4.2 * smooth(-16, 0, rim), smax(smax(rim, low * .85, 8), Math.max(z - 60 + .3 * (y - 990), -z - 96, 30 - x), 6), 3.5) * .85;
  });
  const hip = twin(less(3, melt(9, egg([86, 922, 0], [19, 31, 31]), rods([[84, 938, -14, 17], [70, 962, -46, 14], [48, 982, -78, 11]], 9), rods([[84, 944, 14, 13], [104, 980, 42, 8]], 6), rods([[74, 914, 20, 10.5], [44, 906, 46, 7.8], [15, 895, 58, 9]], 5), rods([[80, 905, -14, 14], [66, 876, -20, 13.5], [57, 864, -14, 12.5]], 8), rods([[57, 862, -8, 9], [36, 868, 26, 6.4], [16, 884, 54, 7.4]], 5)), ball(97, 920, 0, 26.5)));
  const rows = [[986, 53, -44, 21], [966, 47, -61, 18], [940, 37, -79, 14], [914, 25, -89, 10], [890, 12, -87, 7], [870, 5, -77, 5]], sacrum = (x, y, z) => { let i = 0; while (i < rows.length - 2 && y < rows[i + 1][0]) i++; const [a, w, p, t] = rows[i], [b, v, q, s] = rows[i + 1], k = clamp((y - a) / (b - a), 0, 1), half = mix(w, v, k), m = z - mix(p, q, k) + .004 * x * x, thick = mix(t, s, k), holes = 3 * Math.max(1 - Math.hypot(Math.abs(x) - half * .5, ((y + 6) % 26 + 26) % 26 - 13) / 5, 0); return smax(smax(Math.abs(x) - half, Math.abs(m) - thick, 7) + holes, Math.max(y - 990, 866 - y), 5) * .85; };
  const joined = melt(5, wing, hip, (x, y, z) => smax(Math.abs(x) - 6, Math.hypot((y - 896) / 1.5, z - 58) - 9, 3)), field = (x, y, z) => smin(joined(x, y, z), sacrum(x, y, z), 2.5);
  return [{ bone: "hips", standing: true, field, knob: (x, y, z) => .35 + .5 * smooth(28, 6, Math.abs(y - crest(z))), at: [0, 955, -8], far: 158 }];
}
/** The whole skeleton below the skull. `triangles` for what is cut from clay: shoulder blades, pelvis, arms, legs. `cloaked` leaves out what a cloak on the back hides anyway. */
export function skeleton(figure, { triangles = [300, 950, 640, 860], paint = {}, curl, cloaked } = {}) {
  const { build, unit } = figure, { thin, thick } = girdle(), joint = { paint: { ...paint, shy: .5 }, lit: (x, y, z, seen) => Math.max(seen, .58) }; // what a joint hides on the stand it shows when it bends
  return [
    boneLayer(figure, "spine", spine({ cloaked }), { paint: { ...paint, shy: .55 } }), boneLayer(figure, "ribs", [...cage(), ...thin], { paint: { ...paint, shy: .6 } }), boneLayer(figure, "arm bones", arm(build), { ...joint, triangles: triangles[2] }), boneLayer(figure, "hand bones", hand({ curl }), { paint, mm: 1.5 }),
    boneLayer(figure, "leg bones", leg(build), { ...joint, triangles: triangles[3], mm: 2, lenses: [[...figure.at.lowerLegL.toArray(), .06 * unit, .8]] }), boneLayer(figure, "foot bones", foot(), { ...joint, mm: 1.8 }), boneLayer(figure, "shoulder blades", thick, { paint, triangles: triangles[0], mm: 2.6 }), boneLayer(figure, "pelvis", pelvis(), { paint, triangles: triangles[1], mm: 2 }),
  ];
}

/* ---------- skull ---------- */
/** Teeth in an arch: width of each from the middle outwards. */
const teeth = [8.4, 6.6, 7.6, 7, 7, 9.6, 9.4];
/** The skull with its lower jaw, which moves when he talks. `missing`: which teeth he has lost, counted from the middle. `triangles`: skull and jaw. */
export function skull(figure, { triangles = [2100, 760], paint = {}, missing = [2], light = {} } = {}) {
  const size = figure.build.head, head = (f) => (x, y, z) => f(x / size, (y - 1565) / size, z / size) * size;
  /** Along the arch: millimetres from the middle, and how far outside of its line. */
  const arch = (a, b, mid) => { const dots = [[0, 0]]; let last = [0, mid + b]; for (let i = 1; i <= 60; i++) { const t = i / 60 * 1.75, p = [a * Math.sin(t), mid + b * Math.cos(t)]; dots.push([t, dots.at(-1)[1] + Math.hypot(p[0] - last[0], p[1] - last[1])]); last = p; } return (x, z) => { const t = clamp(Math.atan2(Math.abs(x) / a, (z - mid) / b), 0, 1.75), i = Math.min(Math.floor(t / 1.75 * 60), 59), f = t / 1.75 * 60 - i, k = Math.hypot(x / a, (z - mid) / b), g = Math.hypot(x / a / a, (z - mid) / b / b) || 1; return [mix(dots[i][1], dots[i + 1][1], f), k < .05 ? -a : k * (k - 1) / g]; }; };
  /** One row: teeth hang from `gum` to `edge`, rounded at the end, with gaps between them. */
  const row = (line, gum, edge, thick, gone = []) => (x, y, z) => {
    const [s, out] = line(x, z), way = Math.sign(edge - gum), h = (y - gum) * way, tall = Math.abs(edge - gum); if (Math.abs(out) > 14 || h < -14 || h > tall + 12) return Math.max(Math.abs(out) - thick, h - tall, -h - 4, 4);
    let from = 0, i = 0; while (i < teeth.length - 1 && s > from + teeth[i]) from += teeth[i++];
    const side = Math.abs(s - from - teeth[i] / 2) - teeth[i] / 2 + .45, id = x < 0 ? -i - 1 : i + 1, short = [0, .8, -.6, .3, .6, 1, 1.2][i] + .5 * Math.sin(id * 7.3), end = gone.includes(id) ? 1.5 : tall - short;
    return smax(smax(Math.abs(out) - thick * mix(1, .62, smooth(0, tall, h)), side, 1.6), Math.max(h - end, -h - 6), 1.8) * .85;
  };
  const upper = arch(25.5, 34, 53), lower = arch(23.5, 31.5, 52.5);
  const vault = melt(26, egg([0, 98, -19], [71, 77, 82]), egg([0, 103, 25], [58, 62, 61]), egg([0, 66, -58], [55, 40, 41])), base = (x, y, z) => smax(vault(x, y, z), 27 - y + .1 * z, 14);
  const bony = twin(melt(7, rods([[4, 82, 83, 7], [18, 89, 85, 6.4], [36, 89, 79, 6], [51, 78, 66, 6]]), rods([[0, 84, 82, 9], [0, 70, 88, 6.6], [0, 57, 96, 4.4]]), rods([[7, 74, 82, 6], [12, 56, 84, 5.4], [17, 42, 85, 6]]), rods([[52, 78, 65, 5.6], [53, 61, 62, 6], [46, 46, 70, 9.4], [32, 42, 81, 7.4], [17, 46, 86, 5]]), rods([[50, 43, 66, 8.5], [62, 41, 46, 5.6], [68, 41, 24, 4.8], [67, 43, 4, 5.4]], 4), rods([[56, 45, -10, 12], [51, 16, -3, 7]], 6)));
  const jawbone = melt(9, egg([0, 27, 58], [27, 28, 32]), rods([[30, 40, 70, 9], [22, 22, 74, 10], [-22, 22, 74, 10], [-30, 40, 70, 9]], 8), (x, y, z) => { const [, out] = upper(x, z); return smax(Math.abs(out + 1) - 6, Math.max(y - 26, 5 - y), 4); });
  const orbit = twin(melt(6, roundCone([32.5, 66.5, 92], [19, 63, 42], 18.4, 6), ball(39, 60, 84, 13.5), ball(26, 74, 86, 10))), nose = twin(melt(3, egg([6.6, 31, 88], [7.6, 9, 30]), egg([3.8, 44, 92], [5.6, 13, 26]))), temple = twin(egg([66, 62, 36], [15, 28, 25])), ear = twin(ball(70, 41, -7, 4.6));
  const bone = less(3, less(5, melt(7, less(9, base, temple), bony, jawbone), orbit), nose, ear), teethUp = row(upper, 9, -6.5, 4, missing);
  const cranium = (x, y, z) => { const d = bone(x, y, z); return d > 30 ? d : Math.min(d, teethUp(x, y, z), nasal(x, y, z)); }, nasal = (x, y, z) => Math.max(Math.abs(x + .6) - .9, Math.hypot((y - 38) / 1.1, z - 76) - 14); // the thin wall between the nostrils
  // Sutures wander like a river between the plates of the vault.
  const seam = (x, y, z) => { const wave = 2.2 * Math.sin(y * .55 + 2 * Math.sin(y * .21) + x * .4) + 1.6 * Math.sin(x * .8 + z * .5), front = Math.abs(z - 12 + .1 * (y - 120) + wave) , mid = z < 10 ? Math.abs(x + wave * .8) : 99, rear = Math.abs(z + 74 + .55 * Math.abs(x) - .55 * (y - 100) + wave), d = Math.min(y > 78 ? front : 99, y > 100 ? mid : 99, y > 50 && y < 150 ? rear : 99); return smooth(1.5, .3, d); };
  const mandible = twin(melt(7, rods([[0, -31, 82, 9.5], [17, -31, 78, 9], [33, -26, 58, 8], [44, -18, 30, 7.4], [48, -9, 12, 8]], 7), egg([0, -37, 86], [15, 8, 7.5]), rods([[46, -20, 34, 7], [47, 4, 30, 6], [47, 26, 29, 3.4]], 6), rods([[48, -10, 11, 7.4], [50, 10, 9, 6], [52, 27, 10, 6]], 8), rods([[47, -8, 22, 5.4], [48, 8, 20, 4.2]], 6), (x, y, z) => { const [, out] = lower(x, z); return smax(Math.abs(out + .5) - 5.4, Math.max(y + 16, -30 - y), 4); }));
  const teethLow = row(lower, -17, -5.6, 3.6), jaw = (x, y, z) => { const d = mandible(x, y, z); return d > 30 ? d : Math.min(d, teethLow(x, y, z)); };
  const tooth = (f) => (x, y, z) => f(x, y, z) < 1.2, top = tooth(teethUp), low = tooth(teethLow), inside = (f) => (x, y, z) => { const p = [x / size, (y - 1565) / size, z / size]; return f(...p); };
  const layers = [
    boneLayer(figure, "skull", [{ bone: "head", standing: true, field: head(cranium), knob: inside((x, y) => .3 * smooth(60, 20, y)), at: [0, 1565 + 85 * size, 0], far: 132 * size }], { triangles: triangles[0], cell: .0024, mm: 1.05, paint }),
    boneLayer(figure, "jaw", [{ bone: "jaw", standing: true, field: head(jaw), knob: () => .3, at: [0, 1565 - 5 * size, 48 * size], far: 78 * size }], { triangles: triangles[1], cell: .0022, mm: 1.05, paint }),
  ];
  // Teeth are paler than bone and brown at the root; sutures and the depth of the sockets are painted, too.
  const deep = color("#0d0b08"), ivory = color("#ddd0ab"), root = color("#8a6c42"), glow = color(light.hex ?? "#54e08a");
  layers.forEach((layer, i) => {
    const { paint: old, fine, set: { list: [part] } } = layer, into = (x, y, z) => { const p = part.into(x, y, z); return [p[0] / size, (p[1] - 1565) / size, p[2] / size]; };
    if (!i) layer.fine = (x, y, z) => { const d = fine(x, y, z); if (Math.abs(d) > .006) return d; return d + .0011 * seam(...into(x, y, z)); };
    layer.paint = (x, y, z, n, info) => {
      const p = into(x, y, z), c = old(x, y, z, n, info), [a, b, d] = p;
      if ((i ? low : top)(a, b, d)) { const h = i ? smooth(-17, -9, b) : smooth(9, 0, b); return shade(tint([...root], ivory, .25 + .7 * h), (1 - .55 * info.hollow) * (1 + .1 * noise(a * .4, b * .2, d * .4))); }
      if (i) return c;
      tint(c, deep, .5 * seam(a, b, d));
      const pit = orbit(a, b, d), sink = smooth(6, -2, pit) * smooth(88, 66, d), nostril = smooth(4, -1, nose(a, b, d)) * smooth(92, 80, d); tint(c, deep, clamp(.96 * sink + .9 * nostril, 0, .97));
      // The lights in the sockets shine on the bone around them.
      const far = Math.hypot(Math.abs(a) - 31, b - 68, d - 78); return tint(c, glow, clamp(.75 * smooth(24, 8, far) * smooth(4, -3, pit) + .16 * smooth(34, 14, far), 0, .8));
    };
  });
  return layers;
}
