import { clamp, ellipsoid, hump, mix, noise, roundCone, smax, smin, smooth } from "./sdf.mjs";
import { small } from "./gear.mjs";
import { chain, fade, rigid } from "./weigh.mjs";


/**
 * Hair is made of locks: tapering ribbons swept along the way it grows. Strands are finer than any
 * texture, so a lock's uv says how many millimetres a point lies across it and how much light gets there;
 * the game's shader draws the strands. A clay copy of every lock casts the shade on skin and collar.
 * Everything here is in the head's own millimetres.
 */
export const STRAND = 64; // millimetres of strands in one unit of uv

/** Smooth curve through points that may carry more than three numbers. */
export const curve = (points) => (t) => {
  const n = points.length - 1, s = clamp(t, 0, 1) * n, i = Math.min(Math.floor(s), n - 1), f = s - i;
  const a = points[Math.max(i - 1, 0)], b = points[i], c = points[i + 1], d = points[Math.min(i + 2, n)];
  return b.map((v, k) => v + .5 * f * (c[k] - a[k] + f * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + f * (3 * (v - c[k]) + d[k] - a[k]))));
};
export const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((n) => n / l); };

/**
 * One lock. `points` is its path, `width(t)` half its width and `out(point)` where its broad side faces.
 * `wrap` is how far the ribbon curls around its path: 105 degrees tucks both edges in.
 * `frayed` lets the strands at the tip end one by one.
 */
export function lock({ points, width, out, flat = .5, rings = [0, .22, .45, .68, .87], columns = 4, wrap = 105, frayed = true, id = 0 }) {
  const at = curve(points), wide = Math.max(...[0, .2, .4, .6, .8].map(width)), positions = [], uvs = [], indices = [], ends = [], long = points.reduce((sum, p, i) => sum + (i ? Math.hypot(...sub(p, points[i - 1])) : 0), 0);
  const side = (t) => { const p = at(t), along = unit(sub(at(Math.min(t + .02, 1)), at(Math.max(t - .02, 0)))), o = unit(out(p, t)), s = unit(cross(o, along)); return { p, s, o: unit(cross(along, s)) }; };
  const start = ((id * 11.37) % (STRAND - wide * 2.4) + STRAND) % (STRAND - wide * 2.4);
  for (const t of rings) {
    const { p, s, o } = side(t), w = width(t);
    for (let c = 0; c < columns; c++) {
      const turn = c / (columns - 1) * 2 - 1, a = turn * wrap * Math.PI / 180;
      for (let k = 0; k < 3; k++) positions.push(p[k] + s[k] * Math.sin(a) * w + o[k] * Math.cos(a) * w * flat);
      uvs.push((start + (turn + 1) * wide * 1.1) / STRAND, 1); // strands gather towards the tip
      ends.push(frayed ? (1 - t) * Math.max(long, 36) : 99);
    }
  }
  const across = columns - 1, last = (rings.length - 1) * columns, end = positions.length / 3;
  for (let r = 0; r + 1 < rings.length; r++) for (let c = 0; c < across; c++) { const a = r * columns + c, b = a + 1; indices.push(a, a + columns, b, b, a + columns, b + columns); }
  positions.push(...at(1)); uvs.push((start + wide * 1.1) / STRAND, 1); ends.push(frayed ? 0 : 99);
  for (let c = 0; c < across; c++) indices.push(last + c, end, last + c + 1);
  return { positions, uvs, indices, ends, clay: clayOf(at, width, unit(out(at(.5), .5)), flat, Math.max(points.length - 1, 3)) };
}

/** The clay copy of a lock: a few flattened cones. */
export function clayOf(at, width, o, flat, steps) {
  const cones = [], squeeze = 1 / Math.min(flat * 1.5, 1) - 1, centre = at(.5), wide = Math.max(...[0, .2, .4, .6, .8].map(width));
  const press = (x, y, z) => { const d = ((x - centre[0]) * o[0] + (y - centre[1]) * o[1] + (z - centre[2]) * o[2]) * squeeze; return [x + o[0] * d, y + o[1] * d, z + o[2] * d]; };
  for (let i = 0; i < steps; i++) {
    const a = at(i / steps), b = at((i + 1) / steps), wa = Math.max(width(i / steps), .6), wb = Math.max(width((i + 1) / steps), .6);
    cones.push({ cone: roundCone(press(...a), press(...b), wa, wb), low: a.map((v, k) => Math.min(v, b[k]) - wide), high: a.map((v, k) => Math.max(v, b[k]) + wide) });
  }
  const clay = []; // long locks in pieces, so that a point only asks what is near
  for (let i = 0; i < cones.length; i += 6) {
    const some = cones.slice(i, i + 6), shapes = some.map((c) => c.cone);
    clay.push({ bounds: [[0, 1, 2].map((k) => Math.min(...some.map((c) => c.low[k]))), [0, 1, 2].map((k) => Math.max(...some.map((c) => c.high[k])))], field(x, y, z) { const [a, b, c] = press(x, y, z); let d = 1e9; for (const shape of shapes) { const e = shape(a, b, c); if (e < d) d = e; } return d * .75; } });
  }
  return clay;
}

