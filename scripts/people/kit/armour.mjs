import { clamp, color, ellipsoid, fbm, hump, mix, noise, roundCone, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { grain, hide, neckHole, neckTube } from "./cloth.mjs";
import { footShape } from "./garments.mjs";
import { polish, small } from "./gear.mjs";
import { around as boxAround } from "./sleeves.mjs";
import { fade, rigid } from "./weigh.mjs";

/**
 * Plate armour. Each piece is a shell that follows the body at a distance, cut to shape and hung on one
 * bone (or on the half-turn bone of a joint), so plates slide over each other instead of bending. Only the
 * lowest plate of the shoulder gives a little, to keep touching the arm.
 */
const GOLD = "#c69a48";
/**
 * Polished steel with scratches and a little tarnish in the corners. `worn` from 0 to 1 dulls it in clouds, with dirt and
 * rust in the hollows and long bright scratches.
 */
export function silver({ steel = "#b9bec6", seed = 0, worn = .15, rust = "#5b4431" } = {}) {
  const bright = polish(steel, { grime: "#4a4238", dirty: .75, seed, bright: 1.12 }), base = color(steel), nick = tint(shade([...base], 1.25), [.9, .91, .93], .5), brown = color(rust), dull = shade(tint([...base], [.3, .29, .27], .35), .7);
  return (x, y, z, n, info) => {
    const c = tint(bright(x, y, z, n, info), nick, .35 * smooth(.55, .8, noise(x * 210 + seed, y * 34, z * 210))); if (worn <= 0) return c;
    tint(c, dull, .8 * worn * smooth(-.12, .4, fbm(x * 12 + seed, y * 12, z * 12, 3)));
    tint(c, brown, .75 * worn * smooth(.25, .75, noise(x * 48, y * 48 + seed, z * 48) + 1.1 * info.hollow));
    const cross = noise(x * 34 + y * 70 + seed * 3, y * 6 - x * 14, z * 34); // each scratch is where a stretched noise crosses zero
    return tint(c, nick, .9 * Math.min(worn * 1.6, 1) * smooth(.018, .004, Math.abs(cross)) * smooth(.12, .4, noise(x * 17, y * 17 + 3 * seed, z * 17)));
  };
}
/** Rivets along a rim: round heads `at` metres from the edge, one every `pitch` metres of `run`. Returns metres of relief. */
export const rivets = (edge, run, { at = .0125, pitch = .034, size = .0044, high = .0017 } = {}) => high * smooth(size, size * .55, Math.hypot(edge - at, (((run / pitch) % 1 + 1) % 1 - .5) * pitch));
/**
 * Round rivet heads on a curved plate, where the metres along its rim are hard to come by: one wherever a ray
 * ([from, towards]) meets `form`, none closer to the one before than `pitch`. Returns metres of relief.
 */
export function studs(form, rays, { size = .0044, high = .0017, pitch = .032 } = {}) {
  const cells = new Map(), cell = .012, key = (i, j, k) => (i * 73856093) ^ (j * 19349663) ^ (k * 83492791); let last = null;
  for (const [from, to] of rays) {
    let t = 0, d = 1; for (let i = 0; i < 90 && t < .4 && d > .0003; i++) { d = form(...from.map((v, k) => v + to[k] * t)); t += d * .7; }
    const p = from.map((v, k) => v + to[k] * t); if (d > .0003 || (last && Math.hypot(...p.map((v, k) => v - last[k])) < pitch)) continue; last = p;
    const [a, b, c] = p.map((v) => Math.floor(v / cell));
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const at = key(a + i, b + j, c + k); cells.set(at, [...cells.get(at) ?? [], p]); }
  }
  return (x, y, z) => {
    const near = cells.get(key(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell))); if (!near) return 0;
    let r = 1; for (const p of near) r = Math.min(r, Math.hypot(x - p[0], y - p[1], z - p[2]));
    return high * smooth(size, size * .55, r);
  };
}

/**
 * A plate from its shape. `form` is the distance to its outside, `cut` positive beyond its edge, `edge` how far
 * a place is from the golden rim (all around unless told otherwise); `even` keeps that rim equally wide, which small
 * round caps cannot follow. `look` holds the colours: { steel, gold, worn }; with `gold: null` the rim is plain steel, rolled over.
 */
