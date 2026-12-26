import { flatten } from "./flatten.mjs";

/**
 * Unfolds a mesh into one square texture. Triangles that face roughly the same way grow into
 * charts, each chart is laid flat, and the charts are packed by their true outlines.
 */
export function unfold(mesh, { size = 1024, gutter = 4, cone = .2, pinned = [] } = {}) {
  const { positions, indices, densities, layers, next } = mesh, count = indices.length / 3;
  const normals = new Float64Array(count * 3), areas = new Float64Array(count), centers = new Float64Array(count * 3);
  for (let t = 0; t < count; t++) {
    const [a, b, c] = [indices[t * 3] * 3, indices[t * 3 + 1] * 3, indices[t * 3 + 2] * 3];
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1e-12;
    normals.set([nx / l, ny / l, nz / l], t * 3); areas[t] = l / 2;
    for (let i = 0; i < 3; i++) centers[t * 3 + i] = (positions[a + i] + positions[b + i] + positions[c + i]) / 3;
  }
  const joined = (t, e) => next[t * 3 + e];
  const world = { count, normals: calm(normals, areas, joined, count, 5), raw: normals, areas, centers, joined, layers };

  const charts = [], { pieces, rank, pins } = grow(world, cone, pinned), firm = new Set(pins.map(({ t }) => t));
  for (const first of pieces) {
    const queue = [first];
    while (queue.length) {
      const piece = queue.pop(), flat = flatten({ positions: mesh.flat ?? positions, indices }, piece, facing(piece, world), rank, piece.some((t) => firm.has(t)));
      if (!flat.bad.length) charts.push(finish(flat, piece, areas, densities));
      else if (piece.length < 24 || flat.bad.length > piece.length * EJECT) queue.push(...halve(piece, world));
      else {
        // Only the part that would not lie flat leaves, with its neighbours so it is worth a chart.
        const out = new Set(flat.bad.map((i) => piece[i])), inside = new Set(piece);
        for (const t of [...out]) for (let e = 0; e < 3; e++) { const o = joined(t, e); if (o >= 0 && inside.has(o)) out.add(o); }
        queue.push(...components(piece.filter((t) => !out.has(t)), world), ...components([...out], world));
      }
    }
  }

  let low = 0, high = 6000, placed = null;
  for (let i = 0; i < 24; i++) {
    const scale = low === 0 ? Math.sqrt(size * size * .8 / charts.reduce((s, c) => s + c.area, 0)) * .85 ** i : (low + high) / 2, tryout = pack(charts, scale, size, gutter);
    if (tryout) { if (low === 0) high = Math.min(high, scale / .85); low = scale; placed = tryout; } else high = Math.min(high, scale);
    if (low && high / low < 1.004) break;
  }
  // Split vertices where charts meet.
  const source = [], uvs = [], out = new Uint32Array(indices.length);
  charts.forEach((chart, c) => {
    const { x, y, turn } = placed[c], base = source.length;
    chart.vertices.forEach((v, i) => { const [a, b] = turned(chart, i, turn); source.push(v); uvs.push(a * low + x, b * low + y); });
    chart.tris.forEach((t, i) => { for (let e = 0; e < 3; e++) out[t * 3 + e] = base + chart.local[i * 3 + e]; });
  });
  return { indices: out, source: Uint32Array.from(source), uvs: Float32Array.from(uvs), charts: charts.length, scale: low, used: charts.reduce((s, c) => s + c.area, 0) * low * low / (size * size) };
}

/**
 * Sorts out who touches whom. Thin cloth and wire can end up with two sheets sharing an edge or a
 * point; each sheet gets vertices of its own.
 */
