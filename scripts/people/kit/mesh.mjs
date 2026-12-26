import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";
import { smoothNormals } from "../../../src/components/people/sculpt/unpack.ts";

/** Cells along one side of a work block. Blocks are what the worker threads share out. */
export const blockCells = 24;
const sub = 4;

/** The grid a layer is cut from, padded so the surface never touches the border. */
export function gridFor({ bounds: [min, max], cell }) {
  const origin = min.map((v) => v - cell * 2.5);
  const blocks = max.map((v, i) => Math.ceil((v + cell * 2.5 - origin[i]) / (cell * blockCells)));
  return { origin, cell, blocks, count: blocks[0] * blocks[1] * blocks[2] };
}

/**
 * Dual contouring of one block: every cell the surface crosses gets one vertex, pulled onto the true surface.
 */
export function meshBlock(field, grid, index) {
  const { origin, cell, blocks } = grid, B = blockCells, N = B + 1;
  const bx = index % blocks[0], by = Math.floor(index / blocks[0]) % blocks[1], bz = Math.floor(index / (blocks[0] * blocks[1]));
  const ox = origin[0] + bx * B * cell, oy = origin[1] + by * B * cell, oz = origin[2] + bz * B * cell;
  const half = B * cell / 2;
  if (Math.abs(field(ox + half, oy + half, oz + half)) > half * 1.7321 * 1.9) return null;
  const nx = blocks[0] * B + 2, ny = blocks[1] * B + 2;
  const key = (i, j, k) => (bx * B + i + 1) + (by * B + j + 1) * nx + (bz * B + k + 1) * nx * ny;
  const values = new Float32Array(N * N * N).fill(NaN);
  const at = (i, j, k) => {
    const n = i + N * (j + N * k);
    let v = values[n];
    if (v !== v) { v = field(ox + i * cell, oy + j * cell, oz + k * cell); if (v === 0) v = 1e-9; values[n] = v; }
    return v;
  };
  const crossings = new Map(); // edge id => [x, y, z]
  function crossing(i, j, k, axis) {
    const id = axis + 3 * (i + N * (j + N * k));
    let hit = crossings.get(id);
    if (hit) return hit;
    let a = at(i, j, k), b = at(i + (axis === 0), j + (axis === 1), k + (axis === 2));
    const px = ox + i * cell, py = oy + j * cell, pz = oz + k * cell;
    let lo = 0, hi = 1, t = .5;
    for (let step = 0; step < 3; step++) {
      t = lo + (hi - lo) * a / (a - b);
      const v = field(px + (axis === 0 ? t * cell : 0), py + (axis === 1 ? t * cell : 0), pz + (axis === 2 ? t * cell : 0));
      if (Math.abs(v) < cell * .002) break;
      if ((v < 0) === (a < 0)) { lo = t; a = v; b *= .5; } else { hi = t; b = v; a *= .5; }
    }
    hit = [px + (axis === 0 ? t * cell : 0), py + (axis === 1 ? t * cell : 0), pz + (axis === 2 ? t * cell : 0)];
    crossings.set(id, hit);
    return hit;
  }
  const keys = [], points = [], quads = [], found = [];
  const reach = sub * cell * .5;
  for (let sk = 0; sk < B; sk += sub) for (let sj = 0; sj < B; sj += sub) for (let si = 0; si < B; si += sub) {
    if (Math.abs(field(ox + si * cell + reach, oy + sj * cell + reach, oz + sk * cell + reach)) > reach * 1.7321 * 2.5) continue;
    for (let k = sk; k < sk + sub; k++) for (let j = sj; j < sj + sub; j++) for (let i = si; i < si + sub; i++) {
      const c0 = at(i, j, k) < 0, c1 = at(i + 1, j, k) < 0, c2 = at(i, j + 1, k) < 0, c3 = at(i + 1, j + 1, k) < 0;
      const c4 = at(i, j, k + 1) < 0, c5 = at(i + 1, j, k + 1) < 0, c6 = at(i, j + 1, k + 1) < 0, c7 = at(i + 1, j + 1, k + 1) < 0;
      const count = c0 + c1 + c2 + c3 + c4 + c5 + c6 + c7;
      if (count === 0 || count === 8) continue;
      found.length = 0;
      if (c0 !== c1) found.push(crossing(i, j, k, 0)); if (c2 !== c3) found.push(crossing(i, j + 1, k, 0));
      if (c4 !== c5) found.push(crossing(i, j, k + 1, 0)); if (c6 !== c7) found.push(crossing(i, j + 1, k + 1, 0));
      if (c0 !== c2) found.push(crossing(i, j, k, 1)); if (c1 !== c3) found.push(crossing(i + 1, j, k, 1));
      if (c4 !== c6) found.push(crossing(i, j, k + 1, 1)); if (c5 !== c7) found.push(crossing(i + 1, j, k + 1, 1));
      if (c0 !== c4) found.push(crossing(i, j, k, 2)); if (c1 !== c5) found.push(crossing(i + 1, j, k, 2));
      if (c2 !== c6) found.push(crossing(i, j + 1, k, 2)); if (c3 !== c7) found.push(crossing(i + 1, j + 1, k, 2));
      const p = place(found, field, cell);
      keys.push(key(i, j, k)); points.push(p[0], p[1], p[2]);
      // Each edge leaving this cell's first corner is shared by four cells: that is one quad.
      if (c0 !== c1) quad(c0, key(i, j, k), key(i, j - 1, k), key(i, j - 1, k - 1), key(i, j, k - 1));
      if (c0 !== c2) quad(c0, key(i, j, k), key(i, j, k - 1), key(i - 1, j, k - 1), key(i - 1, j, k));
      if (c0 !== c4) quad(c0, key(i, j, k), key(i - 1, j, k), key(i - 1, j - 1, k), key(i, j - 1, k));
    }
  }
  function quad(inside, a, b, c, d) { if (inside) quads.push(a, b, c, d); else quads.push(a, d, c, b); }
  return keys.length ? { keys: Float64Array.from(keys), points: Float32Array.from(points), quads: Float64Array.from(quads) } : null;
}