export function plate(room, { name, form, cut, relief = () => 0, weigh, edge, every, even = true, wide = .007, seed, look = {}, ...rest }) {
  const { gold = GOLD } = look, rim = edge ?? ((x, y, z) => -cut(x, y, z)), rolled = (x, y, z) => { const e = rim(x, y, z), at = every ? ((e % every) + every) % every : e; return .0021 * hump(at, .0036, .0046) - .0009 * hump(at, .0105, .003); };
  return room.layer({
    name, surface: "steel", thick: .005, swell: .006, round: .0013, cell: .0025, hides: .016, press: .0085, bend: .003, reach: .012, still: 1, trim: gold && { hex: gold, wide, at: edge, every, even: even && !every },
    outer: (x, y, z) => { const d = form(x, y, z); return d > .06 ? d - .012 : d - relief(x, y, z) - (gold ? 0 : rolled(x, y, z)); },
    cut, weigh: typeof weigh === "function" ? weigh : rigid(room.figure, weigh), paint: silver({ ...look, seed }), density: () => grain(2.7), ...rest,
  });
}

/** No furrow between the shoulder blades up here, so necklines stay round. */
const nape = ellipsoid([0, 1.395, -.04], [.105, .085, .0985]);

/**
 * Breast and back plate in one: a single deep curve with a ridge down the middle, never two cups. `collar` says that a
 * gorget lies on its neckline, which then needs no rim. Without one neckline and armholes are rolled round a wire, a
 * layer of its own. `straps`: colour of two buckled leather straps that carry it instead of steel over the shoulders.
 */
