import { clamp, mix, smooth } from "./sdf.mjs";

/** Marks which triangle owns each texel. Texels just outside a chart borrow from its nearest edge. */
export function rasterize({ indices, uvs }, size, owner, bary, gutter = 2.2) {
  owner.fill(-1);
  const near = new Float32Array(size * size).fill(1e9);
  for (let t = 0; t < indices.length / 3; t++) {
    const p = [0, 1, 2].map((e) => [uvs[indices[t * 3 + e] * 2], uvs[indices[t * 3 + e] * 2 + 1]]);
    const x0 = Math.max(Math.floor(Math.min(p[0][0], p[1][0], p[2][0]) - gutter), 0), x1 = Math.min(Math.ceil(Math.max(p[0][0], p[1][0], p[2][0]) + gutter), size - 1);
    const y0 = Math.max(Math.floor(Math.min(p[0][1], p[1][1], p[2][1]) - gutter), 0), y1 = Math.min(Math.ceil(Math.max(p[0][1], p[1][1], p[2][1]) + gutter), size - 1);
    const d = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]);
    if (Math.abs(d) < 1e-9) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5, py = y + .5;
      let b = ((px - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (py - p[0][1])) / d;
      let c = ((p[1][0] - p[0][0]) * (py - p[0][1]) - (px - p[0][0]) * (p[1][1] - p[0][1])) / d;
      let a = 1 - b - c, distance = 0;
      if (a < 0 || b < 0 || c < 0) {
        // Closest point on the outline.
        let best = 1e9;
        for (let e = 0; e < 3; e++) {
          const q = p[e], r = p[(e + 1) % 3], ux = r[0] - q[0], uy = r[1] - q[1], s = clamp(((px - q[0]) * ux + (py - q[1]) * uy) / (ux * ux + uy * uy || 1), 0, 1);
          const l = Math.hypot(px - q[0] - ux * s, py - q[1] - uy * s);
          if (l < best) { best = l; const w = [0, 0, 0]; w[e] = 1 - s; w[(e + 1) % 3] = s; [a, b, c] = w; }
        }
        distance = best;
      }
      if (distance > gutter) continue;
      const i = y * size + x;
      if (distance >= near[i]) continue;
      near[i] = distance; owner[i] = t; bary[i * 2] = b; bary[i * 2 + 1] = c;
    }
  }
}

/** How many metres of each triangle go to one texel. */
export function texelsOf({ positions, uvs, spread }, indices) {
  const p = spread(positions), side = (a, b, k) => p[b * 3 + k] - p[a * 3 + k];
  return Float32Array.from({ length: indices.length / 3 }, (_, t) => {
    const [a, b, c] = indices.subarray(t * 3, t * 3 + 3), u = [0, 1, 2].map((k) => side(a, b, k)), v = [0, 1, 2].map((k) => side(a, c, k));
    const real = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]), flat = Math.abs((uvs[b * 2] - uvs[a * 2]) * (uvs[c * 2 + 1] - uvs[a * 2 + 1]) - (uvs[c * 2] - uvs[a * 2]) * (uvs[b * 2 + 1] - uvs[a * 2 + 1]));
    return Math.min(Math.sqrt(real / Math.max(flat, 1e-3)), .005);
  });
}

const rays = Array.from({ length: 48 }, (_, i) => { const z = Math.sqrt(1 - (i + .5) / 48), r = Math.sqrt(1 - z * z), a = i * 2.39996; return [r * Math.cos(a), r * Math.sin(a), z]; });

/**
 * Walks from every texel of the low mesh to the true surface of the sculpt and writes down what is
 * there: its normal as seen from the smooth one of the mesh, how much sky it sees, and its colour.
 * A statue is met in the bind pose, but sees the sky from where that place has gone: `scene.posed` holds the same
 * mesh in its stance, and the grid belongs to that. What does not swing takes its light from `scene.calm`, the grid
 * without braids, capes and whatever is held.
 */