function place(found, field, cell) {
  let mx = 0, my = 0, mz = 0;
  const n = found.length;
  for (const h of found) { mx += h[0]; my += h[1]; mz += h[2]; }
  mx /= n; my /= n; mz /= n;
  // Two Newton steps onto the surface.
  for (let i = 0; i < 2; i++) {
    const e = cell * .1, d = field(mx, my, mz);
    const gx = (field(mx + e, my, mz) - d) / e, gy = (field(mx, my + e, mz) - d) / e, gz = (field(mx, my, mz + e) - d) / e;
    const s = Math.min(Math.max(d / Math.max(gx * gx + gy * gy + gz * gz, .2), -cell), cell);
    mx -= gx * s; my -= gy * s; mz -= gz * s;
  }
  return [mx, my, mz];
}

/** Joins the blocks of a layer into one indexed mesh. Quads split along the diagonal that lies on the surface. */
export function weld(parts, field) {
  let total = 0, faces = 0;
  for (const part of parts) { total += part.keys.length; faces += part.quads.length / 4; }
  const lookup = new Map(), positions = new Float32Array(total * 3);
  let n = 0;
  for (const { keys, points } of parts) for (let i = 0; i < keys.length; i++, n++) { lookup.set(keys[i], n); positions.set(points.subarray(i * 3, i * 3 + 3), n * 3); }
  const indices = new Uint32Array(faces * 6);
  let t = 0;
  const middle = (a, b) => Math.abs(field((positions[a * 3] + positions[b * 3]) / 2, (positions[a * 3 + 1] + positions[b * 3 + 1]) / 2, (positions[a * 3 + 2] + positions[b * 3 + 2]) / 2));
  for (const { quads } of parts) for (let i = 0; i < quads.length; i += 4) {
    const a = lookup.get(quads[i]), b = lookup.get(quads[i + 1]), c = lookup.get(quads[i + 2]), d = lookup.get(quads[i + 3]);
    if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
    if (middle(a, c) <= middle(b, d)) { indices[t++] = a; indices[t++] = b; indices[t++] = c; indices[t++] = a; indices[t++] = c; indices[t++] = d; }
    else { indices[t++] = a; indices[t++] = b; indices[t++] = d; indices[t++] = b; indices[t++] = c; indices[t++] = d; }
  }
  return { positions, indices: indices.slice(0, t) };
}