export function untangle({ positions, indices, layers, ...rest }) {
  const count = indices.length / 3, normals = new Float64Array(count * 3), next = new Int32Array(indices.length).fill(-1), sides = new Map();
  let n = 0; for (const v of indices) n = Math.max(n, v + 1);
  for (let t = 0; t < count; t++) {
    const p = [0, 1, 2].map((e) => indices[t * 3 + e] * 3), u = [0, 1, 2].map((c) => positions[p[1] + c] - positions[p[0] + c]), w = [0, 1, 2].map((c) => positions[p[2] + c] - positions[p[0] + c]);
    const m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...m) || 1e-12;
    normals.set(m.map((v) => v / l), t * 3);
    for (let e = 0; e < 3; e++) { const id = indices[t * 3 + e] * n + indices[t * 3 + (e + 1) % 3]; if (!sides.has(id)) sides.set(id, []); sides.get(id).push(t * 3 + e); }
  }
  const alike = (i, j) => { const a = Math.floor(i / 3) * 3, b = Math.floor(j / 3) * 3; return normals[a] * normals[b] + normals[a + 1] * normals[b + 1] + normals[a + 2] * normals[b + 2]; };
  for (const [id, mine] of sides) {
    const a = Math.floor(id / n), b = id % n, theirs = sides.get(b * n + a); if (!theirs || a > b) continue;
    // Usually one of each. With more, the flattest pairs belong together.
    const pairs = mine.flatMap((i) => theirs.map((j) => [alike(i, j), i, j])).sort((p, q) => q[0] - p[0]);
    for (const [flat, i, j] of pairs) {
      if (next[i] >= 0 || next[j] >= 0 || layers[Math.floor(i / 3)] !== layers[Math.floor(j / 3)] || flat < -.7) continue;
      next[i] = j; next[j] = i;
    }
  }
  const group = Int32Array.from(indices, (_, i) => i), root = (i) => { while (group[i] !== i) { group[i] = group[group[i]]; i = group[i]; } return i; };
  const after = (i) => (i % 3 === 2 ? i - 2 : i + 1);
  for (let i = 0; i < next.length; i++) if (next[i] >= 0) { group[root(i)] = root(after(next[i])); group[root(after(i))] = root(next[i]); }
  const name = new Map(), origin = [], out = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i++) { const r = root(i); if (!name.has(r)) { name.set(r, origin.length); origin.push(indices[i]); } out[i] = name.get(r); }
  const spread = (array, width) => { const copy = new array.constructor(origin.length * width); origin.forEach((v, i) => { for (let c = 0; c < width; c++) copy[i * width + c] = array[v * width + c]; }); return copy; };
  return { ...rest, layers, positions: spread(positions, 3), ids: spread(rest.ids, 4), weights: spread(rest.weights, 4), edges: rest.edges && spread(rest.edges, 1), flat: rest.flat && spread(rest.flat, 3), indices: out, next: next.map((i) => (i < 0 ? -1 : Math.floor(i / 3))) };
}

/** How far a calmed normal may turn from the real one, as a cosine, and the share of a piece that may fail to lie flat before the piece is halved instead. */
const LEAN = .64, EJECT = .3;
/** Normals of the shape without its folds, so a crumpled sleeve still counts as one piece of cloth. */
function calm(normals, areas, joined, count, rounds) {
  let now = Float64Array.from(normals);
  for (let round = 0; round < rounds; round++) {
    const then = new Float64Array(count * 3);
    for (let t = 0; t < count; t++) {
      let x = now[t * 3] * areas[t], y = now[t * 3 + 1] * areas[t], z = now[t * 3 + 2] * areas[t];
      for (let e = 0; e < 3; e++) { const o = joined(t, e); if (o >= 0) { x += now[o * 3] * areas[o]; y += now[o * 3 + 1] * areas[o]; z += now[o * 3 + 2] * areas[o]; } }
      let l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      // Never turn further than this from the real surface, or thin tubes would lose their sides.
      const along = x * normals[t * 3] + y * normals[t * 3 + 1] + z * normals[t * 3 + 2];
      if (along < LEAN) { const side = Math.sqrt(Math.max(1 - along * along, 1e-9)), k = Math.sqrt(1 - LEAN * LEAN) / side; x = normals[t * 3] * (LEAN - along * k) + x * k; y = normals[t * 3 + 1] * (LEAN - along * k) + y * k; z = normals[t * 3 + 2] * (LEAN - along * k) + z * k; l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; }
      then[t * 3] = x; then[t * 3 + 1] = y; then[t * 3 + 2] = z;
    }
    now = then;
  }
  return now;
}
function facing(tris, { normals, areas }) {
  const n = [0, 0, 0];
  for (const t of tris) for (let i = 0; i < 3; i++) n[i] += normals[t * 3 + i] * areas[t];
  const l = Math.hypot(...n) || 1; return n.map((v) => v / l);
}

