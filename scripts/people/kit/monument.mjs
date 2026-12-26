import * as THREE from "three";
import { box, clamp, color, dice, fbm, loft, mix, noise, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { grain, neckHole } from "./cloth.mjs";
import { asItLies, strike } from "./stance.mjs";
import { rigid } from "./weigh.mjs";
import { hoodDown } from "./wayfarer.mjs";

/** The visitor in stone: how he stands, the cloak cut from the same block, the slab under his feet, and what two hundred years of rain did to it. */

const V = (x, y, z) => new THREE.Vector3(x, y, z), up = V(0, 1, 0);
const axes = (x, y, z) => new THREE.Matrix4().makeBasis(x, y, z);
/** Turns a bone until it has these axes in the world. Everything above it has to be in place. */
function turnTo(bone, basis) {
  bone.parent.updateWorldMatrix(true, false);
  const above = new THREE.Quaternion(); bone.parent.matrixWorld.decompose(V(), above, V());
  bone.quaternion.copy(above.invert().multiply(new THREE.Quaternion().setFromRotationMatrix(basis)));
}
/** Two bones that end at `target`, the joint between them pushed towards `pole`. `knee`: it folds backwards. Returns the directions. */
function limb(person, [upper, lower, end], target, pole, knee = false) {
  const u = person.bone(upper), l = person.bone(lower), e = person.bone(end); u.updateWorldMatrix(true, false);
  const from = u.getWorldPosition(V()), a = l.position.length(), b = e.position.length(), way = target.clone().sub(from), far = Math.min(way.length(), (a + b) * .9985); way.normalize();
  const along = (a * a + far * far - b * b) / (2 * far), aside = pole.clone().addScaledVector(way, -pole.dot(way)).normalize(), joint = from.clone().addScaledVector(way, along).addScaledVector(aside, Math.sqrt(Math.max(a * a - along * along, 0)));
  const one = joint.clone().sub(from).normalize(), two = from.clone().addScaledVector(way, far).sub(joint).normalize(), front = two.clone().addScaledVector(one, -one.dot(two)).normalize().multiplyScalar(knee ? -1 : 1);
  const x = V().crossVectors(one.clone().negate(), front).normalize();
  turnTo(u, axes(x, one.clone().negate(), front)); turnTo(l, axes(x, two.clone().negate(), V().crossVectors(x, two.clone().negate())));
  return { x, two };
}
/** Lays a hand: `fingers` where they point, `palm` where the palm looks. The forearm turns along with it as far as it can. */
function hand(person, side, wrist, pole, fingers, palm, { curl = .3, thumb = .2, share = .6 } = {}) {
  const s = side === "L" ? -1 : 1, { x, two } = limb(person, [`upperArm${side}`, `lowerArm${side}`, `hand${side}`], wrist, pole);
  const y = fingers.clone().normalize().negate(), px = palm.clone().addScaledVector(y, -palm.dot(y)).normalize().multiplyScalar(s), z = V().crossVectors(px, y).normalize();
  const down = two.clone().negate(), rest = V().crossVectors(x, down), aim = z.clone().addScaledVector(down, -z.dot(down)).normalize(), angle = Math.atan2(V().crossVectors(rest, aim).dot(down), rest.dot(aim)) * share;
  const front = rest.clone().applyAxisAngle(down, angle);
  turnTo(person.bone(`lowerArm${side}`), axes(V().crossVectors(down, front), down, front)); turnTo(person.bone(`hand${side}`), axes(px, y, z));
  person.bone(`fingers${side}`).rotation.set(0, 0, s * curl); person.bone(`thumb${side}`).rotation.set(.27 * thumb, s * .37 * thumb, s * (.1 + .36 * thumb));
}

/** Height of the slab he stands on. */
export const slabTop = .058;
/**
 * Weight on his right leg, the other knee loose; the chest open, the chin a little up, eyes over the swamp towards whoever
 * comes along the path. The laptop lies in the crook of his left arm like a book he has just looked up from.
 */
export function standing(person) {
  const { bone, unit } = person, turn = (name, x, y, z) => bone(name).rotation.set(x, y, z);
  for (const name of person.order) if (!name.includes(".")) bone(name).rotation.set(0, 0, 0);
  bone("hips").position.set(-.022 * unit, .938 * unit + slabTop, -.012 * unit);
  turn("hips", .015, .05, -.055); turn("spine", -.03, .02, .045); turn("chest", -.05, .04, .045); turn("neck", .03, .1, -.02); turn("head", -.02, .2, -.045);
  const ground = .085 * unit + slabTop;
  limb(person, ["upperLegR", "lowerLegR", "footR"], V(-.098 * unit, ground, -.035 * unit), V(-.12, 0, 1), true);
  limb(person, ["upperLegL", "lowerLegL", "footL"], V(.132 * unit, ground, .062 * unit), V(.3, 0, 1), true);
  for (const [name, yaw] of [["footR", -.16], ["footL", .42]]) turnTo(bone(name), new THREE.Matrix4().makeRotationY(yaw));
  // The laptop first, then the hands that hold it.
  const yaw = .72, z = V(Math.sin(yaw), 0, Math.cos(yaw)), tilt = new THREE.Quaternion().setFromUnitVectors(up, V(.05, 1, .09).normalize()), high = up.clone().applyQuaternion(tilt); z.applyQuaternion(tilt);
  const x = V().crossVectors(high, z), middle = V(.138, 1.108, .272).multiplyScalar(unit).add(V(0, slabTop, 0)), on = (u, h, w) => middle.clone().addScaledVector(x, u * unit).addScaledVector(high, h * unit).addScaledVector(z, w * unit);
  hand(person, "L", on(.085, -.03, -.02), V(.7, -.5, -.6), V().addScaledVector(x, -1).addScaledVector(z, .12), high, { curl: .22, thumb: 0 });
  hand(person, "R", on(-.145, .052, -.07), V(-.75, -.6, -.35), V().addScaledVector(x, .93).addScaledVector(z, .32).addScaledVector(high, -.2), high.clone().negate(), { curl: .2, thumb: .3 });
  const held = bone("heldL"), palm = bone("handL"); palm.updateWorldMatrix(true, false);
  const place = new THREE.Matrix4().makeBasis(x, high, z).setPosition(middle), local = palm.matrixWorld.clone().invert().multiply(place); local.decompose(held.position, held.quaternion, V());
}

/**
 * A shape gone over with a wet thumb: sampled on a grid and blurred by `by` metres. Thin tips go round, narrow gaps close,
 * buckles and creases vanish, which is how cloth and carved hair lie.
 */
export function soften(field, [low, high], { by = .003, cell = by * .75 } = {}) {
  const from = low.map((v) => v - 3 * by), [nx, ny, nz] = high.map((v, k) => Math.ceil((v + 3 * by - from[k]) / cell) + 3), reach = Math.ceil(2.4 * by / cell), taps = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-(((i - reach) * cell / by) ** 2) / 2)), sum = taps.reduce((a, b) => a + b);
  let data = new Float32Array(nx * ny * nz), other = new Float32Array(data.length);
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let h = 0; h < nx; h++) data[i++] = field(from[0] + h * cell, from[1] + j * cell, from[2] + k * cell);
  for (const [step, n] of [[1, nx], [nx, ny], [nx * ny, nz]]) {
    for (let i = 0; i < data.length; i++) { const at = Math.floor(i / step) % n; let v = 0; for (let t = -reach; t <= reach; t++) v += taps[t + reach] * data[i + (clamp(at + t, 0, n - 1) - at) * step]; other[i] = v / sum; }
    [data, other] = [other, data];
  }
  const w = (f) => [.5 * (.5 - f) ** 2, .75 - f * f, .5 * (.5 + f) ** 2];
  return (x, y, z) => {
    const px = clamp((x - from[0]) / cell, 1, nx - 2.001), py = clamp((y - from[1]) / cell, 1, ny - 2.001), pz = clamp((z - from[2]) / cell, 1, nz - 2.001), i = Math.round(px), j = Math.round(py), k = Math.round(pz), a = w(px - i), b = w(py - j), c = w(pz - k); let v = 0;
    for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) { const o = ((k + r - 1) * ny + j + q - 1) * nx + i; v += c[r] * b[q] * (a[0] * data[o - 1] + a[1] * data[o] + a[2] * data[o + 1]); }
    return v;
  };
}

