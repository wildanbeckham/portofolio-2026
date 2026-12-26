import { createHash } from "node:crypto";
import { parentPort, workerData } from "node:worker_threads";
import { compact, gridFor, meshBlock, patches, reduce, rimValues, weld } from "./mesh.mjs";
import { untangle } from "./atlas.mjs";
import { bakeRows, soak } from "./texture.mjs";
import { strongest } from "./weigh.mjs";
import { EDGE } from "../../../src/components/people/sculpt/unpack.ts";

/** Every worker sculpts the same figure for itself; only grids, meshes and pixels travel between threads. */
const { default: make } = await import(workerData.recipe);
const figure = make();
const { coarse } = workerData;
let scene = null;

/** Whether something worn over a layer covers this place. `bare` says where it shows all the same. */
const hides = (l) => (x, y, z) => !l.bare?.(x, y, z) && figure.covers.some(({ owner, test, posed }) => owner !== l.name && posed === !!l.posed && !(l.over?.includes(owner)) && test(x, y, z));
/** Tells whether a layer would be cut the same way again: everything the cut depends on, asked at some ten thousand places on its surface. */
function printOf(l, probes) {
  const hidden = hides(l), shape = l.sculpt ?? l.field, told = [], hash = createHash("sha1");
  for (const [key, value] of Object.entries(l)) if (/number|string|boolean/.test(typeof value) ? !["surface", "strength", "eps", "reach"].includes(key) : ["bounds", "lenses"].includes(key)) hash.update(`${key}=${JSON.stringify(value)};`);
  if (l.trim?.every) hash.update(`every=${l.trim.every};`);
  for (let i = 0; i < probes.length; i += 3) {
    const [x, y, z] = [probes[i], probes[i + 1], probes[i + 2]]; let bones = 0;
    for (const [bone, share] of l.weigh(x, y, z)) bones += (bone + 1) * share;
    told.push(shape(x, y, z), bones, hidden(x, y, z) ? 1 : 0, l.inside?.(x, y, z) ? 1 : 0, l.trim?.edge?.(x, y, z) ?? 0, l.density?.(x, y, z) ?? 1); if (l.settle) told.push(...l.settle([x, y, z]), ...l.spread?.([x, y, z]) ?? []);
  }
  return hash.update(Float32Array.from(told)).digest("hex");
}

