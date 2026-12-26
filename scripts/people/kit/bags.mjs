import { clamp, color, fbm, mix, noise, smooth, tint } from "./sdf.mjs";
import { hide, stitches } from "./cloth.mjs";
import { polish } from "./gear.mjs";
import { beam, bent, block, board, join, refined, ribbon, turned } from "./parts.mjs";
import { frameOf, piece, settled } from "./props.mjs";

/** Bags at the hip. Their front faces away from the body, x runs along the belt, y up; the origin is where the lid closes. */

/** The bone a bag swings on. Add it to `extras`. */
export const bagBones = (side = "left") => [{ name: "bag", parent: "hips", at: [side === "left" ? .16 : -.16, .06, .0], spring: { length: .24, stiffness: .3, drag: .65 } }];
const hang = (room, { side, at, turn = 0, way = [-1, 0, 0], under, size, points }) => { const s = side === "left" ? 1 : -1; return settled(room, { bone: "bag", at: [s * at[0], at[1], at[2]], turn: [0, s * (Math.PI / 2 - turn), 0], way: [s * way[0], way[1], way[2]], points, under, size, far: .3 }); };
const corners = (rows) => rows.flatMap(([y, a, b]) => [-1, -.5, 0, .5, 1].map((t) => [t * a, y, -b]));

/** A small strap that comes down over the front at x = `u`, from y = `top` to `low`, in front of z = `face(y)`, and the frame of its buckle. */
function buckled(u, top, low, face) {
  const y = mix(top, low, .62), z = face(y) + .0046, bar = (a, b) => bent([[...a, .0017], [...b, .0017]], { sides: 4, stations: 1, steps: 2 }), half = mix(top, low, .5);
  return {
    leather: ribbon([[u, top, face(top) + .0022], [u, half, face(half) + .0024], [u, low, face(low) + .0022]], { wide: .0095, thick: .0015, across: [1, 0, 0], stations: 3 }),
    metal: join(bar([u - .0128, y - .009, z], [u + .0128, y - .009, z]), bar([u - .0128, y + .009, z], [u + .0128, y + .009, z]), bar([u - .0128, y - .009, z], [u - .0128, y + .009, z]), bar([u + .0128, y - .009, z], [u + .0128, y + .009, z])),
  };
}

/**
 * What shows of a shoulder strap between the belt and a bag: from each of `starts` (places on the body, in metres of an
 * average adult) a strip of leather runs over the layers in `under` to one of `ends`, places in the frame of the bag.
 */
function slings(room, { place, size, starts, ends, under, hex }) {
  const { figure } = room, { into, out } = frameOf(figure, "bag", size, place), solid = under.flat(3).filter(Boolean).map((layer) => layer.hull ?? layer.field), world = ([x, y, z]) => [x * figure.unit, figure.tall(y), z * figure.unit], unit = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
  const strips = starts.map((start, i) => {
    const from = world(start), to = out(...ends[i]), away = unit([from[0] + to[0], 0, from[2] + to[2]]);
    // It starts flat on the clothes, hidden by the belt, and clears them all the way down.
    const near = (p) => Math.min(...solid.map((f) => f(...p))), push = (p, d) => p.forEach((_, c) => { p[c] += away[c] * d; });
    const path = [0, .3, .62, 1].map((t) => { const p = from.map((v, c) => mix(v, to[c], t)); if (!t) { push(p, .06); for (let n = 0; n < 60 && near(p) > .001; n++) push(p, -.002); } else for (let n = 0; n < 30 && t < 1 && near(p) < .004; n++) push(p, .002); return into(...p); });
    // Its width lies on the body: square to the way it runs and to the way out.
    const [o, a, b] = [[0, 0, 0], away, to.map((v, c) => v - from[c])].map((p) => into(...p)), n = a.map((v, c) => v - o[c]), d = b.map((v, c) => v - o[c]);
    return ribbon(path, { wide: .0145, thick: .002, across: [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]], stations: 6 });
  }), top = Math.max(...starts.map((start) => into(...world(start))[1]));
  return piece(room, { name: "bag strap", bone: "bag", place, size, surface: "leather", part: join(...strips), mm: 2.6, weigh: (x, y) => { const free = smooth(top * .8, top * .15, y); return { bag: free, hips: 1 - free }; }, paint: hide(hex, { scuff: .65, seed: 21 }) });
}

/**
 * A doctor's bag of black leather with a brass mouth, a handle and two buckled straps; 26 cm long. `bagBones()` must
 * be in the figure's extras. It hangs from the end of a `strap` (gear.mjs) and rests on whatever is in `on`. For the
 * plague doctor. at: where it hangs, from its bone; turn: which way it faces, 0 sideways, -1.57 to the back; way: the
 * direction it comes from until it rests on the clothes. from: two places on the belt, the front one first, where the
 * strap comes out below it and runs on to the ends of the mouth, or null; sling: colour of that strap.
 */
