/**
 * Clay. A field is (x, y, z) => signed distance in metres, negative inside. Everything a person is
 * made of is one such function, so shapes can be added, carved, thickened and wrinkled freely.
 * The soft minimum, ellipsoid, rounded box and round cone follow Inigo Quilez (https://iquilezles.org, MIT licence).
 */
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** A soft hump: 1 at the centre, 0 from `width` outwards. */
export const hump = (v, center, width) => { const t = 1 - ((v - center) / width) ** 2; return t > 0 ? t * t : 0; };

/** The smaller or the larger of two distances, rounded off over `k` metres where they meet. */
export function smin(a, b, k) { const h = k - Math.abs(a - b); return h > 0 ? Math.min(a, b) - h * h * .25 / k : Math.min(a, b); }
export function smax(a, b, k) { const h = k - Math.abs(a - b); return h > 0 ? Math.max(a, b) + h * h * .25 / k : Math.max(a, b); }

export const blend = (k, ...fields) => (x, y, z) => { let d = fields[0](x, y, z); for (let i = 1; i < fields.length; i++) d = smin(d, fields[i](x, y, z), k); return d; };
export const carve = (k, solid, ...tools) => (x, y, z) => { let d = solid(x, y, z); for (let i = 0; i < tools.length; i++) d = smax(d, -tools[i](x, y, z), k); return d; };
/** The left half decides, the right half copies. */
export const mirrored = (field) => (x, y, z) => field(Math.abs(x), y, z);
/** Skips the work far from a shape. `margin` must exceed every blend radius the shape takes part in. */
export const bounded = (field, [cx, cy, cz], radius, margin = .04) => (x, y, z) => {
  const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - radius;
  return d > margin ? d : field(x, y, z);
};

export const ellipsoid = ([cx, cy, cz], [rx, ry, rz]) => {
  const least = Math.min(rx, ry, rz);
  return (x, y, z) => {
    const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
    const k = Math.sqrt(a * a + b * b + c * c);
    if (k < 1e-3) return -least;
    const g = Math.sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2);
    return k * (k - 1) / g;
  };
};
export const box = ([cx, cy, cz], [hx, hy, hz], round = 0) => (x, y, z) => {
  const a = Math.abs(x - cx) - hx + round, b = Math.abs(y - cy) - hy + round, c = Math.abs(z - cz) - hz + round;
  const o = Math.sqrt(Math.max(a, 0) ** 2 + Math.max(b, 0) ** 2 + Math.max(c, 0) ** 2);
  return o + Math.min(Math.max(a, b, c), 0) - round;
};
/** Half space; the normal points out of the solid. */
export const plane = ([nx, ny, nz], [px, py, pz]) => {
  const l = Math.hypot(nx, ny, nz);
  const a = nx / l, b = ny / l, c = nz / l, w = a * px + b * py + c * pz;
  return (x, y, z) => a * x + b * y + c * z - w;
};
/** Two balls and the cone that touches both: the clay sausage most of a body starts from. */
export function roundCone([ax, ay, az], [bx, by, bz], ra, rb = ra) {
  const ux = bx - ax, uy = by - ay, uz = bz - az;
  const l2 = ux * ux + uy * uy + uz * uz, rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2, sr = Math.sign(rr) * rr * rr;
  return (x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az;
    const h = px * ux + py * uy + pz * uz, k = h - l2;
    const qx = px * l2 - ux * h, qy = py * l2 - uy * h, qz = pz * l2 - uz * h;
    const x2 = qx * qx + qy * qy + qz * qz, y2 = h * h * l2, z2 = k * k * l2, s = sr * x2;
    if (Math.sign(k) * a2 * z2 > s) return Math.sqrt(x2 + z2) * il2 - rb;
    if (Math.sign(h) * a2 * y2 < s) return Math.sqrt(x2 + y2) * il2 - ra;
    return (Math.sqrt(x2 * a2 * il2) + h * rr) * il2 - ra;
  };
}

/** Monotone cubic through rows whose first number is the coordinate, so a profile never overshoots. */
export function profile(rows, samples = 96) {
  const sorted = [...rows].sort((a, b) => a[0] - b[0]);
  const width = sorted[0].length - 1, from = sorted[0][0], to = sorted.at(-1)[0];
  const table = new Float64Array((samples + 1) * width);
  for (let c = 0; c < width; c++) {
    const n = sorted.length;
    const xs = sorted.map((row) => row[0]), ys = sorted.map((row) => row[c + 1]);
    const slope = xs.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / (x - xs[i]));
    const tangent = ys.map((_, i) => {
      if (i === 0) return slope[0];
      if (i === n - 1) return slope[n - 2];
      return slope[i - 1] * slope[i] <= 0 ? 0 : 2 / (1 / slope[i - 1] + 1 / slope[i]);
    });
    for (let s = 0; s <= samples; s++) {
      const x = mix(from, to, s / samples);
      let i = 0;
      while (i < n - 2 && x > xs[i + 1]) i++;
      const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h;
      table[s * width + c] = (1 + 2 * t) * (1 - t) ** 2 * ys[i] + t * (1 - t) ** 2 * h * tangent[i] + t * t * (3 - 2 * t) * ys[i + 1] + t * t * (t - 1) * h * tangent[i + 1];
    }
  }
  const scale = samples / (to - from);
  return {
    from, to, width, table,
    /** Reads one column. Cubic B-spline lookups keep even the shading of a profile smooth. */
    at(x, c = 0) {
      const s = clamp((x - from) * scale, 0, samples - 1e-6), i = s | 0, f = s - i, g = 1 - f;
      const b = table[i * width + c], d = table[(i + 1) * width + c];
      const a = i > 0 ? table[(i - 1) * width + c] : 2 * b - d, e = i < samples - 1 ? table[(i + 2) * width + c] : 2 * d - b;
      return (g * g * g * a + (3 * f * f * f - 6 * f * f + 4) * b + (3 * g * g * g - 6 * g * g + 4) * d + f * f * f * e) / 6;
    },
    slope(x, c = 0) {
      const s = clamp((x - from) * scale, 0, samples - 1e-6), i = s | 0, f = s - i, g = 1 - f;
      const b = table[i * width + c], d = table[(i + 1) * width + c];
      const a = i > 0 ? table[(i - 1) * width + c] : 2 * b - d, e = i < samples - 1 ? table[(i + 2) * width + c] : 2 * d - b;
      return (-g * g * a + (3 * f * f - 4 * f) * b + (-3 * g * g + 4 * g) * d + f * f * e) * .5 * scale;
    },
  };
}
/**
 * A tube along y whose oval changes on the way. Rows: [y, half width, front z, back z, squareness].
 * This is how torsos and limbs get true measurements instead of guesses. The ends stay open caps.
 */
