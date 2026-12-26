import * as THREE from "three";
import { clamp, mix, smax } from "./sdf.mjs";
import { curve } from "./hair.mjs";

/**
 * Shapes that are made, not grown: blades, poles, boxes, rings. A part is { field, mesh, box }: the distance to it, a
 * few exact triangles, and the box around both. The triangles give crisp outlines for little, the field gives the
 * finer relief that is baked into the texture. All in metres, in the frame of whatever bone the part will hang on.
 */
const SPARE = .003;
/** A part from a field and its triangles. `grow` is how far the field stands out of them at most. */
export function part(field, mesh, grow = SPARE) {
  const low = [0, 1, 2].map((c) => Math.min(...mesh.positions.map((p) => p[c])) - grow), high = [0, 1, 2].map((c) => Math.max(...mesh.positions.map((p) => p[c])) + grow);
  return { field, mesh, box: [low, high] };
}
/** Several parts as one. */
export const join = (...parts) => { const list = parts.flat().filter(Boolean); return { field: assembly(...list.map(({ field, box }) => [field, box])), mesh: together(...list.map(({ mesh }) => mesh)), box: around(...list.map(({ box }) => box)) }; };
/** The same part somewhere else: `turn` are angles around x, y and z as in THREE.Euler, then it moves to `at`. */
export function placed({ field, mesh }, { at = [0, 0, 0], turn = [0, 0, 0], size = 1 } = {}) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(size, size, size)), e = m.elements, i = m.clone().invert().elements;
  return part((x, y, z) => field(i[0] * x + i[4] * y + i[8] * z + i[12], i[1] * x + i[5] * y + i[9] * z + i[13], i[2] * x + i[6] * y + i[10] * z + i[14]) * size,
    moved(mesh, (x, y, z) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]));
}
/** A part with more detail in its field than in its triangles: `carve(d, x, y, z)` returns the new distance. */
export const refined = ({ field, mesh, box }, carve) => ({ field: (x, y, z) => carve(field(x, y, z), x, y, z), mesh, box });

/** Turned on a lathe around `axis`: rows of [along, radius]. `sides` triangles around, `round` softens its edges. */
export function turned(rows, { axis = "y", at = [0, 0, 0], sides = 10, round = .0006, turn = 0 } = {}) {
  const shape = lathe(rows.map(([y, r]) => [y, Math.max(r, 0)])), swap = { x: (x, y, z) => [y, x, z], y: (x, y, z) => [x, y, z], z: (x, y, z) => [x, z, y] }[axis];
  return part((x, y, z) => { const p = swap(x - at[0], y - at[1], z - at[2]); return shape(p[0], p[1], p[2]) - round; }, moved(lathed(rows, sides, turn), (x, y, z) => { const p = swap(x, y, z); return [p[0] + at[0], p[1] + at[1], p[2] + at[2]]; }));
}
/** A bar of four sides along `axis`: stations of [along, half width, half height, side shift, up shift]. `x` bars are wide in z and high in y, `z` bars wide in x and high in y, `y` bars wide in x and high in z. */
export function beam(stations, { axis = "z", round = .0009 } = {}) {
  const to = { x: (s, a, b) => [s, b, a], y: (s, a, b) => [a, s, b], z: (s, a, b) => [a, b, s] }[axis], from = { x: (x, y, z) => [x, z, y], y: (x, y, z) => [y, x, z], z: (x, y, z) => [z, x, y] }[axis];
  const rows = stations.map(([s, a, b, u = 0, v = 0]) => [s, a, b, u, v]), first = rows[0][0], last = rows.at(-1)[0];
  const field = (x, y, z) => {
    const [s, a, b] = from(x, y, z); let i = 0; while (i < rows.length - 2 && s > rows[i + 1][0]) i++;
    const t = clamp((s - rows[i][0]) / (rows[i + 1][0] - rows[i][0] || 1), 0, 1), at = (n) => mix(rows[i][n], rows[i + 1][n], t);
    const p = Math.abs(a - at(3)) - at(1) + round, q = Math.abs(b - at(4)) - at(2) + round, r = Math.max(first - s, s - last) + round;
    return Math.hypot(Math.max(p, 0), Math.max(q, 0), Math.max(r, 0)) + Math.min(Math.max(p, q, r), 0) - round;
  };
  return part(field, skinned(rows.map(([s, a, b, u, v]) => [[u + a, v + b], [u + a, v - b], [u - a, v - b], [u - a, v + b]].map(([p, q]) => to(s, p, q)))));
}
/** A bent rod: points of [x, y, z, radius], `sides` around, `stations` along (a number, or places from 0 to 1). The part also has `rod`, see `rod`. */
export function bent(points, { sides = 6, stations = points.length * 2, steps, grow = SPARE } = {}) { const line = rod(points, { steps }); return { ...part(line, rodMesh(line, sides, stations), grow), rod: line }; }
/**
 * A strap or ribbon along points [x, y, z]: `wide` is half its width (a number, or a function of the place from 0 to 1),
 * `thick` half its thickness, `across` the direction its width points in (it is squared to the path by itself).
 */
