import { clamp, hump, loft, mix, noise, roundCone, smax, smin, smooth } from "./sdf.mjs";
import { capeBones } from "../../../src/components/people/skeleton.ts";
import { calm, dye, flutes, grain, neckHole, torn } from "./cloth.mjs";
import { chain, fade, rigid } from "./weigh.mjs";
import { small } from "./gear.mjs";
import { mantleWeights } from "./wraps.mjs";

/**
 * The bones a cape or cloak needs whose hem hangs at `hem`: long (.42, the default), to the thigh (.75), to the waist (1).
 * Below .2 it trails on the ground, and lies in folds behind someone who sits.
 */
export const capeFor = (hem = .42) => capeBones(1.41 - hem, hem < .3 ? 6 : hem < .6 ? 5 : hem < .85 ? 4 : 3);

/** The hanging part of a cloak: rows of height, half width, front and back, with folds that deepen towards the hem. */
function hanging({ rows, wide = 1, folds = 2.25, deep = .021, hem = .5, top = 1.4, gather = 0, ragged = .004 }) {
  const drop = loft(rows.map(([y, w, f, b]) => [y, w * mix(1, wide, smooth(1.3, .8, y)), f, b, mix(2.15, 2.9, smooth(1, 1.25, y))]), { cap: .02 });
  return {
    hang(x, y, z) {
      const h = drop(x, y, z); if (h > .12) return h - .03;
      const fall = clamp((top - y) / (top - hem), 0, 1.1), run = clamp((top - .02 - y) / (top - .02 - hem), 0, 1.05);
      return h - deep * Math.max(fall * .85 + .15 * smooth(0, .25, fall), gather * smooth(.4, 0, fall)) * (flutes(Math.atan2(x, -(z + .015)) * folds + 7, run, 2.6) * 1.25 - .35);
    },
    lowest: (x, y, z) => hem + .05 * (x / .26) ** 2 + (ragged > .01 ? torn(ragged, x * 5, 0, 3) : ragged * noise(x * 14, 2, z * 14)),
  };
}
/** Height, half width, front and back of a cape. */
const plain = [[1.49, .098, .02, -.128], [1.44, .112, .03, -.148], [1.38, .13, .04, -.164], [1.3, .152, .04, -.176], [1.2, .176, .05, -.186], [1.02, .19, .05, -.204], [.8, .212, .05, -.244], [.62, .244, .05, -.292], [.38, .286, .05, -.35], [.06, .335, .05, -.42]];
/** The same for a cape that hangs `by` metres further out from the waist down, over a skirt that swings. */
export const roomy = (by) => plain.map(([y, wide, front, back]) => [y, wide + .5 * by * smooth(1.25, 1, y), front, back - by * smooth(1.25, 1, y)]);
/** Dyed wool, muddy at the hem. */
const wool = (hex, hem) => dye(hex, { wear: .1, dirt: "#4d4632", dirtTop: hem + .16, vary: .12, seed: 4, fade: .2 });
const capeChain = (room) => chain(room.figure, room.figure.order.filter((name) => /^cape\d+$/.test(name)));

/**
 * A cape alone, pinned to the back plate or the shoulder seams, so the shoulders stay free. It hangs on capeFor(hem).
 * over: layers it lies on; rows: how far it stands off, `roomy(.04)` over a skirt. hem, top: heights. pins, trim: hex or
 * null. ragged: depth of tears in hem and sides, .06 for a scarecrow; holes: how many moths and thorns have made.
 */
