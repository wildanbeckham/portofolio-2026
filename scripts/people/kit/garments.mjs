import { clamp, color, ellipsoid, hump, mix, noise, roundCone, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { crumple, dye, grain, hide, neckHole, neckTube, pull, stitches } from "./cloth.mjs";
import { buttons, printed, spread } from "./pattern.mjs";
import { armhole, around, besideArm, cuffed, lapWeights, rolledCuff, sewnIn, sleeve, sleeveEnd, sleeveWeights } from "./sleeves.mjs";
import { fade, rigid } from "./weigh.mjs";

/** Everyday clothes. Every function takes the dressing room and a few choices and returns a layer to wear. */

/** How far from the middle the trunk may reach before it is an arm that hangs there: the gap between them widens downwards. */
const flank = (y, at = .15) => at + .45 * Math.max(1.3 - y, 0);
/**
 * A loose shirt.
 *   collar   "laced": a slit down to `vee`, laced; "turned": a folded collar and buttons all the way down (returns [shirt, collar]); "band": a low standing band and a short row of buttons
 *   sleeves  "rolled" above the elbow at `roll`; "pushed" up to `push` in thick folds; "long" with a cuff at `wrist` (all in metres from the shoulder; elbow .285, wrist .54)
 *   stand    how many metres higher than usual a "band" stands up around the neck
 *   belted   height of a belt it blouses over; 0 lets it hang. `hem` is where the tails end
 *   pattern  checks(room, ...) or stripes(room, ...) from pattern.mjs, instead of the plain `hex`
 */
export function shirt(room, o = {}) {
  const { hex = "#cfc3aa", collar = "laced", sleeves = "rolled", hem = .895, vee = collar === "laced" ? 1.318 : collar === "turned" ? 1.404 : 1.36, roll = .205, push = .37, wrist = .528, stand = 0, ease = .013, belted = 0, pattern = null, button = "#e4dcc8", triangles = 1100 } = o, under = besideArm(room, o.under ?? []);
  const { snug, joint: [jx, jy] } = armhole(room), plain = collar === "laced", to = { rolled: roll, pushed: push, long: wrist }[sleeves];
  const loose = sleeve(room, { to, ease: ease * .75, wide: sleeves === "rolled" ? .0055 : .003, pile: sleeves === "pushed" ? 2.1 : 1, seed: 1 }), arm = sleeves === "long" ? cuffed(room, loose, { to }) : loose;
  const cuff = sleeves === "rolled" ? rolledCuff(room, { at: roll }) : () => 9, tube = neckTube(room);
  const trunk = (x, y, z) => {
    const t = smin(room.torso(x, y, z) + ease * .45, room.calmTorso(x, y, z), .02); if (t > .12) return t - .04;
    const turn = Math.atan2(z, x), tail = smooth(1.0, .88, y);
    const belly = belted ? .009 * smooth(belted + .008, belted + .044, y) * smooth(belted + .2, belted + .05, y) : 0; // cloth pulled up a little over the belt
    const d = smin(t, room.leg(x, y, z), .06) - ease - belly - tail * (.012 + .0045 * Math.sin(turn * 9 + 2 * noise(turn, y * 6, 2))) - drapes(x, y, z, turn) * (1 - tail);
    return collar === "band" && y > 1.42 ? smin(d, tube(x, z) - .0125, .012) : d;
  };
  // It hangs from chest and shoulder blades in a few long folds, and creases across only where it is gathered at the waist.
  const drapes = (x, y, z, turn) => {
    const long = noise(turn * 2.6 + x * 5, y * 1.6, 5.3), low = smooth(1.36, 1.2, y);
    return .0075 * low * smooth(.02, .5, long) + (belted ? .004 * hump(y, belted + .05, .06) * crumple(y, turn, .042, 3) : 0) + .0012 * crumple(y, turn, .09, 3) * smooth(1.42, 1.3, y);
  };
  const cloth = sewnIn(room, trunk, arm), placket = (x, y, z) => (plain || z < 0 ? 0 : smooth(.0165, .0145, Math.abs(x - .002)));
  const outer = (x, y, z) => {
    let d = cloth(x, y, z); if (d > .1) return d;
    d -= .0045 * pull(Math.abs(x) - jx + .02, y - jy + .07, 5, x > 0 ? 1.3 : 4.1, .13) * smooth(.02, .06, Math.abs(z)) * (1 - snug(x, y, z)); // from the armpit
    return d - .0016 * placket(x, y, z);
  };
  const hole = neckHole(plain ? .066 : .0635, { front: plain ? .98 : 1.02, side: 1.02 });
  const slit = (x, y, z) => (z > 0 ? Math.min(mix(-.028, plain ? .034 : .026, smooth(vee - .012, 1.455, y)) + .5 * Math.max(y - 1.438, 0), .054) - Math.abs(x) : -.05);
  const top = (x, y, z) => (collar === "band" ? y - 1.478 - stand - .034 * smooth(.05, -.04, z) : -.1), neck = (x, y, z) => smax(collar === "band" ? top(x, y, z) : hole(x, y, z), slit(x, y, z), .012), end = sleeveEnd(room, to);
  const lowest = (x, z) => hem + .034 * smooth(.09, .165, Math.abs(x)) + .003 * noise(x * 20, 1, z * 20); // cut up at the sides
  const cut = (x, y, z) => smax(smax(neck(x, y, z), end(x, y, z), .004), lowest(x, z) - y, .004);
  const laces = !plain ? [] : [0, 1, 2].flatMap((i) => {
    const y = vee + .026 + i * .027, w = .013 + i * .0058;
    return [roundCone([-w, y, 0], [w, y + .017, 0], .0016), roundCone([w, y, 0], [-w, y + .017, 0], .0016)];
  });
  const lace = (x, y, z) => {
    if (!plain || z < 0 || Math.abs(x) > .045 || y < vee || y > vee + .12) return 9;
    let d = 9; for (const l of laces) d = Math.min(d, l(x, y, 0));
    return Math.hypot(Math.max(d + .0016, 0), room.torso(x, y, z) - ease - .002) - .0022;
  };
  const row = collar === "turned" ? spread(vee - .02, (belted || hem + .05) + .03, 5) : spread(vee - .012, 1.2, 3), studs = plain ? () => 9 : buttons(row, outer, { x: .002 });
  const dyed = printed(dye(hex, { wear: .2, vary: .07 }), hex, pattern), leather = color("#5a3b24"), stud = color(button);
  const body = room.layer({
    name: "shirt", surface: "linen", press: .0085, triangles, thick: .0055, swell: .004, cell: .0028, bounds: around(room, hem, 1.54, .06, to > .3 ? .62 : .46), outer, cut, under, follows: under.filter(({ name }) => name === "vest"), extra: (x, y, z) => Math.min(lace(x, y, z), cuff(x, y, z), studs(x, y, z)), weigh: lapWeights(room, sleeveWeights(room), .035), lenses: [[0, vee + .075, .1, .05, plain ? 1.7 : .8], [.2, 1.31, 0, .08, .3]],
    paint(x, y, z, n, info) {
      if (lace(x, y, z) < .0015) return shade([...leather], .9 + .3 * info.edge);
      if (studs(x, y, z) < .0008) return shade([...stud], .82 + .3 * info.edge - .3 * info.hollow);
      const c = dyed(x, y, z, n, info), e = -neck(x, y, z), s = sleeves === "long" ? Math.abs(room.downArm(x, y, z) - to + .042) : 1;
      tint(c, [.4, .31, .2], .22 * smooth(.016, 0, e));
      shade(c, 1 - .28 * hump(Math.abs(x - .002), .0152, .0016) * (plain || z < 0 ? 0 : 1) - (s < .003 && Math.abs(x) > .3 ? .2 : 0));
      return shade(c, 1 - .16 * hump(e, .008, .002));
    },
    density: (x, y, z) => grain(pattern ? 2.2 : Math.abs(x) > .17 ? 2.5 : z > .02 ? 1.7 : 3.5), ...o.layer,
  });
  return collar === "turned" ? [body, turnedCollar(room, { hex, pattern, ease, under })] : body;
}

/** The folded collar of a shirt: it stands up round the neck, turns over and ends in two points in front. */
export function turnedCollar(room, o = {}) {
  const { hex = "#cfc3aa", pattern = null, ease = .013, leaf = .038, point = .03, high = 1.494, triangles = 320, under = [] } = o, tube = neckTube(room), lines = pattern && ((x, y, z, n) => pattern(x, y, z, n, [Math.atan2(x, z) * .075, drop(x, y, z)]));
  const fold = (z) => high - .026 * smooth(-.03, .06, z) + .012 * smooth(.0, -.07, z); // it stands higher behind
  // The leaf slopes away from the neck and comes to lie on the shoulders.
  const outer = (x, y, z) => smin((tube(x, z) - .0095 - .62 * Math.max(fold(z) - y, 0)) * .84, room.torso(x, y, z) - ease - .0085, .01);
  const front = (x, z) => smooth(.02, .075, z) * smooth(.07, .02, Math.abs(x));
  const drop = (x, y, z) => (fold(z) - y) * .8 + .55 * Math.max(tube(x, z) - .0085, 0); // metres of cloth below the fold
  const cut = (x, y, z) => Math.max(y - fold(z), drop(x, y, z) - leaf - point * front(x, z), z > 0 ? .0085 + .34 * Math.max(fold(z) - y, 0) - Math.abs(x) : -.05);
  return room.layer({
    name: "collar", surface: "linen", triangles, cell: .0022, thick: .006, swell: .001, naked: true, still: 1, bounds: [[-.14, 1.37, -.15], [.14, 1.54, .16]], outer, cut, under, weigh: room.weigh,
    paint: (() => { const dyed = printed(dye(hex, { wear: .25, vary: .06 }), hex, lines); return (x, y, z, n, info) => { const e = -cut(x, y, z); return shade(dyed(x, y, z, n, info), 1.05 - .3 * hump(e, .006, .0018) - .25 * smooth(.0015, 0, e)); }; })(), density: () => grain(2), ...o.layer,
  });
}

/**
 * A fitted vest. Of leather, almost closed and held by two toggles; or with `cloth: true` a woollen waistcoat that lies
 * on the shoulders in two broad straps and leaves the collar of the shirt free.
 *   gap     half the opening in front: .012 is closed by its toggles, .05 hangs open over the shirt
 *   closed  "toggles", "buttons" (sewn on one side) or null
 */
export function vest(room, o = {}) {
  const { hex = "#6b4427", hem = .952, ease = .021, gap = .012, closed = gap < .03 ? "toggles" : "buttons", cloth = false, button = "#3b2a1c", triangles = 850, under = [] } = o, wide = smooth(.012, .05, gap);
  const [, jy] = room.joint("upperArmL");
  const outer = (x, y, z) => {
    const s = room.stiff(x, y, z), t = cloth ? smin(s + .004, room.calmTorso(x, y, z), .02) : s; // wool spans the furrow of the back
    if (t > .1) return t - .03;
    // The body's field rises slowly over the shoulders: a little more than a shirt's ease is plenty there, and less still beside the neck.
    const off = cloth ? mix(ease, .0165 - .004 * smooth(.04, .005, Math.hypot(x, z + .01) - .094), smooth(1.32, 1.46, y)) : ease;
    const a = Math.atan2(z, x), waist = hump(y, 1.085, .15);
    return t - off + .0085 * waist * smooth(.03, .11, Math.abs(x)) + .006 * smooth(0, -.07, z) * smooth(1.0, .95, y) - .012 * smooth(1.01, .94, y) - .0022 * crumple(y, a, .045, 5) * waist - .0016 * crumple(y, a, .08, 8);
  };
  const hole = cloth ? (x, y, z) => (y < 1.37 ? -.05 : Math.max(.094 - Math.hypot(x, z + .01), z < 0 ? -smax(Math.abs(x) - .094, 1.46 + 3.4 * x * x - y, .012) : -.05)) : neckHole(.106, { center: .004 }); // well clear of the neck, so that it stays under a collar
  const opening = (x, y, z) => (z > -.01 ? gap + .045 * smooth(1.2, 1.4, y) * (1 - .4 * wide) + .035 * smooth(1.38, 1.47, y) + mix(.014, .03, wide) * smooth(1.0, .94, y) - Math.abs(x) : -.1);
  const cut = (x, y, z) => {
    const ax = Math.abs(x);
    const hollow = Math.hypot((y - jy + .02) * mix(.8, .7, smooth(jy, jy - .06, y)), z + .008); // deep enough for the arm to swing in
    const high = cloth ? smooth(jy - .09, jy + .035, y) : 0; // a waistcoat covers the shoulder almost to its point
    const arm = Math.max(.076 - hollow - 2.2 * Math.max(.139 + .016 * high - ax, 0), high ? ax - mix(.205, .156, high) : -.1);
    return Math.max(opening(x, y, z), arm, hole(x, y, z), hem - .022 * hump(ax, 0, .07) * (z > 0 ? 1 : 0) - y, ax - flank(y, .2));
  };
  const leather = cloth ? dye(hex, { wear: .3, vary: .12, seed: 3 }) : hide(hex, { scuff: .55, seed: 3 }), thread = cloth ? shade(color(hex), .6) : color("#c7a573"), horn = color(closed === "buttons" ? button : "#d8c7a2");
  const studs = closed === "buttons" ? buttons(spread(1.24, 1.03, 4), (x, y, z) => outer(x, y, z), { x: gap + .014, size: .007, high: .0034 }) : () => 9;
  const toggles = (closed === "toggles" ? [1.165, 1.085] : []).map((y) => ({ y, bar: roundCone([-.017, y + .002, 0], [.017, y - .002, 0], .0048) }));
  const front = (x, y, z) => room.stiff(x, y, z) - ease - .005;
  const near = (x, y, z) => z > 0 && Math.abs(x) < .06 && y > 1.05 && y < 1.2;
  const toggle = (x, y, z) => { if (!near(x, y, z)) return 9; const f = front(x, y, z); let d = 9; for (const { bar } of toggles) d = Math.min(d, Math.hypot(Math.max(bar(x, y, 0) + .0048, 0), f) - .0048); return d; };
  const loop = (x, y, z) => { if (!near(x, y, z)) return 9; const f = front(x, y, z) + .003; let d = 9; for (const t of toggles) d = Math.min(d, Math.hypot(Math.abs(y - t.y) - .003 - .05 * Math.abs(Math.abs(x) - .02), f, Math.max(Math.abs(x) - .042, 0)) - .0018); return d; };
  return room.layer({
    name: "vest", trunk: true, surface: cloth ? "wool" : "leather", press: .0075, triangles,
    // The shirt shows in front; at the armholes it must not climb over. Under the straps of a waistcoat it stays whole, for whoever looks into the collar or past a raised arm.
    hides: (x, y) => mix(.016, .005, smooth(.05, .11, Math.abs(x))) + (cloth ? .2 * smooth(1.38, 1.41, y) : 0),
    thick: .006, swell: .004, cell: .0026,
    // Stiff: its armholes stay put when an arm goes up. Only the straps of a waistcoat sink and rise a little with the shoulder.
    weigh: fade(room.weigh, rigid(room.figure, { chest: 1 }), (x, y) => { const h = room.figure.height(y); return smooth(1.12, 1.2, h) * (cloth ? 1 - .75 * smooth(.095, .15, Math.abs(x) / room.unit) * smooth(1.38, 1.44, h) : 1); }),
    round: .0022, bounds: around(room, hem - .01, 1.55, .05), cut, under,
    outer: (x, y, z) => { const c = cut(x, y, z); return outer(x, y, z) - .0016 * smooth(.012, .008, -c); }, // a welt along every edge
    extra: (x, y, z) => Math.min(toggle(x, y, z), loop(x, y, z), studs(x, y, z)),
    paint(x, y, z, n, info) {
      if (studs(x, y, z) < .0008) return shade([...horn], .9 + .4 * info.edge);
      if (toggle(x, y, z) < .0012) return shade([...horn], .8 + .3 * noise(x * 200, y * 30, 0));
      if (loop(x, y, z) < .0012) return [.24, .15, .09];
      const c = leather(x, y, z, n, info), e = -cut(x, y, z);
      shade(c, 1 - .22 * hump(e, .0125, .003));
      return tint(c, thread, .8 * stitches(e, y * 1.1 + Math.abs(z) * .8 + Math.abs(x) * .4));
    },
    density: (x, y, z) => grain(z < -.03 ? 4 : 2.2), ...o.layer,
  });
}

/**
 * Trousers with a bit of room, tucked into boots that end at `tuck`. With `rolled` they are turned up instead and
 * hang free to `end`, for bare shins. `pattern` as for shirts.
 */
export function trousers(room, o = {}) {
  const { hex = "#37322c", rolled = false, top = 1.02, end = rolled ? .34 : .30, ease = rolled ? .017 : .012, triangles = 800, under = [], tuck = rolled ? -1 : .385, folds = 1, slim = 0, pattern = null } = o;
  // Two turns of cloth, a little askew.
  const roll = (x, y, z) => {
    if (!rolled || y > end + .09) return 9;
    const l = room.leg(x, y, z), own = x > 0 ? 1 : 5, [ax, , az] = room.inShin(x, y, z), turn = Math.atan2(az, ax), s = y - end - .026 - .005 * Math.cos(turn + own) - .002 * noise(turn, own, 1), soft = .0018 * noise(Math.cos(turn) * 1.6, Math.sin(turn) * 1.6 + own, y * 10);
    const over = smax(l - ease - .0145 - soft - .0025 * smooth(.02, -.02, s), Math.abs(s) - .024, .007), inner = smax(l - ease - .0095 - soft, Math.abs(s - .026) - .008, .005);
    return smax(smin(over, inner, .0015), ease - .004 - l, .002);
  };
  const outer = (x, y, z) => {
    const t = room.torso(x, y, z), l = room.leg(x, y, z);
    if (Math.min(t, l) > .1) return Math.min(t, l) - .03;
    const s = room.downLeg(x, y, z), [ax, , az] = room.inThigh(x, y, z), seed = x > 0 ? 2.2 : 6.4, a = Math.atan2(az, ax);
    const behind = smooth(.03, -.03, az), knee = hump(s, .425, .09), blouse = hump(y, tuck + .013, .056); // it hangs over the rim of the boot
    let d = smin(t - ease * .8, l - ease - folds * (.004 * smooth(.04, .3, s) * smooth(.5, .4, s) + .0082 * blouse), .035);
    if (slim) d += slim * hump(s, .07, .2) * smooth(-.03, .03, az); // out of the way of a skirt that lies on the thigh
    // Pinched behind the knee, stacked above the boot, only long lazy folds on the thigh.
    d -= folds * (.0052 * Math.max(knee * mix(.12, 1, behind), blouse) + .0008) * crumple(s, a, .04, seed) * smooth(.06, .2, s);
    const long = noise(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6, s * 3.4);
    d -= folds * .0065 * smooth(-.05, .5, long) * hump(s, .22, .2);
    // Whiskers across the hip crease, and the seam of the fly.
    const up = (y - .872 - .42 * Math.abs(x)) / .03 + .4 * noise(x * 12, y * 12, seed);
    d -= .0036 * hump(Math.abs(x), .085, .075) * hump(y, .9, .075) * smooth(.03, .07, z) * (.5 + .5 * Math.cos(up * Math.PI * 2));
    return d + .0025 * Math.exp(-((x / .0035) ** 2)) * smooth(.84, .87, y);
  };
  const cut = (x, y) => Math.max(y - top, end - y);
  return room.layer({
    name: "trousers", surface: "twill", triangles, bounds: [[-.28, end - .02, -.21], [.28, top + .02, .19]], outer, cut, under, ...rolled && { extra: roll, thick: .0055, swell: .005 },
    paint: printed(dye(hex, { wear: .16, dirt: "#5a4a34", dirtTop: .42, vary: .12 }), hex, pattern), press: .011, lenses: tuck < 0 ? [[...room.joint("lowerLegL"), .1, .8]] : [],
    density: (x, y, z) => grain(y > .86 || z < -.03 ? 4 : 3.1), ...o.layer,
  });
}

/** The shape of a shoe and its sole, for boots and sabatons alike. */
export function footShape(room) {
  const [fx, , fz] = room.joint("footL");
  const heel = ellipsoid([0, .052, -.03], [.04, .058, .05]), vamp = roundCone([0, .078, .0], [.003, .044, .1], .046, .036), toe = ellipsoid([.004, .035, .131], [.0475, .0345, .062]);
  const turn = (z) => .008 * smooth(-.02, .16, z - fz); // toes point a touch outwards
  const foot = (x, y, z) => {
    const px = Math.abs(x) - fx - turn(z), pz = z - fz;
    const d = smin(smin(heel(px, y, pz), vamp(px, y, pz), .03), toe(px, y, pz), .05);
    // Creases where the foot bends.
    return d + .0032 * hump(noise(pz * 60 + 2 * noise(px * 20, 0, 1), px * 9, 2), 0, .5) * hump(pz, .078, .034) * smooth(.045, .075, y);
  };
  const sole = (x, y, z) => {
    const px = Math.abs(x) - fx - turn(z), pz = z - fz;
    // A welt of three millimetres shows all round in one calm line from heel to toe; below it a heel block, then the arch.
    const wide = pz < .03 ? mix(.0405, .037, smooth(-.06, .03, pz)) : mix(.037, .0525, smooth(.03, .115, pz));
    const plan = pz > .118 ? Math.hypot((px - .003) * 1.03, (pz - .118) * .82) - .0535 : pz < -.045 ? Math.hypot(px, pz + .045) - .0405 : Math.abs(px - .002) - wide;
    const lift = .012 * smooth(.12, .2, pz), arch = .0135 * smooth(-.016, -.004, pz) * smooth(.085, .03, pz), top = mix(.0285, .0155, smooth(-.075, .1, pz)) + .011 * smooth(-.003, -.013, plan); // inside the welt it rises to meet the shoe
    return smax(smax(plan - .0035, y - top - lift, .002), -(y - .0005 - lift * .7 - arch), .0015);
  };
  return { foot, sole, place: (x, z) => [Math.abs(x) - fx - turn(z), z - fz] };
}

/** Worn boots with the tops folded down, so that their lining of the colour `inner` shows; `folded: false` leaves them plain. */
export function boots(room, o = {}) {
  const { hex = "#5b3a22", inner = "#7b5a3a", height = .385, cuff = .075, triangles = 1000, folded = true } = o;
  const [fx, , fz] = room.joint("footL"), { foot, sole } = footShape(room);
  const outer = (x, y, z) => {
    const l = room.legLower(x, y, z), [sx, sy, sz] = room.inShin(x, y, z), a = Math.atan2(sz, sx), seed = x > 0 ? 8 : 3;
    // The shaft slouches in rings around the ankle.
    const slouch = .006 * hump(y, .135, .06) * crumple(-sy, a, .042, seed) + .0016 * noise(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4, y * 16);
    const d = smin(l - .012 - slouch - .006 * smooth(.2, .36, y), foot(x, y, z), .05);
    // The folded top: a wider band with a wavy lower lip.
    const low = height - cuff + .008 * Math.sin(a * 2 + 1) + .006 * noise(a * 2.5, seed, 0);
    const band = smax(l - .022 - .009 * smooth(height, low, y) - .0014 * noise(Math.cos(a) * 2, Math.sin(a) * 2, y * 14 + seed), Math.max(low - y, y - height), .006);
    return folded ? smin(d, band, .002) : d - .0016 * hump(y, height - .006, .007);
  };
  const strap = (x, y, z) => smax(outer(x, y, z) - .0032, Math.abs(y - .118 + .08 * (z - fz)) - .0085, .002);
  const cut = (x, y) => Math.max(y - height, .004 - y);
  const leather = hide(hex, { scuff: .7, seed: 9, dirt: .8, dirtTop: .16 }), lining = hide(inner, { scuff: .5, seed: 2 }), rubber = color("#2b2018");
  return room.layer({
    name: "boots", surface: "boots", triangles, cell: .0026, hides: .014, bounds: [[-.25, -.006, -.14], [.25, height + .01, .23]], outer, cut,
    extra: (x, y, z) => Math.min(sole(x, y, z), strap(x, y, z)),
    paint(x, y, z, n, info) {
      if (sole(x, y, z) < foot(x, y, z) - .0015 && y < .04) return tint(shade([...rubber], 1 + .4 * info.edge), [.36, .29, .2], .5 * smooth(.02, 0, y + .01 * noise(x * 90, 0, z * 90)));
      const band = folded && y > height - cuff - .014 && room.legLower(x, y, z) > .0195;
      const c = (band ? lining : leather)(x, y, z, n, info);
      if (band) tint(c, [.78, .62, .42], .6 * stitches(y - (height - cuff), Math.atan2(z, x - Math.sign(x) * fx) * .06, .011));
      return c;
    },
    density: (x, y) => grain(y < .012 ? 5 : 2.6), lenses: [[fx, .05, fz + .1, .09, .5]], ...o.layer,
  });
}

/**
 * A padded coat with long sleeves, worn under armour, quilted in long channels. Under plate only collar, waist, sleeves
 * and a patch inside each armhole are made; `whole` makes all of it. `collar` and `hem` are heights, `wrist` is where
 * the sleeve ends, in metres down the forearm. `plate`: the lowest steel plate on the shoulder, see sleeveWeights.
 * With a `hem` below the hips (.8 to .95) it gets a quilted skirt that shows below a cuirass, bound in `edge`.
 */
export function gambeson(room, o = {}) {
  const { hex = "#3a3d48", hem = 1.02, ease = .0085, collar = 1.495, wrist = .215, triangles = 760, plate = null, puff = .0036, rows = 5, edge = null } = o, under = besideArm(room, o.under ?? []);
  const tube = neckTube(room), { under: past, joint: [jx, jy] } = armhole(room);
  const trunk = (x, y, z) => {
    let t = y > 1.4 ? smin(room.torso(x, y, z), tube(x, z) + ease, .02) : room.torso(x, y, z), out = ease + .002;
    if (hem < .98 && y < 1.06) { const fall = clamp((1.03 - y) / (1.03 - hem), 0, 1.1); t = smin(t, room.leg(x, y, z), .002 + .098 * smooth(1.06, .96, y)); out += .022 * fall * (.6 + .4 * fall); }
    return t - out - ((o.whole && y < 1.42) || (hem < .98 && y < 1.06) ? puff * Math.abs(Math.sin(Math.atan2(x, z) * 11)) ** .5 : 0);
  };
  const arm = (x, y, z) => {
    const a = smin(room.armUpper(x, y, z), room.armLower(x, y, z), .03); if (a > .1) return a - .02;
    // Around the elbow crook the channels crease.
    const s = room.downArm(x, y, z), [ax, , az] = room.inArm(x, y, z), angle = Math.atan2(az, ax);
    return a - ease - puff * Math.abs(Math.sin(angle * rows)) ** .5 + .005 * hump(s, .285, .06) * smooth(-.3, .8, Math.sin(angle)) * (1 - crumple(s, angle, .024, x > 0 ? 2 : 5));
  };
  const outer = sewnIn(room, trunk, arm, { over: .04, ease: ease * .6 });
  // Plate covers the trunk, so the coat is only there where it shows: collar, a band at the waist, sleeves, and
  // a patch inside each armhole.
  const bare = (x, y, z) => {
    if (y < 1.09 || y > 1.415) return -.05;
    const patch = Math.max(Math.hypot((y - jy + .02) * .75, z + .006) - .096, jx - .1 - Math.abs(x));
    return Math.min(-past(x, y, z), patch, 1.415 - y, y - 1.09);
  };
  const slit = (x, y, z) => (hem < .95 && y < hem + .1 ? smooth(hem + .1, hem, y) * .02 - Math.abs(Math.abs(Math.atan2(x, z)) - Math.PI / 2) * .2 : -.05), lower = (x, y, z) => smax(hem - y, slit(x, y, z), .008);
  const dyed = dye(hex, { wear: .25, vary: .1, seed: 14, dirt: hem < .95 ? "#5d4d38" : null, dirtTop: hem + .06 }), bound = edge && color(edge);
  return room.layer({
    name: "gambeson", follows: under.filter(({ name }) => name === "cuirass"), surface: "twill", triangles, cell: .0028, press: .0115, bounds: around(room, hem, 1.55, hem < .95 ? .08 : .04, .6), outer, under, still: .8,
    cut: (x, y, z) => Math.max(y - collar - .05 * smooth(.052, -.005, z), o.whole ? -.05 : bare(x, y, z), lower(x, y, z), Math.abs(x) > .3 ? -room.inFore(x, y, z)[1] - wrist : -1),
    ...hem < .98 && { thick: .007, swell: .005 },
    weigh: lapWeights(room, sleeveWeights(room, { plate }), hem < .95 ? .075 : .03), paint(x, y, z, n, info) {
      const c = dyed(x, y, z, n, info); if (hem >= .95 || y > 1.0) return c;
      const e = -lower(x, y, z); return e < .012 && bound ? tint(c, bound, .85) : shade(c, 1 - .2 * hump(e, .013, .002));
    }, density: () => grain(3), lenses: [[0, 1.51, -.012, .09, 1.1], [...room.joint("lowerArmL"), .075, .8]], ...o.layer,
  });
}

