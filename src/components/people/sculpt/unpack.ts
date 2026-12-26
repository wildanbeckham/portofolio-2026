/** What the header says about the mesh. Points carry place and bones; spots are points with a place in the texture. */
export type MeshInfo = { points: number; spots: number; triangles: number; moves: number; strays: number; codes: number; box: { low: number[]; step: number } };

/** Distances to a trimmed edge are counted in this many steps per width of the trim, those to the end of a hair per millimetre. */
export const EDGE = 16;

/** How the next triangle hangs on the open edge: with a new point, closing to the right, to the left, to both, not at all, or far away. */
export const Move = { fresh: 0, right: 1, left: 2, close: 3, border: 4, far: 5, start: 6 } as const;

/**
 * Where a corner should lie in the texture: charts are nearly true to scale, so the triangle's own
 * shape tells. p and q are its other corners, counter-clockwise.
 */
export function guessSpot(place: Int32Array, uv: Int32Array, p: number, q: number, r: number, sp: number, sq: number, axis: number) {
  const ex = place[q * 3] - place[p * 3], ey = place[q * 3 + 1] - place[p * 3 + 1], ez = place[q * 3 + 2] - place[p * 3 + 2];
  const fx = place[r * 3] - place[p * 3], fy = place[r * 3 + 1] - place[p * 3 + 1], fz = place[r * 3 + 2] - place[p * 3 + 2];
  const l = ex * ex + ey * ey + ez * ez || 1, t = Math.min(Math.max((ex * fx + ey * fy + ez * fz) / l, -9), 9);
  const h = Math.sqrt(Math.min(Math.max((fx * fx + fy * fy + fz * fz) / l - t * t, 0), 81));
  const du = uv[sq * 2] - uv[sp * 2], dv = uv[sq * 2 + 1] - uv[sp * 2 + 1];
  return Math.round(axis ? uv[sp * 2 + 1] + t * dv + h * du : uv[sp * 2] + t * du - h * dv);
}
/** Neighbours mostly share bones, so the mean of two of them is a good guess for a weight. */
export function guessWeight(bones: Uint8Array, weights: Uint8Array, x: number, y: number, bone: number) {
  let sum = 0;
  for (let k = 0; k < 4; k++) { if (bones[x * 4 + k] === bone) sum += weights[x * 4 + k]; if (bones[y * 4 + k] === bone) sum += weights[y * 4 + k]; }
  return sum >> 1;
}

/**
 * Rebuilds the mesh by walking along the open edge of what is already there. The writer is
 * scripts/people/kit/pack.mjs, which reads every file back through this function before it trusts it.
 */