export function ribbon(points, { wide = .01, thick = .0014, across = [0, 1, 0], stations = points.length * 2, steps, wavy = 0 } = {}) {
  const line = rod(points.map((p) => [...p.slice(0, 3), 0]), { steps }), half = typeof wide === "function" ? wide : () => wide, unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const frame = (t) => { const a = line.at(Math.max(t - .02, 0)), b = line.at(Math.min(t + .02, 1)), d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), n = unit(cross(d, across)); return [cross(n, d), n]; };
  const list = Array.isArray(stations) ? stations : Array.from({ length: stations + 1 }, (_, i) => i / stations), most = Math.max(...list.map(half));
  const mesh = skinned(list.map((t) => { const p = line.at(t), [a, n] = frame(t), w = half(t); return [[w, thick], [w, -thick], [-w, -thick], [-w, thick]].map(([i, j]) => [0, 1, 2].map((c) => p[c] + a[c] * i + n[c] * j)); }));
  return { ...part((x, y, z) => {
    const far = line(x, y, z); if (far > most + .02) return far - most;
    const { off, t, s } = line.near(x, y, z), [a] = frame(t), i = off[0] * a[0] + off[1] * a[1] + off[2] * a[2];
    return smax(Math.abs(i) - half(t), Math.sqrt(Math.max(far * far - i * i, 0)) - thick - wavy * Math.sin(s * 160) * .5, .0005);
  }, mesh, SPARE + wavy), line };
}
/**
 * A flat plate with an outline of points [u, v], thick from w = `low` to `high`. `place` says which way it lies: "x" has
 * its face towards +x (u = z, v = y), "z" towards +z (u = x, v = y), "y" upwards (u = x, v = z). `bulge(u, v)` lifts it.
 */
export function cut(points, low, high, { place = "z", bevel = .0008, bulge = null } = {}) {
  const to = { x: (u, v, w) => [w, v, u], y: (u, v, w) => [u, w, v], z: (u, v, w) => [u, v, w] }[place], from = { x: (x, y, z) => [z, y, x], y: (x, y, z) => [x, z, y], z: (x, y, z) => [x, y, z] }[place], shape = outline(points), lift = bulge ?? (() => 0);
  return part((x, y, z) => { const [u, v, w] = from(x, y, z), h = w - lift(u, v); return smax(shape(u, v), Math.max(low - h, h - high), bevel); }, plateMesh(points, low, high, { place: (u, v, w) => to(u, v, w + lift(u, v)) }));
}

