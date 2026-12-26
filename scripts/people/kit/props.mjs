import * as THREE from "three";
import { clamp, color, fbm, noise, shade, smooth, tint } from "./sdf.mjs";
import { grain } from "./cloth.mjs";
import { presets } from "./figure.mjs";
import { rigid } from "./weigh.mjs";

/**
 * What people hold, carry on their backs or let dangle. A prop is sculpted in the frame of the bone it hangs on, in
 * metres of an average adult: the grip lies at the origin, +y leaves the fist on the side of the thumb, +z points
 * past the knuckles. A held prop is made before the figure, because it brings bones and says how the arm carries it:
 *   const blade = armingSword({ hand: "right" });
 *   const figure = createFigure({ extras: [...capeBones(), ...blade.bones], style: { energy: 1.1, ...blade.style } });
 *   figure.wear(blade.layers(room));
 */

/** Bones and style of something in a hand. It floats beside the arm while the body is sculpted. `more` hang on it. */
export function held(hand, carry, reach, more = []) {
  const left = hand === "left", bone = left ? "heldL" : "heldR";
  return { bone, side: left ? 1 : -1, bones: [{ name: bone, parent: left ? "handL" : "handR", at: [left ? .42 : -.42, 0, 0], reach }, ...more.map((extra) => ({ parent: bone, ...extra }))], style: { [hand]: carry } };
}

/**
 * The frame of a bone in the bind pose: places on their way in and out, in metres of an average adult times `size`.
 * `place: { at, turn }` puts the prop somewhere else in that frame: moved to `at`, turned around x, y and z.
 */
export function frameOf(figure, bone, size = 1, { at = [0, 0, 0], turn = [0, 0, 0] } = {}) {
  const k = figure.unit * size, local = new THREE.Matrix4().compose(new THREE.Vector3(...at).multiplyScalar(figure.unit), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1));
  const world = figure.person.bone(bone).matrixWorld.clone().multiply(local), w = world.elements, m = world.clone().invert().elements;
  return {
    k, field: (f) => (x, y, z) => f((m[0] * x + m[4] * y + m[8] * z + m[12]) / k, (m[1] * x + m[5] * y + m[9] * z + m[13]) / k, (m[2] * x + m[6] * y + m[10] * z + m[14]) / k) * k,
    into: (x, y, z) => [(m[0] * x + m[4] * y + m[8] * z + m[12]) / k, (m[1] * x + m[5] * y + m[9] * z + m[13]) / k, (m[2] * x + m[6] * y + m[10] * z + m[14]) / k],
    turn: ([x, y, z]) => [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z],
    out: (x, y, z) => [(w[0] * x + w[4] * y + w[8] * z) * k + w[12], (w[1] * x + w[5] * y + w[9] * z) * k + w[13], (w[2] * x + w[6] * y + w[10] * z) * k + w[14]],
  };
}
/** Clothes hide nothing of a prop: it floats free while everything is cut. */
const anyone = { includes: () => true };

/**
 * One layer of a prop, in the frame of its bone. `part` is its shape (see parts.mjs): { field, mesh, box }; a grown
 * shape gives `field`, `bounds` and `triangles` instead and is cut like cloth and skin. `paint` gets places and
 * normals in that frame. `size` enlarges the whole thing, `place` moves and turns it (see `frameOf`). `weigh` is a
 * bone's name, or a function of the place that returns { bone: share }. `mm` is how fine its texture is. `trim` as in
 * room.layer, with `edge` the distance in metres. `fine` is the field the texture is read from when that is another one,
 * see `flag`. A thin sheet passes `sheet: { hull, inside }`. Everything else goes to the baker as it is.
 */