export function bakeRows(figure, scene, from, to) {
  const { size, positions, normals, grain, indices, layerOf, owner, bary, color, bump, grid, posed } = scene;
  const [nx, ny, nz] = grid.size; let volume = grid.values;
  const solid = (x, y, z) => {
    const u = clamp((x - grid.origin[0]) / grid.cell, 0, nx - 1.001), v = clamp((y - grid.origin[1]) / grid.cell, 0, ny - 1.001), w = clamp((z - grid.origin[2]) / grid.cell, 0, nz - 1.001);
    const i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, c = w - k, n = i + nx * (j + ny * k), m = n + nx * ny;
    const s = (volume[n] * (1 - a) + volume[n + 1] * a) * (1 - b) + (volume[n + nx] * (1 - a) + volume[n + nx + 1] * a) * b;
    const t = (volume[m] * (1 - a) + volume[m + 1] * a) * (1 - b) + (volume[m + nx] * (1 - a) + volume[m + nx + 1] * a) * b;
    return s * (1 - c) + t * c;
  };
  const step = Math.ceil(48 / scene.rays);
  for (let y = from; y < to; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, t = owner[i];
    if (t < 0) continue;
    // The slope is measured across a whole texel. Measured in one point, every crease that runs askew would turn into a saw.
    const layer = figure.layers[layerOf[t]], eps = Math.max(layer.eps ?? .0008, scene.texel[t] * .5), calm = scene.calm && !(scene.swinging.get(layer.name) > .5) ? layer : null;
    volume = calm ? scene.calm : grid.values;
    const fine = layer.hull ?? layer.fine ?? layer.field; // a sheet counts as solid here, or its rim would land on the far side
    const ia = indices[t * 3], ib = indices[t * 3 + 1], ic = indices[t * 3 + 2], b = bary[i * 2], c = bary[i * 2 + 1], a = 1 - b - c;
    const lerp = (array, k) => array[ia * 3 + k] * a + array[ib * 3 + k] * b + array[ic * 3 + k] * c;
    let nxv = lerp(normals, 0), nyv = lerp(normals, 1), nzv = lerp(normals, 2);
    const nl = Math.hypot(nxv, nyv, nzv) || 1; nxv /= nl; nyv /= nl; nzv /= nl;
    let px = lerp(positions, 0), py = lerp(positions, 1), pz = lerp(positions, 2);
    // Slide along the shading normal until the sculpt's own surface is met.
    let moved = 0;
    const reach = layer.reach ?? .007;
    for (let s = 0; s < 6; s++) {
      const d = fine(px, py, pz);
      if (Math.abs(d) < 4e-5) break;
      const next = clamp(moved - d * .9, -reach, reach);
      px += nxv * (next - moved); py += nyv * (next - moved); pz += nzv * (next - moved); moved = next;
    }
    let gx = fine(px + eps, py, pz) - fine(px - eps, py, pz), gy = fine(px, py + eps, pz) - fine(px, py - eps, pz), gz = fine(px, py, pz + eps) - fine(px, py, pz - eps);
    const gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl;
    // Where shapes melt together the field is flatter than a real distance; without this it would pass for a crease.
    const slope = clamp(gl / (2 * eps), .3, 1.2), rest = Math.min(fine(px, py, pz), 0);
    // Along a thin rim the smooth normal of the mesh looks far away from the sculpt's own, further than a normal map
    // can bend. There the two meet half way; a hard limit would leave a rash of speckles.
    const trust = smooth(0, .45, gx * nxv + gy * nyv + gz * nzv);
    if (trust < 1) { gx = mix(nxv, gx, trust); gy = mix(nyv, gy, trust); gz = mix(nzv, gz, trust); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; }

    // The frame the shader will build again: one axis along the grain, one across it.
    let Bx = lerp(grain, 0), By = lerp(grain, 1), Bz = lerp(grain, 2);
    const up = Bx * nxv + By * nyv + Bz * nzv; Bx -= up * nxv; By -= up * nyv; Bz -= up * nzv;
    const bl = Math.hypot(Bx, By, Bz) || 1; Bx /= bl; By /= bl; Bz /= bl;
    let mu = gx * (By * nzv - Bz * nyv) + gy * (Bz * nxv - Bx * nzv) + gz * (Bx * nyv - By * nxv), mv = gx * Bx + gy * By + gz * Bz;
    const out = Math.max(gx * nxv + gy * nyv + gz * nzv, .02), ml = Math.hypot(mu, mv, out); mu /= ml; mv /= ml;
    // Where this place is in the stance, and which way it looks there.
    let sx = px, sy = py, sz = pz, wx = gx, wy = gy, wz = gz;
    if (posed) {
      let ax = lerp(posed.normals, 0), ay = lerp(posed.normals, 1), az = lerp(posed.normals, 2); const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
      let bx = lerp(posed.grain, 0), by = lerp(posed.grain, 1), bz = lerp(posed.grain, 2); const lift = bx * ax + by * ay + bz * az; bx -= lift * ax; by -= lift * ay; bz -= lift * az; const bn = Math.hypot(bx, by, bz) || 1; bx /= bn; by /= bn; bz /= bn;
      wx = (by * az - bz * ay) * mu + bx * mv + ax * out / ml; wy = (bz * ax - bx * az) * mu + by * mv + ay * out / ml; wz = (bx * ay - by * ax) * mu + bz * mv + az * out / ml;
      sx = lerp(posed.positions, 0) + ax * moved; sy = lerp(posed.positions, 1) + ay * moved; sz = lerp(posed.positions, 2) + az * moved;
    }

    /* occlusion: exact close by, a coarse grid further out */
    let near = 0, weight = 0;
    for (const [h, w] of tapes) {
      const d = posed && h > .01 ? solid(sx + wx * h, sy + wy * h, sz + wz * h) / h : (figure.solid(px + gx * h, py + gy * h, pz + gz * h, !!layer.posed, calm) - rest) / (h * Math.min(slope, 1));
      near += w * clamp(d, 0, 1); weight += w;
    }
    near /= weight;
    const turn = ((x * 73856093) ^ (y * 19349663)) & 1023, cs = Math.cos(turn), sn = Math.sin(turn);
    const hx = Math.abs(wy) < .9 ? 0 : 1, hy = 1 - hx; // any axis not along the normal
    let ox = hy * wz, oy = -hx * wz, oz = hx * wy - hy * wx; const ol = Math.hypot(ox, oy, oz); ox /= ol; oy /= ol; oz /= ol;
    const qx = wy * oz - wz * oy, qy = wz * ox - wx * oz, qz = wx * oy - wy * ox;
    let sky = 0, cast = 0;
    for (let r = 0; r < 48; r += step) {
      const [rx, ry, rz] = rays[r], u = rx * cs - ry * sn, v = rx * sn + ry * cs;
      const dx = ox * u + qx * v + wx * rz, dy = oy * u + qy * v + wy * rz, dz = oz * u + qz * v + wz * rz;
      let l = posed ? .02 : .014, open = 1;
      while (l < .34) { const d = solid(sx + dx * l, sy + dy * l, sz + dz * l); if (d < .0015) { open = .55 * clamp(l / .34, 0, 1); break; } l += Math.max(d, .007); }
      sky += open; cast++;
    }
    // What a plate or a fold covers still shows when the body bends, so nothing is ever quite black.
    const seen = Math.max(near ** .85 * (sky / cast), posed ? .12 : .16 + .24 * figure.opens(px, py, pz)), light = layer.lit?.(px, py, pz, seen) ?? seen; // `lit` for what is hidden here and seen in the game, such as closed lids and teeth
    const probe = { hollow: clamp(1 - (fine(px + gx * .003, py + gy * .003, pz + gz * .003) - rest) / (.003 * slope), 0, 1), edge: clamp((fine(px - gx * .0025, py - gy * .0025, pz - gz * .0025) - rest) / (.0025 * slope) + 1, 0, 1), light, there: [sx, sy, sz], facing: [wx, wy, wz] }; // the last two: where this place is in a statue's stance, and which way it looks
    const paint = layer.paint(px, py, pz, [gx, gy, gz], probe);
    for (let n = 0; n < 3; n++) color[i * 3 + n] = clamp(paint[n], 0, 1) * 255 + .5;
    bump[i * 3] = clamp(mu * .5 + .5, 0, 1) * 255 + .5; bump[i * 3 + 1] = clamp(mv * .5 + .5, 0, 1) * 255 + .5; bump[i * 3 + 2] = clamp(light, 0, 1) * 255 + .5;
  }
}
/** How much sky each point of a hand-modelled part sees, straight from the clay. `calm` leaves out what swings. */
export function soak(figure, positions, normals, calm = null) {
  const out = new Float32Array(positions.length / 3);
  for (let i = 0; i < out.length; i++) {
    const [px, py, pz] = positions.subarray(i * 3, i * 3 + 3), [nx, ny, nz] = normals.subarray(i * 3, i * 3 + 3);
    let near = 0;
    for (const h of [.006, .012, .024]) near += clamp(figure.solid(px + nx * h, py + ny * h, pz + nz * h, false, calm) / h, 0, 1) / 3;
    let ox = Math.abs(ny) < .9 ? nz : 0, oy = Math.abs(ny) < .9 ? 0 : -nz, oz = Math.abs(ny) < .9 ? -nx : ny; const ol = Math.hypot(ox, oy, oz); ox /= ol; oy /= ol; oz /= ol;
    const qx = ny * oz - nz * oy, qy = nz * ox - nx * oz, qz = nx * oy - ny * ox;
    let sky = 0;
    for (const [u, v, w] of rays) {
      const dx = ox * u + qx * v + nx * w, dy = oy * u + qy * v + ny * w, dz = oz * u + qz * v + nz * w;
      let l = .01, open = 1;
      while (l < .3) { const d = figure.solid(px + dx * l, py + dy * l, pz + dz * l, false, calm); if (d < .001) { open = .5 * l / .3; break; } l += Math.max(d, .005); }
      sky += open;
    }
    out[i] = clamp(near ** .8 * (sky / rays.length), 0, 1);
  }
  return out;
}

