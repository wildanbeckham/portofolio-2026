import { registerHooks } from "node:module";
import * as THREE from "three";
import { createSkeleton } from "../../../src/components/people/skeleton.ts";
import { smoothNormals } from "../../../src/components/people/sculpt/unpack.ts";
import { gridFor, meshBlock, weld } from "./mesh.mjs";

/**
 * People that never move. They are cut in the bind pose like everybody, then the baker puts them into their stance,
 * works out the light there and writes a plain mesh without bones. `stance` in createFigure is
 *   "sit"                                          a pose from the game's own motion (motion.ts), cape and skirt at rest
 *   { upperLegL: [-1.4, 0, 0], ... }               turns of joints away from standing at attention, see skeleton.ts for the signs
 *   { action: "sit", head: [.4, 0, 0], at: [0, -.1, 0] }   both: turned further from there, about the axes of the parent; `at` moves the hips
 *   { tune: (person) => {} }                       last touches by hand, on the bones themselves (see monument.mjs)
 */

// The app leaves the endings of its files out, which Node does not understand by itself.
const app = new URL("../../../src/", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    const from = specifier.startsWith("@/") ? new URL(specifier.slice(2), app).href : specifier;
    return next(context.parentURL?.startsWith(app) && /^(\.|file:)/.test(from) && !/\.\w+$/.test(from) ? `${from}.ts` : from, context);
  },
});
const { createMotion } = await import("../../../src/components/people/motion.ts"), { followJoints, giveHands } = await import("../../../src/components/people/sculpt/joints.ts");

/** One matrix per bone, in the order of the figure's bones: from the bind pose into the stance. */
export function strike(figure) {
  if (figure.struck) return figure.struck;
  const { stance = {}, build, extras, style } = figure, person = createSkeleton(build, extras), home = person.order.map((name) => person.bone(name).matrixWorld.clone().invert());
  const { action, at, tune, ...turns } = typeof stance === "string" ? { action: stance } : stance, root = new THREE.Group();
  followJoints(person); root.add(person.hips);
  if (action) { const motion = createMotion(person, style); giveHands(person, motion, root); motion.settle(action); }
  else for (const name of person.order) person.bone(name).rotation.set(0, 0, 0);
  for (const [name, turn] of Object.entries(turns)) person.bone(name).quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)));
  if (at) person.hips.position.add(new THREE.Vector3(...at).multiplyScalar(person.unit));
  tune?.(person);
  root.updateMatrixWorld(true);
  return figure.struck = person.order.map((name, i) => person.bone(name).matrixWorld.clone().multiply(home[i]).elements.slice());
}

/** Carries points of the bind pose along with their bones. Points that `stays` names are in place already. */
export function carried(matrices, positions, ids, weights, stays = () => false) {
  const out = Float32Array.from(positions);
  for (let v = 0; v < positions.length / 3; v++) {
    if (stays(v)) continue;
    const [x, y, z] = [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]], p = [0, 0, 0]; let sum = 0;
    for (let i = 0; i < 4; i++) { const w = weights[v * 4 + i]; if (!w) continue; const m = matrices[ids[v * 4 + i]]; sum += w; for (let k = 0; k < 3; k++) p[k] += w * (m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]); }
    for (let k = 0; k < 3; k++) out[v * 3 + k] = p[k] / sum;
  }
  return out;
}

/**
 * Cloth that a turned limb has folded over itself: corners of triangles that looked outwards in the bind pose and look
 * inwards now are drawn back to their neighbours, until none is left.
 */