/* ---------- fields ---------- */
/** Distance to a closed outline of points [u, v], negative inside. */
export function outline(points) {
  const n = points.length, edges = points.map(([ax, ay], i) => { const [bx, by] = points[(i + 1) % n], ux = bx - ax, uy = by - ay; return [ax, ay, ux, uy, 1 / (ux * ux + uy * uy || 1), by]; });
  return (u, v) => {
    let best = 1e9, inside = false;
    for (let i = 0; i < n; i++) {
      const [ax, ay, ux, uy, l, by] = edges[i], px = u - ax, py = v - ay, t = clamp((px * ux + py * uy) * l, 0, 1), dx = px - ux * t, dy = py - uy * t, d = dx * dx + dy * dy;
      if (d < best) best = d;
      if ((ay > v) !== (by > v) && u < ax + ux * (v - ay) / uy) inside = !inside;
    }
    return inside ? -Math.sqrt(best) : Math.sqrt(best);
  };
}
/** Distance to a solid turned around y: rows of [height, radius], crisp where rows share a height. */
export function lathe(rows, { x = 0, z = 0 } = {}) {
  const shape = outline([[-.05, rows[0][0]], ...rows.map(([y, r]) => [r, y]), [-.05, rows.at(-1)[0]]]);
  return (px, y, pz) => shape(Math.hypot(px - x, pz - z), y);
}
/** Distance to a regular polygon of `sides` around the origin, `r` from the middle to a side. A flat side faces +v. */
export const polygon = (sides, r) => { const part = Math.PI * 2 / sides, corner = r * Math.tan(part / 2); return (u, v) => { const a = Math.atan2(u, v), b = a - part * Math.round(a / part), l = Math.hypot(u, v), h = l * Math.cos(b) - r, s = Math.abs(l * Math.sin(b)) - corner; return h > 0 && s > 0 ? Math.hypot(h, s) : h; }; };
/** Turns a distance in a plane into a slab: `plan` is that distance, `rise` how far off the middle of the slab. */
export const slab = (plan, rise, half, soft = .001) => smax(plan, Math.abs(rise) - half, soft);

/**
 * A bent rod: wire, staff, branch, limb of a bow. `points` are [x, y, z, radius], joined by a smooth curve. The
 * field is the distance to it; `near(x, y, z)` tells more: { d, t, a, s } with t from 0 to 1 along it, a the angle
 * around it and s the metres from its start.
 */
