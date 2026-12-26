import { clamp, color, ellipsoid, hump, mix, noise, smax, smin, smooth, tint } from "./sdf.mjs";
import { dye, even, grain, layOver, neckTube } from "./cloth.mjs";
import { hangOn, robe } from "./robe.mjs";

/** Cloth worn over a long garment: apron, sash, tabard. They hang on the same bones as the garment, so all swing as one. */

/** The surface of what lies below: calm where it can be, with some of its folds. Below a hem it goes on straight, as cloth falls there. */
function lying(on, folds) {
  const shapes = [on].flat().map(({ shape }) => shape);
  return (x, y, z) => {
    let d = 9;
    for (const shape of shapes) { const c = shape.cut(x, y, z); const on = shape.calm && y < 1; if (c > .04 && !on) continue; const o = (shape.calm ? mix(shape.calm(x, y, z), shape.loose(x, y, z), folds) : (shape.loose ?? shape.outer)(x, y, z)) + (on ? 0 : Math.max(c, 0) * 3); d = d === 9 ? o : smin(d, o, .012); }
    return d;
  };
}
const about = (z) => z + .008;
/** Moves a point straight onto a surface. */
function onto(surface, [x, y, z]) {
  for (let i = 0; i < 10; i++) {
    const e = .002, d = surface(x, y, z), g = [surface(x + e, y, z) - d, surface(x, y + e, z) - d, surface(x, y, z + e) - d].map((v) => v / e), l = Math.max(g[0] ** 2 + g[1] ** 2 + g[2] ** 2, .05);
    x -= g[0] * d / l * .8; y -= g[1] * d / l * .8; z -= g[2] * d / l * .8;
  }
  return [x, y, z];
}

/**
 * An apron over a dress, a skirt or trousers, tied behind, with a strap round the neck. on: the layers it lies on, the
 * first of them carries it (it must hang on robeBones or be a skirt of its own weights).
 * bib: height of its upper edge, null for a waist apron. hem, waist: heights. wide: half its width at the hips, measured
 * along the cloth; chest: half the width of the bib. print: a pattern(u, v, c), see patterns.mjs. pocket: true or false.
 * strap: false leaves away what goes round the neck, for a bib that ends out of sight below a headscarf.
 * collar: the folded collar of a shirt, for the strap to go under instead of weaving through it.
 * fall: a number lets it hang from the belly instead of following every hollow below, for an apron over trousers or over the hem of
 * a tunic; .2 falls straight down, .7 widens like a skirt.
 */
