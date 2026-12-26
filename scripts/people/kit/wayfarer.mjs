import { clamp, color, fbm, loft, mix, noise, roundCone, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { calm, grain, neckHole } from "./cloth.mjs";
import { claspOf } from "./cloak.mjs";
import { faceOf } from "./faces.mjs";
import { chain, fade } from "./weigh.mjs";
import { small } from "./gear.mjs";
import { mantleWeights } from "./wraps.mjs";

/** One man on two maps and in stone: his face and hair come from here, so nobody can doubt it. */
export const hisFace = (figure, { hair, skin, ...more } = {}) => faceOf(figure, "traveler", { skin: { stubble: .7, ...skin }, hair: { top: 58, side: 37, nape: 33, fringe: 60, volume: [15, 6], mess: .5, wave: 1, wide: 7.8, count: 160, steps: 3, strays: 10, even: .95, eye: .5, ...hair }, ...more });

/**
 * The visitor's own cloak. He is seen from behind and above all day, so it is made for that side: folds that start between
 * the shoulder blades, a hood one can look into, wool bleached on the shoulders and muddy at the hem. It needs capeFor(hem)
 * and mantleBones() in the figure's extras.
 */

/** Light for what the mantle hides until he raises an arm; its shade must not stay there. For the shirt: layer: { lit: underMantle(room) }. */
export const underMantle = ({ unit }) => (x, y, z, seen) => mix(seen, Math.max(seen, .74), smooth(.19, .24, Math.abs(x) / unit));

/** Folds down the back, from his right edge to his left: where each one runs at the hem and at the neck, how wide and how deep it is. */
const pleats = [[-1.04, -.66, .19, .8], [-.6, -.36, .2, 1.05], [-.13, -.12, .17, .72], [.27, .12, .22, 1.08], [.71, .42, .15, .7], [1.05, .68, .19, 1]];
/** 1 on the ridge of a fold, 0 in the valley between two. `a`: angle round his back, `run`: 0 at the neck, 1 at the hem. */
function pleat(a, run, seed = 0) {
  const w = a + .045 * noise(a * 1.4 + 3 + seed, run * 2.3, 1) + .02 * Math.sin(run * 7 + a * 3 + seed);
  let ridge = 0;
  for (const [low, high, wide, deep] of pleats) { const u = (w - mix(high, low, smooth(-.1, .75, run))) / (wide * mix(.62, 1, smooth(0, .8, run))), r = deep / (1 + u * u * (.7 + .5 * u * u)); ridge = smax(ridge, r, .12); }
  return ridge;
}

/** hem: its height. reach: metres down the upper arm. deep: depth of the folds. bag: the side a satchel hangs on, 1 his left, -1 his right. */
export function wayCloak(room, o = {}) {
  const { hex = "#23483f", worn = "#5f8672", mud = "#483b2a", trim = "#8a7140", hem = .46, ease = .027, reach = .135, deep = .046, clasp = "#b08a4c", triangles = 2020, bag = 0, layer = {} } = o;
  const top = 1.42;
  const drop = loft([[1.45, .155, .04, -.118], [1.40, .185, .05, -.146], [1.34, .204, .05, -.166], [1.2, .2, .05, -.178], [1.02, .199, .05, -.194], [.8, .218, .05, -.222], [.62, .247, .05, -.256], [.42, .287, .05, -.296], [.08, .345, .05, -.35]].map(([y, w, f, b]) => [y, w, f, b, mix(2.2, 2.9, smooth(1, 1.25, y))]), { cap: .02 });
  const around = (x, z) => Math.atan2(x, -(z + .015)), runOf = (y) => clamp((top - y) / (top - hem), 0, 1.08);
  /** How much of a fold there is at that height: hidden under the hood, full from the seat down. */
  const swell = (run) => mix(.16, 1, smooth(.06, .85, run)) * smooth(-.02, .16, run);
  const behind = (x, y, z) => {
    const h = drop(x, y, z); if (h > .12) return h - .04;
    const run = runOf(y);
    return h - deep * swell(run) * (pleat(around(x, z), run) - .42);
  };
  const lowest = (x, z) => hem + .035 * (x / .27) ** 2 + .008 * noise(x * 11, 2, z * 6) + .005 * noise(x * 33, 7, z * 20);
  // Lying closer at the neck, looser over the shoulder.
  const shoulders = (x, y, z) => smin(room.torso(x, y, z), room.armUpper(x, y, z), .07) - mix(mix(.026, ease, smooth(.07, .13, Math.abs(x))), .019, smooth(.17, .27, Math.abs(x)));
  /** The mantle hangs from the clasp and from the neck: soft lines fan out over the shoulder and open where the arm bends them. */
  const lines = (x, y, z) => {
    const ax = Math.abs(x), fan = z * 9.5 + 1.1 * (ax - .15) * (z + .02) * 30 + .7 * noise(x * 4 + 2, y * 4, z * 4 + 3) + (x > 0 ? 0 : .37);
    return (.5 + .5 * Math.cos(fan * Math.PI * 2)) * smooth(.1, .24, ax);
  };
  const outer = (x, y, z) => {
    const s = shoulders(x, y, z);
    if (y > 1.5 && s > .08) return s - .03;
    const hang = behind(x, y, z);
    const mantle = s - .0075 * lines(x, y, z) - .003 * noise(x * 9, y * 9 + z * 6, 5) + (z < 0 ? .3 * smooth(1.34, 1.18, y) ** 1.5 : 0);
    return y < 1.08 ? hang : smin(mantle + .12 * smooth(1.2, 1.08, y), hang, .05);
  };
  const hole = neckHole(.09, { front: .75 });
  const cut = (x, y, z) => {
    // From the clasp the edge runs over the chest and down across the arm, and closes behind it.
    const ax = Math.abs(x), chest = 1.386 - .01 * smooth(.05, .13, ax) - .085 * smooth(.13, .29, ax) + .004 * noise(ax * 20, 3, x > 0 ? 1 : 8) - y;
    const arm = ax > .15 ? room.downArm(x, y, z) - reach + .006 * noise(z * 20, ax * 7, x > 0 ? 2 : 6) : -.05, onArm = arm > -.05 ? mix(-.05, arm, smooth(.08, .045, room.armUpper(x, y, z)) * smooth(-.15, -.12, z)) : -.05;
    // Below the armpit the edge swings forward; where a satchel hangs it stays behind it.
    const side = mix(-.125, -.058, smooth(1.33, 1.04, y)) + .025 * smooth(1.1, .7, y), kept = bag && x * bag > 0 ? mix(side, -.158, smooth(1.24, 1.04, y) * smooth(.5, .76, y)) : side;
    const front = smin(z - kept, chest, .05);
    return smax(smax(smax(front, onArm, .03), z > .02 ? .04 - ax : -1, .008), Math.max(hole(x, y, z), lowest(x, z) - y), .004);
  };
  const cowl = hoodDown(shoulders, o), { height } = room.figure;
  /** The hood grows out of the mantle in a hollow, a wide one on his left: the side of a sharp step there would catch the light of his own lantern like a wire. */
  const grown = (x, y, z) => { const h = cowl(x, y, z); if (h > .04) return h; const o = outer(x, y, z); return smin(h, Math.max(o, -o - .0065, cut(x, y, z)), mix(.01, .034, smooth(-.05, .035, x))); };
  const capes = chain(room.figure, room.figure.order.filter((name) => /^cape\d+$/.test(name)));
  // What lies on the back of the arm goes with the arm, or the sleeve would come through whenever he swings it back.
  const weigh = fade(mantleWeights(room), capes, (x, y, z) => mix(1, Math.max(smooth(1.4, 1.27, height(y)), .8 * smooth(1.5, 1.4, height(y)) * smooth(-.05, -.11, z / room.unit)) * smooth(-.02, -.075, z / room.unit) * (1 - smooth(.165, .225, Math.abs(x) / room.unit) * smooth(-.16, -.1, z / room.unit)), smooth(1.16, 1.32, height(y))));
  /* ---------- wool that has seen all weathers ---------- */
  const base = color(hex), pale = color(worn), dirt = color(mud), night = tint(shade([...base], .42), [.05, .07, .08], .35);
  const paint = (x, y, z, n, info) => {
    const c = [...base], run = runOf(y), inHood = cowl.inside(x, y, z), onHood = smooth(.006, .001, cowl(x, y, z));
    shade(c, 1 + .13 * fbm(x * 8 + 4, y * 5, z * 8, 3) + .04 * noise(x * 70, y * 40, z * 70));
    // Bleached by the sun wherever it lies open to the sky, rubbed on every ridge.
    const ridge = y < 1.36 ? pleat(around(x, z), run) * (1 - onHood) : lines(x, y, z) * (1 - onHood), open = smooth(.05, .75, n[1]);
    tint(c, pale, clamp(.34 * open + .3 * info.edge + .3 * smooth(.62, 1, ridge) * smooth(.05, .5, run) + .16 * smooth(.1, .5, noise(x * 5 + 2, y * 4, z * 5)), 0, .8));
    // The valleys keep the old dye and all the dust.
    tint(c, night, clamp(.72 * smooth(.56, .12, ridge) * smooth(.02, .35, run) * (1 - onHood) * smooth(1.38, 1.3, y) + .55 * info.hollow + inHood, 0, .94));
    // Mud climbs from the hem, in tongues, with splashes above.
    const wet = y - hem - .05 * fbm(x * 15, y * 6, z * 15, 3) - .05 * Math.max(noise(x * 24, 1, z * 24), 0), splash = smooth(.42, .6, noise(x * 44, y * 44, z * 44)) * smooth(.34, .1, y - hem);
    tint(c, dirt, clamp(.86 * smooth(.2, -.01, wet) + .5 * splash, 0, .88));
    return c;
  };
  const sheet = room.layer({
    name: "cloak", surface: "wool", triangles, thick: .0065, swell: .004, cell: .0034, round: .0028, bounds: [[-.4, hem - .04, -.42], [.4, 1.61, .17]], outer, cut, weigh, extra: grown,
    trim: trim && { hex: trim, wide: .0445, lace: true, at: (x, y, z) => (y < 1.2 ? y - lowest(x, z) : 1) }, paint,
    // Down here the cloth swings: what lies close to it in the bind pose must not leave its shade behind.
    lit: (x, y, z, seen) => mix(seen, Math.max(seen, .8), smooth(1.27, 1.16, height(y))),
    density: (x, y, z) => grain(outer(x, y, z) < -.0035 && cowl(x, y, z) > .003 ? 5.5 : y > 1.36 && z > -.1 ? 2 : y > 1.2 ? 2.3 : 3.2), ...layer,
  });
  // Only the mantle presses on what is beneath; below the shoulder blades the cloth hangs free.
  sheet.shape = { outer, cut: (x, y, z) => Math.max(cut(x, y, z), z > -.05 ? -1 : 1.28 - y), ends: cut };
  // One can look up a sleeve, so on the arm nothing is spared near the edge.
  const depth = room.bind(outer), end = room.bind(cut), onArm = room.bind((x, y, z) => (Math.abs(x) > .12 ? room.downArm(x, y, z) - reach + .08 : -1));
  sheet.cover = calm((x, y, z) => height(y) > 1.33 && depth(x, y, z) < -.0045 * room.unit && end(x, y, z) < -.03 * room.unit && onArm(x, y, z) < 0);
  sheet.inside = calm((x, y, z) => depth(x, y, z) < -.0035 * room.unit && (height(y) < 1.38 || end(x, y, z) < -.012 * room.unit));
  return clasp ? [sheet, small(room, "clasp", clasp, claspOf(room, ease, 0), [[-.08, 1.35, .04], [.08, 1.43, .17]], 220, (x, y, z, out = new Map()) => out.set(room.figure.order.indexOf("chest"), (out.get(room.figure.order.indexOf("chest")) ?? 0) + 1))] : [sheet];
}

/** A hood lying on the back: a roll round the neck, a pocket one looks into from above, and the bag hanging from both shoulders. */
export function hoodDown(shoulders, { point = 1.185, belly = .05, rolls = true } = {}) { // rolls: false leaves only the bag on the back
  const rest = ([x, y, z, r], up) => {
    for (let i = 0; i < 6; i++) {
      const e = .001, d = shoulders(x, y, z) - up, gx = (shoulders(x + e, y, z) - up - d) / e, gy = (shoulders(x, y + e, z) - up - d) / e, gz = (shoulders(x, y, z + e) - up - d) / e, l = gx * gx + gy * gy + gz * gz || 1;
      x -= gx * d / l; y -= gy * d / l; z -= gz * d / l;
    }
    return [x, y, z, r];
  };
  const seat = ([x, y, z, r]) => { for (let i = 0; i < 12; i++) y -= shoulders(x, y, z) + r * .3; return [x, y, z, r]; };
  const line = (points) => { const parts = points.slice(1).map((b, i) => { const a = points[i]; return roundCone([a[0], a[1], a[2]], [b[0], b[1], b[2]], a[3], b[3]); }); return (x, y, z) => { let d = 9; for (const part of parts) d = smin(d, part(x, y, z), .018); return d; }; };
  // Round the neck, standing up a little behind it; and the rim of the opening, which has slid back over the shoulders.
  const collar = line([[.05, 1.407, .094, .009], ...[[.064, 1.44, .078, .0125], [.082, 1.5, .034, .015], [.089, 1.53, -.025, .016], [.069, 1.53, -.08, .016], [0, 1.52, -.1, .016]].map(seat)]);
  const front = [[.057, 1.399, .099, .0105], [.098, 1.44, .078, .0195], [.132, 1.477, .022, .0235], [.142, 1.487, -.045, .0245]].map((p, i) => (i ? rest(p, p[3] * .5) : p));
  const rim = line([...front, [.125, 1.474, -.115, .0205], [.075, 1.462, -.168, .0175], [0, 1.452, -.186, .017]]);
  const filler = line([[.06, 1.40, .094, .008], [.082, 1.437, .075, .015], [.108, 1.47, .028, .02], [.114, 1.478, -.03, .021], [.1, 1.45, -.085, .024]]);
  const ridge = (v, at, wide) => { const t = (v - at) / wide; return Math.exp(-t * t) * (1 - .35 * clamp(t, -1, 1)); };
  /** The hollow between neck and rim. */
  const pocket = (x, y, z) => { const q = Math.hypot(x / .098, (z + .142 + .25 * (y - 1.45)) / .03, Math.min(y - 1.46, 0) / .062); return (q - 1) * .026; };
  const field = (x, y, z) => {
    if (y < 1.1 || y > 1.58) return .05;
    const ax = Math.abs(x) + .006 * noise(x * 8, y * 12, z * 8 + 3) * (x > 0 ? 1 : -1);
    const r = Math.hypot(x, z + .02), c = x / r, s = (z + .02) / r, level = y * .8 - r * .6;
    const crease = .0052 * (Math.abs(noise(c * 1.3 + 3, level * 52, s * 1.3)) * 1.9 - .3) + .0025 * noise(c * 2.4, level * 90, s * 2.4 + 7);
    let d = .05;
    if (z < 0) {
      // The bag has slid a little to his right; its folds sag between the shoulders, and the tip hangs clear of the back.
      const u = x + .012 * smooth(1.45, 1.22, y), h = clamp((1.468 - y) / (1.468 - point), 0, 1.2), wide = .156 * Math.sqrt(Math.max(1 - Math.max(h, 0) ** 2.3, 0)) * (1 - .12 * h) + .004, q = 1 - (u / .16) ** 2;
      if (q > .02) {
        const sag = (1.468 - y) / q + .014 * noise(x * 7 + 4, y * 6, 1), round = Math.sqrt(Math.max(1 - (Math.abs(u) / (wide + .012)) ** 2.4, 0));
        const swag = .0165 * ridge(sag, .062 + .16 * u, .02) + .0135 * ridge(sag, .122 - .2 * u, .021) + .0095 * ridge(sag, .184 + .22 * u, .018);
        const seam = .003 * Math.exp(-(((u - .006 * Math.sin(sag * 22)) / .004) ** 2)) * smooth(.08, .16, sag);
        const back = mix(.158, .181, smooth(1.46, 1.25, y)) + (belly * (.55 + .45 * Math.sin(Math.PI * clamp(h, 0, 1) ** .8)) * smooth(1.06, .82, h) - .012 + swag) * round - seam;
        const edge = (Math.abs(u) - wide) * .8;
        d = smax(smax((-z - back) * .78, edge, .035), Math.max(y - 1.47, point - .004 - y), .02);
      }
    }
    if (!rolls) return d;
    d = smin(smin(d, rim(ax, y, z) + crease * .8, .013), filler(ax, y, z), .006);
    d = smax(d, -pocket(x, y, z), .008);
    return smin(d, collar(ax, y, z) + crease, .007);
  };
  field.pocket = pocket;
  field.inside = (x, y, z) => smooth(.012, .002, pocket(x, y, z)) * smooth(1.485, 1.445, y);
  return field;
}