export function cuirass(room, o = {}) {
  const { lift = .019, waist = .0125, tuck = .012, low = 1.088, collar = false, straps = null, triangles = 820 } = o, [jx, jy] = room.joint("upperArmL"), broad = Math.max(jx / .185, 1), high = straps ? 1.452 : 9;
  const globe = ellipsoid([0, 1.268, .024], [.14, .118, .118]);
  const form = (x, y, z) => smin(smin(room.torso(x, y, z) - mix(waist, lift, smooth(1.1, 1.24, y)) + tuck * hump(y, 1.12, .085) * smooth(.05, .13, Math.abs(x)), globe(x, y, z), .05), nape(x, y, z), .03);
  const wide = straps ? .088 : .079, scoop = straps ? .84 : .95, ring = neckHole(wide, { front: scoop });
  // The nape stands too steep for a ring round the neck: without a gorget over it the plate ends there on a line of its own.
  const hole = collar ? ring : (x, y, z) => smax(ring(x, y, z), mix(-.05, y - 1.455 - .25 * Math.abs(x), smooth(-.045, -.085, z)), .006);
  const ends = (x, y, z, neck) => {
    const ax = Math.abs(x) / broad, strap = .1275 - ax, round = .069 - Math.hypot((y - jy + .012) * .8, z + .006) - 1.1 * (strap + Math.hypot(strap, .009)), arm = straps ? smax(round, (ax - .126) * .83 + (y - high) * .56, .03) : round; // below a strap the edge falls away to the armpit
    return Math.max(low - .012 * hump(ax, 0, .09) * (z > 0 ? 1 : 0) - y, smax(arm, neck, .01), ax - .216, y - high);
  };
  const stud = o.rivets ? rimStuds() : () => 0;
  /** Rows of rivets along the neckline, round both armholes and over the lower edge. */
  function rimStuds() {
    const turns = (n, ray) => Array.from({ length: n + 1 }, (_, i) => ray(i / n * Math.PI * 2 - Math.PI)), kept = (rays) => studs((x, y, z) => { const d = form(x, y, z); return Math.abs(d) < .001 && ends(x, y, z, collar ? -1 : hole(x, y, z)) > -.007 ? 1 : d; }, rays);
    const neck = collar ? [] : turns(160, (a) => [[(wide + .0095) * Math.sin(a), 1.6, -.012 + (wide + .0095) * Math.cos(a) / (Math.cos(a) > 0 ? scoop : 1)], [0, -1, 0]]).filter(([from]) => from[2] > -.06); // the nape is too steep for them
    const arm = (side) => turns(120, (a) => [[side * .3, jy - .012 + .0815 * Math.cos(a) / .8, -.006 + .0815 * Math.sin(a)], [-side, 0, 0]]).filter(([from]) => from[1] < jy + .075);
    const hem = turns(200, (a) => [[Math.sin(a) * .4, low + .012, Math.cos(a) * .4], [-Math.sin(a), 0, -Math.cos(a)]]);
    const rows = [neck, arm(1), arm(-1), hem].map(kept); return (x, y, z) => rows.reduce((most, row) => Math.max(most, row(x, y, z)), 0);
  }
  const main = plate(room, {
    name: "cuirass", trunk: true, form, cut: (x, y, z) => ends(x, y, z, hole(x, y, z)), ...collar && { edge: (x, y, z) => -ends(x, y, z, -1) }, weigh: { chest: 1 }, seed: 1, hides: collar ? .03 : .045, triangles, bounds: boxAround(room, low - .01, 1.52, .05),
    relief: (x, y, z) => .006 * Math.exp(-Math.abs(x) / .012) * smooth(.0, .06, z) * smooth(1.31, 1.27, y) + .0075 * smooth(low + .024, low, y) + .002 * hump(y - low - .034 - .25 * Math.abs(x) * (z > 0 ? 1 : 0), 0, .0075) + stud(x, y, z),
    density: (x, y, z) => grain(z > .03 ? 2.2 : 3.6), look: o.look, ...o.layer,
  });
  if (collar) return main;
  /** One tube, equally thick everywhere, however slanting the cut meets the steel. */
  const wire = (x, y, z) => {
    const d = form(x, y, z), edge = (x, y, z) => ends(x, y, z, hole(x, y, z)), c = edge(x, y, z); if (y < low + .06 || Math.abs(d) > .02 || Math.abs(c) > .03) return Math.max(Math.abs(d) - .004, Math.abs(c) * .3 - .003, .004);
    const slope = (f) => { const e = .0015; return [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)].map((v) => v / (2 * e)); }, n = slope(form), g = slope(edge), lean = (n[0] * g[0] + n[1] * g[1] + n[2] * g[2]) / (n[0] ** 2 + n[1] ** 2 + n[2] ** 2 || 1);
    return Math.hypot(d + .0014, (c + .0006) / clamp(Math.hypot(g[0] - n[0] * lean, g[1] - n[1] * lean, g[2] - n[2] * lean), .3, 2)) - .0055;
  };
  const rim = room.layer({ name: "cuirass rim", surface: "steel", triangles: 420, cell: .0022, naked: true, still: 1, bend: .002, press: 0, bounds: boxAround(room, 1.2, 1.53, .055), outer: wire, cut: () => -1, weigh: rigid(room.figure, { chest: 1 }), paint: silver({ ...o.look, seed: 8 }), density: () => grain(2.4) });
  if (!straps) return [main, rim];
  // Breast and back hang on two leather straps over the shoulders, buckled in front.
  const over = (x, y, z) => smin(room.torso(x, y, z) - .0165, form(x, y, z) - .0035, .012), at = .1 * broad, leather = hide(straps, { scuff: .45, seed: 52 }), brass = polish(o.metal ?? "#b08d52");
  const buckle = (x, y, z) => { if (z < 0) return 9; const u = Math.abs(Math.abs(x) - at), v = Math.abs(y - 1.449); return Math.max(Math.abs(Math.max(u - .0245, v - .011)) - .0021, Math.abs(over(x, y, z) - .0012) - .0021); };
  return [main, rim, room.layer({
    name: "cuirass straps", surface: "leather", triangles: 260, cell: .0024, thick: .0042, swell: .002, round: .0015, naked: true, still: 1, bounds: [[-.17, 1.34, -.17], [.17, 1.52, .18]], outer: over, extra: buckle, weigh: rigid(room.figure, { chest: 1 }),
    cut: (x, y) => Math.max(Math.abs(Math.abs(x) - at) - .022, 1.432 - y),
    paint: (x, y, z, n, info) => (buckle(x, y, z) < .0008 ? brass(x, y, z, n, info) : tint(leather(x, y, z, n, info), [.72, .6, .42], .6 * hump(.022 - Math.abs(Math.abs(x) - at), .0035, .0012))), density: () => grain(2.2),
  })];
}
/** A golden sun on the breast plate: eight rays around a polished boss. */
export function emblem(room, breast, o = {}) {
  const { hex = GOLD, at = [0, 1.342], size = .033, triangles = 180 } = o, { outer } = breast.shape;
  const sun = (x, y, z) => {
    const u = x - at[0], v = y - at[1], r = Math.hypot(u, v); if (z < 0 || r > size * 1.6) return .02;
    const rise = outer(x, y, z), turn = Math.atan2(v, u) / Math.PI * 4, ray = Math.abs(((turn % 1) + 1) % 1 - .5) * 2;
    const rays = smax((r - size * mix(.42, 1, ray ** 1.7)) * .5, Math.abs(rise - .0006) - mix(.0034, .0016, r / size), .001);
    return Math.min(rays, Math.hypot(r, rise * 1.9) - size * .3);
  };
  return small(room, "sun", hex, sun, [[at[0] - size * 1.1, at[1] - size * 1.1, .06], [at[0] + size * 1.1, at[1] + size * 1.1, .24]], triangles, rigid(room.figure, { chest: 1 }), { surface: "gold" });
}