/** Groups connected triangles that carry the same mark. */
export function patches(indices, mark) {
  const count = indices.length / 3, next = new Int32Array(indices.length).fill(-1), edges = new Map(), seen = new Uint8Array(count), out = [];
  for (let i = 0; i < indices.length; i++) {
    const t = Math.floor(i / 3), a = indices[i], b = indices[t * 3 + (i + 1) % 3], id = a < b ? a * 4194304 + b : b * 4194304 + a, other = edges.get(id);
    if (other === undefined) edges.set(id, i); else { next[i] = Math.floor(other / 3); next[other] = t; }
  }
  for (let s = 0; s < count; s++) {
    if (seen[s]) continue;
    const part = [s]; seen[s] = 1;
    for (let i = 0; i < part.length; i++) for (let e = 0; e < 3; e++) { const o = next[part[i] * 3 + e]; if (o >= 0 && !seen[o] && mark[o] === mark[s]) { seen[o] = 1; part.push(o); } }
    out.push(part);
  }
  return out;
}

/** Drops vertices nothing refers to. */
export function compact({ positions, indices }) {
  const map = new Int32Array(positions.length / 3).fill(-1), out = [];
  const next = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i++) {
    const v = indices[i];
    if (map[v] < 0) { map[v] = out.length / 3; out.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]); }
    next[i] = map[v];
  }
  return { positions: Float32Array.from(out), indices: next };
}

/** Normals straight from the clay: which way it grows at each place. */
export function gradients(field, positions, eps) {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    const gx = field(x + eps, y, z) - field(x - eps, y, z), gy = field(x, y + eps, z) - field(x, y - eps, z), gz = field(x, y, z + eps) - field(x, y, z - eps);
    const l = Math.hypot(gx, gy, gz) || 1;
    normals[i] = gx / l; normals[i + 1] = gy / l; normals[i + 2] = gz / l;
  }
  return normals;
}

/**
 * Brings a sculpt down to its triangle budget. `lenses` magnify places such as eyes and lips while
 * the error is measured, so detail survives there: [x, y, z, radius, power]; above 2.2 a lens folds space over. `bend` says how many
 * metres of misplaced surface weigh as much as a normal turned by one radian; the normal map repairs
 * shading, so the mesh mostly looks after the silhouette. `trim` keeps its distance to the edge readable.
 * Which corners survive is partly luck, so the last step is done `tries` times and the cleanest result kept.
 */
export async function reduce(mesh, field, { triangles, lenses = [], cell, bend = .008, trim = null, tries = 6, cull = (m) => m }) {
  await MeshoptSimplifier.ready;
  let error = 0;
  const run = (source, target, weight) => {
    const { positions, indices } = source;
    if (indices.length <= target * 3) return source;
    const seen = Float32Array.from(positions);
    for (const [cx, cy, cz, radius, power, mirror = true] of lenses) for (let i = 0; i < seen.length; i += 3) {
      const px = mirror ? Math.abs(positions[i]) : positions[i], side = mirror && positions[i] < 0 ? -1 : 1;
      const dx = px - cx, dy = positions[i + 1] - cy, dz = positions[i + 2] - cz;
      const g = power * Math.exp(-(dx * dx + dy * dy + dz * dz) / (radius * radius));
      seen[i] += side * dx * g; seen[i + 1] += dy * g; seen[i + 2] += dz * g;
    }
    const normals = gradients(field, positions, cell * .5), n = positions.length / 3, traits = new Float32Array(n * 4);
    for (let v = 0; v < n; v++) { traits.set(normals.subarray(v * 3, v * 3 + 3), v * 4); if (trim && !trim.every) traits[v * 4 + 3] = Math.min(trim.edge(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]), 3); }
    // The simplifier measures relative to the size of the mesh; `weight` is metres of error per unit of turned normal.
    const span = MeshoptSimplifier.getScale(seen, 3), w = weight / span;
    const [kept, off] = MeshoptSimplifier.simplifyWithAttributes(indices, seen, 3, traits, 4, [w, w, w, trim ? trim.wide * 1.1 / span : 0], null, Math.floor(target) * 3, 1e6, []);
    error = off * span;
    return compact({ positions, indices: kept });
  };
  // Cull on an in-between mesh: fine enough to follow a collar, small enough to ask every garment.
  const rough = cull(run(mesh, Math.max(triangles * 8, 24000), bend));
  const spare = trim && !trim.every ? Math.round(Math.max(8, triangles * .025)) : 0; // kept back for corners of the trim
  let best = { flaws: Infinity };
  for (let i = 0; i < tries; i++) {
    const more = spare * (1 + i % 3); // a rim that curves a lot is worth more of them than a straight hem
    let out = run(rough, triangles - more * 2 - i * Math.ceil(triangles * .003), bend);
    out = turnEdges(mend(relax(out, field, cell, trim), field, cell), field, cell, trim);
    if (spare) out = turnEdges(splitAtTrim(out, field, cell, trim, more), field, cell, trim);
    const flaws = countFlaws(out, field, cell, trim, lenses);
    if (flaws < best.flaws) best = { ...out, error, flaws };
    if (rough.indices.length <= triangles * 3) break;
  }
  return best;
}