/* ---------- the cloak ---------- */
/** Folds all the way round, none like the next: where each runs at the shoulder and at the foot (0 behind, pi in front), how wide and deep it is, and from what height down. */
const folds = (() => { const r = dice(41), n = 15; return Array.from({ length: n }, (_, i) => { const low = -2.62 + 5.24 * (i + .5) / n + (r() - .5) * .16; return { low, high: low * mix(.62, .8, r()) + (r() - .5) * .1, wide: mix(.115, .215, r()), deep: mix(.6, 1.15, r()), from: i % 3 === 1 ? mix(.7, 1.05, r()) : 1.5 }; }); })();
function fold(a, y) {
  const run = clamp((1.42 - y) / 1.36, 0, 1), w = a + .05 * noise(a * 1.3 + 2, run * 2.6, 3) + .035 * Math.sin(run * 5.5 + a * 2.3) * run; let ridge = 0;
  for (const f of folds) { const u = (w - mix(f.high, f.low, smooth(-.05, .8, run))) / (f.wide * mix(.66, 1, run)); if (u > 4 || u < -4) continue; ridge = smax(ridge, f.deep * smooth(f.from, f.from - .34, y) / (1 + u * u * (.75 + .55 * u * u)), .12); }
  return ridge;
}
/**
 * Where the frost has split something off. A stone never breaks in round bites but along a plane: [place, the way it broke
 * off, how far the break reaches]. Only what stands out beyond the plane goes.
 */
