import { deflateRawSync, inflateRawSync } from "node:zlib";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";
import { grain } from "./cloth.mjs";
import { rigid } from "./weigh.mjs";

await MeshoptSimplifier.ready;

/**
 * Cloth that has really fallen. For people who never move, big folds need not be guessed: a sheet is cut from a flat
 * pattern, dropped over whatever is there, and lies the way heavy cloth lies. The fall takes half a minute, so it is
 * done once with a script and its result kept beside the recipe:
 *   const cloth = cutOut({ box, inside, h }), places = fall({ cloth, place, pins, solid });
 *   writeFileSync("cast/somebody-cloak.mjs", `export default ${JSON.stringify(fold(cloth, places))};\n`);
 *   figure.wear(draped(figure, unfolded(data), { name: "cloak", hex: ... }));
 */

/**
 * A flat pattern as a net of little squares, `h` metres wide. `inside(u, v)` is how many metres a place lies inside the
 * outline, negative outside of it; corners close to the outline are moved onto it.
 */
export function cutOut({ box: [u0, v0, u1, v1], inside, h }) {
  const wide = Math.ceil((u1 - u0) / h) + 1, high = Math.ceil((v1 - v0) / h) + 1, node = new Int32Array(wide * high).fill(-1), flat = [];
  for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) {
    let u = u0 + i * h, v = v0 + j * h; const d = inside(u, v); if (d < -h * .55) continue;
    if (Math.abs(d) < h * .55) { const e = h * .1, gu = (inside(u + e, v) - inside(u - e, v)) / (2 * e), gv = (inside(u, v + e) - inside(u, v - e)) / (2 * e), g = Math.max(gu * gu + gv * gv, .2); u -= gu * d / g; v -= gv * d / g; }
    node[j * wide + i] = flat.length / 2; flat.push(u, v);
  }
  const at = (i, j) => (i < 0 || j < 0 || i >= wide || j >= high ? -1 : node[j * wide + i]);
  return { h, wide, high, origin: [u0, v0], at, flat: Float32Array.from(flat), indices: net(wide, high, at), count: flat.length / 2 };
}
/** Two triangles for every square, leaning this way and that. */
function net(wide, high, at) {
  const triangles = [];
  for (let j = 0; j < high - 1; j++) for (let i = 0; i < wide - 1; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), two = (i + j) % 2 ? [[a, b, d], [b, c, d]] : [[a, b, c], [a, c, d]];
    const spare = [a, b, c, d].filter((n) => n < 0).length; if (spare > 1) continue;
    if (spare === 1) triangles.push(...[a, b, c, d].filter((n) => n >= 0)); else triangles.push(...two.flat());
  }
  return Uint32Array.from(triangles);
}

/** Distances sampled once on a grid, for thousands of steps that ask again and again. */
export function sampled(field, low, high, cell) {
  const size = low.map((v, k) => Math.ceil((high[k] - v) / cell) + 1), [nx, ny, nz] = size, values = new Float32Array(nx * ny * nz);
  for (let k = 0, n = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, n++) values[n] = field(low[0] + i * cell, low[1] + j * cell, low[2] + k * cell);
  return { origin: low, size, cell, values };
}

/**
 * Lets a sheet fall. place(u, v): where each point of the pattern starts, in the air; pins: [{ node, path }] with
 * path(t) its place after t seconds; solid: from sampled(); thick: how far two layers of cloth keep apart; limp: how
 * easily it bends, 1 for wool as heavy as a cloak; rub: friction, a number or a function of the time; push(x, y, z, t): an extra acceleration, such as a
 * hand that throws a corner back. Returns the places of all points.
 */