/**
 * What the eye would stumble over, in square centimetres: smooth clay whose shading the corners get wrong, which the
 * codec turns into scars, and rims misread between the corners. Places under a lens count more.
 */
function countFlaws({ positions, indices }, field, cell, trim, lenses) {
  const spots = [[.6, .2, .2], [.2, .6, .2], [.2, .2, .6], [1 / 3, 1 / 3, 1 / 3]], n = positions.length / 3, normals = smoothNormals(positions, indices, n), places = new Float32Array(indices.length * 4);
  const mix = (from, t, [a, b, c], k) => a * from[indices[t] * 3 + k] + b * from[indices[t + 1] * 3 + k] + c * from[indices[t + 2] * 3 + k];
  for (let t = 0; t < indices.length; t += 3) spots.forEach((w, s) => { for (let k = 0; k < 3; k++) places[t * 4 + s * 3 + k] = mix(positions, t, w, k); });
  const want = gradients(field, places, cell * .5), edge = trim && !trim.every && rimValues({ positions, indices }, trim.edge);
  let flaws = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((e) => indices[t + e] * 3), u = [0, 1, 2].map((k) => positions[b + k] - positions[a + k]), v = [0, 1, 2].map((k) => positions[c + k] - positions[a + k]), at = t * 4, m = at + 9;
    const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2 * 1e4;
    const flat = Math.min(...[0, 3, 6].map((s) => want[at + s] * want[m] + want[at + s + 1] * want[m + 1] + want[at + s + 2] * want[m + 2]));
    let near = 1; for (const [x, y, z, r, power, mirror = true] of lenses) near += Math.max(power, 0) * Math.exp(-(((mirror ? Math.abs(places[m]) : places[m]) - x) ** 2 + (places[m + 1] - y) ** 2 + (places[m + 2] - z) ** 2) / (r * r));
    spots.forEach((w, s) => {
      const i = at + s * 3, q = [0, 1, 2].map((k) => mix(normals, t, w, k)), off = Math.acos(Math.min(1, Math.max(-1, (q[0] * want[i] + q[1] * want[i + 1] + q[2] * want[i + 2]) / (Math.hypot(...q) || 1)))) * 57.3;
      if (flat > .9) flaws += area / 4 * near * near * Math.min(Math.max(off - 8, 0) / 12, 1.5) ** 2;
      if (edge) flaws += area / 4 * near * near * 4 * Math.min(Math.abs(Math.min(w[0] * edge[indices[t]] + w[1] * edge[indices[t + 1]] + w[2] * edge[indices[t + 2]], 2) - Math.min(trim.edge(places[i], places[i + 1], places[i + 2]), 2)), 1) ** 2;
    });
  }
  return flaws;
}

const LEAN = .002;
/**
 * Two triangles that share an edge can also be split along the other diagonal. This picks the one that lies closer
 * to the clay and reads the trim better: the distance to a rim is interpolated, so a triangle that spans a narrow
 * plate from rim to rim would turn all gold. On round shapes facets should also face the way the clay does, or the
 * smooth normals swing faster than the normal map can follow; there one radian counts like `LEAN` metres.
 */