export function untucked(before, after, indices, rounds = 14) {
  const p = Float32Array.from(after), count = p.length / 3, near = Array.from({ length: count }, () => new Set());
  for (let i = 0; i < indices.length; i += 3) for (let e = 0; e < 3; e++) near[indices[i + e]].add(indices[i + (e + 1) % 3]).add(indices[i + (e + 2) % 3]);
  /** For every triangle: does it look the same way as the surface around it? 1 yes, -1 the opposite. */
  const agree = (q) => {
    const faces = new Float32Array(indices.length), around = new Float32Array(count * 3);
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3], u = [0, 1, 2].map((k) => q[b + k] - q[a + k]), v = [0, 1, 2].map((k) => q[c + k] - q[a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (let k = 0; k < 3; k++) { faces[i + k] = n[k]; for (const at of [a, b, c]) around[at + k] += n[k]; }
    }
    return Float32Array.from({ length: indices.length / 3 }, (_, t) => {
      const n = faces.subarray(t * 3, t * 3 + 3), m = [0, 1, 2].map((k) => around[indices[t * 3] * 3 + k] + around[indices[t * 3 + 1] * 3 + k] + around[indices[t * 3 + 2] * 3 + k] - 3 * n[k]);
      return (n[0] * m[0] + n[1] * m[1] + n[2] * m[2]) / (Math.hypot(...n) * Math.hypot(...m) || 1);
    });
  };
  const fine = agree(before);
  for (let round = 0; round < rounds; round++) {
    const now = agree(p), bent = new Set(); now.forEach((d, t) => { if (d < .1 && fine[t] > .35) for (let e = 0; e < 3; e++) bent.add(indices[t * 3 + e]); });
    if (!bent.size) break;
    const old = p.slice(); for (const v of bent) for (let k = 0; k < 3; k++) { let sum = 0; for (const n of near[v]) sum += old[n * 3 + k]; p[v * 3 + k] = (old[v * 3 + k] + sum / near[v].size) / 2; }
  }
  return p;
}

/**
 * Worn layers as they lie in the stance: one distance in the space of the man who sits, for cloth that is sculpted
 * straight onto him. A layer made with the result says `posed: true`. Every layer is meshed roughly, bent by its own
 * weights and measured on a grid `cell` metres wide (.01), so the distance is a true one beside every rim as well.
 * That happens at the first question and takes a second or two.
 *   const back = asItLies(figure, [breast, shoulders, arms]);   back(x, y, z) - .02 lies two centimetres above them
 */
export function asItLies(figure, layers, { cell = .01 } = {}) {
  let cloud = null;
  const measure = () => {
    const matrices = strike(figure), positions = [], indices = [];
    for (const { hull, field, weigh, bounds: [low, high] } of layers.flat()) {
      const shape = hull ?? field, grid = gridFor({ bounds: [low.map((v) => v - .02), high.map((v) => v + .02)], cell }), parts = Array.from({ length: grid.count }, (_, i) => meshBlock(shape, grid, i)).filter(Boolean), mesh = weld(parts, shape), first = positions.length / 3;
      for (let i = 0; i < mesh.positions.length; i += 3) {
        const [x, y, z] = mesh.positions.subarray(i, i + 3), p = [0, 0, 0]; let sum = 0;
        for (const [bone, share] of weigh(x, y, z)) { const m = matrices[bone]; sum += share; for (let k = 0; k < 3; k++) p[k] += share * (m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]); }
        positions.push(p[0] / sum, p[1] / sum, p[2] / sum);
      }
      for (const v of mesh.indices) indices.push(first + v);
    }
    return cloudOf({ positions, normals: smoothNormals(Float32Array.from(positions), Uint32Array.from(indices), positions.length / 3), indices }, () => false, { cell, band: 2, margin: .12 });
  };
  return (x, y, z) => {
    const { origin, size: [nx, ny, nz], values } = cloud ??= measure(), at = [x - origin[0], y - origin[1], z - origin[2]].map((v) => v / cell), held = at.map((v, k) => Math.min(Math.max(v, 0), [nx, ny, nz][k] - 1.001)), [i, j, k] = held.map(Math.floor), [a, b, c] = held.map((v) => v % 1), n = i + nx * (j + ny * k);
    const row = (m) => values[m] * (1 - a) + values[m + 1] * a, sheet = (m) => row(m) * (1 - b) + row(m + nx) * b;
    return sheet(n) * (1 - c) + sheet(n + nx * ny) * c + Math.hypot(at[0] - held[0], at[1] - held[1], at[2] - held[2]) * cell;
  };
}

/**
 * Distance to a finished mesh on a grid, negative inside, for the light on somebody in his stance. `open` says which
 * triangles are sheets with two sides.
 */