export function piece(room, { name, bone, size = 1, place, surface, part, field = part.field, bounds = part.box, mesh = part?.mesh, fine = part?.fine, sculpt, paint, weigh = bone, cell = .0015, mm = 1.8, trim = null, sheet = null, bend = .0025, reach = .004, lenses, ...rest }) {
  const { figure } = room, frame = frameOf(figure, bone, size, place), { k, into, turn, out } = frame, low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
  for (let i = 0; i < 8; i++) out(bounds[i & 1][0], bounds[(i >> 1) & 1][1], bounds[i >> 2][2]).forEach((v, c) => { low[c] = Math.min(low[c], v - .002); high[c] = Math.max(high[c], v + .002); });
  const hung = typeof weigh === "string" ? rigid(figure, weigh) : (x, y, z, sum = new Map()) => {
    for (const [name, w] of Object.entries(weigh(...into(x, y, z)))) if (w > 0) { const id = figure.order.indexOf(name); if (id < 0) throw new Error(`Unknown bone ${name}`); sum.set(id, (sum.get(id) ?? 0) + w); }
    return sum;
  };
  return {
    name, surface: surfaceOr(surface), cell: cell * k, bend, reach: reach * k, over: anyone, boxed: true, bounds: [low, high], field: frame.field(field), ...sculpt && { sculpt: frame.field(sculpt) }, ...fine && { fine: frame.field(fine) }, weigh: hung,
    ...mesh && { mesh: () => ({ positions: Float32Array.from(mesh.positions.flatMap((p) => out(...p))), indices: Uint32Array.from(mesh.indices) }) },
    paint: (x, y, z, n, info) => paint(...into(x, y, z), turn(n), info), density: () => grain(mm),
    trim: trim && { ...trim, wide: trim.wide * k, edge: (x, y, z) => trim.edge(...into(x, y, z)) / trim.wide },
    ...sheet && { open: true, hull: frame.field(sheet.hull), inside: (x, y, z) => sheet.inside(...into(x, y, z)) },
    ...lenses && { lenses: lenses.map(([x, y, z, r, power]) => [...out(x, y, z), r * k, power, false]) }, ...rest,
  };
}
/** Surfaces the game's shader may not know yet are shown as the nearest one it does. */
const surfaceOr = (name) => (name in presets ? name : { glow: "leather", iron: "steel", wood: "boots", horn: "gloves", straw: "linen" }[name] ?? name);