/** Lets charts grow from their seeds, restarts them from their middles, and hands crumbs to a neighbour. */
function grow({ count, normals, raw, areas, centers, joined, layers }, limit, pinned) {
  const owner = new Int32Array(count), rank = new Int32Array(count), order = Array.from({ length: count }, (_, t) => t).sort((a, b) => areas[b] - areas[a]);
  const dot = (t, n) => normals[t * 3] * n[0] + normals[t * 3 + 1] * n[1] + normals[t * 3 + 2] * n[2];
  // Some places must stay in one piece: a pinned chart starts there and may bend further than others. One that knows
  // which way it faces keeps to that; otherwise the mean of what it has claimed could lead it round to one side.
  const pins = pinned.map((pin) => {
    let best = -1, least = 1e9;
    for (let t = 0; t < count; t++) { if (layers[t] !== pin.layer) continue; const d = Math.hypot(centers[t * 3] - pin.at[0], centers[t * 3 + 1] - pin.at[1], centers[t * 3 + 2] - pin.at[2]); if (d < least) { least = d; best = t; } }
    return { t: best, ...pin };
  });
  function round(seeds) {
    owner.fill(-1);
    const charts = [], heap = new Heap();
    let turn = 0;
    const claim = (t, c) => {
      const chart = charts[c]; owner[t] = c; rank[t] = turn++; chart.size++;
      for (let i = 0; i < 3; i++) chart.sum[i] += normals[t * 3 + i] * areas[t];
      if (!chart.pin?.facing) { const l = Math.hypot(...chart.sum) || 1; chart.normal = chart.sum.map((v) => v / l); }
      for (let e = 0; e < 3; e++) {
        const o = joined(t, e); if (o < 0 || owner[o] >= 0) continue;
        const far = Math.hypot(centers[o * 3] - chart.at[0], centers[o * 3 + 1] - chart.at[1], centers[o * 3 + 2] - chart.at[2]);
        if (chart.pin?.reach && far > chart.pin.reach || chart.pin?.skip?.(centers.subarray(o * 3, o * 3 + 3), raw.subarray(o * 3, o * 3 + 3))) continue;
        heap.push((1 - dot(o, chart.normal)) * (chart.pin ? .5 : 1) + (chart.pin?.pull ?? .35) * far, o, c);
      }
    };
    const open = (t, pin) => { charts.push({ pin, sum: [0, 0, 0], normal: pin?.facing ?? [normals[t * 3], normals[t * 3 + 1], normals[t * 3 + 2]], at: [centers[t * 3], centers[t * 3 + 1], centers[t * 3 + 2]], size: 0 }); claim(t, charts.length - 1); };
    const drain = () => { while (heap.size) { const [, t, c] = heap.pop(); if (owner[t] < 0 && dot(t, charts[c].normal) > (charts[c].pin?.cone ?? limit)) claim(t, c); } };
    for (const pin of pins) { open(pin.t, pin); drain(); }
    for (const t of seeds) if (owner[t] < 0) open(t);
    drain();
    for (const t of order) if (owner[t] < 0) { open(t); drain(); }
    return charts;
  }
  let charts = round([]);
  for (let i = 0; i < 4; i++) {
    const mass = charts.map(() => [0, 0, 0, 0]);
    for (let t = 0; t < count; t++) { const m = mass[owner[t]], a = areas[t]; m[0] += centers[t * 3] * a; m[1] += centers[t * 3 + 1] * a; m[2] += centers[t * 3 + 2] * a; m[3] += a; }
    const best = charts.map(() => [1e9, -1]);
    for (let t = 0; t < count; t++) {
      const c = owner[t], m = mass[c], d = Math.hypot(centers[t * 3] - m[0] / m[3], centers[t * 3 + 1] - m[1] / m[3], centers[t * 3 + 2] - m[2] / m[3]) + .05 * (1 - dot(t, charts[c].normal));
      if (d < best[c][0]) best[c] = [d, t];
    }
    charts = round(charts.map((chart, c) => ({ t: best[c][1], area: mass[c][3], keep: !chart.pin && chart.size > 14 })).filter(({ keep }) => keep).sort((a, b) => b.area - a.area).map(({ t }) => t));
  }
  // Crumbs join the neighbour they share the longest border with.
  for (let i = 0; i < 6; i++) {
    const size = new Map(); for (let t = 0; t < count; t++) size.set(owner[t], (size.get(owner[t]) ?? 0) + 1);
    const votes = new Map();
    for (let t = 0; t < count; t++) {
      if (size.get(owner[t]) > 16) continue;
      for (let e = 0; e < 3; e++) { const o = joined(t, e); if (o >= 0 && owner[o] !== owner[t] && dot(t, charts[owner[o]].normal) > -.15) { const id = owner[t] * 65536 + owner[o]; votes.set(id, (votes.get(id) ?? 0) + 1); } }
    }
    const best = new Map();
    for (const [id, n] of votes) { const from = Math.floor(id / 65536), to = id % 65536; if (n > (best.get(from)?.[1] ?? 0) && size.get(to) >= size.get(from)) best.set(from, [to, n]); }
    if (!best.size) break;
    for (let t = 0; t < count; t++) { const target = best.get(owner[t]); if (target && !(best.has(target[0]) && best.get(target[0])[0] === owner[t] && target[0] > owner[t])) owner[t] = target[0]; }
  }
  const members = new Map();
  for (let t = 0; t < count; t++) { if (!members.has(owner[t])) members.set(owner[t], []); members.get(owner[t]).push(t); }
  return { pieces: [...members.values()].flatMap((tris) => components(tris, { joined })), rank, pins };
}