const tapes = [[.0025, .8], [.006, 1], [.013, 1], [.026, .8]];

/**
 * Takes the grain out of the light map without letting it run across an edge. On polished surfaces, where
 * `plain` says so, thin dark specks go as well: metal shows every one of them.
 */
export function calmLight(bump, owner, size, plain) {
  const from = Uint8Array.from({ length: size * size }, (_, i) => bump[i * 3 + 2]), raw = from.slice(), near = [];
  for (let y = 3; y < size - 3; y++) for (let x = 3; x < size - 3; x++) {
    const i = y * size + x; if (owner[i] < 0 || !plain(owner[i])) continue;
    near.length = 0;
    for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) { const j = i + v * size + u; if (owner[j] >= 0) near.push(raw[j]); }
    from[i] = near.sort((a, b) => a - b)[near.length >> 1];
  }
  for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
    const i = y * size + x; if (owner[i] < 0) continue;
    let sum = 0, weight = 0;
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
      const j = i + v * size + u; if (!(owner[j] >= 0)) continue;
      const w = Math.max(1 - Math.abs(from[j] - from[i]) / 46, 0) * (3 - Math.max(Math.abs(u), Math.abs(v))); sum += w * from[j]; weight += w;
    }
    bump[i * 3 + 2] = sum / weight + .5;
  }
}