function turnEdges({ positions, indices }, field, cell, trim, rounds = 5) {
  const list = Array.from({ length: indices.length / 3 }, (_, t) => [indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]]), known = new Map();
  const normals = gradients(field, positions, cell * .25), edge = trim && !trim.every && Float32Array.from({ length: positions.length / 3 }, (_, v) => trim.edge(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]));
  const spots = [[1 / 3, 1 / 3, 1 / 3], [.6, .2, .2], [.2, .6, .2], [.2, .2, .6], [.5, .5, 0], [0, .5, .5], [.5, 0, .5]];
  /** Squared distance to the clay times area, or endless for a triangle that would face the wrong way or be a mere splinter. */
  const cost = (tri) => {
    const first = tri.indexOf(Math.min(...tri)), id = [0, 1, 2].map((e) => tri[(first + e) % 3]).join(); let sum = known.get(id); if (sum !== undefined) return sum;
    const [a, b, c] = tri.map((v) => v * 3), u = [0, 1, 2].map((k) => positions[b + k] - positions[a + k]), v = [0, 1, 2].map((k) => positions[c + k] - positions[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n), long = Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(...u.map((q, k) => q - v[k])));
    const facing = [a, b, c].map((i) => (n[0] * normals[i] + n[1] * normals[i + 1] + n[2] * normals[i + 2]) / l);
    sum = l < long * long * .1 || facing.some((f) => !(f > .2)) ? Infinity : 0;
    if (!sum) {
      // What the clay says in the middle of the triangle counts as well: a fold may lie between its corners.
      const m = [0, 1, 2].map((k) => (positions[a + k] + positions[b + k] + positions[c + k]) / 3), g = gradients(field, m, cell * .25); if (n[0] * g[0] + n[1] * g[1] + n[2] * g[2] < 0) sum = Infinity;
    }
    if (!sum) for (const [i, j, k] of spots) {
      const p = [0, 1, 2].map((q) => positions[a + q] * i + positions[b + q] * j + positions[c + q] * k); sum += field(...p) ** 2 * l;
      if (edge) sum += ((Math.min(edge[tri[0]] * i + edge[tri[1]] * j + edge[tri[2]] * k, 2) - Math.min(trim.edge(...p), 2)) * trim.wide * .5) ** 2 * l;
    }
    for (const f of facing) sum += 2 * (1 - f) * LEAN * LEAN * l * spots.length / 3;
    known.set(id, sum);
    return sum;
  };
  const name = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);
  for (let round = 0, turned = 1; turned && round < rounds; round++) {
    turned = 0;
    const sides = new Map(), busy = new Set();
    list.forEach((tri, t) => tri.forEach((a, e) => { const id = name(a, tri[(e + 1) % 3]); if (!sides.has(id)) sides.set(id, []); sides.get(id).push([t, e]); }));
    for (const pair of [...sides.values()]) {
      if (pair.length !== 2) continue;
      const [[s, e], [t]] = pair; if (busy.has(s) || busy.has(t)) continue;
      const a = list[s][e], b = list[s][(e + 1) % 3], c = list[s][(e + 2) % 3], d = list[t].find((v) => v !== a && v !== b);
      if (c === d || sides.has(name(c, d))) continue;
      const now = cost(list[s]) + cost(list[t]), other = cost([a, d, c]) + cost([d, b, c]);
      if (!(other < now * .92)) continue;
      list[s] = [a, d, c]; list[t] = [d, b, c]; sides.set(name(c, d), []); busy.add(s); busy.add(t); turned++;
    }
  }
  return { positions, indices: Uint32Array.from(list.flat()) };
}

/**
 * The game reads the distance to a rim between the corners of a triangle. Where a hem turns a corner, an edge may run
 * from one side to the other and would be gold all along. Such edges get a point where they lie most, the worst first.
 */