export function cape(room, o = {}) {
  const { hex = "#b9ac92", trim = "#b8893a", hem = .42, top = 1.452, pins = "#c69a48", triangles = 1060, surface = "wool", ragged = .004, holes = 0 } = o;
  const { hang: free, lowest } = hanging({ rows: plain, hem, top, gather: .7, deep: .034, folds: 2.6, ...o });
  // It never sinks into whatever is worn below it, such as a back plate, and drops almost straight from its rim.
  const hang = (x, y, z) => { let d = free(x, y, z); if (d < .1) for (const { shape } of o.over ?? []) d = smin(d, shape.outer(x, y, z) - .007 + .16 * Math.max(shape.cut(x, y, z), 0), .03); return d; };
  const droop = (x) => top - .02 * (1 - (x / .1) ** 2); // sags a little between the pins
  // The edges run down along a fold, a little further round the body towards the hem.
  const side = (x, y, z) => (Math.atan2(Math.abs(x), -(z + .015)) - mix(.98, 1.16, smooth(1.4, .9, y)) + .34 * smooth(1.34, 1.45, y)) * Math.hypot(x, z);
  const spots = Array.from({ length: holes }, (_, i) => { const r = (k) => { const s = Math.sin(i * 78.2 + k * 12.98 + 4) * 43758.5; return s - Math.floor(s); }; return [(r(1) - .5) * .34, mix(hem + .1, 1.08, r(2) ** 1.4), .009 + .017 * r(3)]; });
  const worn = (x, y) => { let d = -.05; for (const [hx, hy, r] of spots) d = Math.max(d, r * (1 + .5 * noise(x * 50, y * 50, r * 900)) - Math.hypot(x - hx, (y - hy) * .55)); return d; };
  const frayed = ragged > .01 ? (x, y, z) => side(x, y, z) + torn(ragged * .5, y * 3, x > 0 ? 1 : 2, 5) * smooth(1.3, .9, y) : side;
  const cut = (x, y, z) => smax(frayed(x, y, z), Math.max(y - droop(x), lowest(x, y, z) - y, z < 0 ? worn(x, y) : -.05), .004);
  const sheet = room.layer({
    name: "cape", surface, naked: true, triangles, thick: .006, swell: .004, cell: .0034, round: .0026, bounds: [[-.36, hem - .04, -.44], [.36, top + .03, .06]], outer: hang, cut, weigh: capeChain(room),
    trim: trim && { hex: trim, wide: .021, at: (x, y, z) => Math.min(y - lowest(x, y, z), -side(x, y, z)) }, paint: wool(hex, hem), density: () => grain(3), ...o.layer,
  });
  const pin = (x, y, z) => {
    if (z > -.05) return .05;
    const r = Math.hypot(Math.abs(x) - .088, y - top + .016), q = hang(x, y, z) - .001; if (r > .05) return .04;
    return Math.min(smax(r - .0165, Math.abs(q) - .0032, .0018), Math.hypot(r - .0145, q - .0035) - .0023, Math.hypot(r, q) - .0072);
  };
  return pins ? [sheet, small(room, "cape pins", pins, pin, [[-.12, top - .05, -.2], [.12, top + .02, -.08]], 130, capeChain(room))] : [sheet];
}

/**
 * A cloak: a mantle that lies on the shoulders, cloth hanging down behind, and a hood lying around the
 * neck. It needs capeBones() in the figure's extras, and mantleBones() to let a raised arm come out from under it.
 * pelt: true when a furMantle lies on it. Below that it is only as wide as the back, so that nothing stands out under the
 * fur, and both move as one sheet over trunk and arm.
 */
