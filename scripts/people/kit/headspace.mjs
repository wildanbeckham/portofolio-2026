import { clamp, color, fbm, roundCone, smin, smooth, tint } from "./sdf.mjs";
import { dye, grain } from "./cloth.mjs";
import { rigid } from "./weigh.mjs";

/**
 * Whatever sits on a head is written in the head's own millimetres, like head.mjs and hair.mjs: the head joint at
 * the origin, y up, z forward. Eyes at y 68, brow at 86, ears from 20 to 80, the crown at 182, the chin at -50; the
 * skull reaches x +-75 times `face.width` and z from -95 to 95. It then fits a squire and a captain alike.
 */
export function onHead(room) {
  const { figure, body, unit } = room, k = body.headScale, { headY } = body, { tall, height } = figure, s = unit / k, size = k / unit;
  return {
    /** Average metres in one millimetre of this head. */
    size,
    /** From the bind pose to head millimetres; and from a spot on the head to the room. */
    fromBind: (f) => (x, y, z) => f(x / k, (y - headY) / k, z / k),
    toRoom: ([x, y, z]) => [x * size, height(y * k + headY), z * size], toBind: ([x, y, z]) => [x * k, y * k + headY, z * k],
    /** The other way round: something of the room, such as room.torso or the `shape.outer` of a garment, as a distance in head millimetres. */
    ofRoom: (f) => (x, y, z) => f(x * size, height(y * k + headY), z * size) / size,
    /** A distance in head millimetres as a distance in the room's metres. */
    metres: (f) => (x, y, z) => f(x * s, (tall(y) - headY) / k, z * s) * size,
  };
}

/**
 * room.layer() in head millimetres: `outer`, `cut`, `extra`, `bounds`, `thick`, `swell`, `round`, `cell`, `press`,
 * `reach`, `bend`, `paint`, `trim.wide` and `trim.at` all count in them. More of it:
 * relief: height of small detail in mm, such as a weave or rivets. It is baked into the texture and costs no triangles.
 * fineness: millimetres per texel, a number or a function of the place. 2 is good, 1.4 for things seen close.
 * inside: true where nobody can ever look, such as the crown of a hat from within; it is never built.
 * hides: true where whatever lies there is covered, so that scalp and collar are left out.
 */
export function headLayer(room, { outer, relief, cut = () => -1e3, extra, bounds, thick = 0, swell = 0, round = 2, cell = 2.2, press = 4, reach = 9, bend = 3, paint, trim, fineness = 2, inside, hides, lenses, weigh, ...rest }) {
  const { fromBind, toRoom, metres, size } = onHead(room), m = (mm) => mm * size;
  const place = fromBind((x, y, z) => [x, y, z]);
  const make = (shape) => room.layer({
    outer: metres(shape), cut: metres(cut), ...extra && { extra: metres(extra) }, bounds: bounds.map(toRoom), thick: m(thick), swell: m(swell), round: m(round), cell: m(cell), press: m(press), still: 1, bend: m(bend),
    ...trim && { trim: { ...trim, wide: m(trim.wide), ...trim.at && { at: metres(trim.at) }, ...trim.every && { every: m(trim.every) } } },
    weigh: weigh ?? rigid(room.figure, { head: 1 }), naked: true, paint: () => [0, 0, 0], ...lenses && { lenses: lenses.map(([x, y, z, r, p, mirror]) => [...toRoom([x, y, z]), m(r), p, mirror]) }, ...rest,
  });
  // The mesh is cut from the plain shape; only the texture knows about the relief.
  const layer = make(relief ? (x, y, z) => { const d = outer(x, y, z); return d > 12 ? d : d - relief(x, y, z); } : outer);
  if (relief) { const plain = make(outer); layer.sculpt = plain.sculpt; layer.inside = plain.inside; }
  layer.reach = m(reach) * room.unit;
  layer.paint = (x, y, z, n, info) => { const [a, b, c] = place(x, y, z); return paint(a, b, c, n, info); };
  layer.density = (x, y, z) => grain(typeof fineness === "number" ? fineness : fineness(...place(x, y, z)));
  if (inside) { const lining = layer.inside, unseen = fromBind(inside); layer.inside = lining ? (x, y, z) => lining(x, y, z) || unseen(x, y, z) : unseen; }
  if (hides) layer.cover = fromBind(hides);
  return layer;
}