/** A steel collar that covers the edge of the breast plate and guards the throat. wide: how far it reaches from the middle of the neck; lift: how many metres higher it lies, for somebody who wears a tabard under it. */
export function gorget(room, o = {}) {
  // It stands up around the neck, turns over in a soft bend and lies on top of the breast plate.
  const { triangles = 440, high = 1.484, wide = .112, lift = 0 } = o, away = (x, z) => Math.hypot(x, z + .014);
  const tube = neckTube(room, .0088), swell = ellipsoid([0, 1.408, .032], [.082, .066, .0745]), raised = (x) => lift * smooth(.118, .088, Math.abs(x)); // not below the shoulder plates
  const form = (x, y, z) => smin(smin(smin(room.torso(x, y, z) - .0245, nape(x, y, z) - .0065, .03), swell(x, y, z), .04) - raised(x), tube(x, z), .028);
  // In front it ends in a circle round the neck; a back stands too steep for that and gets a line of its own, whatever its depth.
  const cut = (x, y, z) => smax(y - high - .058 * smooth(.09, -.012, z) - .9 * raised(x) * smooth(.035, .075, Math.abs(x)), mix(away(x, z) - wide - .014 * hump(x, 0, .05) * (z > 0 ? 1 : .4), 1.437 + .2 * Math.abs(x) - y, smooth(-.045, -.095, z)), .004);
  return plate(room, {
    name: "gorget", look: o.look, boxed: true, form, cut, weigh: { chest: .85, neck: .15 }, seed: 5, hides: .046, triangles, bounds: [[-.14, 1.36, -.15], [.14, 1.57, .13]],
    density: () => grain(2.2), lenses: [[0, 1.385, .125, .035, 1.4]], ...o.layer,
  });
}

/** Hoops of steel below the waist: one shell with steps in it, since lames this narrow never need to part. */
export function fauld(room, o = {}) {
  const { top = 1.056, low = .948, lames = 3, lift = .0105, flare = .021, triangles = 400 } = o, pitch = (top - low) / lames;
  // Metres up from the lowest edge, which dips a little in front and behind.
  const rise = (x, y, z) => y - low + .1 * pitch * Math.cos(Math.atan2(x, z) * 2);
  return plate(room, {
    name: "fauld", look: o.look, cut: (x, y, z) => Math.max(y - top - .012, -rise(x, y, z)), edge: rise, every: pitch, wide: .0062,
    weigh: fade(rigid(room.figure, { hips: .92, spine: .08 }), rigid(room.figure, { hips: .7, spine: .3 }), (x, y) => smooth(low, top, room.figure.height(y))),
    seed: 8, triangles, hides: .03, bounds: boxAround(room, low - .01, top + .01, .075),
    form(x, y, z) {
      const up = Math.max(rise(x, y, z) / pitch, 0), f = up - Math.floor(up); // each hoop leans out towards its lower edge
      return smin(room.torso(x, y, z), room.leg(x, y, z), .05) - lift - flare * (1 - Math.min(up / lames, 1)) - .0042 * smooth(1, .12, f) * (up < 1 ? 1 : smooth(0, .17, f));
    }, ...o.layer,
  });
}

/** Hinges for the caps of the pauldrons, a little inside and above the joint: `extras: [...shoulderBones()]` in createFigure for everybody in plate. */
export const shoulderBones = () => [["L", 1], ["R", -1]].map(([side, s]) => ({ name: `upperArm${side}.lift.cap`, parent: `shoulder${side}`, at: [.114 * s, .035, -.012] }));
/** Turns a place about a point, seen from the front, on both sides alike. */
const about = (x, y, [px, py], angle) => { const c = Math.cos(angle), s = Math.sin(angle), dx = Math.abs(x) - px, dy = y - py; return [px + dx * c - dy * s, py + dx * s + dy * c]; };

/**
 * Shoulders: a cap that rides over the plates in `over` and `lames` that follow the arm, each a little more than the one
 * above. `size` follows the thickness of the arm. Returns [cap, ...lames]; give them all to `gambeson` as `plate`.
 */
