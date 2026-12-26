/**
 * Lays a curved piece of surface flat with as little stretching as possible, the way a tailor
 * would. `bad` lists the triangles that refuse: they fold over, or land on top of others.
 * With `agape` the widest hole is held open: left alone, the lips of a face drift over each other.
 */
export function flatten({ positions, indices }, tris, normal, rank, agape = false) {
  const map = new Map(), vertices = [], local = new Uint32Array(tris.length * 3);
  tris.forEach((t, i) => { for (let e = 0; e < 3; e++) { const id = indices[t * 3 + e]; if (!map.has(id)) { map.set(id, vertices.length); vertices.push(id); } local[i * 3 + e] = map.get(id); } });
  const at = Float64Array.from(vertices.flatMap((id) => [positions[id * 3], positions[id * 3 + 1], positions[id * 3 + 2]]));
  const rest = restShapes(at, local);
  if (tris.length === 1) return { vertices, local, uv: rest.slice(0, 6), bad: [] };
  let best = null;
  const judge = (uv) => { if (uv.some(Number.isNaN)) return false; const bad = trouble(uv, local, rest, tris.map((t) => rank[t]), at); if (!best || bad.length < best.bad.length) best = { vertices, local, uv, bad }; return bad.length === 0; };
  // Seen from the front is a good first guess for anything that is not too folded.
  const seen = project(at, normal), whole = agape && covered(at, local);
  if (judge(whole ? settle(project(whole.at, normal), whole.local, restShapes(whole.at, whole.local), 14).slice(0, seen.length) : settle(seen, local, rest, 14))) return best;
  const drum = overDrum(at, local);
  if (drum && judge(settle(drum, local, rest, 60, true))) return best;
  if (flips(seen, local) === 0) judge(seen);
  return best ?? { vertices, local, uv: seen, bad: tris.map((_, i) => i) };
}

const signed = (uv, a, b, c) => (uv[b * 2] - uv[a * 2]) * (uv[c * 2 + 1] - uv[a * 2 + 1]) - (uv[c * 2] - uv[a * 2]) * (uv[b * 2 + 1] - uv[a * 2 + 1]);
function flips(uv, local) { let n = 0; for (let i = 0; i < local.length; i += 3) if (signed(uv, local[i], local[i + 1], local[i + 2]) <= 0) n++; return n; }

/** A triangle squeezed thinner than this in the picture would smear its paint. */
const SQUASH = .08;
/** Stretching and squeezing count alike, and a flipped triangle costs infinity. */
function strain(uv, local, rest) {
  let sum = 0;
  for (let t = 0; t < local.length / 3; t++) {
    const w = rest[t * 6 + 2], x = rest[t * 6 + 4], h = rest[t * 6 + 5], a = local[t * 3] * 2, b = local[t * 3 + 1] * 2, c = local[t * 3 + 2] * 2;
    const ux = (uv[b] - uv[a]) / w, uy = (uv[b + 1] - uv[a + 1]) / w, vx = (uv[c] - uv[a] - ux * x) / h, vy = (uv[c + 1] - uv[a + 1] - uy * x) / h, d = ux * vy - uy * vx;
    if (d <= 0) return Infinity;
    sum += w * h * (ux * ux + uy * uy + vx * vx + vy * vy) * (1 + 1 / (d * d));
  }
  return sum;
}
/** How far along `p` the layout can move before the first triangle loses its area. */
function room(uv, p, local) {
  let least = 1e9;
  for (let i = 0; i < local.length; i += 3) {
    const a = local[i] * 2, b = local[i + 1] * 2, c = local[i + 2] * 2;
    const ux = uv[b] - uv[a], uy = uv[b + 1] - uv[a + 1], vx = uv[c] - uv[a], vy = uv[c + 1] - uv[a + 1], dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], ex = p[c] - p[a], ey = p[c + 1] - p[a + 1];
    const A = dx * ey - dy * ex, B = ux * ey - uy * ex + dx * vy - dy * vx, C = ux * vy - uy * vx;
    let s = 1e9;
    if (Math.abs(A) < 1e-18) { if (B < 0) s = -C / B; } else { const q = B * B - 4 * A * C; if (q >= 0) { const r = Math.sqrt(q), one = (-B - r) / (2 * A), two = (-B + r) / (2 * A); s = Math.min(one > 0 ? one : 1e9, two > 0 ? two : 1e9); } }
    if (s < least) least = s;
  }
  return least;
}