export function fall({ cloth, place, pins = [], solid, thick = .013, half = .006, seconds = 2.4, step = 1 / 900, limp = 1, rub = .5, drag = 1.2, push = null, told = null }) {
  const { count, flat, h, wide, high, at } = cloth, x = new Float32Array(count * 3), p = new Float32Array(count * 3), v = new Float32Array(count * 3), free = new Uint8Array(count).fill(1);
  for (let n = 0; n < count; n++) x.set(place(flat[n * 2], flat[n * 2 + 1]), n * 3);
  for (const { node } of pins) free[node] = 0;
  /* threads: along the weave they hardly stretch, askew a little, and two or four apart they resist the bend */
  const A = [], B = [], L = [], C = [], tie = (a, b, give) => { if (a < 0 || b < 0) return; A.push(a); B.push(b); L.push(Math.hypot(flat[a * 2] - flat[b * 2], flat[a * 2 + 1] - flat[b * 2 + 1])); C.push(give); };
  for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) {
    const a = at(i, j); if (a < 0) continue; const run = (di, dj, far) => { for (let s = 1; s <= far; s++) if (at(i + di * s, j + dj * s) < 0) return -1; return at(i + di * far, j + dj * far); };
    tie(a, at(i + 1, j), 0); tie(a, at(i, j + 1), 0); tie(a, at(i + 1, j + 1), 2e-6); tie(a, at(i - 1, j + 1), 2e-6);
    tie(a, run(1, 0, 2), 6e-5 * limp); tie(a, run(0, 1, 2), 6e-5 * limp); tie(a, run(1, 0, 4), 6e-4 * limp); tie(a, run(0, 1, 4), 6e-4 * limp); tie(a, run(1, 1, 3), 6e-4 * limp); tie(a, run(-1, 1, 3), 6e-4 * limp);
  }
  const a_ = Int32Array.from(A), b_ = Int32Array.from(B), l_ = Float32Array.from(L), c_ = Float32Array.from(C, (c) => c * h / .016 / (step * step) * 1e-3), ties = a_.length;
  const { origin: [ox, oy, oz], size: [nx, ny, nz], cell, values } = solid, layer = nx * ny;
  const far = (X, Y, Z) => { let u = (X - ox) / cell, w = (Y - oy) / cell, q = (Z - oz) / cell; u = u < 0 ? 0 : u > nx - 1.001 ? nx - 1.001 : u; w = w < 0 ? 0 : w > ny - 1.001 ? ny - 1.001 : w; q = q < 0 ? 0 : q > nz - 1.001 ? nz - 1.001 : q; const i = u | 0, j = w | 0, k = q | 0, a = u - i, b = w - j, c = q - k, n = i + nx * j + layer * k, m = n + layer; return ((values[n] * (1 - a) + values[n + 1] * a) * (1 - b) + (values[n + nx] * (1 - a) + values[n + nx + 1] * a) * b) * (1 - c) + ((values[m] * (1 - a) + values[m + 1] * a) * (1 - b) + (values[m + nx] * (1 - a) + values[m + nx + 1] * a) * b) * c; };
  /* neighbours in space that are none in the cloth */
  const reach = thick * 1.7, buckets = 1 << 15, heads = new Int32Array(buckets + 1), slots = new Int32Array(count), keys = new Int32Array(count), hash = (i, j, k) => ((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) & (buckets - 1);
  let pairs = new Int32Array(count * 24), many = 0;
  const meet = () => {
    heads.fill(0); for (let n = 0; n < count; n++) heads[keys[n] = hash(Math.floor(x[n * 3] / reach), Math.floor(x[n * 3 + 1] / reach), Math.floor(x[n * 3 + 2] / reach))]++;
    for (let s = 0, sum = 0; s <= buckets; s++) { sum += heads[s]; heads[s] = sum; } for (let n = count - 1; n >= 0; n--) slots[--heads[keys[n]]] = n;
    many = 0; const near = (thick * 1.45) ** 2;
    for (let n = 0; n < count; n++) {
      const X = x[n * 3], Y = x[n * 3 + 1], Z = x[n * 3 + 2], ci = Math.floor(X / reach), cj = Math.floor(Y / reach), ck = Math.floor(Z / reach);
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let k = ck - 1; k <= ck + 1; k++) {
        const s = hash(i, j, k); for (let q = heads[s]; q < heads[s + 1]; q++) {
          const m = slots[q]; if (m <= n) continue; const dx = X - x[m * 3], dy = Y - x[m * 3 + 1], dz = Z - x[m * 3 + 2]; if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
          const du = flat[n * 2] - flat[m * 2], dv = flat[n * 2 + 1] - flat[m * 2 + 1]; if (du * du + dv * dv < near) continue;
          if (many * 2 + 2 > pairs.length) { const more = new Int32Array(pairs.length * 2); more.set(pairs); pairs = more; } pairs[many * 2] = n; pairs[many * 2 + 1] = m; many++;
        }
      }
    }
  };
  const steps = Math.round(seconds / step), most = thick * .3, fade = Math.exp(-drag * step), started = Date.now();
  for (let s = 0; s < steps; s++) {
    const t = s * step, grip = typeof rub === "function" ? rub(t) : rub; if (s % 6 === 0) meet();
    for (let n = 0; n < count; n++) {
      const i = n * 3; if (!free[n]) continue; const extra = push?.(x[i], x[i + 1], x[i + 2], t, n);
      v[i] = (v[i] + (extra ? extra[0] * step : 0)) * fade; v[i + 1] = (v[i + 1] - 9.81 * step + (extra ? extra[1] * step : 0)) * fade; v[i + 2] = (v[i + 2] + (extra ? extra[2] * step : 0)) * fade;
      let dx = v[i] * step, dy = v[i + 1] * step, dz = v[i + 2] * step; const l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l > most) { dx *= most / l; dy *= most / l; dz *= most / l; }
      p[i] = x[i] + dx; p[i + 1] = x[i + 1] + dy; p[i + 2] = x[i + 2] + dz;
    }
    for (const { node, path } of pins) { const q = path(t); p[node * 3] = q[0]; p[node * 3 + 1] = q[1]; p[node * 3 + 2] = q[2]; }
    for (let round = 0; round < 2; round++) for (let c = 0; c < ties; c++) {
      const e = round ? ties - 1 - c : c, a = a_[e], b = b_[e], i = a * 3, j = b * 3, wa = free[a], wb = free[b], w = wa + wb; if (!w) continue;
      const dx = p[i] - p[j], dy = p[i + 1] - p[j + 1], dz = p[i + 2] - p[j + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, g = (l - l_[e]) / (l * (w + c_[e]));
      p[i] -= dx * g * wa; p[i + 1] -= dy * g * wa; p[i + 2] -= dz * g * wa; p[j] += dx * g * wb; p[j + 1] += dy * g * wb; p[j + 2] += dz * g * wb;
    }
    for (let q = 0; q < many; q++) {
      const a = pairs[q * 2], b = pairs[q * 2 + 1], i = a * 3, j = b * 3, dx = p[i] - p[j], dy = p[i + 1] - p[j + 1], dz = p[i + 2] - p[j + 2], d = dx * dx + dy * dy + dz * dz; if (d >= thick * thick || d < 1e-12) continue;
      const wa = free[a], wb = free[b], w = wa + wb; if (!w) continue; const l = Math.sqrt(d), g = (l - thick) / (l * w) * .8;
      p[i] -= dx * g * wa; p[i + 1] -= dy * g * wa; p[i + 2] -= dz * g * wa; p[j] += dx * g * wb; p[j + 1] += dy * g * wb; p[j + 2] += dz * g * wb;
      // Two layers that touch hold on to each other a little.
      const sx = ((p[i] - x[i]) - (p[j] - x[j])) * .12, sy = ((p[i + 1] - x[i + 1]) - (p[j + 1] - x[j + 1])) * .12, sz = ((p[i + 2] - x[i + 2]) - (p[j + 2] - x[j + 2])) * .12; p[i] -= sx * wa; p[i + 1] -= sy * wa; p[i + 2] -= sz * wa; p[j] += sx * wb; p[j + 1] += sy * wb; p[j + 2] += sz * wb;
    }
    for (let n = 0; n < count; n++) {
      if (!free[n]) continue; const i = n * 3, d = far(p[i], p[i + 1], p[i + 2]) - half; if (d >= 0) continue;
      const e = cell * .5; let gx = far(p[i] + e, p[i + 1], p[i + 2]) - far(p[i] - e, p[i + 1], p[i + 2]), gy = far(p[i], p[i + 1] + e, p[i + 2]) - far(p[i], p[i + 1] - e, p[i + 2]), gz = far(p[i], p[i + 1], p[i + 2] + e) - far(p[i], p[i + 1], p[i + 2] - e); const gl = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= gl; gy /= gl; gz /= gl;
      const out = Math.min(-d, thick); p[i] += gx * out; p[i + 1] += gy * out; p[i + 2] += gz * out;
      let tx = p[i] - x[i], ty = p[i + 1] - x[i + 1], tz = p[i + 2] - x[i + 2]; const on = tx * gx + ty * gy + tz * gz; tx -= on * gx; ty -= on * gy; tz -= on * gz; const slid = Math.sqrt(tx * tx + ty * ty + tz * tz), hold = slid < grip * out * 3 ? 1 : grip * out * 3 / slid;
      p[i] -= tx * hold; p[i + 1] -= ty * hold; p[i + 2] -= tz * hold;
    }
    for (let i = 0; i < count * 3; i++) { v[i] = (p[i] - x[i]) / step; x[i] = p[i]; }
    if (told && s % told === told - 1) { let sum = 0; for (let i = 0; i < count * 3; i++) sum += v[i] * v[i]; console.log(`  ${((s + 1) * step).toFixed(2)}s, still moving ${Math.sqrt(sum / count).toFixed(3)} m/s, ${many} touching, ${((Date.now() - started) / 1000).toFixed(0)}s`); }
  }
  return x;
}
/** Takes the tremble of the little squares out of a fallen sheet and leaves its folds. */
export function calmed(cloth, places, rounds = 3) {
  const { wide, high, at } = cloth; let p = Float32Array.from(places);
  for (let r = 0; r < rounds; r++) for (const pull of [.5, -.51]) {
    const q = p.slice();
    for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) {
      const n = at(i, j); if (n < 0) continue; const s = [0, 0, 0]; let m = 0;
      for (const [a, b] of [[at(i - 1, j), at(i + 1, j)], [at(i, j - 1), at(i, j + 1)]]) if (a >= 0 && b >= 0) { for (let k = 0; k < 3; k++) s[k] += p[a * 3 + k] + p[b * 3 + k]; m += 2; }
      if (m) for (let k = 0; k < 3; k++) q[n * 3 + k] = p[n * 3 + k] + (s[k] / m - p[n * 3 + k]) * pull;
    }
    p = q;
  }
  return p;
}