export function pauldrons(room, o = {}) {
  const { triangles = 270, size = mix(1, room.body.slim / .93, .8), lames: count = 2, over = [], look, studs = false } = o, shell = (k) => ellipsoid([.002, -.012, -.001], [.0835 * k * size, .108 * k * size, .0885 * k * size]);
  const { figure } = room, shells = Array.from({ length: count + 1 }, (_, i) => shell(1 - .045 * i)), broad = room.joint("upperArmL")[0] / .185;
  const around = (a) => Math.abs(Math.atan2(a[2], a[0] + .012)) - 1.9; // open towards the armpit
  const bounds = [[-.36, 1.2, -.18], [.36, 1.55, .17]], stud = (e, a) => (studs ? rivets(e, Math.atan2(a[2], a[0]) * .08, { at: .0145, pitch: .03 }) : 0);
  // The cap is one stiff piece. It is shaped to lie on collar and breast plate of a person who stands with hanging arms,
  // and from there turned back to the bench, where the arms stick out.
  const lifted = figure.order.includes("upperArmL.lift.cap"), hinge = [.139 * broad, room.joint("upperArmL")[1] + .04], hang = lifted ? .57 * .5 * .65 : 0;
  const standing = (x, y, z) => [...about(x, y, hinge, -hang), z], ofArm = (x, y, z) => room.inArm(...about(x, y, room.joint("upperArmL"), hang * 1.6), z);
  const cap = plate(room, {
    name: "pauldron", look, weigh: lifted ? { "upperArm*.lift.cap": .65, chest: .35 } : fade(rigid(figure, { chest: 1 }), rigid(figure, { "upperArm*.half": .6, chest: .4 }), (x) => smooth(.085, .165, Math.abs(x) / room.unit)), seed: 11, hides: .05, triangles: triangles * 2.2, bounds,
    form: (x, y, z) => { const at = standing(x, y, z), a = ofArm(...at); return over.reduce((d, plate) => smin(d, plate.shape.outer(...at) - .0075, .01), smin(shells[0](...a), room.torso(...at) - .0345, .055)); },
    cut: (x, y, z) => { const [ax, ay] = standing(x, y, z), a = ofArm(ax, ay, z); return smax(smax(.104 * broad + 1.6 * z * z - ax, -.03 * size - a[1], .012), 1.374 + .5 * Math.max(.15 * broad - ax, 0) + .02 * smooth(0, .09, Math.abs(z)) - ay, .02); },
    relief: (x, y, z) => .0022 * hump(ofArm(...standing(x, y, z))[1], .004, .012), ...o.layer, // any narrower and its underside mirrors the ground in dark specks
  });
  // The first lame turns a bit over half as far as the arm, each next one starts out with the one above and turns further
  // at its lower rim. Turned further apart than this they would cut through each other when the arm swings.
  const low = (i) => size * (-.057 - (count > 2 ? .032 : .038) * (i - 1)), high = (i) => (i === 1 ? -.004 : low(i - 1) + .027 * size), share = [.5, .57, .62, .8, .9, .97, 1];
  const turning = (i) => (i === 1 ? rigid(figure, { "upperArm*.lift": 1 }) : fade(rigid(figure, { "upperArm*.half": 1 }), rigid(figure, { "upperArm*": 1 }), room.fromBind((x, y, z) => mix(share[i], share[i + 1], smooth(high(i) - .005, low(i), room.inArm(x, y, z)[1])) * 2 - 1)));
  // Like shingles, each flares over the next and tucks its top under the one before.
  const flare = (i, y) => .003 * smooth(high(i), low(i), y) - (i > 1 ? .0025 * smooth(high(i) - .025, high(i) - .005, y) : 0);
  const lames = Array.from({ length: count }, (_, n) => n + 1).map((i) => {
    // The lower edge rises towards the armpit; the upper one hides under the plate above.
    const above = (a) => a[1] - low(i) - .009 * smooth(.3, 1.4, Math.abs(Math.atan2(a[2], a[0])));
    return plate(room, {
      name: `pauldron ${i + 1}`, look, weigh: turning(i), seed: 13 + i, triangles, bounds, hides: 9,
      form: (x, y, z) => { const a = room.inArm(x, y, z), d = shells[i](a[0], a[1] + i * .008, a[2]); return (count > 2 ? smin(d, room.armUpper(x, y, z) - .0255 + .002 * i, .02) : d) - flare(i, a[1]); },
      cut: (x, y, z) => { const a = room.inArm(x, y, z); return smax(smax(a[1] - high(i), -above(a), .004), around(a) * .07, .012); },
      edge: (x, y, z) => Math.max(above(room.inArm(x, y, z)), 0), relief: (x, y, z) => { const a = room.inArm(x, y, z); return stud(above(a), a); },
      ...o.layer,
    });
  });
  return [cap, ...lames];
}