export function rod(points, { steps = Math.max((points.length - 1) * 5, 6), flat = 1 } = {}) {
  const at = curve(points), list = Array.from({ length: steps + 1 }, (_, i) => at(i / steps)), runs = [0];
  const parts = list.slice(1).map((b, i) => { const a = list[i], u = [0, 1, 2].map((c) => b[c] - a[c]), l = Math.hypot(...u) || 1e-9; runs.push(runs[i] + l); return { a, u, l2: 1 / (l * l), ra: a[3], rb: b[3], l }; });
  // A frame carried along the rod without twisting, so that grain and winding run true.
  const frames = []; let side = null;
  for (const { u, l } of parts) { const d = u.map((v) => v / l), from = side ?? (Math.abs(d[1]) < .9 ? [0, 1, 0] : [0, 0, 1]), k = from[0] * d[0] + from[1] * d[1] + from[2] * d[2], s = from.map((v, c) => v - k * d[c]), n = Math.hypot(...s); side = s.map((v) => v / n); frames.push([side, [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]]]); }
  const middle = list[steps >> 1], wide = Math.max(...list.map((p) => Math.hypot(p[0] - middle[0], p[1] - middle[1], p[2] - middle[2]) + p[3]));
  let hit = 0, along = 0;
  const field = (x, y, z) => {
    const far = Math.hypot(x - middle[0], y - middle[1], z - middle[2]) - wide; if (far > .08) return far;
    let best = 1e9;
    for (let i = 0; i < parts.length; i++) {
      const { a, u, l2, ra, rb } = parts[i], px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * u[0] + py * u[1] + pz * u[2]) * l2, 0, 1), dx = px - u[0] * t, dy = py - u[1] * t, dz = pz - u[2] * t;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - ra - (rb - ra) * t; if (d < best) { best = d; hit = i; along = t; }
    }
    return best * flat;
  };
  field.near = (x, y, z) => {
    const d = field(x, y, z), { a, u, l } = parts[hit], [s, b] = frames[hit], p = [x - a[0] - u[0] * along, y - a[1] - u[1] * along, z - a[2] - u[2] * along];
    return { d, off: p, t: (hit + along) / parts.length, s: runs[hit] + l * along, a: Math.atan2(p[0] * b[0] + p[1] * b[1] + p[2] * b[2], p[0] * s[0] + p[1] * s[1] + p[2] * s[2]) };
  };
  field.at = at; field.long = runs.at(-1); field.frame = (t) => frames[Math.min(Math.round(t * parts.length), parts.length - 1)];
  field.box = (grow = SPARE) => [[0, 1, 2].map((c) => Math.min(...list.map((p) => p[c] - p[3])) - grow), [0, 1, 2].map((c) => Math.max(...list.map((p) => p[c] + p[3])) + grow)];
  return field;
}
/** Smallest distance of several fields, each asked only where its box is near. Parts are [field, [low, high]]. */
export function assembly(...parts) {
  return (x, y, z) => {
    let d = 1e9;
    for (const [field, [a, b]] of parts) {
      const out = Math.hypot(Math.max(a[0] - x, x - b[0], 0), Math.max(a[1] - y, y - b[1], 0), Math.max(a[2] - z, z - b[2], 0));
      if (out >= d) continue;
      const e = out > .03 ? out : field(x, y, z); if (e < d) d = e;
    }
    return d;
  };
}
/** A box around several boxes. */
export const around = (...boxes) => [[0, 1, 2].map((c) => Math.min(...boxes.map((b) => b[0][c]))), [0, 1, 2].map((c) => Math.max(...boxes.map((b) => b[1][c])))];

/* ---------- triangles ---------- */
/**
 * Joins rings of equally many points [x, y, z] into a skin; `caps` closes both ends with a fan, `closed: false` leaves
 * each ring open, as in a sheet of cloth. Rings may shrink to a point.
 */