function splitAtTrim({ positions, indices }, field, cell, trim, limit) {
  const points = [...positions], list = Array.from({ length: indices.length / 3 }, (_, t) => [indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]]);
  const at = (v) => [points[v * 3], points[v * 3 + 1], points[v * 3 + 2]], value = Array.from({ length: points.length / 3 }, (_, v) => trim.edge(...at(v)));
  for (let round = 0, added = 0; round < 3 && added < limit; round++) {
    const sides = new Map(), wrong = [], busy = new Set();
    list.forEach((tri, t) => tri.forEach((a, e) => { const b = tri[(e + 1) % 3], id = `${Math.min(a, b)},${Math.max(a, b)}`; if (!sides.has(id)) sides.set(id, []); sides.get(id).push([t, e]); }));
    for (const pair of sides.values()) {
      if (pair.length !== 2) continue;
      const [[s, e]] = pair, a = list[s][e], b = list[s][(e + 1) % 3], from = at(a), to = at(b); if (Math.min(value[a], value[b]) > 2) continue;
      let m = null, most = .35;
      for (const t of [.2, .35, .5, .65, .8]) { const p = from.map((c, k) => c + (to[k] - c) * t), off = Math.abs(Math.min(trim.edge(...p), 2) - Math.min(value[a] + (value[b] - value[a]) * t, 2)); if (off > most) { most = off; m = p; } }
      if (!m) continue;
      for (let i = 0; i < 3; i++) { const g = gradients(field, m, cell * .25), d = field(...m); for (let k = 0; k < 3; k++) m[k] -= g[k] * Math.max(-cell, Math.min(cell, d)); }
      wrong.push({ pair, m, weight: most * Math.hypot(...from.map((c, k) => c - to[k])) });
    }
    if (!wrong.length) break;
    for (const { pair: [[s, e], [t]], m } of wrong.sort((p, q) => q.weight - p.weight)) {
      if (added >= limit || busy.has(s) || busy.has(t)) continue;
      const a = list[s][e], b = list[s][(e + 1) % 3], c = list[s][(e + 2) % 3], d = list[t].find((v) => v !== a && v !== b), v = value.length;
      points.push(...m); value.push(trim.edge(...m)); busy.add(s); busy.add(t); added++;
      list[s] = [a, v, c]; list[t] = [v, a, d]; list.push([v, b, c], [b, v, d]);
    }
  }
  return { positions: Float32Array.from(points), indices: Uint32Array.from(list.flat()) };
}

/**
 * What to write down at every corner as its distance to a rim, so that a triangle that stretches it from corner to
 * corner draws the line where it belongs. The true distance does that only where the rim runs straight: beside a
 * curve gold would bulge out of the band. Beyond `far` widths nothing is drawn, so there anything large will do.
 */
export function rimValues({ positions, indices }, edge, far = 2.4) {
  const at = (v) => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]], exact = Float32Array.from({ length: positions.length / 3 }, (_, v) => Math.min(edge(...at(v)), 15)), value = exact.slice(), spots = [], steps = 6;
  for (let t = 0; t < indices.length; t += 3) {
    const v = [indices[t], indices[t + 1], indices[t + 2]], p = v.map(at), [a, b, c, d, e, f] = [1, 2].flatMap((i) => p[i].map((q, k) => q - p[0][k])), size = Math.hypot(b * f - c * e, c * d - a * f, a * e - b * d);
    if (Math.min(...v.map((i) => exact[i])) > far + 2) continue;
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) { const w = [i / steps, j / steps, 1 - (i + j) / steps]; spots.push({ v, w, size, real: Math.min(edge(...[0, 1, 2].map((k) => p[0][k] * w[0] + p[1][k] * w[1] + p[2][k] * w[2])), far) }); }
  }
  if (!spots.length) return exact;
  const pull = new Float32Array(value.length), weight = new Float32Array(value.length), mean = spots.reduce((sum, { size }) => sum + size, 0) / spots.length;
  for (let round = 0; round < 60; round++) {
    pull.fill(0); weight.fill(0);
    for (const { v, w, size, real } of spots) {
      const told = value[v[0]] * w[0] + value[v[1]] * w[1] + value[v[2]] * w[2], off = Math.min(told, far) - real;
      if (told >= far && real >= far) continue;
      for (let k = 0; k < 3; k++) { pull[v[k]] += size * w[k] * off; weight[v[k]] += size * w[k]; }
    }
    // A light hold on the truth keeps corners that hardly matter where they are.
    for (let v = 0; v < value.length; v++) value[v] -= (pull[v] + mean * .4 * (value[v] - exact[v])) / (weight[v] + mean * .4);
  }
  return value;
}