/** Splits a set of triangles into the parts that hang together. */
function components(tris, { joined }) {
  const left = new Set(tris), out = [];
  for (const s of tris) {
    if (!left.delete(s)) continue;
    const part = [s];
    for (let i = 0; i < part.length; i++) for (let e = 0; e < 3; e++) { const o = joined(part[i], e); if (o >= 0 && left.delete(o)) part.push(o); }
    out.push(part);
  }
  return out;
}

/** Cuts a piece in two between its far ends. */
function halve(tris, { centers, joined }) {
  const inside = new Set(tris);
  const walk = (from) => {
    const far = new Map([[from, 0]]), heap = new Heap(); heap.push(0, from);
    while (heap.size) {
      const [d, t] = heap.pop(); if (d > far.get(t)) continue;
      for (let e = 0; e < 3; e++) { const o = joined(t, e); if (o < 0 || !inside.has(o)) continue; const w = d + Math.hypot(centers[o * 3] - centers[t * 3], centers[o * 3 + 1] - centers[t * 3 + 1], centers[o * 3 + 2] - centers[t * 3 + 2]) + 1e-6; if (w < (far.get(o) ?? 1e9)) { far.set(o, w); heap.push(w, o); } }
    }
    return far;
  };
  const end = (far) => { let best = -1, t = tris[0]; for (const [k, d] of far) if (d > best) { best = d; t = k; } return t; };
  const a = end(walk(tris[0])), fromA = walk(a), b = end(fromA), fromB = walk(b), one = [], two = [];
  for (const t of tris) ((fromA.get(t) ?? 1e9) <= (fromB.get(t) ?? 1e9) ? one : two).push(t);
  return two.length ? [one, two] : [one.slice(0, one.length >> 1), one.slice(one.length >> 1)];
}

/** Scales a chart by the detail it deserves and turns it so its box is smallest. */
function finish(flat, tris, areas, densities) {
  let area = 0, dense = 0; for (const t of tris) { area += areas[t]; dense += densities[t] * areas[t]; }
  const { uv, local } = flat, scale = Math.sqrt(Math.max(dense / area, 1e-4));
  let best = null;
  for (let deg = 0; deg < 90; deg += 3) {
    const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < uv.length; i += 2) { const x = uv[i] * c - uv[i + 1] * s, y = uv[i] * s + uv[i + 1] * c; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (!best || (x1 - x0) * (y1 - y0) < best.area) best = { area: (x1 - x0) * (y1 - y0), c, s, x0, y0, w: x1 - x0, h: y1 - y0 };
  }
  const out = new Float64Array(uv.length);
  for (let i = 0; i < uv.length; i += 2) { out[i] = (uv[i] * best.c - uv[i + 1] * best.s - best.x0) * scale; out[i + 1] = (uv[i] * best.s + uv[i + 1] * best.c - best.y0) * scale; }
  let sum = 0;
  for (let i = 0; i < local.length; i += 3) { const [a, b, c] = [local[i] * 2, local[i + 1] * 2, local[i + 2] * 2]; sum += Math.abs((out[b] - out[a]) * (out[c + 1] - out[a + 1]) - (out[c] - out[a]) * (out[b + 1] - out[a + 1])) / 2; }
  return { ...flat, tris, uv: out, area: sum, w: best.w * scale, h: best.h * scale };
}
/** A point of a chart after `turn` quarter turns, still in the positive quadrant. */
function turned({ uv, w, h }, i, turn) {
  const x = uv[i * 2], y = uv[i * 2 + 1];
  return turn === 0 ? [x, y] : turn === 1 ? [h - y, x] : turn === 2 ? [w - x, h - y] : [y, w - x];
}