export function skinned(rings, { closed = true, caps = true } = {}) {
  const n = rings[0].length, positions = rings.flat(), indices = [], turns = closed ? n : n - 1;
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < turns; i++) { const a = r * n + i, b = r * n + (i + 1) % n; indices.push(a, b, b + n, a, b + n, a + n); }
  if (closed && caps) for (const r of [0, rings.length - 1]) {
    const middle = positions.length; positions.push([0, 1, 2].map((c) => rings[r].reduce((s, p) => s + p[c], 0) / n));
    for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; indices.push(...(r ? [a, b, middle] : [b, a, middle])); }
  }
  return tidy({ positions, indices });
}
/** Several meshes as one. */
export function together(...meshes) {
  const positions = [], indices = [];
  for (const mesh of meshes) { const base = positions.length; positions.push(...mesh.positions); indices.push(...mesh.indices.map((i) => i + base)); }
  return { positions, indices };
}
/** Moves every point of a mesh; one that comes out mirrored is turned outside again. */
export const moved = (mesh, move) => tidy({ positions: mesh.positions.map(([x, y, z]) => move(x, y, z)), indices: mesh.indices });
/** Points in one place become one, triangles without area go, and everything faces outwards. */
export function tidy({ positions, indices }) {
  const known = new Map(), places = [], to = positions.map((p) => { const id = p.map((v) => Math.round(v * 2e5)).join(); if (!known.has(id)) { known.set(id, places.length); places.push(p); } return known.get(id); });
  const list = []; let volume = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [to[indices[i]], to[indices[i + 1]], to[indices[i + 2]]]; if (a === b || b === c || a === c) continue;
    const [p, q, r] = [places[a], places[b], places[c]]; volume += p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
    list.push(a, b, c);
  }
  if (volume < 0) for (let i = 0; i < list.length; i += 3) [list[i], list[i + 1]] = [list[i + 1], list[i]];
  return { positions: places, indices: list };
}
/** A ring of `sides` points around the y axis at height y; `rx` and `rz` half its width and depth. */
export const ring = (y, rx, rz = rx, sides = 8, turn = 0) => Array.from({ length: sides }, (_, i) => { const a = (i + turn) / sides * Math.PI * 2; return [Math.sin(a) * rx, y, Math.cos(a) * rz]; });
/** The skin of a lathe from the same rows. Sides are set a little out, so the flats and the corners share the error. */
export const lathed = (rows, sides = 10, turn = 0) => { const k = 1 / Math.cos(Math.PI / sides) ** .5; return skinned(rows.map(([y, r]) => ring(y, Math.max(r, 0) * k, undefined, sides, turn))); };
/** The skin of a rod: `sides` around, `stations` along it, evenly spread or a list of places from 0 to 1. */
export function rodMesh(rod, sides = 6, stations = 10) {
  const list = Array.isArray(stations) ? stations : Array.from({ length: stations + 1 }, (_, i) => i / stations);
  return skinned(list.map((t) => { const [x, y, z, r] = rod.at(t), [s, b] = rod.frame(t), k = r / Math.cos(Math.PI / sides) ** .5; return Array.from({ length: sides }, (_, i) => { const a = i / sides * Math.PI * 2, c = Math.cos(a) * k, d = Math.sin(a) * k; return [x + s[0] * c + b[0] * d, y + s[1] * c + b[1] * d, z + s[2] * c + b[2] * d]; }); }));
}
/** The skin of a flat plate with this outline of points [u, v], from w = `low` to `high`. `place` puts [u, v, w] where it belongs. */
export function plateMesh(points, low, high, { place = (u, v, w) => [u, v, w] } = {}) {
  const n = points.length, turn = Math.sign(points.reduce((s, p, i) => { const q = points[(i + 1) % n]; return s + p[0] * q[1] - p[1] * q[0]; }, 0));
  const positions = [low, high].flatMap((w) => points.map(([u, v]) => place(u, v, w))), indices = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; indices.push(i, j, j + n, i, j + n, i + n); }
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(points.map(([u, v]) => new THREE.Vector2(u, v)), [])) {
    const s = (points[b][0] - points[a][0]) * (points[c][1] - points[a][1]) - (points[c][0] - points[a][0]) * (points[b][1] - points[a][1]), [p, q] = s * turn > 0 ? [b, c] : [c, b];
    indices.push(a, q, p, n + a, n + p, n + q);
  }
  return tidy({ positions, indices });
}
/**
 * A board that bends: rows of [v, half width] from one end to the other, `columns` points across, thick from `low` to
 * `high` above `lift(u, v)`. It lies in x and y and faces +z. For shields, book covers, saddles. The part also has
 * `plan(u, v)`, the distance to its outline seen from the front.
 */