export function cloudOf({ positions, normals, indices }, open, { cell = .008, band: cells = 3.2, margin = .06 } = {}) {
  const low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
  for (let i = 0; i < positions.length; i++) { low[i % 3] = Math.min(low[i % 3], positions[i]); high[i % 3] = Math.max(high[i % 3], positions[i]); }
  const origin = low.map((v) => v - margin), size = high.map((v, k) => Math.ceil((v + margin - origin[k]) / cell)), [nx, ny, nz] = size, values = new Float32Array(new SharedArrayBuffer(nx * ny * nz * 4)).fill(1), near = new Float32Array(nx * ny * nz).fill(1), away = new Float32Array(nx * ny * nz * 3); // away: from the nearest place on the mesh to here
  const band = cells * cell, at = (v, k) => positions[v * 3 + k], nor = (v, k) => normals[v * 3 + k];
  for (let t = 0; t < indices.length / 3; t++) {
    const [a, b, c] = [indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]], A = [at(a, 0), at(a, 1), at(a, 2)], ab = [0, 1, 2].map((k) => at(b, k) - A[k]), ac = [0, 1, 2].map((k) => at(c, k) - A[k]);
    const from = [0, 1, 2].map((k) => Math.max(Math.ceil((Math.min(at(a, k), at(b, k), at(c, k)) - band - origin[k]) / cell), 0)), to = [0, 1, 2].map((k) => Math.min(Math.floor((Math.max(at(a, k), at(b, k), at(c, k)) + band - origin[k]) / cell), size[k] - 1));
    const sheet = open(t);
    for (let k = from[2]; k <= to[2]; k++) for (let j = from[1]; j <= to[1]; j++) for (let i = from[0]; i <= to[0]; i++) {
      const p = [origin[0] + i * cell - A[0], origin[1] + j * cell - A[1], origin[2] + k * cell - A[2]], [u, v] = nearest(p, ab, ac), w = 1 - u - v;
      const d = p.map((q, n) => q - ab[n] * u - ac[n] * v), l = Math.hypot(...d), n = i + nx * (j + ny * k); if (l >= near[n]) continue;
      near[n] = l; away.set(d, n * 3);
      values[n] = sheet ? l - .002 : d[0] * (nor(a, 0) * w + nor(b, 0) * u + nor(c, 0) * v) + d[1] * (nor(a, 1) * w + nor(b, 1) * u + nor(c, 1) * v) + d[2] * (nor(a, 2) * w + nor(b, 2) * u + nor(c, 2) * v) < 0 ? -l : l;
    }
  }
  // Further out every cell hears from its neighbours which place is nearest, forth and back along every axis.
  const pass = (n, m, axis, by) => {
    if (near[m] === 1 || near[n] <= band * .9) return;
    const d = [away[m * 3], away[m * 3 + 1], away[m * 3 + 2]]; d[axis] += by; const l = Math.hypot(d[0], d[1], d[2]);
    if (l < near[n]) { near[n] = l; away.set(d, n * 3); values[n] = values[m] < 0 ? -l : l; }
  };
  for (let round = 0; round < 2; round++) for (const [axis, [step, count, a, ca, b, cb]] of [[1, nx, nx, ny, nx * ny, nz], [nx, ny, 1, nx, nx * ny, nz], [nx * ny, nz, 1, nx, nx, ny]].entries())
    for (let u = 0; u < ca; u++) for (let v = 0; v < cb; v++) { const line = u * a + v * b; for (let i = 1; i < count; i++) pass(line + i * step, line + (i - 1) * step, axis, cell); for (let i = count - 2; i >= 0; i--) pass(line + i * step, line + (i + 1) * step, axis, -cell); }
  return { origin, cell, size, values };
}
/** The point of a triangle nearest to p, all relative to its first corner, as shares of its two sides. */
export function nearest(p, ab, ac) {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], d1 = dot(ab, p), d2 = dot(ac, p); if (d1 <= 0 && d2 <= 0) return [0, 0];
  const bp = p.map((v, k) => v - ab[k]), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return [1, 0];
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return [d1 / (d1 - d3), 0];
  const cp = p.map((v, k) => v - ac[k]), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return [0, 1];
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return [0, d2 / (d2 - d6)];
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return [1 - w, w]; }
  const s = 1 / (va + vb + vc); return [vb * s, vc * s];
}