/** Slides vertices along the surface towards even spacing, then drops them back onto it. */
function relax(mesh, field, cell, trim, rounds = 3) {
  const { positions, indices } = mesh, n = positions.length / 3;
  const around = Array.from({ length: n }, () => new Set()), edges = new Map();
  for (let i = 0; i < indices.length; i += 3) for (let e = 0; e < 3; e++) {
    const a = indices[i + e], b = indices[i + (e + 1) % 3];
    around[a].add(b); around[b].add(a);
    const id = a < b ? a * n + b : b * n + a; edges.set(id, (edges.get(id) ?? 0) + 1);
  }
  const fixed = new Uint8Array(n), edge = trim && Float32Array.from({ length: n }, (_, v) => trim.edge(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]));
  if (trim) for (let v = 0; v < n; v++) if (edge[v] < 1.7) {
    // Near a trimmed edge only neighbours at the same distance pull, so rims stay clean lines.
    for (const o of around[v]) if (Math.abs(edge[o] - edge[v]) > .3) around[v].delete(o);
    if (around[v].size < 2) fixed[v] = 1;
  }
  for (const [id, count] of edges) if (count !== 2) { fixed[Math.floor(id / n)] = 1; fixed[id % n] = 1; }
  for (let round = 0; round < rounds; round++) {
    const normals = gradients(field, positions, cell * .5), next = Float32Array.from(positions);
    for (let v = 0; v < n; v++) {
      if (fixed[v]) continue;
      let x = 0, y = 0, z = 0, w = 0;
      for (const o of around[v]) {
        // Short edges pull less, so dense places stay dense.
        const dx = positions[o * 3] - positions[v * 3], dy = positions[o * 3 + 1] - positions[v * 3 + 1], dz = positions[o * 3 + 2] - positions[v * 3 + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const k = 1 / Math.max(l, 1e-5); x += dx * k; y += dy * k; z += dz * k; w += k;
      }
      x /= w; y /= w; z /= w;
      const nx = normals[v * 3], ny = normals[v * 3 + 1], nz = normals[v * 3 + 2], along = x * nx + y * ny + z * nz, step = .3;
      let px = positions[v * 3] + (x - nx * along) * step, py = positions[v * 3 + 1] + (y - ny * along) * step, pz = positions[v * 3 + 2] + (z - nz * along) * step;
      for (let i = 0; i < 2; i++) {
        const e = cell * .2, d = field(px, py, pz), gx = (field(px + e, py, pz) - d) / e, gy = (field(px, py + e, pz) - d) / e, gz = (field(px, py, pz + e) - d) / e;
        const s = Math.max(-cell, Math.min(cell, d / Math.max(gx * gx + gy * gy + gz * gz, .2)));
        px -= gx * s; py -= gy * s; pz -= gz * s;
      }
      if (trim && edge[v] < 1.7) for (let i = 0; i < 2; i++) {
        const e = cell * .2, d = trim.edge(px, py, pz), gx = (trim.edge(px + e, py, pz) - d) / e, gy = (trim.edge(px, py + e, pz) - d) / e, gz = (trim.edge(px, py, pz + e) - d) / e, dot = gx * nx + gy * ny + gz * nz;
        const tx = gx - nx * dot, ty = gy - ny * dot, tz = gz - nz * dot, l = tx * tx + ty * ty + tz * tz;
        if (l < .15 * (gx * gx + gy * gy + gz * gz) || Math.abs(d - edge[v]) > 1) break;
        const s = (d - edge[v]) / l; px -= tx * s; py -= ty * s; pz -= tz * s;
      }
      next[v * 3] = px; next[v * 3 + 1] = py; next[v * 3 + 2] = pz;
    }
    // Take back every step that folded a triangle over.
    const normal = (from, t) => { const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3], ux = from[b] - from[a], uy = from[b + 1] - from[a + 1], uz = from[b + 2] - from[a + 2], vx = from[c] - from[a], vy = from[c + 1] - from[a + 1], vz = from[c + 2] - from[a + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
    for (let pass = 0, folded = true; folded && pass < 6; pass++) {
      folded = false;
      for (let t = 0; t < indices.length; t += 3) {
        const p = normal(positions, t), q = normal(next, t);
        if (p[0] * q[0] + p[1] * q[1] + p[2] * q[2] > .35 * Math.hypot(...p) * Math.hypot(...q)) continue;
        for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) { const i = indices[t + e] * 3 + k; if (next[i] !== positions[i]) { next[i] = positions[i]; folded = true; } }
      }
    }
    positions.set(next);
  }
  return mesh;
}