export function apron(room, o = {}) {
  const { on, hex = "#d8cdb4", surface = "linen", hem = .46, waist = 1.045, bib = 1.3, wide = .17, chest = .085, print = null, pocket = true, strap: necked = true, collar = null, strings = true, tape = hex, dirt = "#5b4630", trim = null, fall = false, seed = 11, triangles = 700 } = o;
  const base = lying(on, .35), hung = fall !== false && hangOn(room, { hem, belted: false, ease: .02, full: fall }).field, lay = hung ? (x, y, z) => { const d = base(x, y, z); return mix(d, smin(d, hung(x, y, z), .02), smooth(high + .01, high - .1, y)); } : base, first = [on].flat()[0], high = bib ?? waist + .012;
  const half = (y) => (y > waist ? mix(wide * .8, chest, smooth(waist, high, y)) : mix(wide * .8, wide * 1.12, smooth(waist, hem, y)));
  const u = (x, z) => Math.atan2(x, about(z)) * .19;
  const outer = even((x, y, z) => {
    const d = lay(x, y, z); if (d > .09) return d - .03;
    const a = u(x, z), down = smooth(waist, hem, y), ahead = z > 0 ? 1 : 0;
    const folds = .008 * down * (Math.cos(a * 62 + 1.8 * noise(a * 9 + seed, y * 3, 1)) * .6 + noise(a * 14 + seed, y * 2.2, 3)) + .003 * hump(y, waist - .03, .05) * Math.cos(a * 160);
    const band = .003 * smooth(.0165, .0145, Math.abs(y - waist)), patch = pocket ? .003 * smooth(.0008, -.0008, Math.max(Math.abs(a) - .07, Math.abs(y - .86) - .062)) * ahead : 0;
    return d - .0085 - folds * ahead - band - patch;
  });
  const panel = (x, y, z) => (z < -.02 ? .2 : smax(Math.abs(u(x, z)) - half(y), Math.max(y - high, hem + .01 * noise(x * 6 + seed, 1, 2) - y), .018));
  // The strap runs from the corners of the bib over the shoulders and behind the neck, well outside a neckline, every point of it lying on what is worn there.
  const behind = collar ? [[.08, 1.43, .07], [.078, 1.47, .03], [.07, 1.49, 0]] : [[.1, 1.44, .055], [.112, 1.462, 0], [.108, 1.47, -.035], [.085, 1.475, -.072], [.045, 1.474, -.098], [0, 1.472, -.106]]; // under a collar nobody sees the rest of the way
  const way = bib === null || !necked ? [] : [[chest * .82, high - .07, .14], [mix(chest * .82, .088, .5), mix(high, 1.4, .5), .13], [.088, 1.4, .1], ...behind].map((p) => onto(base, p));
  // Between two points the shoulder bulges: more of them, each laid on the cloth again, or the strap dives under.
  for (let round = 0; round < 2; round++) for (let i = way.length - 1; i > 0; i--) way.splice(i, 0, onto(base, way[i].map((v, k) => (v + way[i - 1][k]) / 2)));
  const strap = (x, y, z) => {
    if (!way.length || y < high - .08) return .2;
    let d = .2; const ax = Math.abs(x);
    for (let i = 1; i < way.length; i++) {
      const [a, b] = [way[i - 1], way[i]], u = b.map((v, k) => v - a[k]), w = [ax - a[0], y - a[1], z - a[2]], t = clamp((u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2), 0, 1);
      d = Math.min(d, Math.hypot(w[0] - t * u[0], w[1] - t * u[1], w[2] - t * u[2]));
    }
    return Math.max(Math.hypot(d, .004) - .0115, high - .07 - y, collar ? -collar.shape.cut(x, y, z) - .004 : -1);
  };
  const tie = (x, y, z) => (strings ? Math.min(Math.max(Math.abs(y - waist) - .0125, half(waist) - .02 - Math.abs(u(x, z))), z < 0 ? Math.max(Math.abs(Math.abs(x) - .014 - .05 * (waist - y) - .008 * Math.sin(y * 24 + (x > 0 ? 1 : 3))) - .0105, waist - .24 - (x > 0 ? .04 : 0) - y, y - waist) : .2) : .2);
  let knot = null; if (strings) {
    let back = -.35; for (let i = 0; i < 80; i++) { const d = base(0, waist, back); if (d < .001) break; back += Math.max(d * .7, .0005); }
    const loop = ellipsoid([.034, waist - .008, back - .01], [.036, .017, .0085]), middle = ellipsoid([0, waist, back - .012], [.011, .013, .009]);
    knot = (x, y, z) => (z > 0 ? 9 : smin(loop(Math.abs(x), y + .22 * Math.abs(x) + .003 * Math.cos(Math.abs(x) * 260), z), middle(x, y, z), .004));
  }
  const sheet = room.layer({
    name: "apron", surface, triangles, thick: .0055, swell: .004, cell: .0036, round: .0026, bounds: [[-.3, hem - .03, -.06], [.3, high + .03, .34]], outer, cut: panel, weigh: first.weigh, reach: .011,
    trim: trim && { hex: trim, wide: .016, at: (x, y, z) => -panel(x, y, z) },
    paint: dye(hex, { wear: .1, dirt, dirtTop: hem + .1, vary: .12, seed, fade: .12, print: print && ((x, y, z, c) => print(u(x, z), y - hem, c)) }), density: () => grain(2.3), ...o.layer,
  });
  layOver(on, sheet); if (!strings) return [sheet];
  // The strap and the ties are a tape of their own, a little thicker, so that they stay whole as thin as they are.
  const tapes = room.layer({
    name: "apron strings", surface, triangles: way.length ? 520 : 280, thick: .0065, swell: .002, cell: .003, round: .002, hides: .002, bounds: [[-.3, waist - .3, -.3], [.3, way.length ? 1.56 : waist + .05, .3]],
    outer: even((x, y, z) => { const p = panel(x, y, z), d = hung ? Math.min(base(x, y, z), lay(x, y, z) + .5 * Math.max(p, 0)) : base(x, y, z); return d > .09 ? d - .03 : d - .009 - (p < 0 ? .004 : 0); }), cut: (x, y, z) => Math.min(strap(x, y, z), tie(x, y, z)), weigh: first.weigh, extra: knot, reach: .011,
    paint: dye(tape, { wear: .1, vary: .1, seed, fade: .1 }), density: () => grain(3), ...o.layer,
  });
  layOver(on, tapes); return [sheet, tapes];
}