export function cloak(room, o = {}) {
  const { hex = "#1f5b52", trim = "#a8854b", hem = .5, ease = .036, lift = 0, folds = 2.25, deep = .021, hood = true, clasp = "#b58a48", triangles = 1650, ragged = .004, wide = 1, surface = "wool", sleeve = .045, pelt = false } = o;
  // It leaves the shoulder blades and swings out to the hem.
  const { hang: behind, lowest } = hanging({ rows: [[1.45, .16, .04, -.122], [1.40, .19, .05, -.150], [1.34, .208, .05, -.168], [1.2, .2, .05, -.178], [1.02, .197, .05, -.190], [.8, .212, .05, -.214], [.62, .238, .05, -.246], [.42, .272, .05, -.282], [.08, .322, .05, -.336]], hem, wide, folds, deep, ragged });
  // Lying closer at the neck, looser over the shoulder.
  const shoulders = (x, y, z) => smin(room.torso(x, y, z), room.armUpper(x, y, z), .055) - mix(mix(.026, ease, smooth(.07, .13, Math.abs(x))), .02, smooth(.17, .25, Math.abs(x)));
  const outer = (x, y, z) => {
    const s = shoulders(x, y, z);
    if (y > 1.5 && s > .08) return s - .03;
    const hang = behind(x, y, z);
    // Tension lines run from the clasp out over the shoulder, and the mantle ripples where it bends over the arm.
    const ax = Math.abs(x), lap = Math.atan2(y - 1.40 - lift, ax - .03) * 2.6 + .5 * noise(x * 9, y * 9, 4);
    const ripple = .0095 * smooth(.1, .22, ax) * (.5 + .5 * Math.cos((z * 14 + .35 + .5 * noise(x * 6, y * 6, z * 6)) * Math.PI * 2)) ** 1.4;
    const mantle = s - .006 * smooth(-.03, .03, z) * (.5 + .5 * Math.cos(lap * Math.PI * 2)) * smooth(.06, .1, ax) - .004 * smooth(-.2, .4, noise(x * 13, y * 9 + z * 12, 5)) - ripple + (z < 0 ? .3 * smooth(1.36, 1.2, y) ** 1.5 : 0);
    return y < 1.12 ? hang : smin(mantle, hang, .05);
  };
  const hole = neckHole(hood ? .09 : .08, { front: hood ? .75 : 1 }); // its edge disappears in the inner roll of the hood
  const cut = (x, y, z) => {
    // Level in front from the clasp outwards, a hand's width down the arm, and everything behind the shoulders.
    const ax = Math.abs(x), chest = 1.386 + lift - .012 * smooth(.05, .16, ax) - .05 * smooth(.16, .25, ax) - y;
    const arm = ax > .15 ? room.downArm(x, y, z) - sleeve + .005 * noise(z * 24, ax * 9, 2) : -.05, onArm = z > -.125 && y > 1.28 ? arm : -.05;
    // Below the armpit the edge swings forward in one line.
    const edge = z - mix(-.125, -.062, smooth(1.33, 1.06, y)) - .02 * smooth(1.1, .7, y), front = pelt ? Math.max(edge, ax - mix(.34, .12, smooth(1.14, 1.3, y))) : smin(edge, chest, .05);
    return smax(smax(smax(front, onArm, .02), z > .02 ? .04 - ax : -1, .008), Math.max(hole(x, y, z), lowest(x, y, z) - y), .004);
  };
  const cowl = hood ? hoodDown(shoulders, o) : null;
  const { height } = room.figure;
  // In front of the shoulder cloth slides instead of rolling over with the arm: there it makes half the turn.
  const bones = room.figure.order, turns = ["L", "R"].map((side) => [bones.indexOf(`upperArm${side}`), bones.indexOf(`upperArm${side}.half`)]);
  const sliding = (x, y, z, out = new Map()) => {
    room.weigh(x, y, z, out);
    const share = smooth(.01, .07, z / room.unit);
    for (const [full, half] of turns) if (out.has(full)) { const w = out.get(full); out.set(full, w * (1 - share)); out.set(half, (out.get(half) ?? 0) + w * share); }
    return out;
  };
  const weigh = fade(bones.includes("mantleL") ? mantleWeights(room, pelt) : fade(sliding, rigid(room.figure, { chest: .92, neck: .08 }), (x, y) => smooth(.168, .1, Math.abs(x) / room.unit) * smooth(1.25, 1.34, height(y))),
    capeChain(room), (x, y, z) => mix(1, Math.max(smooth(1.4, 1.27, height(y)), .8 * smooth(1.5, 1.4, height(y)) * smooth(-.05, -.11, z / room.unit)) * smooth(-.02, -.075, z / room.unit) * (1 - smooth(.165, .225, Math.abs(x) / room.unit) * smooth(-.12, -.05, z / room.unit)), smooth(1.16, 1.32, height(y))));
  const sheet = room.layer({
    name: "cloak", surface, triangles, thick: .0065, swell: .004, cell: .0034, round: .0028, lenses: [[.19, 1.41, 0, .11, .45]], bounds: [[-.36, hem - .04, -.36], [.36, 1.61, .17]], outer, cut, weigh, extra: cowl,
    trim: trim && { hex: trim, wide: .0445, lace: true, at: (x, y, z) => (y < 1.3 ? y - lowest(x, y, z) : 1) }, paint: wool(hex, hem),
    density: (x, y, z) => grain(outer(x, y, z) < -.0035 && (!cowl || cowl(x, y, z) > .003) ? 5.5 : y > 1.36 && z > -.1 ? 1.9 : y > 1.2 ? 2.4 : 3.4), ...o.layer,
  });
  // Only the mantle presses on what is beneath; below the shoulder blades the cape hangs free.
  sheet.shape = { outer, cut: (x, y, z) => Math.max(cut(x, y, z), z > -.05 ? -1 : 1.28 - y), ends: cut };
  // One can look up a sleeve, so on the arm nothing is spared below the shoulder joint.
  const depth = room.bind(outer), end = room.bind(cut), onArm = room.bind((x, y, z) => (Math.abs(x) > .12 ? room.downArm(x, y, z) + .035 : -1));
  sheet.cover = calm((x, y, z) => height(y) > 1.33 && depth(x, y, z) < -.0045 * room.unit && end(x, y, z) < -.03 * room.unit && onArm(x, y, z) < 0);
  // Down the neck one sees the hood from within, so there only what lies under the mantle goes.
  sheet.inside = calm((x, y, z) => depth(x, y, z) < -.0035 * room.unit && (height(y) < 1.38 || end(x, y, z) < -.012 * room.unit));
  return clasp ? [sheet, small(room, "clasp", clasp, claspOf(room, ease, lift), [[-.08, 1.35 + lift, .04], [.08, 1.43 + lift, .17]], 220, rigid(room.figure, { chest: 1 }))] : [sheet];
}