/** Where the chin ends on this face, on the middle line: the lowest place of the jaw in front of the throat. */
export function chinOf(body) {
  const { skin } = body.head, most = (y) => { let far = -1e3; for (let z = 64; z < 112; z++) if (skin(0, y, z) < 0) far = z; return far; };
  let y = -10; while (y > -90 && most(y - 1) > 0) y--; return { y, z: most(Math.min(y + 8, -10)) };
}
/** Paint that expects metres, such as dye, hide and polish, on something written in millimetres. */
export const inMetres = (paint) => (x, y, z, n, info) => paint(x * .001, y * .001 + 1.55, z * .001, n, info);
/** Cloth that was out in all weathers, for places in millimetres: `dye` with stains of rain and dust. stain 0 to 1, in the colour `dirt`; the rest goes to dye. */
export function weathered(hex, { stain = .3, dirt = "#4a4336", seed = 3, ...o } = {}) {
  const cloth = inMetres(dye(hex, { wear: .1, vary: .14, fade: .16, seed, ...o })), mud = color(dirt);
  return (x, y, z, n, info) => tint(cloth(x, y, z, n, info), mud, clamp(stain * (smooth(.02, .4, fbm(x * .014 + seed * 5, y * .016, z * .014, 4)) + .5 * info.hollow), 0, .8));
}
/** Turns a place about a point on the middle line, in degrees: `back` lifts the front rim of a hat, `aside` lowers its left. Hands it to `f`. */
export function tipped(back, aside = 0, [px, py, pz] = [0, 110, -8]) {
  const a = back * Math.PI / 180, b = aside * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  return (f) => (x, y, z, n, info) => {
    const dx = x - px, dy = y - py, dz = z - pz, v = dy * ca - dz * sa, w = dy * sa + dz * ca;
    return f(dx * cb - v * sb + px, dx * sb + v * cb + py, w + pz, n, info);
  };
}

/**
 * Puts hair under a hat, after both have been made: whatever the hat covers is left out, and the rest lies flat
 * enough to stay below it. `hat` is what the hat function returned; it knows its own lining. names: models to treat;
 * gap: millimetres between hair and lining; least: a lock goes altogether when less than this share of it would show;
 * fringe: whether hair may come out below the hat onto the forehead. A hood keeps every lock that frames the face.
 */
export function tuckHair(figure, body, hat, o = {}) {
  const { lining, conceals, tuck } = [hat].flat().find((layer) => layer.lining), { names = ["hair"], gap = 1.5, least = .3, fringe = false } = { ...tuck, ...o }, k = body.headScale, { headY } = body, e = .5;
  const press = (p) => { // back inside, square to the lining
    let q = p;
    for (let i = 0; i < 4; i++) {
      const d = lining(...q) + gap; if (d <= 0) break;
      const g = [lining(q[0] + e, q[1], q[2]) - lining(q[0] - e, q[1], q[2]), lining(q[0], q[1] + e, q[2]) - lining(q[0], q[1] - e, q[2]), lining(q[0], q[1], q[2] + e) - lining(q[0], q[1], q[2] - e)], l = Math.hypot(...g) || 1;
      q = q.map((v, c) => v - g[c] / l * d);
    }
    return q;
  };
  for (const model of figure.models) if (names.includes(model.name)) {
    const { positions, indices, weigh } = model, count = positions.length / 3, gone = new Uint8Array(count), low = new Uint8Array(count), kept = [], from = new Map(), key = (x, y, z) => `${Math.fround(x)},${Math.fround(y)},${Math.fround(z)}`;
    for (let v = 0; v < count; v++) {
      const p = [positions[v * 3] / k, (positions[v * 3 + 1] - headY) / k, positions[v * 3 + 2] / k];
      if (conceals(...p)) gone[v] = 1;
      const old = [...positions.subarray(v * 3, v * 3 + 3)], [x, y, z] = press(p); positions.set([x * k, y * k + headY, z * k], v * 3);
      if (!fringe && z > 52 && y > 72 && Math.abs(x) < 58 * body.face.width) low[v] = 1;
      from.set(key(...positions.subarray(v * 3, v * 3 + 3)), old);
    }
    // Locks find the bones they swing on by the place of their points, so the old places are remembered.
    if (weigh) model.weigh = (x, y, z, out) => weigh(...(from.get(key(x, y, z)) ?? [x, y, z]), out);
    // Locks are separate pieces of mesh. One of which hardly more than the tip would peep out leaves a splinter on the forehead.
    const root = Int32Array.from({ length: count }, (_, v) => v), find = (v) => { while (root[v] !== v) v = root[v] = root[root[v]]; return v; }, all = new Uint32Array(count), shown = new Uint32Array(count), brow = new Uint32Array(count);
    for (let i = 0; i < indices.length; i += 3) { const a = find(indices[i]); root[find(indices[i + 1])] = a; root[find(indices[i + 2])] = a; }
    for (let v = 0; v < count; v++) { const r = find(v); all[r]++; if (gone[v]) continue; shown[r]++; if (low[v]) brow[r]++; }
    for (let i = 0; i < indices.length; i += 3) { const r = find(indices[i]); if (shown[r] >= all[r] * least && !(shown[r] < all[r] && brow[r] > shown[r] * .4) && !(gone[indices[i]] && gone[indices[i + 1]] && gone[indices[i + 2]])) kept.push(indices[i], indices[i + 1], indices[i + 2]); }
    // Forget the points nothing refers to any more.
    const name = new Map(), take = (from, width) => { const out = new from.constructor(name.size * width); for (const [v, n] of name) for (let c = 0; c < width; c++) out[n * width + c] = from[v * width + c]; return out; };
    model.indices = Uint32Array.from(kept, (v) => { if (!name.has(v)) name.set(v, name.size); return name.get(v); });
    model.positions = take(positions, 3); model.uvs = take(model.uvs, 2); if (model.ends) model.ends = take(Float32Array.from(model.ends), 1);
  }
  // The clay copy that throws the shade must not stick out of the hat either.
  for (const mass of figure.masses) if (names.includes(mass.name) && !mass.tucked) {
    const { field } = mass; mass.tucked = true;
    mass.field = (x, y, z) => { const d = field(x, y, z); return d > .01 ? d : Math.max(d, (lining(x / k, (y - headY) / k, z / k) + gap) * k); };
  }
}