/** Elbow cops with a small wing on the outside; they turn half as far as the forearm. */
export function couters(room, o = {}) {
  const { triangles = 260, look } = o, k = mix(1, room.body.slim / .84, .7), dome = ellipsoid([.003, 0, -.004], [.0515 * k, .058 * k, .0525 * k]), wing = ellipsoid([.05 * k, 0, .012], [.0095, .043, .041]);
  return plate(room, {
    name: "couters", look, even: false, weigh: { "lowerArm*.half": 1 }, seed: 21, triangles, hides: .022, bounds: [[-.46, 1.1, -.1], [.46, 1.29, .1]],
    form: (x, y, z) => { const a = room.inFore(x, y, z); return smin(dome(...a), wing(...a), .02); },
    cut: (x, y, z) => { const a = room.inFore(x, y, z); return smax(Math.abs(a[1]) - .046 + .2 * Math.max(a[2], 0), a[2] - mix(.031 * k, .052, smooth(.03 * k, .046 * k, a[0])), .012); },
    relief: (x, y, z) => { const a = room.inFore(x, y, z); return .0035 * Math.exp(-Math.abs(a[1]) / .006) * smooth(.01, -.01, a[2]); }, ...o.layer,
  });
}

/** Forearm guards, closed all round and flared at both ends. */
export function vambraces(room, o = {}) {
  const { triangles = 380, from = .05, to = .232, look } = o;
  const cut = (x, y, z) => { const s = -room.inFore(x, y, z)[1]; return Math.max(from - s, s - to); };
  return plate(room, {
    name: "vambraces", look, cut, weigh: { "lowerArm*": 1 }, seed: 24, triangles, hides: .045, bounds: [[-.58, .96, -.09], [.58, 1.2, .11]],
    form: (x, y, z) => { const s = -room.inFore(x, y, z)[1]; return room.armLower(x, y, z) - .0125 - .005 * smooth(from + .04, from, s) - .0055 * smooth(to - .04, to, s); },
    relief(x, y, z) { const a = room.inFore(x, y, z), turn = Math.atan2(a[2], a[0]); return .0034 * Math.exp(-Math.abs(turn) / .1) + .0022 * (hump(-a[1], from + .03, .006) + hump(-a[1], to - .032, .006)); }, ...o.layer,
  });
}

/**
 * Leather gloves under steel: a plate on the back of the hand that ends just short of the knuckles, scalloped like them,
 * and a flared cuff that covers the end of the vambrace. `cuff: false` leaves only the back plate. Returns [gloves, plates].
 */
export function gauntlets(room, o = {}) {
  const { hex = "#332c2a", triangles = 760, plates = 420, cuff = true, look } = o, base = color(hex), pale = color("#7a6656"), top = .19;
  const down = (x, y, z) => -room.inFore(x, y, z)[1]; // metres below the elbow; the wrist is at .255
  const onHand = (x, y, z) => { const h = room.inHand(x, y, z); return smax(Math.max(.0035 - h[0], h[1] - (cuff ? .03 : .012)), Math.max(-.079 + .004 * Math.cos(h[2] * 280) + .5 * Math.max(-h[2] - .012, 0) - h[1], Math.abs(h[2] - .004) - .043), .005); };
  const cut = (x, y, z) => { if (!cuff) return onHand(x, y, z); const h = room.inHand(x, y, z), s = down(x, y, z); return smin(onHand(x, y, z), Math.max(top - s, s - .252 - .012 * smooth(-.01, .015, h[0])), .012); };
  const back = plate(room, {
    name: "hand plates", look, even: false, cut, seed: 27, triangles: cuff ? plates : 240, wide: .0045, cell: .0018, thick: .0032, hides: .03, bounds: [[-.68, .83, -.09], [.68, 1.1, .13]],
    weigh: fade(rigid(room.figure, { "lowerArm*": 1 }), rigid(room.figure, { "hand*": 1 }), room.fromBind((x, y, z) => smooth(.238, .262, down(x, y, z)))),
    edge: (x, y, z) => -cut(x, y, z),
    form: (x, y, z) => { const s = down(x, y, z), h = room.hand(x, y, z); return cuff ? mix(smin(h, room.armLower(x, y, z), .02) - mix(.0135, .0245, smooth(.245, top, s)), h - .0058, smooth(.246, .272, s)) : h - .0058; },
    relief: (x, y, z) => { const h = room.inHand(x, y, z), s = down(x, y, z); return .0018 * hump(((h[1] + .1) / .021 % 1), .5, .5) * (h[1] < -.012 ? 1 : 0) + (cuff ? .0022 * hump(s, .236, .006) : 0); }, density: () => grain(1.8), ...o.layer,
  });
  const glove = room.layer({
    name: "gloves", under: [back], press: .0042, surface: "gloves", triangles, cell: .0013, reach: .004, still: 1, bounds: [[-.68, .78, -.09], [.68, 1.08, .14]],
    outer: (x, y, z) => smin(room.hand(x, y, z), room.armLower(x, y, z), .012) - .0016 - .0012 * hump(-room.inFore(x, y, z)[1], .236, .005), cut: (x, y, z) => .205 + room.inFore(x, y, z)[1],
    weigh: cuff ? fade(back.weigh, room.weigh, room.fromBind((x, y, z) => smooth(.262, .285, down(x, y, z)))) : room.weigh, // inside the cuff it goes with the steel
    paint(x, y, z, n, info) {
      const c = shade([...base], 1 + .28 * noise(x * 60, y * 60, z * 60) + .12 * noise(x * 210, y * 210, z * 210));
      tint(c, pale, .55 * clamp(info.edge * 1.2 - .12, 0, 1)); return shade(c, 1 - .4 * info.hollow);
    },
    lenses: [[room.body.wrist[0] / room.unit + .075, room.figure.height(room.body.wrist[1]) - .1, .03, .07, .55]], density: () => grain(1.9), ...o.layer,
  });
  return [glove, back];
}