/* ---------- keeping it ---------- */
const STEP = .0005;
/** A fallen sheet as a short text: what the recipe reads again with `unfolded`. */
export function fold(cloth, places) {
  const { wide, high, h, count, flat, at } = cloth, out = [], put = (v) => { const z = v < 0 ? -2 * v - 1 : 2 * v; if (z < 255) out.push(z); else out.push(255, z & 255, z >> 8 & 255, z >> 16 & 255); };
  for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) out.push(at(i, j) < 0 ? 0 : 1);
  const [u0, v0] = cloth.origin, off = (n, k, w) => Math.round((flat[n * 2 + k] - w) / STEP * 2);
  for (const k of [0, 1]) for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) { const n = at(i, j); if (n >= 0) put(off(n, k, k ? v0 + j * h : u0 + i * h)); }
  // Along the weave each place is close to where the last two point.
  const whole = Int32Array.from(places, (v) => Math.round(v / STEP));
  for (const k of [0, 1, 2]) for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) { const n = at(i, j); if (n >= 0) put(whole[n * 3 + k] - guess(whole, k, at, i, j)); }
  return { wide, high, h, origin: [u0, v0], count, folds: deflateRawSync(Uint8Array.from(out), { level: 9 }).toString("base64") };
}
const guess = (q, k, at, i, j) => { const a = at(i - 1, j), b = at(i, j - 1), c = at(i - 1, j - 1), v = (n) => q[n * 3 + k]; return a >= 0 && b >= 0 && c >= 0 ? v(a) + v(b) - v(c) : a >= 0 ? v(a) : b >= 0 ? v(b) : 0; };
/** The sheet that `fold` wrote down, with every place back where it lay. */
export function unfolded({ wide, high, h, origin: [u0, v0], count, folds }) {
  const bytes = inflateRawSync(Buffer.from(folds, "base64")), node = new Int32Array(wide * high).fill(-1); let s = 0, n = 0;
  for (let i = 0; i < wide * high; i++) if (bytes[s++]) node[i] = n++;
  const get = () => { let z = bytes[s++]; if (z === 255) { z = bytes[s] | bytes[s + 1] << 8 | bytes[s + 2] << 16; s += 3; } return z & 1 ? -(z + 1) / 2 : z / 2; }, at = (i, j) => (i < 0 || j < 0 || i >= wide || j >= high ? -1 : node[j * wide + i]);
  const flat = new Float32Array(count * 2), whole = new Int32Array(count * 3);
  for (const k of [0, 1]) for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) { const m = at(i, j); if (m >= 0) flat[m * 2 + k] = (k ? v0 + j * h : u0 + i * h) + get() * STEP / 2; }
  for (const k of [0, 1, 2]) for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) { const m = at(i, j); if (m >= 0) whole[m * 3 + k] = guess(whole, k, at, i, j) + get(); }
  return { wide, high, h, origin: [u0, v0], count, at, flat, indices: net(wide, high, at), places: Float32Array.from(whole, (v) => v * STEP) };
}