/** Triangles that flipped, stretched badly, or lie on others. Of two that collide the later one is to blame. */
function trouble(uv, local, rest, rank, at) {
  const bad = new Set(), tris = local.length / 3;
  let area = 0; for (let t = 0; t < tris; t++) area += rest[t * 6 + 2] * rest[t * 6 + 5] / 2;
  for (let t = 0; t < tris; t++) {
    const w = rest[t * 6 + 2], x = rest[t * 6 + 4], h = rest[t * 6 + 5]; if (h < w * .02 || w * h < area / tris * .004) continue; // slivers show nothing
    const [a, b, c] = [local[t * 3], local[t * 3 + 1], local[t * 3 + 2]];
    if (signed(uv, a, b, c) <= 0) { bad.add(t); continue; }
    // Columns of the map from the triangle at rest to the plane give its longest and shortest stretch.
    const ux = (uv[b * 2] - uv[a * 2]) / w, uy = (uv[b * 2 + 1] - uv[a * 2 + 1]) / w, vx = (uv[c * 2] - uv[a * 2] - ux * x) / h, vy = (uv[c * 2 + 1] - uv[a * 2 + 1] - uy * x) / h;
    const s = ux * ux + uy * uy + vx * vx + vy * vy, d = ux * vy - uy * vx, root = Math.sqrt(Math.max(s * s - 4 * d * d, 0));
    if (Math.sqrt((s - root) / 2) < SQUASH) bad.add(t);
  }
  const cell = Math.max(Math.sqrt(area / Math.max(tris * 12, 200)), 1e-4), taken = new Map(), hits = new Map(), size = new Int32Array(tris);
  // Places next to each other look alike, so a small overlap there goes unnoticed. From further away it is a stain.
  const middle = (t, c) => (at[local[t * 3] * 3 + c] + at[local[t * 3 + 1] * 3 + c] + at[local[t * 3 + 2] * 3 + c]) / 3, strangers = (t, o) => Math.hypot(middle(t, 0) - middle(o, 0), middle(t, 1) - middle(o, 1), middle(t, 2) - middle(o, 2)) > .012;
  const touch = (t, o) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (local[t * 3 + i] === local[o * 3 + j]) return true; return false; };
  for (let t = 0; t < tris; t++) {
    const [a, b, c] = [local[t * 3], local[t * 3 + 1], local[t * 3 + 2]], d = signed(uv, a, b, c); if (Math.abs(d) < 1e-13 || bad.has(t)) continue;
    const xs = [uv[a * 2], uv[b * 2], uv[c * 2]], ys = [uv[a * 2 + 1], uv[b * 2 + 1], uv[c * 2 + 1]];
    for (let y = Math.floor(Math.min(...ys) / cell); y <= Math.ceil(Math.max(...ys) / cell); y++) for (let x = Math.floor(Math.min(...xs) / cell); x <= Math.ceil(Math.max(...xs) / cell); x++) {
      const px = (x + .5) * cell - xs[0], py = (y + .5) * cell - ys[0];
      const s = (px * (ys[2] - ys[0]) - (xs[2] - xs[0]) * py) / d, u = ((xs[1] - xs[0]) * py - px * (ys[1] - ys[0])) / d;
      if (s < .02 || u < .02 || s + u > .98) continue;
      size[t]++;
      const id = x * 1e6 + y, other = taken.get(id);
      if (other === undefined) { taken.set(id, t); continue; }
      if (touch(t, other)) continue; // two neighbours rubbing shoulders
      const loser = rank[t] > rank[other] ? t : other; hits.set(loser, (hits.get(loser) ?? 0) + (strangers(t, other) ? 1e6 : 1)); if (loser === other) taken.set(id, t);
    }
  }
  for (const [t, n] of hits) if (n > 1 && n > size[t] * .15) bad.add(t);
  return [...bad];
}

function project(at, n) {
  const helper = Math.abs(n[1]) < .9 ? [0, 1, 0] : [0, 0, 1];
  let u = [helper[1] * n[2] - helper[2] * n[1], helper[2] * n[0] - helper[0] * n[2], helper[0] * n[1] - helper[1] * n[0]];
  const l = Math.hypot(...u); u = u.map((v) => v / l);
  const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], uv = new Float64Array(at.length / 3 * 2);
  for (let i = 0; i < at.length / 3; i++) for (let c = 0; c < 3; c++) { uv[i * 2] += at[i * 3 + c] * u[c]; uv[i * 2 + 1] += at[i * 3 + c] * v[c]; }
  return uv;
}

/** Each triangle on its own in the plane: first edge along x. */
function restShapes(at, local) {
  const rest = new Float64Array(local.length * 2);
  for (let t = 0; t < local.length / 3; t++) {
    const p = [0, 1, 2].map((e) => [at[local[t * 3 + e] * 3], at[local[t * 3 + e] * 3 + 1], at[local[t * 3 + e] * 3 + 2]]);
    const a = p[1].map((v, i) => v - p[0][i]), b = p[2].map((v, i) => v - p[0][i]), la = Math.hypot(...a) || 1e-9;
    const x = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / la;
    rest.set([0, 0, la, 0, x, Math.sqrt(Math.max(b[0] ** 2 + b[1] ** 2 + b[2] ** 2 - x * x, 1e-14))], t * 6);
  }
  return rest;
}