/** Plates over the front and the outside of the thighs. Give them to the trousers in `under`, together with the leg harness. */
export function cuisses(room, o = {}) {
  const { triangles = 380, look } = o, down = (x, y, z) => -room.inThigh(x, y, z)[1], side = (x, y, z) => { const a = room.inThigh(x, y, z); return Math.atan2(a[0], a[2]); };
  return plate(room, {
    name: "cuisses", look, weigh: { "upperLeg*": 1 }, seed: 41, triangles, bounds: [[-.3, .5, -.16], [.3, .9, .17]],
    form: (x, y, z) => { const s = down(x, y, z); return room.leg(x, y, z) - .0125 - .006 * smooth(.16, .1, s) - .006 * smooth(.31, .37, s); },
    cut: (x, y, z) => { const s = down(x, y, z), a = side(x, y, z); return Math.max(.1 + .02 * Math.cos(a) - s, s - .362, (Math.abs(a - .35) - 1.75) * .08); },
    relief: (x, y, z) => .0022 * (hump(down(x, y, z), .15, .006) + hump(down(x, y, z), .33, .006)) + .003 * Math.exp(-Math.abs(side(x, y, z) - .1) / .06), ...o.layer,
  });
}

/** Knee cops on the half-turn bone, shin guards on the shin, and shoes of narrow lames. */
export function legHarness(room, o = {}) {
  const { triangles = [280, 400, 620], look } = o, k = mix(1, room.body.thick / .98, .8), dome = ellipsoid([0, .003, .008], [.0635 * k, .077, .0675 * k]), wing = ellipsoid([.061 * k, 0, -.004], [.0095, .044, .046]);
  const knee = plate(room, {
    name: "poleyns", look, even: false, weigh: { "lowerLeg*.half": 1 }, seed: 31, triangles: triangles[0], hides: .022, bounds: [[-.24, .4, -.09], [.24, .6, .12]],
    form: (x, y, z) => { const a = room.inShin(x, y, z); return smin(dome(...a), wing(...a), .02); },
    cut: (x, y, z) => { const a = room.inShin(x, y, z); return smax(Math.abs(a[1]) - .064 + .25 * Math.max(-a[2], 0), -.006 - a[2] - .038 * smooth(.038 * k, .056 * k, a[0]), .014); },
    relief: (x, y, z) => { const a = room.inShin(x, y, z); return .004 * Math.exp(-Math.abs(a[1] - .004) / .007) * smooth(.01, .04, a[2]) + .002 * hump(Math.abs(a[1]), .036, .0065); }, ...o.layer,
  });
  const from = .058, to = .372;
  const shin = plate(room, {
    name: "greaves", look, weigh: { "lowerLeg*": 1 }, seed: 34, triangles: triangles[1], bounds: [[-.26, .1, -.12], [.26, .47, .12]],
    cut: (x, y, z) => { const a = room.inShin(x, y, z), s = -a[1]; return Math.max(from + .03 * smooth(.03, -.05, a[2]) - s, s - to + .018 * smooth(.02, -.04, a[2])); },
    // Full over the calf, close above the ankle, and flared only at the very ends: a greave is no pipe.
    form: (x, y, z) => { const [, down, z1] = room.inShin(x, y, z), s = -down; return room.legLower(x, y, z) - .0125 - .009 * hump(s, .15, .095) * smooth(.02, -.05, z1) + .004 * hump(s, .3, .07) - .005 * smooth(from + .03, from, s) - .009 * smooth(to - .035, to, s); },
    relief(x, y, z) { const a = room.inShin(x, y, z); return .0046 * Math.exp(-Math.abs(Math.atan2(a[0], a[2])) / .085) * smooth(.36, .3, -a[1]) + .0022 * hump(-a[1], to - .036, .0065); }, ...o.layer,
  });
  const point = roundCone([.003, .04, .13], [.001, .033, .194], .036, .009), { foot, sole, place } = footShape(room), shine = silver({ ...look, seed: 37 }), dark = color("#1f1a17");
  const lame = (x, y, z) => { const [, pz] = place(x, z), s = Math.max((pz + .012) / .031, 0), f = s - Math.floor(s); return .0048 * smooth(0, .3, f) * (1 - .9 * f) * smooth(.018, .034, y) * smooth(-.02, .0, pz); };
  const steel = (x, y, z) => { const [px, pz] = place(x, z); return smin(smin(foot(x, y, z), point(px, y, pz), .03), room.legLower(x, y, z) - .0065, .03); }; // the ankle runs on under the shin guard
  const shoe = room.layer({
    name: "sabatons", under: [shin], press: .0085, surface: "steel", triangles: triangles[2], cell: .0024, bend: .003, still: 1, reach: .006, bounds: [[-.25, -.006, -.14], [.25, .2, .25]],
    outer: (x, y, z) => steel(x, y, z) - .003 - lame(x, y, z), cut: (x, y) => Math.max(y - .178, .004 - y), extra: sole,
    paint(x, y, z, n, info) { return sole(x, y, z) < .0008 && y < .032 ? shade([...dark], 1 + info.edge) : shine(x, y, z, n, info); }, density: (x, y) => grain(y < .012 ? 5 : 2.6), ...o.layer,
  });
  return [knee, shin, shoe];
}