/** Two round pins with a slack chain between them. */
export function claspOf(room, ease, lift) {
  const pin = (x, y, z) => {
    const q = room.torso(x, y, z) - ease - .002, r = Math.hypot(Math.abs(x) - .056, y - 1.398 - lift);
    if (z < 0 || r > .06) return .05;
    const disc = smax(r - .0145, Math.abs(q - .001) - .0032 - .002 * hump(r, 0, .012), .0018), rim = Math.hypot(r - .0128, q - .0045) - .0022, boss = Math.hypot(r, q - .001) - .0068;
    return Math.min(disc, rim, boss);
  };
  const links = (x, y, z) => {
    const ax = Math.abs(x); if (z < 0 || ax > .055 || Math.abs(y - 1.39 - lift) > .05) return .05;
    const s = 1 - (ax / .05) ** 2, line = 1.394 + lift - .021 * s, q = room.torso(x, y, z) - .0235, bead = ((x / .0074) % 1 + 1) % 1 - .5;
    return Math.hypot(y - line, q) - .0021 - .0012 * Math.cos(bead * Math.PI * 2);
  };
  return (x, y, z) => Math.min(pin(x, y, z), links(x, y, z));
}

/** A hood lying down: rolls of cloth around the neck resting on the mantle, and behind them the empty bag. */
function hoodDown(shoulders, { full = 1, hang = .27 } = {}) {
  /** Drops a point onto the mantle, `up` metres above it. */
  const rest = ([x, y, z, r], up) => {
    for (let i = 0; i < 6; i++) {
      const e = .001, d = shoulders(x, y, z) - up, gx = (shoulders(x + e, y, z) - up - d) / e, gy = (shoulders(x, y + e, z) - up - d) / e, gz = (shoulders(x, y, z + e) - up - d) / e, l = gx * gx + gy * gy + gz * gz || 1;
      x -= gx * d / l; y -= gy * d / l; z -= gz * d / l;
    }
    return [x, y, z, r];
  };
  /** Lifts a point straight up or down until it lies half sunk in the mantle. */
  const seat = ([x, y, z, r]) => { for (let i = 0; i < 12; i++) y -= shoulders(x, y, z) + r * .3; return [x, y, z, r]; };
  const rolls = [
    [[.05, 1.407, .094, .009], ...[[.064, 1.44, .078, .0125], [.082, 1.5, .034, .015], [.089, 1.53, -.025, .016], [.069, 1.53, -.084, .017], [0, 1.52, -.109, .018]].map(seat)],
    [[.057, 1.399, .099, .0105], [.098, 1.44, .078, .0195], [.132, 1.477, .022, .0245], [.138, 1.487, -.045, .027], [.1, 1.48, -.116, .029], [0, 1.464, -.147, .031]].map((p, i) => (i && i < 5 ? rest(p, p[3] * .5) : p)),
    [[.06, 1.40, .094, .008], [.082, 1.437, .075, .015], [.108, 1.47, .028, .02], [.114, 1.484, -.035, .022], [.086, 1.485, -.1, .024], [0, 1.48, -.128, .026]],
  ].map((points, roll) => {
    const size = roll ? full : 1; // the inner roll closes the gap between mantle and shirt, however thin the hood is
    const parts = points.slice(1).map((b, i) => { const a = points[i]; return roundCone([a[0], a[1], a[2]], [b[0], b[1], b[2]], a[3] * size, b[3] * size); });
    return (x, y, z) => { let d = 9; for (const part of parts) d = smin(d, part(x, y, z), .018); return d; };
  });
  const ridge = (v, at, wide) => { const t = (v - at) / wide; return Math.exp(-t * t); };
  return (x, y, z) => {
    if (y < 1.1 || y > 1.58) return .05;
    const ax = Math.abs(x) + .006 * noise(x * 8, y * 12, z * 8 + 3) * (x > 0 ? 1 : -1);
    // Creases run along the rolls, the way a scarf wrinkles.
    const c = x / Math.hypot(x, z + .02), s = (z + .02) / Math.hypot(x, z + .02), r = Math.hypot(x, z + .02), level = y * .8 - r * .6;
    const crease = .0052 * (Math.abs(noise(c * 1.3 + 3, level * 52, s * 1.3)) * 1.9 - .3) + .0025 * noise(c * 2.4, level * 90, s * 2.4 + 7);
    const inner = rolls[0](ax, y, z) + crease, outer = rolls[1](ax, y, z) + crease, filler = rolls[2](ax, y, z);
    // The bag hangs from both shoulders: every fold is a line sagging between those two points.
    const q = 1 - (x / .145) ** 2;
    let d = .05;
    if (q > .02 && z < 0) {
      const sag = (1.472 - y) / q - .012 * noise(x * 9 + 4, y * 7, 1);
      const folds = .0125 * ridge(sag, .055 + .12 * x, .02) + .0095 * ridge(sag, .115 - .16 * x, .019) + .0065 * ridge(sag, .172 + .2 * x, .016) + .003 * ridge(sag, hang - .03, .012);
      const seam = .0022 * Math.exp(-(((x - .02 * smooth(.1, hang, sag)) / .0035) ** 2)) * smooth(.12, .16, sag);
      const back = mix(.158, .183, smooth(1.46, 1.25, y)) + (smooth(-.02, .06, sag) * mix(.03, .024, smooth(.1, hang, sag)) + folds) * Math.sqrt(q) - seam;
      const lip = (sag - hang - .35 * Math.abs(x - .014)) * q * .85;
      d = smax(smax((-z - back) * .8, lip, .03), y - 1.468, .02);
    }
    d = smin(smin(d, outer, .014), filler, .006);
    return smin(d, inner, .007);
  };
}