/** The rims of a piece as rings of corners, longest first. */
function rims(at, local) {
  const n = at.length / 3, edges = new Set(), follow = new Map(), loops = [];
  for (let i = 0; i < local.length; i += 3) for (let e = 0; e < 3; e++) edges.add(local[i + e] * n + local[i + (e + 1) % 3]);
  for (const id of edges) { const a = Math.floor(id / n), b = id % n; if (!edges.has(b * n + a)) { if (!follow.has(a)) follow.set(a, []); follow.get(a).push(b); } }
  const pinched = [...follow.values()].some((ends) => ends.length > 1);
  for (const start of follow.keys()) while (follow.get(start).length) { const loop = []; let v = start; while (follow.get(v)?.length) { loop.push(v); v = follow.get(v).pop(); } loops.push(loop); }
  const length = (loop) => loop.reduce((s, v, i) => { const w = loop[(i + 1) % loop.length]; return s + Math.hypot(at[v * 3] - at[w * 3], at[v * 3 + 1] - at[w * 3 + 1], at[v * 3 + 2] - at[w * 3 + 2]); }, 0);
  return { edges, pinched, length, loops: loops.sort((a, b) => length(b) - length(a)) };
}
/** Puts a lid on the widest hole: one more point in its middle, joined to the rim. */
function covered(at, local) {
  const points = [...at], tris = [...local];
  for (const loop of rims(at, local).loops.slice(1, 2)) {
    const middle = points.length / 3; for (let c = 0; c < 3; c++) points.push(loop.reduce((s, v) => s + at[v * 3 + c], 0) / loop.length);
    loop.forEach((v, i) => tris.push(loop[(i + 1) % loop.length], v, middle));
  }
  return { at: Float64Array.from(points), local: Uint32Array.from(tris) };
}

/** Stretches the piece over a round drum: the rim on a circle, everything else at rest between its neighbours. */
function overDrum(at, local) {
  const n = at.length / 3, { edges, pinched, length, loops } = rims(at, local); if (pinched || !loops.length) return null;
  // Holes get a lid: one extra point joined to their rim.
  const extra = loops.length - 1, total = n + extra, around = Array.from({ length: total }, () => new Set());
  for (const id of edges) { const a = Math.floor(id / n), b = id % n; around[a].add(b); around[b].add(a); }
  loops.slice(1).forEach((loop, i) => { for (const v of loop) { around[n + i].add(v); around[v].add(n + i); } });
  if (n - edges2(edges, n) + local.length / 3 + extra !== 1) return null; // not a disk: a handle or a pinch
  const uv = new Float64Array(total * 2), rim = loops[0], size = length(rim), fixed = new Uint8Array(total);
  let run = 0;
  rim.forEach((v, i) => {
    const a = run / size * Math.PI * 2; uv[v * 2] = Math.cos(a) * size / 6.28; uv[v * 2 + 1] = Math.sin(a) * size / 6.28; fixed[v] = 1;
    const w = rim[(i + 1) % rim.length]; run += Math.hypot(at[v * 3] - at[w * 3], at[v * 3 + 1] - at[w * 3 + 1], at[v * 3 + 2] - at[w * 3 + 2]);
  });
  const links = around.map((set) => [...set]);
  for (let sweep = 0; sweep < 400; sweep++) {
    let moved = 0;
    for (let i = 0; i < total; i++) {
      if (fixed[i]) continue;
      let x = 0, y = 0; for (const j of links[i]) { x += uv[j * 2]; y += uv[j * 2 + 1]; }
      x /= links[i].length; y /= links[i].length;
      const dx = (x - uv[i * 2]) * 1.6, dy = (y - uv[i * 2 + 1]) * 1.6; uv[i * 2] += dx; uv[i * 2 + 1] += dy; moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
    }
    if (moved < size * 1e-6) break;
  }
  const out = uv.slice(0, n * 2);
  let sum = 0; for (let i = 0; i < local.length; i += 3) sum += signed(out, local[i], local[i + 1], local[i + 2]);
  if (sum < 0) for (let i = 0; i < n; i++) out[i * 2] *= -1;
  return flips(out, local) ? null : out;
}
const edges2 = (edges, n) => { const seen = new Set(); for (const id of edges) { const a = Math.floor(id / n), b = id % n; seen.add(a < b ? a * n + b : b * n + a); } return seen.size; };