/* ---------- wearing it ---------- */
/** Finds the nearest place on a sheet: how far, on which side, and where on the pattern that is. Knows nothing further away than `band`. */
export function closest({ places: p, indices, flat, count }, band = .03) {
  const normals = new Float32Array(count * 3), cell = .025, low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
  for (let i = 0; i < p.length; i++) { low[i % 3] = Math.min(low[i % 3], p[i] - band - .001); high[i % 3] = Math.max(high[i % 3], p[i] + band + .001); }
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3], u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const at of [a, b, c]) for (let k = 0; k < 3; k++) normals[at + k] += n[k];
  }
  for (let i = 0; i < normals.length; i += 3) { const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1; for (let k = 0; k < 3; k++) normals[i + k] /= l; }
  const size = low.map((v, k) => Math.ceil((high[k] - v) / cell)), [nx, ny, nz] = size, heads = new Int32Array(nx * ny * nz + 1), boxes = new Int32Array(indices.length * 2);
  for (let t = 0; t < indices.length; t += 3) for (let k = 0; k < 3; k++) { const v = [p[indices[t] * 3 + k], p[indices[t + 1] * 3 + k], p[indices[t + 2] * 3 + k]]; boxes[t * 2 + k] = Math.max(Math.floor((Math.min(...v) - band - low[k]) / cell), 0); boxes[t * 2 + 3 + k] = Math.min(Math.floor((Math.max(...v) + band - low[k]) / cell), size[k] - 1); }
  const each = (job) => { for (let t = 0; t < indices.length; t += 3) { const b = t * 2; for (let k = boxes[b + 2]; k <= boxes[b + 5]; k++) for (let j = boxes[b + 1]; j <= boxes[b + 4]; j++) for (let i = boxes[b]; i <= boxes[b + 3]; i++) job(i + nx * (j + ny * k), t); } };
  each((c) => { heads[c]++; }); for (let c = 0, sum = 0; c < heads.length; c++) { sum += heads[c]; heads[c] = sum; } const list = new Int32Array(heads[heads.length - 1]); each((c, t) => { list[--heads[c]] = t; });
  const hit = { d: band, s: band, u: 0, v: 0, n: [0, 1, 0] };
  const find = (x, y, z) => {
    hit.d = band; hit.s = band; hit.t = -1; const i = Math.floor((x - low[0]) / cell), j = Math.floor((y - low[1]) / cell), k = Math.floor((z - low[2]) / cell); if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return hit;
    const c = i + nx * (j + ny * k); let best = band * band, T = -1, U = 0, V = 0;
    for (let q = heads[c]; q < heads[c + 1]; q++) {
      const t = list[q], a = indices[t] * 3, b = indices[t + 1] * 3, e = indices[t + 2] * 3, ax = p[a], ay = p[a + 1], az = p[a + 2], ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az, vx = p[e] - ax, vy = p[e + 1] - ay, vz = p[e + 2] - az, px = x - ax, py = y - ay, pz = z - az;
      // The nearest point of a triangle, as shares of its two sides.
      const d1 = ux * px + uy * py + uz * pz, d2 = vx * px + vy * py + vz * pz, uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, d3 = d1 - uu, d4 = d2 - uv, d5 = d1 - uv, d6 = d2 - vv; let f = 0, g = 0;
      if (d1 <= 0 && d2 <= 0) { f = 0; g = 0; } else if (d3 >= 0 && d4 <= d3) { f = 1; g = 0; } else { const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { f = d1 / (d1 - d3); g = 0; } else if (d6 >= 0 && d5 <= d6) { f = 0; g = 1; } else { const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { f = 0; g = d2 / (d2 - d6); } else { const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { g = (d4 - d3) / (d4 - d3 + d5 - d6); f = 1 - g; } else { const s = 1 / (va + vb + vc); f = vb * s; g = vc * s; } } } }
      const dx = px - ux * f - vx * g, dy = py - uy * f - vy * g, dz = pz - uz * f - vz * g, l = dx * dx + dy * dy + dz * dz; if (l < best) { best = l; T = t; U = f; V = g; }
    }
    if (T < 0) return hit;
    const a = indices[T], b = indices[T + 1], e = indices[T + 2], w = 1 - U - V; let s = 0, m = 0;
    for (let k = 0; k < 3; k++) { const n = normals[a * 3 + k] * w + normals[b * 3 + k] * U + normals[e * 3 + k] * V; hit.n[k] = n; m += n * n; s += n * ([x, y, z][k] - p[a * 3 + k] * w - p[b * 3 + k] * U - p[e * 3 + k] * V); }
    hit.d = Math.sqrt(best); hit.s = s / (Math.sqrt(m) || 1); hit.t = T; hit.u = flat[a * 2] * w + flat[b * 2] * U + flat[e * 2] * V; hit.v = flat[a * 2 + 1] * w + flat[b * 2 + 1] * U + flat[e * 2 + 1] * V; return hit;
  };
  return { find, normals, bounds: [low.map((v) => v + band), high.map((v) => v - band)] };
}