export function doctorsBag(room, { side = "left", hex = "#2b2320", metal = "#b18a45", at = [.05, -.03, -.07], turn = -.25, way, from = null, sling = "#241c17", on = [], under = on, size = 1 } = {}) {
  const rows = [[-.178, .112, .044], [-.168, .124, .055], [-.115, .1285, .0585], [-.085, .1262, .0552], [-.05, .119, .0435], [-.014, .107, .021], [0, .104, .0155]], depth = (y) => { let i = 0; while (i < rows.length - 2 && y > rows[i + 1][0]) i++; return mix(rows[i][2], rows[i + 1][2], clamp((y - rows[i][0]) / (rows[i + 1][0] - rows[i][0]), 0, 1)); };
  const body = refined(block(rows, { corner: .02, round: .006 }), (d, x, y, z) => d - .0021 * fbm(x * 22, y * 26, z * 22, 3) * smooth(0, -.05, y) + .0011 * smooth(.0016, .0004, Math.abs(z)) * (Math.abs(x) > .08 ? 1 : 0));
  const grasp = bent([[-.046, .004, 0, .0048], [-.043, .032, 0, .0052], [-.022, .05, 0, .0066], [.022, .05, 0, .0066], [.043, .032, 0, .0052], [.046, .004, 0, .0048]], { sides: 5, stations: 8 });
  const belts = [-.066, .066].map((u) => buckled(u, .002, -.092, depth));
  const brass = join(beam([[-.107, .0062, .0075], [.107, .0062, .0075]].map(([s, a, b]) => [s, a, b, 0, .0035]), { axis: "x", round: .003 }), ...[-1, 1].map((k) => turned([[-.004, .0092], [.004, .0092]], { axis: "z", at: [k * .046, .005, 0], sides: 8, round: .001 })), beam([[-.017, .0062, .006, 0, .0165], [.0, .0075, .0035, 0, .0205]].map(([y, a, b, u, v]) => [y, a, b, u, v]), { axis: "y", round: .0015 }), ...belts.map((b) => b.metal), ...from ? [-1, 1].map((k) => bent([[k * .098, .004, -.011, .0017], [k * .106, .017, -.01, .0017], [k * .106, .017, .01, .0017], [k * .098, .004, .011, .0017]], { sides: 4, stations: 6 })) : []);
  const place = hang(room, { side, at, turn, way, under, size, points: corners(rows) }), leather = hide(hex, { scuff: .5, seed: 41 }), dark = hide("#1d1715", { scuff: .7, seed: 7 }), pale = color("#7d6a55"), leatherwork = join(body, grasp, ...belts.map((b) => b.leather));
  return [
    piece(room, { name: "doctor's bag", bone: "bag", place, size, surface: "boots", part: leatherwork, mm: 2, reach: .007, paint: (x, y, z, n, info) => { const c = (body.field(x, y, z) < .0014 && y < .001 ? leather : dark)(x, y, z, n, info); tint(c, pale, .3 * smooth(.02, 0, y + .178) * smooth(-.1, .4, noise(x * 40, y * 40, z * 40))); return tint(c, pale, .45 * stitches(Math.abs(Math.abs(z) - .004) + .001, y, .002, .007) * (Math.abs(x) > .1 ? 1 : 0)); } }),
    piece(room, { name: "bag brass", bone: "bag", place, size, surface: "brass", part: brass, mm: 1.6, paint: polish(metal, { dirty: .9, bright: 1.35 }) }),
    ...from ? [slings(room, { place, size, starts: from, ends: (side === "left" ? [-1, 1] : [1, -1]).map((k) => [k * .106, .015, 0]), under, hex: sling })] : [],
  ];
}
/**
 * A traveler's satchel: worn brown leather, a rounded flap with two buckled straps. `bagBones()` must be in the
 * figure's extras. It hangs at the lower end of `strap(room)` from gear.mjs and rests on whatever is in `on`.
 */
export function satchel(room, { side = "left", hex = "#6b4527", flap = "#7d5432", metal = "#b58a48", at = [.05, -.02, -.08], turn = -.3, on = [], under = on, size = 1 } = {}) {
  const rows = [[-.165, .092, .022], [-.155, .102, .032], [-.09, .106, .037], [-.02, .102, .031], [-.004, .098, .024], [0, .094, .02]], depth = (y) => mix(.026, .038, smooth(.0, -.06, y)) - .004 * smooth(-.12, -.165, y);
  const body = refined(block(rows, { corner: .017, round: .006 }), (d, x, y, z) => d - .0024 * fbm(x * 20, y * 24, z * 20, 3) * smooth(0, -.05, y));
  const flapOf = board([[-.121, .024], [-.115, .052], [-.099, .084], [-.07, .101], [-.034, .103], [0, .1]], .0012, .005, { columns: 3, lift: (u, v) => depth(v) }), edge = flapOf.plan;
  const lid = refined(join(flapOf, beam([[-.1, .0305, .0028], [.1, .0305, .0028]].map(([s, a, b]) => [s, a * .92, b, .003, .0015]), { axis: "x", round: .002 })), (d, x, y, z) => d - .0011 * fbm(x * 24 + 3, y * 24, z * 24, 3));
  const belts = [-.056, .056].map((u) => buckled(u, -.03, -.14, (y) => depth(y) + .005));
  const place = hang(room, { side, at, turn, under, size, points: corners(rows) }), brown = hide(hex, { scuff: .45, seed: 51 }), light = hide(flap, { scuff: .35, seed: 52 }), dark = hide("#4a2f1c", { scuff: .5, seed: 6 }), thread = color("#d0ae78");
  const straps = join(...belts.map((b) => b.leather));
  return [
    piece(room, { name: "satchel", bone: "bag", place, size, surface: "leather", part: join(body, lid, straps), mm: 1.9, reach: .007, paint: (x, y, z, n, info) => { if (straps.field(x, y, z) < .0008) return dark(x, y, z, n, info); if (lid.field(x, y, z) < .001) return tint(light(x, y, z, n, info), thread, .75 * stitches(-edge(x, y), x + y, .0055, .007) * (z > .02 ? 1 : 0)); return brown(x, y, z, n, info); } }),
    piece(room, { name: "satchel buckles", bone: "bag", place, size, surface: "brass", part: join(...belts.map((b) => b.metal)), mm: 1.6, paint: polish(metal, { dirty: .9 }) }),
  ];
}