/**
 * Keeps a hat outside the skull. Heads differ, the squire's is high behind: where it would come through, the crown gives way.
 * shape: the hat's distance in head millimetres; gap: millimetres kept free above the skin; from: only above this height.
 */
export function overSkull(room, shape, gap = 6, from = 94) {
  const { skin } = room.body.head;
  return (x, y, z) => { const d = shape(x, y, z); return y < from - 12 || d > 40 ? d : smin(d, skin(x, y, z) - gap + 3 * Math.max(from - y, 0), 5); };
}

/** A dome on walls, for helmets and crowns: half an egg of height `high` above `y0`, and below it upright walls from `walls`, a loft whose oval at y0 is [half width, front, back]. */
export function dome({ y0, high, oval: [rx, front, back], walls }) {
  const cz = (front + back) / 2, rz = (front - back) / 2, least = Math.min(rx, rz, high);
  return (x, y, z) => {
    const a = x / rx, b = Math.max(y - y0, 0) / high, c = (z - cz) / rz, k = Math.sqrt(a * a + b * b + c * c), d = k < 1e-3 ? -least : k * (k - 1) / Math.sqrt((a / rx) ** 2 + (b / high) ** 2 + (c / rz) ** 2);
    if (y >= y0 || !walls) return d;
    const low = smooth(0, 34, y0 - y); return low < 1 ? d + (walls(x, y, z) - d) * low : walls(x, y, z); // one melts into the other, or a crease would show
  };
}

/**
 * A cord, strap or tie along `points` in head millimetres. Points marked with a fourth number are first laid on the
 * skin at that height, so a chin cord touches cheek and jaw on every face. Returns a distance.
 */
export function cordOf(body, points, radius, melt = 0) {
  const skin = body.head.skin, e = .5, laid = points.map(([x, y, z, on]) => {
    if (on === undefined) return [x, y, z];
    let q = [x, y, z];
    for (let i = 0; i < 8; i++) { const d = skin(...q) - on - radius, g = [skin(q[0] + e, q[1], q[2]) - skin(q[0] - e, q[1], q[2]), skin(q[0], q[1] + e, q[2]) - skin(q[0], q[1] - e, q[2]), skin(q[0], q[1], q[2] + e) - skin(q[0], q[1], q[2] - e)], l = Math.hypot(...g) || 1; q = q.map((v, c) => v - g[c] / l * d); }
    return q;
  });
  const parts = laid.slice(1).map((b, i) => roundCone(laid[i], b, radius)), low = [0, 1, 2].map((c) => Math.min(...laid.map((p) => p[c])) - radius), high = [0, 1, 2].map((c) => Math.max(...laid.map((p) => p[c])) + radius);
  const field = (x, y, z) => {
    const away = Math.max(low[0] - x, x - high[0], low[1] - y, y - high[1], low[2] - z, z - high[2]); if (away > 25) return away;
    let d = 1e3; for (const part of parts) { const p = part(x, y, z); d = melt ? smin(d, p, melt) : Math.min(d, p); } return d;
  };
  return Object.assign(field, { laid, bounds: [low.map((v) => v - 3), high.map((v) => v + 3)] });
}