/**
 * Repairs the few triangles that a rough simplification left facing the wrong way, by turning the edge
 * they share with a neighbour or, where that does not help, by pulling two of their corners together.
 * A thin sheet may also collapse into twins, two triangles back to back; only the one facing out stays.
 */
function mend({ positions, indices }, field, cell) {
  const normals = gradients(field, positions, cell * .25), list = Array.from({ length: indices.length / 3 }, (_, t) => [indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]]);
  /** How well a triangle agrees with the clay at the best of its corners. */
  const facing = (tri) => {
    const [a, b, c] = tri.map((v) => v * 3), u = [0, 1, 2].map((k) => positions[b + k] - positions[a + k]), v = [0, 1, 2].map((k) => positions[c + k] - positions[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
    return l < 1e-9 ? 0 : Math.max(...[a, b, c].map((i) => (n[0] * normals[i] + n[1] * normals[i + 1] + n[2] * normals[i + 2]) / l));
  };
  for (let round = 0; round < 5; round++) {
    const twins = new Map();
    list.forEach((tri, t) => {
      if (!tri) return;
      const id = [...tri].sort((a, b) => a - b).join(), other = twins.get(id);
      if (other === undefined) twins.set(id, t); else if (facing(tri) > facing(list[other])) { list[other] = null; twins.set(id, t); } else list[t] = null;
    });
    if (round === 4) break;
    const wrong = list.flatMap((tri, t) => (tri && facing(tri) < .05 ? [t] : []));
    if (!wrong.length) break;
    for (const t of wrong) {
      const tri = list[t]; if (!tri || facing(tri) >= .05) continue;
      const near = list.flatMap((o, i) => (o && i !== t && o.some((v) => tri.includes(v)) ? [i] : [])), before = facing(tri);
      let best = null;
      for (let e = 0; e < 3; e++) {
        const a = tri[e], b = tri[(e + 1) % 3], c = tri[(e + 2) % 3];
        const other = near.filter((i) => list[i].includes(a) && list[i].includes(b));
        if (other.length === 1) {
          const d = list[other[0]].find((v) => v !== a && v !== b);
          if (!near.some((i) => list[i].includes(c) && list[i].includes(d))) {
            const pair = [[a, d, c], [d, b, c]], score = Math.min(...pair.map(facing));
            if (score > before + .1 && score > (best?.score ?? -1)) best = { score, apply() { [list[t], list[other[0]]] = pair; } };
          }
        }
        // Pull a over to b, or b to a.
        for (const [from, to] of [[a, b], [b, a]]) {
          const mine = list.flatMap((o, i) => (o?.includes(from) ? [i] : [])), others = list.filter((o) => o?.includes(to));
          const ring = new Set(mine.flatMap((i) => list[i])), shared = [...new Set(others.flat())].filter((v) => v !== from && v !== to && ring.has(v));
          if (shared.length !== 2) continue;
          const moved = mine.map((i) => list[i].map((v) => (v === from ? to : v))), score = Math.min(...moved.filter((o) => new Set(o).size === 3).map(facing)) - .15;
          if (score > before + .1 && score > (best?.score ?? -1)) best = { score, apply() { mine.forEach((i, n) => { list[i] = new Set(moved[n]).size === 3 ? moved[n] : null; }); } };
        }
      }
      best?.apply();
    }
  }
  return compact({ positions, indices: Uint32Array.from(list.filter(Boolean).flat()) });
}