/** As rigid as possible: find each triangle's best rotation, then let the vertices agree on a compromise. */
function settle(start, local, rest, rounds, careful = false) {
  const n = start.length / 2, tris = local.length / 3, uv = Float64Array.from(start), cot = new Float64Array(tris * 3), diagonal = new Float64Array(n);
  for (let t = 0; t < tris; t++) for (let e = 0; e < 3; e++) { // the weight of edge e -> e+1 comes from the angle opposite it
    const i = t * 6 + ((e + 2) % 3) * 2, j = t * 6 + e * 2, k = t * 6 + ((e + 1) % 3) * 2;
    const ux = rest[j] - rest[i], uy = rest[j + 1] - rest[i + 1], vx = rest[k] - rest[i], vy = rest[k + 1] - rest[i + 1];
    const w = Math.min(Math.max((ux * vx + uy * vy) / Math.max(Math.abs(ux * vy - uy * vx), 1e-14), .05), 8);
    cot[t * 3 + e] = w; diagonal[local[t * 3 + e]] += w; diagonal[local[t * 3 + (e + 1) % 3]] += w;
  }
  const apply = (x, out) => {
    for (let i = 0; i < n * 2; i++) out[i] = diagonal[i >> 1] * x[i];
    for (let t = 0; t < tris; t++) for (let e = 0; e < 3; e++) {
      const i = local[t * 3 + e] * 2, j = local[t * 3 + (e + 1) % 3] * 2, w = cot[t * 3 + e];
      out[i] -= w * x[j]; out[i + 1] -= w * x[j + 1]; out[j] -= w * x[i]; out[j + 1] -= w * x[i + 1];
    }
  };
  let before = careful ? strain(uv, local, rest) : 0; const old = new Float64Array(n * 2);
  const b = new Float64Array(n * 2), r = new Float64Array(n * 2), p = new Float64Array(n * 2), q = new Float64Array(n * 2);
  for (let round = 0; round < rounds; round++) {
    b.fill(0);
    for (let t = 0; t < tris; t++) {
      let c = 0, s = 0;
      for (let e = 0; e < 3; e++) {
        const i = local[t * 3 + e] * 2, j = local[t * 3 + (e + 1) % 3] * 2, f = t * 6 + e * 2, g = t * 6 + ((e + 1) % 3) * 2, w = cot[t * 3 + e];
        const rx = rest[g] - rest[f], ry = rest[g + 1] - rest[f + 1], x = uv[j] - uv[i], y = uv[j + 1] - uv[i + 1];
        c += w * (rx * x + ry * y); s += w * (rx * y - ry * x);
      }
      const l = Math.hypot(c, s) || 1; c /= l; s /= l;
      for (let e = 0; e < 3; e++) {
        const i = local[t * 3 + e] * 2, j = local[t * 3 + (e + 1) % 3] * 2, f = t * 6 + e * 2, g = t * 6 + ((e + 1) % 3) * 2, w = cot[t * 3 + e];
        const rx = rest[g] - rest[f], ry = rest[g + 1] - rest[f + 1], x = w * (c * rx - s * ry), y = w * (s * rx + c * ry);
        b[j] += x; b[j + 1] += y; b[i] -= x; b[i + 1] -= y;
      }
    }
    old.set(uv);
    // Conjugate gradients, starting from where we are.
    apply(uv, q); let rz = 0, first = 0;
    for (let i = 0; i < n * 2; i++) { r[i] = b[i] - q[i]; p[i] = r[i] / diagonal[i >> 1]; rz += r[i] * p[i]; }
    first = rz;
    for (let k = 0; k < 80 && rz > first * 1e-6 && rz > 1e-22; k++) {
      apply(p, q); let pq = 0; for (let i = 0; i < n * 2; i++) pq += p[i] * q[i];
      const a = rz / (pq || 1e-30); let next = 0;
      for (let i = 0; i < n * 2; i++) { uv[i] += a * p[i]; r[i] -= a * q[i]; next += r[i] * r[i] / diagonal[i >> 1]; }
      const f = next / rz; rz = next;
      for (let i = 0; i < n * 2; i++) p[i] = r[i] / diagonal[i >> 1] + f * p[i];
    }
    if (!careful) continue;
    // Walk towards the new layout only as far as nothing turns inside out and the strain goes down.
    for (let i = 0; i < n * 2; i++) p[i] = uv[i] - old[i];
    let step = Math.min(1, .9 * room(old, p, local)), now = Infinity;
    for (let tries = 0; tries < 10; tries++, step *= .5) { for (let i = 0; i < n * 2; i++) uv[i] = old[i] + p[i] * step; now = strain(uv, local, rest); if (now < before) break; }
    if (!(now < before)) { uv.set(old); break; }
    if (before - now < before * 2e-4) break;
    before = now;
  }
  return uv;
}