/**
 * A long cloth wound round the waist and knotted at the side, its ends hanging down. on: what it is wound round.
 * wide: half its height; ends: how long they are, 0 for none; at: angle of the knot, 0 in front, 1.2 on the left hip.
 */
export function sash(room, o = {}) {
  const { on, hex = "#7c2f2a", surface = "linen", y0 = 1.045, wide = .034, ends = .36, at = .75, print = null, trim = null, seed = 13, triangles = 620 } = o;
  const base = lying(on, .15), first = [on].flat()[0], angle = (x, z) => Math.atan2(x, about(z)), middle = (a) => y0 - .012 * Math.cos(a - at);
  const outer = even((x, y, z) => {
    const d = base(x, y, z); if (d > .09) return d - .03;
    const a = angle(x, z), h = (y - middle(a)) / wide, wound = smooth(1.06, .9, Math.abs(h));
    const ridges = .0035 * Math.cos(h * 7 + 1.4 * noise(Math.cos(a) * 2 + seed, Math.sin(a) * 2, y * 9) + a * .8) * wound;
    return d - .0065 - .004 * wound - ridges - (1 - wound) * .003 * Math.cos((a - at) * 60);
  });
  const tails = (x, y, z) => { const a = angle(x, z) - at, r = Math.hypot(x, about(z)); if (!ends || y > y0) return .2; const s = (y0 - y) / ends; return Math.min(...[[-.02 - .025 * s, 0], [.024 + .035 * s, .06]].map(([c, short]) => Math.max(Math.abs(a * r - c - .006 * Math.sin(y * 22 + short * 40)) - mix(.012, .027, smooth(0, .5, s)), y0 - ends + short - y))); };
  const cut = (x, y, z) => Math.min(Math.abs(y - middle(angle(x, z))) - wide, tails(x, y, z));
  let far = .4; for (let i = 0; i < 90; i++) { const d = base(Math.sin(at) * far, y0, Math.cos(at) * far - .008); if (d < .001) break; far -= Math.max(d * .7, .0005); }
  const lump = ellipsoid([Math.sin(at) * (far + .012), y0 - .004, Math.cos(at) * (far + .012) - .008], [.024, .028, .02]);
  const sheet = room.layer({
    name: "sash", surface, triangles, thick: .0055, swell: .004, cell: .0034, round: .0028, bounds: [[-.3, y0 - ends - .05, -.28], [.3, y0 + wide + .04, .3]], outer, cut, weigh: first.weigh, reach: .011, extra: (x, y, z) => lump(x, y, z) - .003 * Math.cos((x + y) * 210),
    trim: trim && { hex: trim, wide: .014, at: (x, y) => (y < y0 - wide ? y - y0 + ends : 1) }, paint: dye(hex, { wear: .14, vary: .12, seed, fade: .16, print: print && ((x, y, z, c) => print(angle(x, z) * .19, y - y0 + ends, c)) }), density: () => grain(2.6), ...o.layer,
  });
  sheet.shape.calm = (x, y, z) => base(x, y, z) - .01; // what lies on top need not feel every fold of it
  layOver(on, sheet); return [sheet];
}