const split = (spots) => {
  const list = spots.map(([at, way, far]) => { const l = Math.hypot(...way); return [at, way.map((v) => v / l), far]; });
  return (x, y, z) => {
    let bite = -.05;
    for (const [[a, b, c], [u, v, w], far] of list) {
      const p = x - a, q = y - b, r = z - c, off = Math.hypot(p, q, r); if (off > far + .02) continue;
      const along = p * u + q * v + r * w; bite = Math.max(bite, Math.min(along + .0035 * noise(x * 60, y * 60, z * 60 + a * 9) + .006 * noise(x * 19 + a, y * 19, z * 19), (far - off) * .8));
    }
    return bite;
  };
};
const slabBreaks = split([[[-.425, .05, .305], [-1, .35, 1], .09], [[-.36, .058, .325], [-.2, 1, 1], .06], [[.452, .052, -.12], [1, .9, .2], .07], [[.12, .054, .325], [0, 1, 1.4], .05], [[-.44, .05, -.3], [-1, .8, -.6], .08], [[.2, .05, -.432], [.2, 1, -1], .07]]);
/** A crack that climbs from the slab over his back. Metres to its line. */
const crack = (x, y, z) => (z > -.1 || y > .84 ? 1 : Math.abs(x - .13 + .16 * y - .035 * noise(y * 7, 2, 1) - .014 * noise(y * 31, 5, 1)) * .9 + .004 * smooth(.6, .84, y));

/** A number that changes with the height: [[height, value], ...] from top to bottom. */
const along = (rows) => (y) => { let i = 0; while (i < rows.length - 2 && y < rows[i + 1][0]) i++; const [a, p] = rows[i], [b, q] = rows[i + 1]; return mix(p, q, smooth(a, b, y)); };