export function board(rows, low, high, { columns = 5, lift = () => 0, soft = .0015, slope = .9, dense = 1 } = {}) {
  const dots = []; // the outline, smoothed through the rows
  const half = curve(rows.map(([v, w]) => [v, w, 0, 0])), steps = (rows.length - 1) * 4 * dense;
  for (let i = 0; i <= steps; i++) { const [v, w] = half(i / steps); dots.push([Math.max(w, .0004), v]); }
  const plan = outline([...dots, ...dots.map(([w, v]) => [-w, v]).reverse()]);
  const across = (w) => Array.from({ length: columns }, (_, i) => (i / (columns - 1) * 2 - 1) * w);
  const mesh = skinned(rows.map(([v, w]) => [...across(w).map((u) => [u, v, high + lift(u, v)]), ...across(w).reverse().map((u) => [u, v, low + lift(u, v)])]));
  return { ...part((x, y, z) => { const h = z - lift(x, y); return smax(plan(x, y), Math.max(low - h, h - high), soft) * slope; }, mesh), plan, lift };
}
/** A band that runs around the outline of a board: `wide` metres of it from the edge inwards, from `low` to `high`, over the edge by `over`. */
export function rim({ plan, lift }, rows, low, high, { wide = .014, over = .003, stations = 26, slope = .9 } = {}) {
  const half = curve(rows.map(([v, w]) => [v, w, 0, 0])), ringOf = (grow) => { const side = Array.from({ length: stations / 2 + 1 }, (_, i) => { const [v, w] = half(i / (stations / 2)); return [Math.max(w, 0), v]; }); return [...side, ...side.slice(1, -1).map(([w, v]) => [-w, v]).reverse()].map((p, i, all) => { const a = all[(i + all.length - 1) % all.length], b = all[(i + 1) % all.length], x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1, s = Math.sign(all.reduce((sum, q, j) => { const r = all[(j + 1) % all.length]; return sum + q[0] * r[1] - q[1] * r[0]; }, 0)); return [p[0] + x / l * grow * s, p[1] + y / l * grow * s]; }); };
  const out = ringOf(over), inside = ringOf(-wide), at = ([u, v], w) => [u, v, w + lift(u, v)];
  const rings = [out.map((p) => at(p, high)), inside.map((p) => at(p, high)), inside.map((p) => at(p, low)), out.map((p) => at(p, low)), out.map((p) => at(p, high))];
  return part((x, y, z) => { const h = z - lift(x, y), d = plan(x, y); return smax(Math.max(d - over, -wide - d), Math.max(low - h, h - high), .0018) * slope; }, skinned(rings, { caps: false }));
}
/** A star or sun with `points` rays: a raised plate from z = 0 to `high`, highest in the middle, `r` to the tips, `inner` of that between them. */
export function star(r, { points = 8, inner = .46, high = .006, low = -.002, turn = 0 } = {}) {
  const tips = Array.from({ length: points * 2 }, (_, i) => { const a = i / (points * 2) * Math.PI * 2 + turn, k = i % 2 ? r * inner : r; return [Math.sin(a) * k, Math.cos(a) * k]; }), shape = outline(tips);
  const top = (x, y) => high * clamp(1 - Math.hypot(x, y) / r, 0, 1) + .0012 + clamp(-shape(x, y) * .55, 0, .004); // every ray is a little roof
  return part((x, y, z) => smax(shape(x, y), Math.max(low - z, z - top(x, y)) * .8, .0006), skinned([tips.map(([x, y]) => [x, y, low]), tips.map(([x, y]) => [x, y, .0014]), Array.from({ length: points * 2 }, () => [0, 0, high + .0052])]));
}
/** A soft-cornered block along y, such as a bag: stations of [y, half width in x, half depth in z, x shift, z shift], corners cut off by `corner`. */
export function block(stations, { corner = .014, round = .004, caps = true } = {}) {
  const first = stations[0][0], last = stations.at(-1)[0];
  const field = (x, y, z) => {
    let i = 0; while (i < stations.length - 2 && y > stations[i + 1][0]) i++;
    const t = clamp((y - stations[i][0]) / (stations[i + 1][0] - stations[i][0] || 1), 0, 1), at = (n) => mix(stations[i][n] ?? 0, stations[i + 1][n] ?? 0, t), c = Math.min(corner, at(1) * .8, at(2) * .8);
    const p = Math.abs(x - at(3)) - at(1) + c, q = Math.abs(z - at(4)) - at(2) + c, side = Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - c;
    return smax(side, Math.max(first - y, y - last), round);
  };
  return part(field, skinned(stations.map(([y, a, b, u = 0, v = 0]) => { const c = Math.min(corner, a * .8, b * .8) * .72; return [[a - c, b], [a, b - c], [a, c - b], [a - c, -b], [c - a, -b], [-a, c - b], [-a, b - c], [c - a, b]].map(([x, z]) => [x + u, y, z + v]); }), { caps }));
}