/**
 * Simple shin guards, strapped over the boots or trousers given in `over` (layers): steel with a keel down the front
 * that reaches `wrap` radians round the shin to either side. `from` and `to` are metres below the knee, `at` where the
 * two `strap`s sit. Returns two layers, steel and leather.
 */
export function shinGuards(room, o = {}) {
  const { from = .05, to = .345, over = [], look = {}, strap = "#6b4427", triangles = 620, wrap = 1.95, at = [.2, .285] } = o;
  const under = (x, y, z) => over.reduce((d, { shape }) => smin(d, Math.max(shape.outer(x, y, z), shape.cut(x, y, z) - .02), .01), room.legLower(x, y, z) - .009);
  const round = (x, y, z) => { const a = room.inShin(x, y, z); return [Math.abs(Math.atan2(a[0], a[2])), -a[1]]; };
  // Flared at the knee and over the instep; the keel makes two planes of it that catch the light one after the other.
  const form = (x, y, z) => { const [turn, s] = round(x, y, z); return under(x, y, z) - .0045 - .007 * smooth(from + .045, from - .01, s) - .005 * smooth(to - .05, to, s) - .0115 * Math.exp(-turn / .3) * smooth(to + .03, from + .1, s); };
  const cut = (x, y, z) => { const [turn, s] = round(x, y, z); return smax(Math.max(from - .034 * hump(turn, 0, .8) - s, s - to - .022 * hump(turn, 0, .8)), (turn - wrap - .25 * smooth(from + .02, from + .12, s) * smooth(to, to - .12, s)) * .055, .014); };
  const plates = plate(room, { name: "shin guards", look, form, cut, weigh: { "lowerLeg*": 1 }, seed: 61, triangles, hides: .02, still: 1, bounds: [[-.26, .06, -.14], [.26, .52, .15]], density: () => grain(2.4), ...o.layer });
  const straps = room.layer({
    name: "shin straps", surface: "leather", triangles: 210, cell: .0024, thick: .004, swell: .002, round: .0014, naked: true, still: 1, bounds: [[-.26, .1, -.15], [.26, .44, .14]], weigh: rigid(room.figure, { "lowerLeg*": 1 }),
    outer: (x, y, z) => Math.min(under(x, y, z) - .0045, smax(form(x, y, z) - .0035, cut(x, y, z) - .004, .004)),
    cut: (x, y, z) => { const [turn, s] = round(x, y, z); return Math.max(Math.min(...at.map((h) => Math.abs(s - h - .012 * smooth(1.2, 3, turn)))) - .0095, (wrap - .32 - turn) * .055); },
    paint: hide(strap, { scuff: .6, seed: 3 }), density: () => grain(2.6),
  });
  return [plates, straps];
}