/** A smooth line through points, as [x, y, z, half width] at t from 0 to 1. */
function curveOf(points) {
  const n = points.length - 1;
  return (t) => { const s = clamp(t, 0, 1) * n, i = Math.min(Math.floor(s), n - 1), f = s - i, p = [points[Math.max(i - 1, 0)], points[i], points[i + 1], points[Math.min(i + 2, n)]]; return p[1].map((_, k) => .5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * f + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * f * f + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * f ** 3)); };
}
/**
 * The hood where it lies round the neck: one broad band of heavy cloth from the brooch over the shoulder to the nape, with
 * folds that run along it and draw together at the brooch. `shoulders` = distance to what it lies on, in bind space.
 */
function cowl(shoulders) {
  const seat = (p) => { for (let i = 0; i < 8; i++) { const e = .002, d = shoulders(p[0], p[1], p[2]), g = [0, 1, 2].map((k) => (shoulders(...p.map((v, c) => v + (c === k ? e : 0))) - d) / e), l = g[0] ** 2 + g[1] ** 2 + g[2] ** 2 || 1; for (let k = 0; k < 3; k++) p[k] -= g[k] * d / l; } return p; };
  const line = curveOf([[.012, 1.399, .108, .013], [.047, 1.421, .1, .021], [.083, 1.455, .066, .034], [.113, 1.483, .012, .046], [.12, 1.487, -.05, .052], [.093, 1.474, -.112, .054], [.045, 1.462, -.15, .054], [0, 1.459, -.158, .054]].map(([x, y, z, w]) => [...seat([x, y, z]), w]));
  const count = 56, dots = Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count, [x, y, z, w] = line(t), a = line(t - .01), b = line(t + .01), along = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), e = .003, d = shoulders(x, y, z), out = V(shoulders(x + e, y, z) - d, shoulders(x, y + e, z) - d, shoulders(x, y, z + e) - d).normalize(), side = V().crossVectors(along, out).normalize(); // away from the neck
    return { t, x, y, z, w, side };
  });
  const bump = (u, at, wide) => { const q = (u - at) / wide; return Math.exp(-q * q); };
  const field = (x, y, z) => {
    if (y < 1.3 || y > 1.62) return .05;
    const s = x < 0 ? -1 : 1, ax = Math.abs(x), under = shoulders(x, y, z); if (under > .09) return .05;
    let best = 9, at = 0;
    for (let i = 0; i <= count; i++) { const p = dots[i], d = (ax - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2; if (d < best) { best = d; at = i; } }
    const near = [at - 1, at, at + 1].filter((i) => i >= 0 && i <= count).map((i) => { const p = dots[i], k = 1 / ((ax - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2 + 1e-6) ** 2; return [p, k]; }), total = near.reduce((q, [, k]) => q + k, 0);
    let t = 0, w = 0, v = 0; for (const [p, k] of near) { const q = k / total; t += q * p.t; w += q * p.w; v += q * ((ax - p.x) * p.side.x + (y - p.y) * p.side.y + (z - p.z) * p.side.z); }
    const u = v / w, full = smooth(-.02, .42, t), far = t * 7 + (s > 0 ? 0 : 11);
    // Three rolls, none of them straight, and a few short creases across where the cloth is pushed together.
    const a = -.62 + .16 * noise(far, 1, 0), b = .02 + .2 * noise(far * .8, 5, 0), c = .64 + .14 * noise(far * 1.1, 9, 0);
    const rolls = 1.05 * bump(u, a, .3) + (.95 + .25 * noise(far * 1.3, 3, 2)) * bump(u, b, .25) + (.8 + .3 * noise(far, 7, 4)) * bump(u, c, .24);
    const thick = mix(.4, 1, full) * (mix(.026, .012, smooth(-.8, 1, u)) + .0155 * rolls) + .0022 * noise(far * 3.1, u * 1.6, 3) * full;
    return smax(under - thick, (Math.abs(u) - 1) * w, .012);
  };
  return field;
}

/**
 * The cloak, cut from the block together with the stone that was left standing behind the legs, as masons do so that
 * nothing breaks. It is sculpted where he stands (`posed`): over both shoulders, back from the forearms, down to the slab.
 * `over`: the clothes it lies on.
 */
export function stoneCloak(room, { over, triangles = 4200, ease = .015 }) {
  const { figure } = room, chest = new THREE.Matrix4().fromArray(strike(figure)[figure.order.indexOf("chest")]), back = chest.clone().invert().elements, out = chest.elements;
  const into = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
  /** Shoulders, upper arms and trunk with everything on them, as one calm shape. */
  const calm = soften(asItLies(figure, over, { cell: .009 }), [[-.4, 1.0, -.3], [.44, 1.66, .24]], { by: .016, cell: .011 }), body = (x, y, z) => calm(x, y, z) - ease;
  const lean = [[1.42, .005], [1.36, .016], [1.2, .034], [.9, .024], [.4, .012], [0, .008]], middle = along(lean);
  const drop = loft([[1.42, .15, .03, -.13], [1.37, .245, .05, -.175], [1.3, .292, .075, -.203], [1.2, .314, .1, -.22], [1, .322, .115, -.236], [.7, .33, .135, -.258], [.4, .356, .16, -.29], [.16, .392, .19, -.328], [.05, .425, .215, -.365], [0, .44, .23, -.38]].map(([y, w, f, b]) => [y, w, f, b, 2.35]), { cap: .03, centerX: lean });
  const angle = (x, y, z) => Math.atan2(x - middle(y), -(z + .03));
  const surface = (x, y, z) => {
    const s = body(x, y, z); if (y > 1.6) return s;
    // Gathered at the neck: the same folds run out over the shoulders and down to the ground.
    const run = fold(angle(x, y, z), Math.min(y, 1.4)), spread = smooth(.1, .2, Math.hypot(x + .01, z + .04)), top = s - .017 * spread * (run - .3) * smooth(1.05, 1.25, y);
    const d = drop(x, y, z); if (d > .14) return smin(top, d - .03, .08);
    return smin(top, d - .072 * mix(.2, 1, smooth(1.4, .5, y)) * smooth(1.44, 1.3, y) * (run - .4), .08);
  };
  // Where it opens in front, as an angle from straight ahead: from the brooch in a wide sweep under both arms; the edges fall in waves.
  const left = along([[1.45, .1], [1.41, .2], [1.375, .55], [1.33, .95], [1.26, 1.38], [1.18, 1.62], [1.04, 1.5], [.84, 1.2], [.62, 1.02], [.36, .9], [.05, .8]]), right = along([[1.45, .1], [1.41, .22], [1.375, .6], [1.33, 1], [1.26, 1.3], [1.18, 1.42], [1.08, 1.34], [.96, 1.12], [.75, .96], [.4, .82], [.05, .7]]);
  const wedge = (x, y, z) => { const dx = x - middle(y), dz = z + .03, a = Math.atan2(Math.abs(dx), dz), wave = .075 * smooth(1.1, .75, y) * Math.sin(y * 15 + (dx > 0 ? 0 : 1.9) + 1.5 * noise(y * 4, dx > 0 ? 1 : 6, 0)); return ((dx > 0 ? left : right)(y) + wave - a) * Math.max(Math.hypot(dx, dz), .02); };
  const wall = along([[1.5, -.02], [1.3, -.05], [.95, -.072], [.4, -.085], [0, -.095]]), thick = .026;
  const shoulders = (a, b, c) => body(...into(out, a, b, c)), bag = hoodDown(shoulders, { point: 1.19, rolls: false }), band = cowl(shoulders), hole = neckHole(.1, { front: .8 });
  /** The brooch that holds it: a boss in a ring, on what lies there. */
  const brooch = (a, b, c) => { const q = Math.hypot(a, (b - 1.397) * .96), on = shoulders(a, b, c); return smax(on - .017 - .004 * Math.exp(-(((q - .0175) / .0032) ** 2)) - .006 * smooth(.011, .003, q), q - .021, .003); };
  const whole = (x, y, z) => {
    const s = surface(x, y, z), [a, b, c] = into(back, x, y, z);
    let d = s;
    if (s < .05) {
      const behind = wall(y) + .02 * fold(x * 5 + 1.3, .3) - z, room = Math.max(s + thick, behind), front = Math.max(-wedge(x, y, z), behind);
      d = smax(d, -smin(room, front, .01), .008);
      d = smax(d, hole(a, b, c), .006);
    }
    d = smax(smax(d, slabTop * .6 - y, .004), Math.max(Math.abs(x - .004) - .438, -.426 - z), .03); // no fold hangs over the edge of the slab
    if (b > 1.08) { let hood = smin(bag(a, b, c), band(a, b, c), .014); if (c < -.05) hood = smax(hood, -bag.pocket(a, b, c), .008); d = Math.min(smin(d, hood, .006), brooch(a, b, c)); }
    return d;
  };
  /** The outermost point of a ridge near this direction and height, a little way in: there it broke. */
  const breaks = [[1.42, .085, .022, .06, .9], [-.62, .11, .024, .07, .6], [-2.36, .5, .008, .04, -.2], [.35, .42, .009, .05, .1], [2.42, .16, .012, .045, 0]].map(([a, y, deep, far, rise]) => {
    let best = null; for (let k = -6; k <= 6; k++) { const b = a + k * .025, way = [Math.sin(b), 0, -Math.cos(b)]; for (let r = .6; r > .2; r -= .002) if (whole(middle(y) + way[0] * r, y, -.03 + way[2] * r) < 0) { if (!best || r > best.r) best = { r, way }; break; } }
    return best && [[middle(y) + best.way[0] * (best.r - deep), y, -.03 + best.way[2] * (best.r - deep)], [best.way[0], -rise, best.way[2]], far];
  }).filter(Boolean), broken = split(breaks);
  const field = (x, y, z) => { if (y > 1.68) return y - 1.6; const d = whole(x, y, z); return d > .02 ? d : smax(d + .0035 * smooth(.006, .001, crack(x, y, z)), broken(x, y, z), .0025); };
  // What nobody sees of the clothes: the back in the solid stone, the shoulders under the cloth.
  figure.covers.push({ owner: "cloak", posed: false, test: (x, y, z) => (y < 1.4 && y > .88 && z < -.072 && Math.abs(x) < .17) || (y > 1.39 && Math.abs(x) > .15) });
  return { name: "cloak", posed: true, surface: "stone", cell: .0048, triangles, bounds: [[-.5, 0, -.47], [.52, 1.66, .26]], field, weigh: rigid(figure, { hips: 1 }), density: (x, y) => grain(y > 1.2 ? 2.5 : 3.6) };
}

/** The slab under his feet, squared by eye. */
export function slab(room, { triangles = 260 } = {}) {
  const block = box([.004, slabTop / 2, -.055], [.452, slabTop / 2, .385], .012);
  return { name: "slab", posed: true, surface: "stone", cell: .006, triangles, bounds: [[-.48, -.01, -.47], [.48, slabTop + .02, .36]], weigh: rigid(room.figure, { hips: 1 }), density: () => grain(4.2),
    field: (x, y, z) => { const corner = Math.abs(x - .004) / .452 + Math.abs(z + .055) / .385; const cut = smax(block(x, y, z), (corner - 1.86 + .05 * noise(x * 9, 1, z * 9)) * .3, .01) + .004 * fbm(x * 11, y * 14, z * 11, 3) * smooth(-.004, .01, y), d = smax(cut, slabBreaks(x, y, z), .004); return d; } };
}

/** What the mason left standing between trousers and boots, or one would look into the hollow there. */
export const fill = (room) => room.layer({ name: "fill", surface: "stone", triangles: 150, cell: .005, naked: true, bounds: [[-.24, .3, -.13], [.24, .56, .14]], outer: (x, y, z) => room.leg(Math.abs(x), y, z) - .009, cut: (x, y) => Math.abs(y - .43) - .06, density: () => grain(5), paint: () => [.5, .5, .5] });

/* ---------- two hundred years of rain ---------- */
/**
 * Everything of one stone, whatever it shows: bleached where the sky reaches it, black where it does not, streaked where
 * water runs, moss in what stays damp. Needs the place in the stance (`info.there`), for rain falls on him as he stands.
 * bare(x, y, z): 0 to 1, where neither moss nor lichen grows, such as the face. cuts: how black the bottom of a carved line is.
 * streaks: how much the running water has blackened it. drawn(x, y, z): 0 to 1, soot in carved lines that only this place knows.
 */
export function rained({ hex = "#b4bfae", dark = "#3d4238", mossHex = "#4f5a2c", moss = .5, cuts = .4, streaks = 1, bare = () => 0, drawn = null } = {}) {
  const base = color(hex), soot = color(dark), warm = tint([...base], [.62, .52, .38], .38), pale = tint(shade([...base], 1.1), [.95, .95, .9], .3), green = color(mossHex), deep = shade([...green], .62), fresh = tint(shade([...green], 1.35), [.56, .58, .25], .3);
  return (_x, _y, _z, _n, info) => {
    const [x, y, z] = info.there ?? [_x, _y, _z], up = (info.facing ?? _n)[1], sky = info.light, c = [...base], steep = smooth(.55, .15, Math.abs(up));
    const large = fbm(x * 3.6 + 2, y * 2.6, z * 3.6, 3), middle = fbm(x * 21, y * 21, z * 21 + 5, 3), fine = noise(x * 85, y * 85, z * 85);
    shade(c, .93 + .2 * large + .1 * middle + .05 * fine);
    tint(c, warm, .55 * smooth(0, .42, fbm(x * 5.5, y * 3.4, z * 5.5 + 9, 3)));
    tint(c, pale, clamp(.5 * smooth(.25, .85, up) * smooth(.55, .95, sky) + .6 * info.edge * smooth(-.35, .3, middle), 0, .85));
    // Water runs straight down and leaves dark threads, more of them the lower it gets.
    const thread = smooth(.02, .42, noise(x * 34, y * 1.2, z * 34) + .35 * noise(x * 80, y * 2.4, z * 80)) * smooth(-.35, .25, noise(x * 4.5, y * 2.2, z * 4.5 + 3));
    tint(c, soot, clamp((drawn?.(_x, _y, _z) ?? 0) + .52 * streaks * thread * steep + .85 * smooth(.66, .14, sky) + .26 * smooth(.96, .6, sky) + cuts * info.hollow + .8 * smooth(.007, .002, crack(x, y, z)), 0, .92));
    const damp = .95 * smooth(.3, .88, up) * smooth(1, .55, sky) + .5 * smooth(.62, .2, sky) * smooth(-.5, .2, up) + .5 * smooth(.42, .06, y) + .16 * smooth(0, -.25, z) + .75 * fbm(x * 8, y * 8, z * 8 + 1, 3) + .5 * middle + .22 * fine;
    const grown = smooth(0, .24, damp - 1.24 + moss) * (1 - bare(x, y, z));
    if (grown > 0) { const tuft = noise(x * 110, y * 110, z * 110); tint(c, tint([...deep], fresh, clamp(.4 + .55 * tuft + .3 * smooth(.3, .9, up) + .4 * middle, 0, 1)), grown * clamp(.88 + .3 * tuft, 0, 1)); }
    return c;
  };
}