/* ---------- paint ---------- */
/** Forged iron or steel that has been out in the rain: dark in the corners, rust where nobody wipes, bright where it rubs. */
export function forged(hex, { rust = .35, bright = 1.7, seed = 0, grime = "#1c1713" } = {}) {
  const base = color(hex), dark = color(grime), red = color("#6b3d22"), worn = shade([...base], bright).map((v) => Math.min(v, .9));
  return (x, y, z, n, info) => {
    const c = shade([...base], 1 + .16 * fbm(x * 38 + seed, y * 38, z * 38, 3));
    tint(c, red, rust * smooth(.02, .4, fbm(x * 27 + seed, y * 27 + 4, z * 27, 3) + .35 * info.hollow));
    tint(c, worn, .75 * clamp(info.edge * 1.35 - .2 + .3 * noise(x * 90, y * 90, z * 90), 0, 1));
    return tint(c, dark, .7 * clamp(info.hollow * 1.4 - .1, 0, 1));
  };
}
/** Wood along y, or along `run(x, y, z)` => [metres along, angle around]. Dark in the cracks, polished pale by hands around `grip`: [from, to] metres along. */
export function timber(hex, { run = (x, y, z) => [y, Math.atan2(z, x)], grip = null, wear = .5, seed = 0, coarse = 1, dirt = 0 } = {}) {
  const base = color(hex), dark = shade([...base], .42), pale = tint(shade([...base], 1.5), [.82, .66, .46], .35), mud = color("#4a3c2a");
  return (x, y, z, n, info) => {
    const [s, a] = run(x, y, z), u = Math.cos(a), w = Math.sin(a), fibre = noise(u * 5 / coarse + seed, s * 7, w * 5 / coarse) * .6 + noise(u * 13 / coarse, s * 16 + seed, w * 13 / coarse) * .4;
    const c = shade([...base], 1 + .34 * fibre + .14 * noise(x * 26, y * 26 + seed, z * 26));
    tint(c, dark, .75 * smooth(.16, .42, noise(u * 9 / coarse + 7, s * 5 + seed, w * 9 / coarse)) + .55 * info.hollow);
    tint(c, pale, wear * clamp(info.edge * 1.3 - .1, 0, 1));
    if (grip) tint(c, pale, .4 * smooth(grip[0] - .05, grip[0] + .03, s) * smooth(grip[1] + .05, grip[1] - .03, s));
    if (dirt) tint(c, mud, dirt * smooth(.25, 0, s + .05 * noise(x * 30, y * 30, z * 30)));
    return c;
  };
}
/** Boards sawn along `axis`, for anything flat: the grain runs that way, end wood is darker. */
export const plank = (hex, { axis = "y", ...more } = {}) => { const wood = timber(hex, { ...more, run: (s, a) => [s, a] }), at = { x: (x, y, z) => [x, y * 14 + z * 23], y: (x, y, z) => [y, x * 14 + z * 23], z: (x, y, z) => [z, x * 14 + y * 23] }[axis]; return (x, y, z, n, info) => { const [s, a] = at(x, y, z); return wood(s, a, 0, n, info); }; };
/** Ridges of a strip wound around a handle: 0 in the seam, 1 on the strip. `pitch` metres per turn. */
export const wound = (s, a, pitch, turns = 1) => { const p = ((s / pitch + a * turns / (Math.PI * 2)) % 1 + 1) % 1; return Math.sqrt(Math.max(1 - (p * 2 - 1) ** 4, 0)); };
/** Rough skin of old wood on a solid that follows `rod`: furrows along it, `deep` metres. */
export const bark = (solid, rod, { deep = .001, seed = 0, coarse = 1 } = {}) => (x, y, z) => {
  const d = solid(x, y, z); if (Math.abs(d) > .012) return d;
  const { s, a } = rod.near(x, y, z), u = Math.cos(a), w = Math.sin(a);
  return d + deep * (Math.abs(noise(u * 4.5 / coarse + seed, s * 11, w * 4.5 / coarse)) * 1.9 - .55 + .7 * noise(u * 11 / coarse, s * 26 + seed, w * 11 / coarse));
};

/**
 * Lets something rest on what a person wears: starts `far` metres out and moves along `way` (a direction in the frame of
 * the bone) until one of its `points` (places on the prop, in its own frame) is `gap` metres from the layers in `on`,
 * the trunk or a leg. Returns the `place` to give to `piece`. `at` is where it would sit if nothing were in the way.
 */
export function settled(room, { bone, at, turn = [0, 0, 0], way, points, on = [], under = on, gap = .0015, far = .25, deep = .12, size = 1 }) {
  const { figure } = room, l = Math.hypot(...way), to = way.map((v) => v / l), start = frameOf(figure, bone, size, { at: at.map((v, i) => v - to[i] * far), turn }), m = figure.person.bone(bone).matrixWorld.elements, u = figure.unit;
  const step = [0, 1, 2].map((r) => m[r] * to[0] + m[4 + r] * to[1] + m[8 + r] * to[2]), spots = points.map((p) => start.out(...p)), torso = room.bind(room.torso), leg = room.bind(room.leg);
  const fields = [torso, leg, ...under.flat(3).filter(Boolean).map((layer) => layer.hull ?? layer.field)], near = (t) => { let d = 1e9; for (const [x, y, z] of spots) for (const f of fields) d = Math.min(d, f(x + step[0] * t, y + step[1] * t, z + step[2] * t)); return d; };
  let t = 0; for (let i = 0; i < 200 && t < (far + deep) * u; i++) { const d = near(t) - gap; if (d < .0002) break; t += Math.max(d * .7, .0003); }
  return { at: at.map((v, i) => v + to[i] * (t / u - far)), turn };
}