/**
 * Gathers locks into something to wear, as a model of its own called `name`. `weigh`: what it hangs on (default: the
 * head). `even`: how far neighbouring locks share their shade, 0 every lock for itself to 1. `bright`: how much of the
 * shade is left out, for thin hair that light shines through.
 */
export function hairOf(figure, body, { locks, weigh, name = "hair", even = .85, bright = 0 }) {
  const { headScale: k, headY } = body, clay = locks.flatMap((one) => one.clay), grid = lockGrid(clay), positions = [], uvs = [], indices = [], ends = [];
  for (const one of locks) {
    const base = positions.length / 3;
    for (let i = 0; i < one.positions.length; i += 3) positions.push(one.positions[i] * k, one.positions[i + 1] * k + headY, one.positions[i + 2] * k);
    uvs.push(...one.uvs); ends.push(...one.ends); for (const i of one.indices) indices.push(base + i);
  }
  // A lock may hang on the bones of the place it grows from (`hold`, a Map as weights are), wherever its end is.
  let hang = weigh ?? rigid(figure, { head: 1 });
  if (locks.some((one) => one.hold)) {
    const key = (x, y, z) => `${Math.fround(x)},${Math.fround(y)},${Math.fround(z)}`, held = new Map(), usual = hang; let v = 0;
    for (const one of locks) for (let i = 0; i < one.positions.length; i += 3, v++) if (one.hold) held.set(key(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]), one.hold);
    hang = (x, y, z, out = new Map()) => { const own = held.get(key(x, y, z)); if (!own) return usual(x, y, z, out); for (const [id, w] of own) out.set(id, (out.get(id) ?? 0) + w); return out; };
  }
  const low = [0, 1, 2].map((i) => Math.min(...clay.map((c) => c.bounds[0][i]))), high = [0, 1, 2].map((i) => Math.max(...clay.map((c) => c.bounds[1][i])));
  figure.models.push({ name, surface: "hair", soak: true, even, bright, positions: Float32Array.from(positions), uvs: Float32Array.from(uvs), indices: Uint32Array.from(indices), ends, weigh: hang });
  figure.shade({
    name, bounds: [low, high].map(([x, y, z]) => [x * k, y * k + headY, z * k]),
    field(x, y, z) { let d = 12; for (const one of grid(x / k, (y - headY) / k, z / k)) d = Math.min(d, one.field(x / k, (y - headY) / k, z / k)); return d * k; },
  });
}

/** Finds the clay around a point without asking all of it. */
function lockGrid(clay, size = 22) {
  const cells = new Map(), none = [], key = (i, j, m) => (i + 64) + (j + 64) * 128 + (m + 64) * 16384;
  for (const one of clay) {
    const [a, b] = one.bounds.map((p, side) => p.map((v) => Math.floor((v + (side ? 12 : -12)) / size)));
    for (let i = a[0]; i <= b[0]; i++) for (let j = a[1]; j <= b[1]; j++) for (let m = a[2]; m <= b[2]; m++) { const id = key(i, j, m); if (!cells.has(id)) cells.set(id, []); cells.get(id).push(one); }
  }
  return (x, y, z) => cells.get(key(Math.floor(x / size), Math.floor(y / size), Math.floor(z / size))) ?? none;
}

/* ---------- growing ---------- */
/** The skull that hair grows on, without ears or face. */
export const scalp = (w = 1) => { const back = ellipsoid([0, 100, -20], [75 * w, 82, 75]), front = ellipsoid([0, 104, 22], [63 * w, 78, 73]), side = ellipsoid([0, 78, -14], [72 * w, 66, 70]); return (x, y, z) => smin(smin(back(x, y, z), front(x, y, z), 26), side(x, y, z), 20); };
export const normalOf = (f, [x, y, z]) => { const e = .5; return unit([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]); };
export const onto = (f, p, height) => { let q = p; for (let i = 0; i < 3; i++) { const d = f(...q) - height, n = normalOf(f, q); q = q.map((v, c) => v - n[c] * d); } return q; };
/** Where hair ends: over the brow, around the ear and across the nape, `rough` millimetres to and fro. Negative where it grows. */
export const hairline = (w = 1, { high = 0, ear = 84, nape = 22, sideburn = 1, rough = 2.4 } = {}) => (x, y, z) => {
  const a = Math.atan2(Math.abs(x) / w, z + 6), over = ear + 8 - (84 - ear) * .3; // 0 in front, pi behind
  const edge = a < .62 ? mix(138, 131, smooth(0, .5, a)) - 5 * hump(a, .62, .2) + high : a < 1.28 ? mix(128 + high, over, smooth(.62, 1.08, a)) : a < 1.74 ? mix(over, ear, smooth(1.28, 1.74, a)) : mix(ear, nape, .8 * smooth(1.74, 2.02, a) + .2 * smooth(2, 2.6, a)); // straight down behind the ear
  return edge - 34 * hump(a, 1.17, .16) * sideburn - y + rough * noise(x * .16, y * .1, z * .16);
};
/** What hair lies on at its line: the skin itself, where the plain skull runs below it. Ears do not count. */
export const groundOf = (bone, skin) => (x, y, z) => { const b = bone(x, y, z); return Math.min(b, Math.max(skin(x, y, z), b - 7)); };
/**
 * Hair combed into one piece. `lines` are the paths side by side, each a list of [point, millimetres to its end];
 * `wide` is how many millimetres of strands lie between two of them.
 */
