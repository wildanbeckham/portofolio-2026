import { clamp, color, ellipsoid, hump, mix, noise, roundCone, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { crumple, dye, grain, hide, neckTube, stitches } from "./cloth.mjs";
import { polish } from "./gear.mjs";
import { handKinds, sculptHand } from "./limbs.mjs";
import { rigid } from "./weigh.mjs";

/** Gloves, bracers and neckerchiefs: what covers wrists, hands and throat. */

/** The hand inside a glove: fuller fingers, without knuckles, veins and nails. */
export function gloved(room, thick = 1.1) {
  const { figure, body } = room, own = typeof body.shape.hands === "string" ? handKinds[body.shape.hands] : { ...handKinds.average, ...body.shape.hands };
  const field = figure.inBone("handL", sculptHand({ ...body.shape, hands: { ...own, thick: own.thick * thick, palm: own.palm * 1.03, knuckle: .5, tendon: 0, vein: 0, nail: 0 } }, body.hand2));
  return room.avg((x, y, z) => field(Math.abs(x), y, z));
}

/**
 * Leather gloves close to the hand. `cuff` is how far they reach up the forearm (metres before the wrist), `flare` how
 * wide the cuff stands off. Give the sleeve as `under` when the glove goes over it.
 */
export function gloves(room, o = {}) {
  const { hex = "#5a3c26", cuff = .07, flare = .012, seams = true, triangles = 1100, over = [] } = o, wrist = .255, hand = gloved(room);
  const leather = hide(hex, { scuff: .65, seed: 41 }), thread = shade(color(hex), .5);
  const top = (x, y, z) => -room.inFore(x, y, z)[1] - (wrist - cuff); // metres past the upper edge, towards the hand
  const outer = (x, y, z) => {
    const h = hand(x, y, z), a = room.armLower(x, y, z), d = smin(h, a, .018); if (d > .03) return d - .004;
    const t = top(x, y, z), p = room.inHand(x, y, z), wrinkle = crumple(-p[1], Math.atan2(p[2], p[0]), .017, x > 0 ? 3 : 8);
    return d - .0021 - flare * smooth(.055, 0, t) - .0024 * hump(p[1], .012, .034) * wrinkle - .0012 * hump(p[1], -.055, .03) * smooth(.004, -.004, p[0]) * wrinkle - .001 * hump(t, .004, .004);
  };
  return room.layer({
    name: "gloves", surface: "gloves", triangles, cell: .0013, reach: .004, still: 1, press: .004, under: over, bounds: [[-.7, .76, -.1], [.7, 1.12, .15]], outer, cut: (x, y, z) => -top(x, y, z),
    paint(x, y, z, n, info) {
      const c = leather(x, y, z, n, info), p = room.inHand(x, y, z).map((v) => v * 1000), t = top(x, y, z);
      if (seams) { for (const at of [18, -1.5, -20]) tint(c, thread, .55 * hump(p[2] - at * (1 + .12 * smooth(-20, -80, p[1])), 0, 1.4) * smooth(-28, -40, p[1]) * smooth(-84, -76, p[1]) * (p[0] > 4 ? 1 : 0)); } // three seams on the back
      return tint(c, thread, .5 * stitches(t, Math.atan2(p[2], p[0]) * .035, .006, .006));
    },
    lenses: [[room.body.wrist[0] / room.unit + .075, room.figure.height(room.body.wrist[1]) - .1, .03, .07, .55]], density: () => grain(1.8), ...o.layer,
  });
}

/**
 * Leather guards on the forearms, from `from` to `to` metres below the elbow (wrist .255), closed by `straps` with small
 * buckles on the outside, or laced on the inside with `straps: 0`. `ease` must clear the sleeve below: .0095 on skin, .017 on a shirt.
 */
export function bracers(room, o = {}) {
  const { hex = "#5b3d25", from = .075, to = .225, ease = .0165, straps = 2, metal = "#a98a55", tooled = true, triangles = 420 } = o;
  const down = (x, y, z) => -room.inFore(x, y, z)[1], turn = (x, y, z) => { const p = room.inFore(x, y, z); return Math.atan2(p[2], p[0]); };
  const form = (x, y, z) => { const s = down(x, y, z); return room.armLower(x, y, z) - ease - .0035 * (smooth(from + .03, from, s) + smooth(to - .02, to, s)); };
  // It ends in a shallow point towards the back of the hand and towards the elbow.
  const cut = (x, y, z) => { const s = down(x, y, z), c = Math.cos(turn(x, y, z)); return Math.max(from - .012 * c - s, s - to - .014 * c); };
  const at = straps ? Array.from({ length: straps }, (_, i) => mix(from + .03, to - .03, straps === 1 ? .5 : i / (straps - 1))) : [];
  const band = (x, y, z) => { const s = down(x, y, z); let d = 9; for (const a of at) d = Math.min(d, smax(form(x, y, z) - .0028, Math.abs(s - a) - .0062, .0012)); return d; };
  const buckle = (x, y, z) => {
    const s = down(x, y, z), p = room.inFore(x, y, z), side = p[0] - .004, up = form(x, y, z) - .0036; if (p[2] > 0 || at.length === 0) return 9;
    let d = 9; for (const a of at) { const u = Math.abs(s - a), v = Math.abs(side); d = Math.min(d, Math.max(Math.abs(Math.max(u - .0085, v - .0075)) - .0016, Math.abs(up) - .0016)); }
    return d;
  };
  const leather = hide(hex, { scuff: .75, seed: 45 }), dark = hide(hex, { scuff: .5, seed: 6 }), brass = polish(metal), thread = color("#c7a573"), lace = color("#2c1d12");
  return room.layer({
    name: "bracers", surface: "leather", triangles, cell: .0022, still: 1, thick: .0045, swell: .004, hides: .02, bounds: [[-.6, .95, -.1], [.6, 1.24, .12]], outer: form, cut, extra: (x, y, z) => Math.min(band(x, y, z), buckle(x, y, z)), weigh: rigid(room.figure, { "lowerArm*": 1 }),
    paint(x, y, z, n, info) {
      if (buckle(x, y, z) < .0006) return brass(x, y, z, n, info);
      const s = down(x, y, z), a = turn(x, y, z), e = -cut(x, y, z);
      if (band(x, y, z) < .0006 && at.some((h) => Math.abs(s - h) < .0072)) return shade(dark(x, y, z, n, info), .72);
      const c = leather(x, y, z, n, info);
      tint(c, thread, .7 * stitches(e, a * .04, .006, .006));
      if (tooled) shade(c, 1 - .3 * hump(e, .0125, .0016) - .25 * smooth(.7, .95, Math.cos(a * 6) * Math.cos((s - from) * 120)) * smooth(.018, .024, e)); // a pattern of small diamonds pressed into the leather
      if (!straps) { const b = Math.abs(Math.abs(a) - Math.PI) * .032; tint(c, lace, .9 * smooth(.0022, .0012, Math.abs(b - Math.abs(((s / .024) % 1 + 1) % 1 - .5) * .016)) * smooth(.012, .01, b)); shade(c, 1 - .5 * smooth(.0018, .0006, b)); }
      return c;
    },
    density: () => grain(2), ...o.layer,
  });
}

/** A square of cloth knotted round the neck: a soft roll, a knot in front with two short ends, and a corner hanging down behind when `back` is more than 0. */
export function neckerchief(room, o = {}) {
  const { hex = "#9a3b2e", high = 1.472, thick = .0125, back = .07, knot = true, pattern = null, triangles = 420, stand = .02, under = [] } = o, tube = neckTube(room);
  const middle = (z) => high - .05 * smooth(-.05, .07, z), front = [0, high - .058, .085];
  const roll = (x, y, z) => { const a = Math.atan2(x, z), r = tube(x, z) - stand, twist = .0022 * Math.sin(a * 11 + (y - middle(z)) * 190 + noise(a * 2, 1, 3)); return Math.hypot(r, (y - middle(z)) * .8) - thick - twist; };
  // Everything lies on the chest and shoulders, wherever those are on this body.
  const lie = (x, y, z) => room.torso(x, y, z) - .0165;
  const flap = (x, y, z) => { if (back <= 0 || z > -.02) return 9; const down = middle(z) - y; return smax(Math.abs(lie(x, y, z) + .002) - .0024 - .002 * noise(x * 40, y * 20, 2), Math.max(down - back, Math.abs(x) - .085 * (1 - down / (back + .001)) - .012, -down), .003); };
  const bow = (x, y, z) => {
    if (!knot || z < 0) return 9;
    const d = lie(x, y, z), px = x, py = y - front[1];
    let k = ellipsoid([0, 0, .006], [.0135, .012, .0115])(px, py, d);
    for (const [ax, ay, bx, by] of [[.004, -.004, .026, -.062], [-.004, -.004, -.02, -.07]]) { const c = roundCone([ax, ay, 0], [bx, by, 0], .0045, .0125)(px, py, 0); k = smin(k, smax(c, Math.abs(d - .001 - .002 * Math.sin(px * 260)) - .0034, .003), .004); }
    return k;
  };
  const field = (x, y, z) => smin(smin(roll(x, y, z), bow(x, y, z), .006), flap(x, y, z), .008), cloth = dye(hex, { wear: .3, vary: .15, seed: 27 });
  return room.layer({
    name: "neckerchief", surface: "linen", triangles, cell: .0022, naked: true, still: .8, under, bounds: [[-.13, high - .15, -.17], [.13, high + .06, .17]], outer: field, cut: () => -1,
    paint: pattern ? (x, y, z, n, info) => { const c = cloth(x, y, z, n, info), p = pattern(x, y, z, n); return c.map((v, i) => clamp(v * .3 + p[i] * .7 * (1 - .3 * info.hollow), 0, 1)); } : cloth, density: () => grain(2.2), ...o.layer,
  });
}