export function unpack({ points: n, spots: m, triangles, moves, strays, codes, box }: MeshInfo, data: Uint8Array) {
  let at = 0;
  const take = (length: number) => { const start = at; at += length; return start; };
  const moveAt = take(moves), strayAt = take(strays), codeAt = take(codes), placeAt = take(n * 6), boneAt = take(n * 4), weightAt = take(n * 4), kindAt = take(n), edgeAt = take(n), spotAt = take(m * 4);
  const zig = (low: number, high: number) => { const z = low | (high << 8); return (z >>> 1) ^ -(z & 1); };
  const place = new Int32Array(n * 3), bones = new Uint8Array(n * 4), weights = new Uint8Array(n * 4), kinds = new Uint8Array(n), edges = new Uint8Array(n);
  const uv = new Int32Array(m * 2), owner = new Uint16Array(m), index = new Uint16Array(triangles * 3), shape = new Uint16Array(triangles * 3);
  // The spots of each point, newest first, as linked lists.
  const last = new Int32Array(n).fill(-1), before = new Int32Array(m).fill(-1);
  // The open edge: x -> y as the missing triangle will use it, the point behind it, and their spots.
  const size = triangles * 2 + 8, X = new Int32Array(size), Y = new Int32Array(size), W = new Int32Array(size), SX = new Int32Array(size), SY = new Int32Array(size), prev = new Int32Array(size), next = new Int32Array(size), open = new Uint8Array(size), stack = new Int32Array(size);
  let nodes = 0, top = 0, points = 0, spots = 0, move = moveAt, stray = strayAt, code = codeAt;

  function point(x: number, y: number, w: number) {
    const v = points++, near = x < 0 ? v - 1 : x;
    for (let k = 0; k < 3; k++) {
      const guess = x >= 0 ? place[x * 3 + k] + place[y * 3 + k] - place[w * 3 + k] : v ? place[(v - 1) * 3 + k] : 0;
      place[v * 3 + k] = guess + zig(data[placeAt + k * 2 * n + v], data[placeAt + (k * 2 + 1) * n + v]);
    }
    for (let k = 0; k < 4; k++) bones[v * 4 + k] = data[boneAt + k * n + v] ^ (near < 0 ? 0 : bones[near * 4 + k]);
    for (let k = 0; k < 4; k++) weights[v * 4 + k] = data[weightAt + k * n + v] + (near < 0 ? 0 : guessWeight(bones, weights, near, x < 0 ? near : y, bones[v * 4 + k]));
    kinds[v] = data[kindAt + v] ^ (near < 0 ? 0 : kinds[near]);
    edges[v] = data[edgeAt + v] + (near < 0 ? 0 : edges[near]);
    return v;
  }
  function varint() { let v = 0, shift = 0, byte = 0; do { byte = data[stray++]; v |= (byte & 127) << shift; shift += 7; } while (byte & 128); return v; }
  function edge(x: number, y: number, w: number, sx: number, sy: number, before: number, after: number) {
    const e = nodes++;
    X[e] = x; Y[e] = y; W[e] = w; SX[e] = sx; SY[e] = sy; prev[e] = before; next[e] = after; open[e] = 1; stack[top++] = e;
    if (before >= 0) next[before] = e; if (after >= 0) prev[after] = e;
    return e;
  }
  const tri = [0, 0, 0], spot = [0, 0, 0], hint = [-1, -1, -1], isNew = [false, false, false], fresh = [false, false, false];
  let gate = -1;
  for (let t = 0; t < triangles;) {
    while (gate < 0 && top) { const e = stack[--top]; if (open[e]) gate = e; }
    const how = gate < 0 ? Move.start : data[move++], g = gate;
    if (how === Move.border) { open[g] = 0; gate = -1; continue; }
    isNew[0] = isNew[1] = isNew[2] = false;
    if (how === Move.start) for (let e = 0; e < 3; e++) { const back = varint(); isNew[e] = back === 0; tri[e] = back ? points - back : point(-1, -1, -1); hint[e] = -1; }
    else {
      tri[0] = X[g]; tri[1] = Y[g]; hint[0] = SX[g]; hint[1] = SY[g]; hint[2] = -1;
      if (how === Move.fresh) { tri[2] = point(X[g], Y[g], W[g]); isNew[2] = true; } else if (how === Move.far) tri[2] = points - varint(); else if (how === Move.left) { tri[2] = X[prev[g]]; hint[2] = SX[prev[g]]; } else { tri[2] = Y[next[g]]; hint[2] = SY[next[g]]; }
    }
    for (let e = 0; e < 3; e++) {
      const v = tri[e], c = isNew[e] ? 1 : data[code++];
      fresh[e] = c === 1;
      if (c === 1) { const s = spots++; owner[s] = v; before[s] = last[v]; last[v] = s; spot[e] = s; } else if (c === 0) spot[e] = hint[e] < 0 ? last[v] : hint[e]; else { let s = last[v]; for (let k = c - 2; k > 0; k--) s = before[s]; spot[e] = s; }
    }
    for (let e = 0; e < 3; e++) if (fresh[e]) {
      const a = (e + 1) % 3, b = (e + 2) % 3, s = spot[e], sure = !fresh[a] && !fresh[b], one = !fresh[a] ? spot[a] : !fresh[b] ? spot[b] : s - 1;
      for (let k = 0; k < 2; k++) uv[s * 2 + k] = (sure ? guessSpot(place, uv, tri[a], tri[b], tri[e], spot[a], spot[b], k) : one < 0 ? 0 : uv[one * 2 + k]) + zig(data[spotAt + k * 2 * m + s], data[spotAt + (k * 2 + 1) * m + s]);
      fresh[e] = false;
    }
    for (let e = 0; e < 3; e++) { index[t * 3 + e] = spot[e]; shape[t * 3 + e] = tri[e]; }
    t++;
    const [x, y, z] = tri, [sx, sy, sz] = spot;
    if (how === Move.start) {
      const a = edge(y, x, z, sy, sx, -1, -1), b = edge(x, z, y, sx, sz, a, -1); gate = edge(z, y, x, sz, sy, b, a);
    } else if (how === Move.close) { open[g] = open[prev[g]] = open[next[g]] = 0; gate = -1; } else if (how === Move.right) { const r = next[g]; open[g] = open[r] = 0; gate = edge(x, z, y, sx, sz, prev[g], next[r]); } else if (how === Move.left) { const l = prev[g]; open[g] = open[l] = 0; gate = edge(z, y, x, sz, sy, prev[l], next[g]); } else { const l = prev[g], r = next[g]; open[g] = 0; const a = edge(x, z, y, sx, sz, l, -1); gate = edge(z, y, x, sz, sy, a, r); }
  }
  return finish(n, m, box, place, bones, weights, kinds, edges, uv, owner, index, shape);
}
export type Unpacked = ReturnType<typeof unpack>;

