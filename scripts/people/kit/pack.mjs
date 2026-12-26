import { gzipSync } from "node:zlib";
import { guessSpot, guessWeight, Move, unpack } from "../../../src/components/people/sculpt/unpack.ts";

/**
 * Writes a person as small as it will go. A point carries place, bones and surface; a spot is a
 * point with a place in the texture, so points along a seam are written once. The mesh is told as
 * a walk along its open edge, and every number is only the difference from a guess that the
 * reader (src/components/people/sculpt/unpack.ts) can make as well.
 */
export function pack({ header, names = [], points, corners, triangles, images }) {
  const total = points.surface.length, count = triangles.length / 3, sides = new Map(), visited = new Uint8Array(count);
  const pointAt = (t, e) => corners.point[triangles[t * 3 + e]];
  for (let t = 0; t < count; t++) for (let e = 0; e < 3; e++) { const id = pointAt(t, e) * total + pointAt(t, (e + 1) % 3); if (!sides.has(id)) sides.set(id, []); sides.get(id).push(t * 3 + e); }
  const s = { move: [], stray: [], code: [], place: planes(6), bone: planes(4), weight: planes(4), surface: [], edge: [], spot: planes(4) };
  const varint = (v) => { do { s.stray.push((v & 127) | (v > 127 ? 128 : 0)); v >>>= 7; } while (v); };
  const split = (list, c, v) => { const z = (v << 1) ^ (v >> 31); list[c * 2].push(z & 255); list[c * 2 + 1].push((z >>> 8) & 255); };

  // The same books the reader keeps, in its numbering: new points and spots are counted as they appear.
  const place = new Int32Array(total * 3), bones = new Uint8Array(total * 4), weights = new Uint8Array(total * 4), kinds = new Uint8Array(total), edges = new Uint8Array(total), uv = new Int32Array(corners.point.length * 2);
  const name = new Int32Array(total).fill(-1), list = [], spotOf = new Map();
  let known = 0, spots = 0;
  function point(from, x, y, w) {
    const v = known++, near = x < 0 ? v - 1 : x; name[from] = v; list[v] = [];
    for (let k = 0; k < 3; k++) { place[v * 3 + k] = points.positions[from * 3 + k]; split(s.place, k, place[v * 3 + k] - (x >= 0 ? place[x * 3 + k] + place[y * 3 + k] - place[w * 3 + k] : v ? place[(v - 1) * 3 + k] : 0)); }
    for (let k = 0; k < 4; k++) { bones[v * 4 + k] = points.ids[from * 4 + k]; s.bone[k].push(bones[v * 4 + k] ^ (near < 0 ? 0 : bones[near * 4 + k])); }
    for (let k = 0; k < 4; k++) { weights[v * 4 + k] = points.weights[from * 4 + k]; s.weight[k].push((weights[v * 4 + k] - (near < 0 ? 0 : guessWeight(bones, weights, near, x < 0 ? near : y, bones[v * 4 + k]))) & 255); }
    kinds[v] = points.surface[from]; s.surface.push(kinds[v] ^ (near < 0 ? 0 : kinds[near]));
    edges[v] = points.edge[from]; s.edge.push((edges[v] - (near < 0 ? 0 : edges[near])) & 255);
    return v;
  }
  const node = (x, y, w, sx, sy, prev, next) => { const e = { x, y, w, sx, sy, prev, next, open: true }; if (prev) prev.next = e; if (next) next.prev = e; stack.push(e); return e; };
  const stack = []; let gate = null, seed = 0, done = 0;
  const origin = []; // our number for a point -> the caller's
  // Which spots belong to which layer, as runs in the order they are numbered. The game never looks at it; it tells which garment something belongs to.
  const layers = [], tally = (layer) => { const name = names[layer]; if (layers.at(-1)?.[0] === name) layers.at(-1)[1]++; else layers.push([name, 1]); };
  while (done < count) {
    while (!gate && stack.length) { const e = stack.pop(); if (e.open) gate = e; }
    const g = gate; let how = Move.start, at = -1, turn = 0;
    if (g) {
      const side = (sides.get(origin[g.x] * total + origin[g.y]) ?? []).find((i) => !visited[Math.floor(i / 3)]);
      if (side === undefined) { s.move.push(Move.border); g.open = false; gate = null; continue; }
      at = Math.floor(side / 3); turn = side % 3;
    } else { while (visited[seed]) seed++; at = seed; }
    visited[at] = 1; done++;
    const from = [0, 1, 2].map((e) => pointAt(at, (e + turn) % 3)), corner = [0, 1, 2].map((e) => triangles[at * 3 + (e + turn) % 3]), isNew = [false, false, false], hint = [-1, -1, -1];
    let tri;
    if (!g) tri = from.map((p, e) => { if (name[p] >= 0) { varint(known - name[p]); return name[p]; } isNew[e] = true; varint(0); origin[known] = p; return point(p, -1); });
    else {
      const z = name[from[2]], r = g.next?.x === g.y && g.next.y === z && g.next.open, l = g.prev?.y === g.x && g.prev.x === z && g.prev.open;
      how = z < 0 ? Move.fresh : r && l ? Move.close : r ? Move.right : l ? Move.left : Move.far;
      s.move.push(how); hint[0] = g.sx; hint[1] = g.sy;
      if (how === Move.fresh) { origin[known] = from[2]; isNew[2] = true; }
      if (how === Move.far) varint(known - z);
      if (how === Move.left) hint[2] = g.prev.sx; else if (r) hint[2] = g.next.sy;
      tri = [g.x, g.y, how === Move.fresh ? point(from[2], g.x, g.y, g.w) : z];
    }
    const fresh = [false, false, false];
    const spot = corner.map((c, e) => {
      const mine = list[tri[e]], old = spotOf.get(c);
      if (old === undefined) { if (!isNew[e]) s.code.push(1); fresh[e] = true; const n = spots++; spotOf.set(c, n); mine.unshift(n); if (names.length) tally(points.layer[corners.point[c]]); return n; }
      s.code.push(old === (hint[e] < 0 ? mine[0] : hint[e]) ? 0 : mine.indexOf(old) + 2); return old;
    });
    for (let e = 0; e < 3; e++) if (fresh[e]) {
      const a = (e + 1) % 3, b = (e + 2) % 3, n = spot[e], one = !fresh[a] ? spot[a] : !fresh[b] ? spot[b] : n - 1;
      for (let k = 0; k < 2; k++) { uv[n * 2 + k] = corners.uvs[corner[e] * 2 + k]; split(s.spot, k, uv[n * 2 + k] - (!fresh[a] && !fresh[b] ? guessSpot(place, uv, tri[a], tri[b], tri[e], spot[a], spot[b], k) : one < 0 ? 0 : uv[one * 2 + k])); }
      fresh[e] = false;
    }
    const [x, y, z] = tri, [sx, sy, sz] = spot;
    if (!g) { const a = node(y, x, z, sy, sx, null, null), b = node(x, z, y, sx, sz, a, null); gate = node(z, y, x, sz, sy, b, a); continue; }
    g.open = false;
    if (how === Move.close) { g.prev.open = g.next.open = false; gate = null; } else if (how === Move.right) { g.next.open = false; gate = node(x, z, y, sx, sz, g.prev, g.next.next); } else if (how === Move.left) { g.prev.open = false; gate = node(z, y, x, sz, sy, g.prev.prev, g.next); } else { const { prev, next } = g; gate = node(z, y, x, sz, sy, node(x, z, y, sx, sz, prev, null), next); }
  }

  const info = { points: known, spots, triangles: count, moves: s.move.length, strays: s.stray.length, codes: s.code.length, box: header.box };
  const flat = Buffer.concat([s.move, s.stray, s.code, ...s.place, ...s.bone, ...s.weight, s.surface, s.edge, ...s.spot].map((bytes) => Buffer.from(bytes)));
  check(unpack(info, new Uint8Array(flat)), { points, corners, box: header.box, count });
  const parts = [gzipSync(flat, { level: 9 }), ...images], text = Buffer.from(JSON.stringify({ ...header, ...info, ...names.length && { layers }, parts: parts.map((part) => part.length) }));
  const start = Buffer.alloc(8); start.write("CLAY"); start.writeUInt32LE(text.length, 4);
  const size = (lists) => gzipSync(Buffer.concat((Array.isArray(lists[0]) ? lists : [lists]).map((bytes) => Buffer.from(bytes)))).length;
  return { file: Buffer.concat([start, text, ...parts]), sizes: { ...Object.fromEntries(Object.entries(s).map(([key, lists]) => [key, size(lists)])), header: text.length, images: images.map((image) => image.length) }, info };
}
const planes = (n) => Array.from({ length: n }, () => []);

/** Reads the mesh back and compares every corner, whatever order the triangles ended up in. */
function check(read, { points, corners, box, count }) {
  const key = (x, y, z, u, v) => `${Math.round(x)},${Math.round(y)},${Math.round(z)},${Math.round(u)},${Math.round(v)}`, wanted = new Map();
  for (let c = 0; c < corners.point.length; c++) { const p = corners.point[c] * 3; const id = key(points.positions[p], points.positions[p + 1], points.positions[p + 2], corners.uvs[c * 2], corners.uvs[c * 2 + 1]); wanted.set(id, (wanted.get(id) ?? 0) + 1); }
  let lost = 0;
  for (let c = 0; c < read.position.length / 3; c++) if (!wanted.has(key(...[0, 1, 2].map((k) => (read.position[c * 3 + k] - box.low[k]) / box.step), read.uv[c * 2] * 2048, read.uv[c * 2 + 1] * 2048))) lost++;
  if (lost || read.index.length !== count * 3) throw new Error(`The reader lost ${lost} corners`);
}