/**
 * A fallen sheet as a layer of somebody who never moves. `paint(x, y, z, n, info, u, v)` also hears where on the pattern
 * a place lies; `thick` is the cloth, `mm` its size per texel, `flip` turns its outside in.
 */
export function draped(figure, sheet, { name = "cloak", surface = "wool", triangles = 3000, thick = .005, mm = 4, reach = .013, bend = .012, bone = "hips", flip = false, paint, ...rest }) {
  if (flip) { sheet = { ...sheet, indices: sheet.indices.slice() }; for (let t = 0; t < sheet.indices.length; t += 3) [sheet.indices[t], sheet.indices[t + 1]] = [sheet.indices[t + 1], sheet.indices[t]]; }
  const { flat, places, count } = sheet, near = closest(sheet), index = new Map(), key = (u, v) => `${Math.fround(u)},${Math.fround(v)}`; for (let n = 0; n < count; n++) index.set(key(flat[n * 2], flat[n * 2 + 1]), n);
  return {
    name, surface, posed: true, open: true, cell: sheet.h, triangles, reach, bounds: near.bounds, boxed: true, weigh: rigid(figure, { [bone]: 1 }), density: () => grain(mm),
    field: (x, y, z) => { const { d, s } = near.find(x, y, z); return s > 0 ? d : d > thick ? d - thick : -Math.min(d, thick - d); },
    fine: (x, y, z) => near.find(x, y, z).s,
    paint: (x, y, z, n, info) => { const { u, v } = near.find(x, y, z); return paint(x, y, z, n, info, u, v); },
    mesh: () => fewer(sheet, near.normals, triangles, bend), settle: ([u, v]) => { const n = index.get(key(u, v)); return [places[n * 3], places[n * 3 + 1], places[n * 3 + 2]]; }, spread: ([u, v]) => [u, v, 0], ...rest,
  };
}
/** The corners that matter most, still lying in the pattern. */
function fewer({ places, indices, flat }, normals, triangles, bend) {
  const span = MeshoptSimplifier.getScale(places, 3), w = bend / span, [kept, off] = MeshoptSimplifier.simplifyWithAttributes(indices, places, 3, normals, 3, [w, w, w], null, triangles * 3, 1e6, []), name = new Map(), at = [];
  const out = Uint32Array.from(kept, (v) => { if (!name.has(v)) { name.set(v, name.size); at.push(flat[v * 2], flat[v * 2 + 1], 0); } return name.get(v); });
  return { positions: Float32Array.from(at), indices: out, error: off * span };
}