export function combed(lines, wide, field) {
  const rows = lines.find(Boolean).length, positions = [], uvs = [], indices = [], ends = [], from = [];
  lines.forEach((line, i) => { from.push(line ? positions.length / 3 : -1); line?.forEach(([p, end]) => { positions.push(...p); uvs.push(i * wide / STRAND, 1); ends.push(end); }); }); // no line: nothing grows there
  for (let i = 0; i + 1 < lines.length; i++) if (lines[i] && lines[i + 1]) for (let r = 0; r + 1 < rows; r++) { const a = from[i] + r, b = from[i + 1] + r; if (Math.hypot(...sub(lines[i][r][0], lines[i + 1][r][0])) > .01) indices.push(a, b, a + 1); indices.push(b, b + 1, a + 1); }
  return { positions, uvs, indices, ends, clay: [{ bounds: [[-90, 10, -110], [90, 195, 90]], field }] };
}
/** Walks over the scalp from a root, asking `heading` for the way at every step. */
export function grow(bone, root, length, steps, heading, height) {
  const points = [onto(bone, root, height(0, root))]; let at = root;
  for (let s = 1; s <= steps; s++) {
    const n = normalOf(bone, at), dir = heading(at, s / steps), along = dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2], flow = unit(dir.map((v, c) => v - n[c] * along));
    at = onto(bone, at.map((v, c) => v + flow[c] * length / steps), 0);
    points.push(onto(bone, at, height(s / steps, at)));
  }
  return points;
}
/** The dark volume below the locks, part of the head itself, so no light falls through between them. */
export const massOf = (bone, line, height) => (x, y, z) => bone(x, y, z) - mix(-3, height(y), smooth(2, -16, line(x, y, z)));

/** Half width along a lock: narrow at the root, full in the middle, ending in a point. */
const leaf = (w, root = .6) => (t) => w * mix(root, 1, smooth(0, .3, t)) * Math.pow(Math.max(1 - Math.pow(t, 2.6), 0), .72);

/** Three spring bones for a braid that falls over the shoulder. */
export const braidBones = [
  { name: "braid1", parent: "chest", at: [.1, .22, .03], spring: { length: .13 } },
  { name: "braid2", parent: "braid1", at: [0, -.13, .06], spring: { length: .13 } },
  { name: "braid3", parent: "braid2", at: [0, -.13, .02], spring: { length: .13 } },
];
/**
 * A plait of three strands along `path` (average metres). `over` is the distance to whatever it lies on, `half`
 * half its width and `pitch` how often a strand turns up on the same side.
 */