/** Places chart outlines like puzzle pieces on a grid of 4-texel cells, largest first, lowest spot first. */
function pack(charts, scale, size, gutter) {
  const cell = 4, G = Math.floor(size / cell), words = Math.ceil(G / 32) + 1, board = new Uint32Array(G * words), placed = new Array(charts.length), g = gutter / 2;
  const order = charts.map((chart, index) => ({ chart, index })).sort((a, b) => Math.max(b.chart.w, b.chart.h) * 3 + Math.min(b.chart.w, b.chart.h) - Math.max(a.chart.w, a.chart.h) * 3 - Math.min(a.chart.w, a.chart.h));
  for (const { chart, index } of order) {
    let best = null;
    for (let turn = 0; turn < 4; turn++) {
      const mask = outline(chart, scale, turn, g, cell); if (mask.w > G || mask.h > G) continue;
      search: for (let y = 0; y + mask.h <= G; y++) {
        if (best && y + mask.h * .5 >= best.cost) break;
        for (let x = 0; x + mask.w <= G; x++) if (fits(board, words, mask, x, y)) { const cost = y + mask.h * .5; if (!best || cost < best.cost) best = { cost, x, y, turn, mask }; break search; }
      }
    }
    if (!best) return null;
    const { mask, x, y, turn } = best, shift = x & 31, w0 = x >> 5;
    for (let r = 0; r < mask.h; r++) for (let w = 0; w < mask.words; w++) { const bits = mask.rows[r * mask.words + w]; if (!bits) continue; board[(y + r) * words + w0 + w] |= bits << shift; if (shift) board[(y + r) * words + w0 + w + 1] |= bits >>> (32 - shift); }
    placed[index] = { x: x * cell + g, y: y * cell + g, turn };
  }
  return placed;
}
function fits(board, words, mask, x, y) {
  const shift = x & 31, w0 = x >> 5;
  for (let r = 0; r < mask.h; r++) for (let w = 0; w < mask.words; w++) {
    const bits = mask.rows[r * mask.words + w]; if (!bits) continue;
    if (board[(y + r) * words + w0 + w] & (bits << shift)) return false;
    if (shift && board[(y + r) * words + w0 + w + 1] & (bits >>> (32 - shift))) return false;
  }
  return true;
}
function outline(chart, scale, turn, g, cell) {
  const flip = turn & 1, w = Math.ceil(((flip ? chart.h : chart.w) * scale + g * 2) / cell), h = Math.ceil(((flip ? chart.w : chart.h) * scale + g * 2) / cell), words = Math.ceil(w / 32), rows = new Uint32Array(h * words);
  const mark = (x, y) => { if (x >= 0 && y >= 0 && x < w && y < h) rows[y * words + (x >> 5)] |= 1 << (x & 31); };
  const spots = new Float64Array(chart.uv.length); for (let i = 0; i < spots.length / 2; i++) { const [a, b] = turned(chart, i, turn); spots[i * 2] = a * scale + g; spots[i * 2 + 1] = b * scale + g; }
  for (let i = 0; i < chart.local.length; i += 3) {
    const p = [0, 1, 2].map((e) => [spots[chart.local[i + e] * 2], spots[chart.local[i + e] * 2 + 1]]);
    for (let e = 0; e < 3; e++) {
      const [ax, ay] = p[e], [bx, by] = p[(e + 1) % 3], steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 2) + 1;
      for (let s = 0; s <= steps; s++) { const x = ax + (bx - ax) * s / steps, y = ay + (by - ay) * s / steps; for (let v = Math.floor((y - g) / cell); v <= Math.floor((y + g) / cell); v++) for (let u = Math.floor((x - g) / cell); u <= Math.floor((x + g) / cell); u++) mark(u, v); }
    }
    const d = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]); if (Math.abs(d) < 60) continue;
    for (let v = Math.floor(Math.min(p[0][1], p[1][1], p[2][1]) / cell); v <= Math.max(p[0][1], p[1][1], p[2][1]) / cell; v++) for (let u = Math.floor(Math.min(p[0][0], p[1][0], p[2][0]) / cell); u <= Math.max(p[0][0], p[1][0], p[2][0]) / cell; u++) {
      const px = (u + .5) * cell - p[0][0], py = (v + .5) * cell - p[0][1], s = (px * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * py) / d, t = ((p[1][0] - p[0][0]) * py - px * (p[1][1] - p[0][1])) / d;
      if (s >= 0 && t >= 0 && s + t <= 1) mark(u, v);
    }
  }
  return { w, h, words, rows };
}

class Heap {
  items = [];
  get size() { return this.items.length; }
  push(...item) {
    const a = this.items; let i = a.length; a.push(item);
    while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop() {
    const a = this.items, first = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return first;
  }
}