/** Real numbers for the graphics card: normals from the shape, then one vertex per spot. */
function finish(n: number, m: number, box: MeshInfo["box"], place: Int32Array, bones: Uint8Array, weights: Uint8Array, kinds: Uint8Array, edges: Uint8Array, uv: Int32Array, owner: Uint16Array, index: Uint16Array, shape: Uint16Array) {
  const real = new Float32Array(n * 3);
  for (let i = 0; i < real.length; i++) real[i] = place[i] * box.step + box.low[i % 3];
  const smooth = smoothNormals(real, shape, n);
  const position = new Float32Array(m * 3), normal = new Int16Array(m * 4), map = new Float32Array(m * 2), skinIndex = new Uint8Array(m * 4), skinWeight = new Uint8Array(m * 4), surface = new Uint8Array(m * 4);
  for (let s = 0; s < m; s++) {
    const v = owner[s];
    for (let k = 0; k < 3; k++) { position[s * 3 + k] = real[v * 3 + k]; normal[s * 4 + k] = Math.round(smooth[v * 3 + k] * 32767); }
    // Weights come in 63rds; the first one takes the rounding so that all four make a whole.
    let rest = 255;
    for (let k = 3; k > 0; k--) { const w = Math.round(weights[v * 4 + k] * 255 / 63); skinWeight[s * 4 + k] = w; rest -= w; }
    skinWeight[s * 4] = rest;
    for (let k = 0; k < 4; k++) skinIndex[s * 4 + k] = bones[v * 4 + k];
    map[s * 2] = uv[s * 2] / 2048; map[s * 2 + 1] = uv[s * 2 + 1] / 2048; surface[s * 4] = kinds[v]; surface[s * 4 + 1] = edges[v];
  }
  return { index, position, normal, uv: map, skinIndex, skinWeight, surface };
}

/**
 * Which way v grows at every spot, as the last two bytes of `surface`: along the strands of hair, and one axis of
 * the normal map everywhere else. Worked out triangle by triangle in the shader it would jump at every edge, and
 * the shine would show the facets. The bake asks this very function too.
 */
export function layGrain({ index, position, uv, surface }: Pick<Unpacked, "position" | "uv" | "surface"> & { index: ArrayLike<number> }) {
  const run = new Float32Array(position.length);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    // There u stays the same: mix two sides of the triangle so that its change cancels out.
    const ub = uv[b * 2] - uv[a * 2], uc = uv[c * 2] - uv[a * 2];
    for (let k = 0; k < 3; k++) { const d = ub * (position[c * 3 + k] - position[a * 3 + k]) - uc * (position[b * 3 + k] - position[a * 3 + k]); run[a * 3 + k] += d; run[b * 3 + k] += d; run[c * 3 + k] += d; }
  }
  for (let v = 0; v < surface.length; v += 4) {
    // A direction folded onto a square, as normals are often packed.
    const i = v / 4 * 3, l = Math.abs(run[i]) + Math.abs(run[i + 1]) + Math.abs(run[i + 2]) || 1, x = run[i] / l, y = run[i + 1] / l, back = run[i + 2] < 0;
    surface[v + 2] = Math.round(((back ? (1 - Math.abs(y)) * (x < 0 ? -1 : 1) : x) * .5 + .5) * 255);
    surface[v + 3] = Math.round(((back ? (1 - Math.abs(x)) * (y < 0 ? -1 : 1) : y) * .5 + .5) * 255);
  }
}

/**
 * Smooth normals, each face counting by the angle it takes up at the point. The bake runs this very
 * function before it writes the normal map, so the game can work normals out instead of downloading
 * them. Points that share a place but not a surface are separate points here.
 */
export function smoothNormals(positions: ArrayLike<number>, indices: ArrayLike<number>, count: number) {
  const normals = new Float32Array(count * 3);
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    let ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    let vx = positions[c] - positions[b], vy = positions[c + 1] - positions[b + 1], vz = positions[c + 2] - positions[b + 2];
    let wx = positions[a] - positions[c], wy = positions[a + 1] - positions[c + 1], wz = positions[a + 2] - positions[c + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 1e-14) continue;
    nx /= l; ny /= l; nz /= l;
    const lu = 1 / Math.sqrt(ux * ux + uy * uy + uz * uz), lv = 1 / Math.sqrt(vx * vx + vy * vy + vz * vz), lw = 1 / Math.sqrt(wx * wx + wy * wy + wz * wz);
    ux *= lu; uy *= lu; uz *= lu; vx *= lv; vy *= lv; vz *= lv; wx *= lw; wy *= lw; wz *= lw;
    const A = Math.acos(Math.min(Math.max(-(ux * wx + uy * wy + uz * wz), -1), 1)), B = Math.acos(Math.min(Math.max(-(vx * ux + vy * uy + vz * uz), -1), 1)), C = Math.PI - A - B;
    normals[a] += nx * A; normals[a + 1] += ny * A; normals[a + 2] += nz * A;
    normals[b] += nx * B; normals[b + 1] += ny * B; normals[b + 2] += nz * B;
    normals[c] += nx * C; normals[c + 1] += ny * C; normals[c + 2] += nz * C;
  }
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.sqrt(normals[i] ** 2 + normals[i + 1] ** 2 + normals[i + 2] ** 2);
    if (l < 1e-9) { normals[i + 1] = 1; continue; }
    normals[i] /= l; normals[i + 1] /= l; normals[i + 2] /= l;
  }
  return normals;
}