/** A coat of arms as a drawing in metres round (0, 0): "sun", "lily", "tower" or "cross". */
export const arms = {
  sun: (r = .06) => (x, y) => { const d = Math.hypot(x, y), a = Math.atan2(x, y), ray = Math.abs(((a / Math.PI * 6) % 1 + 1) % 1 - .5) * 2; return Math.min(d - r * .5, Math.max(d - r * mix(.6, 1.25, ray ** 1.5), r * .56 - d)); },
  cross: (r = .07) => (x, y) => { const ax = Math.abs(x), ay = Math.abs(y), flare = (p) => r * (.16 + .22 * (p / r) ** 2); return Math.min(Math.max(ax - flare(ay), ay - r), Math.max(ay - flare(ax), ax - r)); },
  tower: (r = .07) => (x, y) => { const ax = Math.abs(x), body = Math.max(ax - r * .5, Math.abs(y + r * .1) - r * .8), top = Math.max(ax - r * .66, Math.abs(y - r * .82) - r * .2, Math.min(y - r * .82, .04 * r + r * .1 - Math.abs(((x / r + .22) / .44 % 1 + 1) % 1 - .5) * .44 * r)), gate = Math.max(ax - r * .17, y + r * .3); return Math.max(Math.min(body, top), -gate); },
  lily: (r = .07) => (x, y) => { const ax = Math.abs(x), leaf = Math.hypot(ax / .3, (y - r * .25) / 1) - r * .75, side = Math.hypot((ax - r * .42) / .55, (y - r * .2) / .8) - r * .42, bite = Math.hypot((ax - r * .52) / .5, (y + r * .05) / .7) - r * .36, stem = Math.max(ax - r * .1 - .12 * Math.max(-y - r * .4, 0), Math.abs(y + r * .5) - r * .4), bar = Math.max(ax - r * .5, Math.abs(y + r * .22) - r * .09); return Math.min(leaf, Math.max(side, -bite), stem, bar); },
};

/**
 * A tabard: two loose cloths over armour, one before and one behind, joined on the shoulders and open at both sides.
 * Needs robeBones() with the same hem. over: the plates it lies on, so it never sinks into them. hex, second: the two
 * colours of its field, parted down the middle when second is given. sign: a drawing from `arms`, in the colour gold.
 */
export function tabard(room, o = {}) {
  const { hex = "#2b4f8c", second = null, gold = "#d6a541", sign = arms.sun(), at = 1.2, hem = .5, wide = .15, trim = gold, over = [], seed = 15, triangles = 1700 } = o;
  const paint = color(gold), other = second && color(second), tube = neckTube(room, 0);
  // `loose` is a layer without what is worn on it, such as the sash, which lies on this cloth itself. Nothing is
  // seen as further off than five centimetres, for there a field may jump. The collar of a padded coat is no hill to lie
  // on: near the neck the cloth ends at its own neckline.
  const below = over.map(({ name, shape }) => ({ shape: { ...shape, outer(x, y, z) {
    const d = shape.loose(x, y, z);
    return Math.min(d, .05) + Math.max(d - .2, 0) + (name === "gambeson" ? 3 * clamp(Math.min(.055 - tube(x, z), y - 1.4), 0, .05) : 0);
  } } }));
  const cloth = (x, y, z, c) => {
    if (other && (x > 0) === (z > 0)) tint(c, other, 1);
    const d = sign(z > 0 ? x : -x, y - at); if (d < .003) tint(c, paint, smooth(.0012, -.0012, d) * (.95 - .25 * smooth(.1, .5, noise(x * 45, y * 45, seed))));
  };
  return robe(room, {
    name: "tabard", hex, seed, hem, triangles, sleeves: false, folds: 7, deep: .02, drape: .5, over: below, surface: "linen", split: { side: 1.36 }, sides: wide, neck: 1.15, trim, draw: cloth, dirt: "#5a4c38", ...o.robe,
  });
}