export function braid(room, { path, over, half = .0145, pitch = .026, tail = .06, band = "#c69a48", tie = 0 }) {
  const { figure, body, unit: size } = room, { headScale: k, headY } = body, locks = [];
  const slope = (p, e) => unit([over(p[0] + e, p[1], p[2]) - over(p[0] - e, p[1], p[2]), over(p[0], p[1] + e, p[2]) - over(p[0], p[1] - e, p[2]), over(p[0], p[1], p[2] + e) - over(p[0], p[1], p[2] - e)]);
  const settle = (p) => { let q = p; for (let i = 0; i < 8; i++) { const d = over(...q) - half * .8; if (d > 0) break; const g = slope(q, .004); q = q.map((v, c) => v - g[c] * d); } return q; };
  // It rests on neck, collar and breast plate by turns; smoothing the line and the way it faces keeps the plait whole.
  const steps = 90, rough = curve(path), calm = (list) => list.map((p, i) => p.map((v, c) => (i === 0 || i === steps ? v : (list[i - 1][c] + 2 * v + list[i + 1][c]) / 4)));
  let line = Array.from({ length: steps + 1 }, (_, i) => rough(i / steps));
  for (let round = 0; round < 5; round++) { line = line.map(settle); for (let i = 0; i < 6; i++) line = calm(line); }
  let faces = line.map((p) => slope(p, .02)); for (let i = 0; i < 24; i++) faces = calm(faces);
  const marks = [0]; for (let i = 1; i <= steps; i++) marks.push(marks[i - 1] + Math.hypot(...sub(line[i], line[i - 1])));
  const length = marks[steps], toHead = ([x, y, z]) => [x * size / k, (figure.tall(y) - headY) / k, z * size / k];
  const spot = (list, s) => { const i = clamp(marks.findIndex((m) => m >= s), 1, steps), f = clamp((s - marks[i - 1]) / (marks[i] - marks[i - 1]), 0, 1); return list[i].map((v, c) => mix(list[i - 1][c], v, f)); };
  const ahead = (s) => unit(sub(spot(line, Math.min(s + .012, length)), spot(line, Math.max(s - .012, 0))));
  const frame = (s) => { const p = spot(line, s), along = ahead(s), side = unit(cross(spot(faces, s), along)), o = unit(cross(along, side)); return (u, w) => p.map((v, c) => v + side[c] * u + o[c] * w); };
  const end = length - tail, knot = frame(end), mm = size / k, weave = pitch * 3;
  const thick = (s) => half * mix(1.06, .8, s / end), loose = (s) => smooth(-.004, .028, s) * smooth(end + .004, end - .024, s); // gathered where a ring holds it
  // From the outside every strand crosses over its neighbour to the middle, and goes on below the next one.
  for (let n = 0; n < 3; n++) {
    const turn = (s) => (s / weave + n / 3) * Math.PI * 2, stops = [0];
    for (let i = 0; i < end / weave * 8 + 8; i++) { const s = ((Math.floor(i / 4) + [-.22, 0, .22, .47][i % 4]) / 2 - n / 3) * weave; if (s > .004 && s < end - .004) stops.push(s); }
    stops.push(end);
    const last = stops.length - 1, along = (t) => { const i = Math.min(Math.floor(t * last), last - 1); return mix(stops[i], stops[i + 1], t * last - i); };
    const points = stops.map((s) => { const a = turn(s), h = thick(s), l = loose(s); return toHead(frame(s)(Math.cos(a) * h * mix(.3, .62, l), Math.sin(a * 2) * h * mix(.12, .33, l))); });
    const out = (_, t) => { const s = along(t), f = frame(s), lean = .7 * Math.cos(turn(s)) * loose(s); return unit(sub(toHead(f(.01 * lean, .01)), toHead(f(0, 0)))); };
    locks.push(lock({ id: n * 5, points, out, width: (t) => { const s = along(t); return thick(s) * mm * mix(.42, .56, loose(s)); }, flat: .8, rings: stops.slice(0, -1).map((_, i) => i / last), wrap: 112, frayed: false }));
  }
  for (let i = 0; i < 6; i++) { // the loose end below the band
    const u = (i / 5 - .5) * 1.3, points = [0, .35, .7, 1].map((t) => toHead(frame(Math.min(end + tail * t * (1 - .2 * Math.abs(u)), length))(u * half * mix(.5, 1.05, Math.sin(t * 2.4)), (i % 2 ? .35 : -.05) * half)));
    locks.push(lock({ id: 80 + i, points, width: leaf(.34 * half * mm, .8), out: () => unit(sub(toHead(knot(0, 1)), toHead(knot(0, 0)))), flat: .7, rings: [0, .35, .7] }));
  }
  // Head and neck carry the first hand's width, the chest the part over the shoulder, its own bones the rest.
  const low = figure.height, hangs = chain(figure, ["braid1", "braid2", "braid3"]);
  const upper = fade(rigid(figure, { chest: .6, neck: .4 }), rigid(figure, { head: 1 }), (x, y) => smooth(1.5, 1.58, low(y)));
  const weigh = fade(upper, hangs, (x, y, z) => smooth(-.03, .05, z / size) * smooth(1.5, 1.45, low(y)));
  hairOf(figure, body, { locks, weigh, name: "braid" });
  /** A metal ring around the plait. */
  const ring = (name, s, r, tall) => {
    const [bx, by, bz] = spot(line, s), dir = ahead(s), far = r + .012;
    const field = (x, y, z) => { const v = [x - bx, y - by, z - bz], a = v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2], q = Math.hypot(v[0] - dir[0] * a, v[1] - dir[1] * a, v[2] - dir[2] * a); return smax(Math.abs(q - r) - .0022, Math.abs(a) - tall, .0016) - .0008 * hump(Math.abs(a), tall * .84, .0016); };
    return small(room, name, band, field, [[bx - far, by - far, bz - far], [bx + far, by + far, bz + far]], 80, weigh);
  };
  return [ring("braid band", end, half * .62, .0062), ...tie ? [ring("braid tie", .004, tie, .007)] : []];
}