const jobs = {
  /** Grows a layer's box until the shape stays inside: it was written for an average body, and stout or long-limbed people need more. `boxed` layers are cut off by theirs on purpose. */
  fit({ layer }) {
    const l = figure.layers[layer], whole = l.hull ?? l.field, [low, high] = l.bounds.map((p) => [...p]), step = Math.min(Math.max(Math.min(...high.map((v, i) => v - low[i])) / 24, .0025), .011);
    // A buckle may have moved out of its box altogether, on top of a big belly: walk there first.
    if (!l.boxed) {
      let p = low.map((v, i) => (v + high[i]) / 2);
      for (let i = 0; i < 16; i++) { const d = whole(...p), e = .001, g = [0, 1, 2].map((k) => whole(...p.map((v, c) => v + (c === k ? e : 0))) - whole(...p.map((v, c) => v - (c === k ? e : 0)))), long = Math.hypot(...g); if (long) p = p.map((v, k) => v - g[k] / long * d * .9); }
      if (Math.abs(whole(...p)) < .003) p.forEach((v, k) => { low[k] = Math.min(low[k], v - .01); high[k] = Math.max(high[k], v + .01); });
    }
    const leaves = (axis, at) => {
      const u = (axis + 1) % 3, v = (axis + 2) % 3, p = []; p[axis] = at;
      for (p[u] = low[u]; p[u] <= high[u]; p[u] += step) for (p[v] = low[v]; p[v] <= high[v]; p[v] += step) if (whole(...p) < 0) return true;
      return false;
    };
    for (let round = 0, grew = !l.boxed; grew && round < 14; round++) {
      grew = false;
      for (let axis = 0; axis < 3; axis++) for (const [face, way] of [[low, -.03], [high, .03]]) if (leaves(axis, face[axis])) { face[axis] += way; grew = true; }
    }
    return [low, high];
  },
  boxes(all) { all.forEach((box, i) => { figure.layers[i].bounds = box; }); },
  /** Cuts a run of grid blocks of one layer. */
  blocks({ layer, from, to }) {
    const l = figure.layers[layer], grid = gridFor({ bounds: l.bounds, cell: l.cell * coarse }), parts = [];
    for (let i = from; i < to; i++) { const part = meshBlock(l.sculpt ?? l.field, grid, i); if (part) parts.push(part); }
    return parts;
  },
  /** The same answers as last time mean that the old cut still fits. */
  print({ layer, probes }) { return printOf(figure.layers[layer], probes); },
  /** Welds a layer, removes what clothing always covers, and brings it down to its budget. */
  async finish({ layer, parts, share }) {
    const l = figure.layers[layer], cell = l.cell * coarse;
    let mesh = l.mesh ? { error: 0, ...l.mesh() } : weld(parts, l.sculpt ?? l.field); // `mesh` is a shape somebody modelled point by point
    const full = mesh.indices.length / 3, every = Math.max(Math.floor(mesh.positions.length / 3 / 11000), 1);
    const probes = l.mesh ? null : Float32Array.from({ length: Math.floor(mesh.positions.length / 3 / every) * 3 }, (_, i) => mesh.positions[Math.floor(i / 3) * every * 3 + i % 3]);
    if (l.inside) mesh = without(mesh, l.inside); // linings go while the mesh is still fine enough to cut them right at the hem
    const hidden = hides(l);
    if (!l.mesh) {
      mesh = await reduce(mesh, l.sculpt ?? l.field, {
        triangles: l.triangles * share, lenses: l.lenses, cell, bend: l.bend, trim: l.trim,
        cull: (m) => without(m, hidden, 60),
      });
      mesh = { ...withoutFlakes(mesh), error: mesh.error };
    }
    const n = mesh.positions.length / 3, ids = new Uint8Array(n * 4), weights = new Uint8Array(n * 4), edges = new Uint8Array(n);
    // The hoops of a stepped plate repeat, there the plain distance has to do.
    const rims = l.trim && (l.trim.every ? Array.from({ length: n }, (_, v) => l.trim.edge(mesh.positions[v * 3], mesh.positions[v * 3 + 1], mesh.positions[v * 3 + 2])) : rimValues(mesh, l.trim.edge));
    // A layer may be cut in another shape than it is worn in, and laid flat in a third.
    // Bones are chosen by the shape it was cut in: there the lips are still apart, and each knows which one it is.
    const flat = l.spread ? mesh.positions.slice() : undefined, cutAt = l.settle ? mesh.positions.slice() : mesh.positions;
    if (l.settle) for (let v = 0; v < n; v++) { const p = [...mesh.positions.subarray(v * 3, v * 3 + 3)]; flat?.set(l.spread(p), v * 3); mesh.positions.set(l.settle(p), v * 3); }
    for (let v = 0; v < n; v++) {
      const s = strongest(l.weigh(cutAt[v * 3], cutAt[v * 3 + 1], cutAt[v * 3 + 2]));
      ids.set(s.ids, v * 4); weights.set(s.weights, v * 4);
      if (l.trim) edges[v] = Math.min(Math.max(Math.round(rims[v] * EDGE), 0), 255);
    }
    const densities = new Float32Array(mesh.indices.length / 3);
    for (let t = 0; t < densities.length; t++) {
      const [a, b, c] = [mesh.indices[t * 3] * 3, mesh.indices[t * 3 + 1] * 3, mesh.indices[t * 3 + 2] * 3], p = mesh.positions;
      densities[t] = l.density?.((p[a] + p[b] + p[c]) / 3, (p[a + 1] + p[b + 1] + p[c + 1]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3) ?? 1;
    }
    return { positions: mesh.positions, flat, indices: mesh.indices, ids, weights, edges, densities, full, error: mesh.error, probes, print: probes && printOf(l, probes) };
  },
  /** One slab of the coarse distance grid that long occlusion rays walk through, and of a second one without what swings. */
  slab({ from, to, grid, shared, calm, swinging }) {
    const out = new Float32Array(shared), rest = calm && new Float32Array(calm), [nx, ny] = grid.size, near = figure.masses.filter(({ name }) => swinging?.has(name)); figure.swinging = swinging;
    for (let k = from; k < to; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const n = i + nx * (j + ny * k), x = grid.origin[0] + i * grid.cell, y = grid.origin[1] + j * grid.cell, z = grid.origin[2] + k * grid.cell, d = out[n] = figure.solid(x, y, z);
      if (rest) rest[n] = near.some(({ bounds: [a, b] }) => Math.hypot(Math.max(a[0] - x, x - b[0], 0), Math.max(a[1] - y, y - b[1], 0), Math.max(a[2] - z, z - b[2], 0)) <= Math.max(d, 0)) ? figure.solid(x, y, z, false, true) : d;
    }
  },
  soak({ positions, normals, calm }) { return soak(figure, positions, normals, calm); },
  scene(data) { scene = data; figure.swinging = data.swinging; },
  rows({ from, to }) { bakeRows(figure, scene, from, to); },
};

/**
 * Takes out triangles whose corners all pass the test. No crumbs and no moth holes: islands smaller than `crumb`
 * follow whatever surrounds them. What stays ends in a clean line, not in teeth: corners of the last row that pass
 * the test slide along their edges to the place where it starts.
 */
function without({ positions, indices }, test, crumb = 0) {
  const at = (v) => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]], gone = Uint8Array.from({ length: positions.length / 3 }, (_, v) => (test(...at(v)) ? 1 : 0));
  const keep = Uint8Array.from({ length: indices.length / 3 }, (_, t) => (gone[indices[t * 3]] && gone[indices[t * 3 + 1]] && gone[indices[t * 3 + 2]] ? 0 : 1));
  if (crumb) for (const part of patches(indices, keep)) if (part.length < crumb) for (const t of part) keep[t] ^= 1;
  const slid = new Map();
  for (let i = 0; i < indices.length; i++) {
    const t = Math.floor(i / 3), a = indices[i], b = indices[t * 3 + (i + 1) % 3]; if (!keep[t] || gone[a] === gone[b]) continue;
    let from = at(gone[a] ? a : b), to = at(gone[a] ? b : a);
    for (let s = 0; s < 6; s++) { const middle = from.map((v, k) => (v + to[k]) / 2); if (test(...middle)) from = middle; else to = middle; }
    const v = gone[a] ? a : b; if (!slid.has(v)) slid.set(v, []); slid.get(v).push(to);
  }
  const moved = positions.slice(); for (const [v, ends] of slid) for (let k = 0; k < 3; k++) moved[v * 3 + k] = ends.reduce((sum, end) => sum + end[k], 0) / ends.length;
  return compact({ positions: moved, indices: indices.filter((_, i) => keep[Math.floor(i / 3)]) });
}

/** Loose bits of a few triangles are leftovers, not detail. */
function withoutFlakes(mesh) {
  const count = mesh.indices.length / 3, { next } = untangle({ ...mesh, layers: new Uint8Array(count), ids: new Uint8Array(mesh.positions.length / 3 * 4), weights: new Uint8Array(mesh.positions.length / 3 * 4) });
  const seen = new Uint8Array(count), kept = [];
  for (let s = 0; s < count; s++) {
    if (seen[s]) continue;
    const part = [s]; seen[s] = 1;
    for (let i = 0; i < part.length; i++) for (let e = 0; e < 3; e++) { const o = next[part[i] * 3 + e]; if (o >= 0 && !seen[o]) { seen[o] = 1; part.push(o); } }
    if (part.length > 9) for (const t of part) kept.push(mesh.indices[t * 3], mesh.indices[t * 3 + 1], mesh.indices[t * 3 + 2]);
  }
  return compact({ positions: mesh.positions, indices: Uint32Array.from(kept) });
}

parentPort.on("message", async ({ id, type, data }) => {
  try { parentPort.postMessage({ id, result: await jobs[type](data) }); } catch (error) { parentPort.postMessage({ id, error: error.stack }); }
});
parentPort.postMessage({ ready: true });
