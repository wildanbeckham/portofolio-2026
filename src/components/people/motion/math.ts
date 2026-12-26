/** Small numeric helpers for people in motion. Rotations live in flat arrays, so a frame allocates nothing. */
export const TAU = Math.PI * 2;
export const clamp = (value: number, low = 0, high = 1) => value < low ? low : value > high ? high : value;
export const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
/** 0 to 1 with soft ends while x runs from a to b. */
export function ramp(x: number, a = 0, b = 1) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
/** Rises to 1 and falls again while x runs from a to b. */
export function bump(x: number, a = 0, b = 1) {
  const t = clamp((x - a) / (b - a));
  return 16 * t * t * (1 - t) * (1 - t);
}
/** Cosine that takes whole turns instead of radians: 1 at 0, -1 at .5. */
export const turnWave = (turns: number) => Math.cos(turns * TAU);
export const wrap = (angle: number) => angle - TAU * Math.round(angle / TAU);
/** Math.hypot, but one the engine can inline: the built-in one puts every number in a box first. */
export const hypot = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);
/** The smaller of two numbers, without a corner where they cross. */
export const softMin = (a: number, b: number, soft: number) => (a + b - Math.sqrt((a - b) * (a - b) + soft * soft)) / 2;

/** Repeatable randomness, so a person with the same seed always behaves the same. */
export function createRandom(seed: number) {
  let state = Math.imul(Math.round(seed * 8191) + 77, 0x9e3779b1) | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Exact step of a damped spring that pulls x to zero, so any dt is stable: x = a x + b v, v = c x + d v. */
export type Decay = { a: number; b: number; c: number; d: number };
export const createDecay = (): Decay => ({ a: 0, b: 0, c: 0, d: 0 });
export function setDecay(out: Decay, frequency: number, damping: number, dt: number) {
  const pull = damping * frequency;
  const swing = frequency * Math.sqrt(Math.max(1 - damping * damping, 1e-6));
  const fade = Math.exp(-pull * dt);
  const cos = Math.cos(swing * dt);
  const sin = Math.sin(swing * dt) / swing;
  out.a = fade * (cos + pull * sin);
  out.b = fade * sin;
  out.c = -fade * frequency * frequency * sin;
  out.d = fade * (cos - pull * sin);
  return out;
}
/** A number that follows a target like a weight on a spring. */
export type Follower = { value: number; speed: number };
export const createFollower = (value = 0): Follower => ({ value, speed: 0 });
export function follow(item: Follower, target: number, decay: Decay) {
  const gap = item.value - target;
  const speed = item.speed;
  item.value = target + decay.a * gap + decay.b * speed;
  item.speed = decay.c * gap + decay.d * speed;
  return item.value;
}
export function hold(item: Follower, value: number) {
  item.value = value;
  item.speed = 0;
}

export type Floats = Float64Array;

/** Same order as THREE.Euler "XYZ": z first, then y, then x. */
export function euler(out: Floats, o: number, x: number, y: number, z: number) {
  const c1 = Math.cos(x / 2); const s1 = Math.sin(x / 2);
  const c2 = Math.cos(y / 2); const s2 = Math.sin(y / 2);
  const c3 = Math.cos(z / 2); const s3 = Math.sin(z / 2);
  out[o] = s1 * c2 * c3 + c1 * s2 * s3;
  out[o + 1] = c1 * s2 * c3 - s1 * c2 * s3;
  out[o + 2] = c1 * c2 * s3 + s1 * s2 * c3;
  out[o + 3] = c1 * c2 * c3 - s1 * s2 * s3;
}
/** out = a b, and out may be a or b itself. */
export function multiply(out: Floats, o: number, a: Floats, i: number, b: Floats, j: number) {
  const ax = a[i]; const ay = a[i + 1]; const az = a[i + 2]; const aw = a[i + 3];
  const bx = b[j]; const by = b[j + 1]; const bz = b[j + 2]; const bw = b[j + 3];
  out[o] = ax * bw + aw * bx + ay * bz - az * by;
  out[o + 1] = ay * bw + aw * by + az * bx - ax * bz;
  out[o + 2] = az * bw + aw * bz + ax * by - ay * bx;
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** out = (a undone) b: b seen from a. */
export function relative(out: Floats, o: number, a: Floats, i: number, b: Floats, j: number) {
  const ax = -a[i]; const ay = -a[i + 1]; const az = -a[i + 2]; const aw = a[i + 3];
  const bx = b[j]; const by = b[j + 1]; const bz = b[j + 2]; const bw = b[j + 3];
  out[o] = ax * bw + aw * bx + ay * bz - az * by;
  out[o + 1] = ay * bw + aw * by + az * bx - ax * bz;
  out[o + 2] = az * bw + aw * bz + ax * by - ay * bx;
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
export function normalize(q: Floats, i: number) {
  const scale = 1 / Math.sqrt(q[i] * q[i] + q[i + 1] * q[i + 1] + q[i + 2] * q[i + 2] + q[i + 3] * q[i + 3]);
  q[i] *= scale; q[i + 1] *= scale; q[i + 2] *= scale; q[i + 3] *= scale;
}
/** Straight blend along the short way, which is close enough to a slerp for the turns a body makes. */
export function blend(out: Floats, o: number, a: Floats, i: number, b: Floats, j: number, amount: number) {
  const sign = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -amount : amount;
  for (let k = 0; k < 4; k++) out[o + k] = a[i + k] * (1 - amount) + b[j + k] * sign;
  normalize(out, o);
}
/** Turn the vector (x, y, z) by a rotation. */
export function rotate(out: Floats, o: number, q: Floats, i: number, x: number, y: number, z: number) {
  const qx = q[i]; const qy = q[i + 1]; const qz = q[i + 2]; const qw = q[i + 3];
  const tx = 2 * (qy * z - qz * y); const ty = 2 * (qz * x - qx * z); const tz = 2 * (qx * y - qy * x);
  out[o] = x + qw * tx + qy * tz - qz * ty;
  out[o + 1] = y + qw * ty + qz * tx - qx * tz;
  out[o + 2] = z + qw * tz + qx * ty - qy * tx;
}
/** The same, but the other way round: bring a vector into the rotated frame. */
export function unrotate(out: Floats, o: number, q: Floats, i: number, x: number, y: number, z: number) {
  const qx = -q[i]; const qy = -q[i + 1]; const qz = -q[i + 2]; const qw = q[i + 3];
  const tx = 2 * (qy * z - qz * y); const ty = 2 * (qz * x - qx * z); const tz = 2 * (qx * y - qy * x);
  out[o] = x + qw * tx + qy * tz - qz * ty;
  out[o + 1] = y + qw * ty + qz * tx - qx * tz;
  out[o + 2] = z + qw * tz + qx * ty - qy * tx;
}
/** Turn the vector that lies at o by a rotation. Without loose numbers to hand over there is nothing to box. */
export function spin(v: Floats, o: number, q: Floats, i: number) {
  const x = v[o]; const y = v[o + 1]; const z = v[o + 2];
  const qx = q[i]; const qy = q[i + 1]; const qz = q[i + 2]; const qw = q[i + 3];
  const tx = 2 * (qy * z - qz * y); const ty = 2 * (qz * x - qx * z); const tz = 2 * (qx * y - qy * x);
  v[o] = x + qw * tx + qy * tz - qz * ty;
  v[o + 1] = y + qw * ty + qz * tx - qx * tz;
  v[o + 2] = z + qw * tz + qx * ty - qy * tx;
}
/** Rotation whose y and z axes point along two perpendicular unit vectors, found in `axes` at y and z. */
export function fromAxes(out: Floats, o: number, axes: Floats, y: number, z: number) {
  const yx = axes[y]; const yy = axes[y + 1]; const yz = axes[y + 2];
  const zx = axes[z]; const zy = axes[z + 1]; const zz = axes[z + 2];
  const xx = yy * zz - yz * zy; const xy = yz * zx - yx * zz; const xz = yx * zy - yy * zx;
  const trace = xx + yy + zz;
  if (trace > 0) {
    const s = .5 / Math.sqrt(trace + 1);
    out[o] = (yz - zy) * s; out[o + 1] = (zx - xz) * s; out[o + 2] = (xy - yx) * s; out[o + 3] = .25 / s;
  } else if (xx > yy && xx > zz) {
    const s = 2 * Math.sqrt(1 + xx - yy - zz);
    out[o] = .25 * s; out[o + 1] = (yx + xy) / s; out[o + 2] = (zx + xz) / s; out[o + 3] = (yz - zy) / s;
  } else if (yy > zz) {
    const s = 2 * Math.sqrt(1 + yy - xx - zz);
    out[o] = (yx + xy) / s; out[o + 1] = .25 * s; out[o + 2] = (zy + yz) / s; out[o + 3] = (zx - xz) / s;
  } else {
    const s = 2 * Math.sqrt(1 + zz - xx - yy);
    out[o] = (zx + xz) / s; out[o + 1] = (zy + yz) / s; out[o + 2] = .25 * s; out[o + 3] = (xy - yx) / s;
  }
}
/** The turn from b to a as axis times angle. */
export function difference(out: Floats, o: number, a: Floats, i: number, b: Floats, j: number) {
  const ax = a[i]; const ay = a[i + 1]; const az = a[i + 2]; const aw = a[i + 3];
  const bx = -b[j]; const by = -b[j + 1]; const bz = -b[j + 2]; const bw = b[j + 3];
  let x = ax * bw + aw * bx + ay * bz - az * by;
  let y = ay * bw + aw * by + az * bx - ax * bz;
  let z = az * bw + aw * bz + ax * by - ay * bx;
  let w = aw * bw - ax * bx - ay * by - az * bz;
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const size = Math.sqrt(x * x + y * y + z * z);
  const scale = size < 1e-9 ? 2 : 2 * Math.atan2(size, w) / size;
  out[o] = x * scale; out[o + 1] = y * scale; out[o + 2] = z * scale;
}
/** Turn q in place by an axis times angle, as seen from its parent. */
export function nudge(q: Floats, i: number, x: number, y: number, z: number) {
  const angle = Math.sqrt(x * x + y * y + z * z);
  if (angle < 1e-7) return;
  const scale = Math.sin(angle / 2) / angle;
  const ax = x * scale; const ay = y * scale; const az = z * scale; const aw = Math.cos(angle / 2);
  const bx = q[i]; const by = q[i + 1]; const bz = q[i + 2]; const bw = q[i + 3];
  q[i] = ax * bw + aw * bx + ay * bz - az * by;
  q[i + 1] = ay * bw + aw * by + az * bx - ax * bz;
  q[i + 2] = az * bw + aw * bz + ax * by - ay * bx;
  q[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