/** Fills the space between charts from their borders, so smaller mips do not pick up foreign colours. */
export function dilate(image, owner, size, channels = 3) {
  let level = { size, data: Float32Array.from(image), solid: Uint8Array.from(owner, (t) => (t < 0 ? 0 : 1)) };
  const levels = [level];
  while (level.size > 1) {
    const s = level.size >> 1, data = new Float32Array(s * s * channels), solid = new Uint8Array(s * s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      let n = 0;
      for (let k = 0; k < 4; k++) { const j = (y * 2 + (k >> 1)) * level.size + x * 2 + (k & 1); if (level.solid[j]) { n++; for (let c = 0; c < channels; c++) data[(y * s + x) * channels + c] += level.data[j * channels + c]; } }
      if (n) { solid[y * s + x] = 1; for (let c = 0; c < channels; c++) data[(y * s + x) * channels + c] /= n; }
    }
    level = { size: s, data, solid }; levels.push(level);
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const fine = levels[l], rough = levels[l + 1], s = rough.size, at = (x, y, c) => rough.data[(clamp(y, 0, s - 1) * s + clamp(x, 0, s - 1)) * channels + c];
    for (let y = 0; y < fine.size; y++) for (let x = 0; x < fine.size; x++) {
      const i = y * fine.size + x; if (fine.solid[i]) continue;
      // Blended from the four nearest, so the filler is soft and costs next to nothing to store.
      const u = x >> 1, v = y >> 1, du = x & 1 ? 1 : -1, dv = y & 1 ? 1 : -1;
      for (let c = 0; c < channels; c++) fine.data[i * channels + c] = .5625 * at(u, v, c) + .1875 * (at(u + du, v, c) + at(u, v + dv, c)) + .0625 * at(u + du, v + dv, c);
    }
  }
  return Uint8Array.from(levels[0].data, (v) => v + .5);
}