export function loft(rows, { cap = .02, centerX = null } = {}) {
  const shape = profile(rows.map(([y, w, front, back, n = 2]) => [y, w, (front - back) / 2, (front + back) / 2, n]));
  const shift = centerX && profile(centerX);
  const top = shape.to, bottom = shape.from;
  return (x, y, z) => {
    const v = clamp(y, bottom, top);
    const rx = shape.at(v, 0), rz = shape.at(v, 1), n = shape.at(v, 3);
    const a = (shift ? x - shift.at(v) : x) / rx, b = (z - shape.at(v, 2)) / rz;
    const aa = Math.abs(a), ab = Math.abs(b);
    let k, gx, gz;
    if (n < 2.02) { k = Math.sqrt(aa * aa + ab * ab) || 1e-6; gx = aa / k / rx; gz = ab / k / rz; } else {
      k = Math.pow(Math.pow(aa, n) + Math.pow(ab, n), 1 / n) || 1e-6;
      gx = Math.pow(aa / k, n - 1) / rx; gz = Math.pow(ab / k, n - 1) / rz;
    }
    const gy = gx * aa * shape.slope(v, 0) + gz * (ab * shape.slope(v, 1) + Math.sign(b) * shape.slope(v, 2));
    const g = Math.sqrt(gx * gx + gz * gz + gy * gy);
    const d = Math.max((k - 1) / Math.max(g, 1e-6), -Math.min(rx, rz));
    return smax(d, Math.max(y - top, bottom - y), cap);
  };
}

/** Evaluates a field in another frame. `m` is the inverse of a rigid matrix, column-major as in three. */
export function inFrame(m, field) {
  const [a, b, c, , d, e, f, , g, h, i, , j, k, l] = m;
  return (x, y, z) => field(a * x + d * y + g * z + j, b * x + e * y + h * z + k, c * x + f * y + i * z + l);
}

/* ---------- noise ---------- */
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const corner = (h, x, y, z) => { const u = (h & 8) ? y : x, v = (h & 4) ? z : (h & 8) ? x : y; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
/** Gradient noise, roughly -1 to 1. */
export function noise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = mix(corner(hash(xi, yi, zi), fx, fy, fz), corner(hash(xi + 1, yi, zi), fx - 1, fy, fz), u);
  const b = mix(corner(hash(xi, yi + 1, zi), fx, fy - 1, fz), corner(hash(xi + 1, yi + 1, zi), fx - 1, fy - 1, fz), u);
  const c = mix(corner(hash(xi, yi, zi + 1), fx, fy, fz - 1), corner(hash(xi + 1, yi, zi + 1), fx - 1, fy, fz - 1), u);
  const d = mix(corner(hash(xi, yi + 1, zi + 1), fx, fy - 1, fz - 1), corner(hash(xi + 1, yi + 1, zi + 1), fx - 1, fy - 1, fz - 1), u);
  return mix(mix(a, b, v), mix(c, d, v), w);
}
export const fbm = (x, y, z, octaves = 3) => { let sum = 0, amp = .5; for (let i = 0; i < octaves; i++) { sum += amp * noise(x, y, z); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.9; amp *= .5; } return sum; };
/** Distance to the nearest of a cloud of points, for pores, stubble and grain. */
export function cells(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let best = 9;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const h = hash(xi + i, yi + j, zi + k);
    const dx = xi + i + (h & 1023) / 1023 - x, dy = yi + j + ((h >> 10) & 1023) / 1023 - y, dz = zi + k + ((h >> 20) & 1023) / 1023 - z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
/** Repeatable random numbers. */
export function dice(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- colour ---------- */
/** "#rrggbb" to [r, g, b] in 0..1, still sRGB: painting happens in the space eyes judge in. */
export const color = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export const tint = (a, b, t) => { a[0] += (b[0] - a[0]) * t; a[1] += (b[1] - a[1]) * t; a[2] += (b[2] - a[2]) * t; return a; };
export const shade = (a, k) => { a[0] *= k; a[1] *= k; a[2] *= k; return a; };
