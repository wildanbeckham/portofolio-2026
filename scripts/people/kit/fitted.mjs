import { clamp, color, hump, mix, noise, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { crumple, dye, flutes, grain, neckHole, neckTube, stitches } from "./cloth.mjs";
import { buttons, printed, spread } from "./pattern.mjs";
import { robeWeights } from "./robe.mjs";
import { armhole, around, besideArm, cuffed, lapWeights, sewnIn, sleeve, sleeveEnd, sleeveWeights } from "./sleeves.mjs";
import { fade } from "./weigh.mjs";

/** Tunic, doublet and hose. Everything with sleeves is sewn in, see sleeves.mjs. */

/**
 * A linen tunic a size too big: dropped shoulders, wide sleeves of another colour, gathered by a belt, its skirt to the
 * thigh. `belted` is the height of the belt, 0 for none; the belt itself is `belt(room, { ease: tunic.beltEase })`.
 * `loose` 1 lets the front fall straight from the chest to the belt, for a flat chest: following the ribs it would look like a bust.
 * Somebody who sits down in it wants robeBones({ hem }) in the extras: then its skirt lies on the lap. A belt over it takes the `weigh` of this layer.
 */
export function tunic(room, o = {}) {
  const { hex = "#c9b184", sleeveHex = "#35608a", trim = sleeveHex, hem = .68, ease = .019, belted = 1.004, drop = -.01, wrist = .535, flare = .03, folds = 1.6, loose = 0, triangles = 1700 } = o, under = besideArm(room, o.under ?? []);
  const { seam } = armhole(room), skirtTop = belted || .98, hole = neckHole(.068, { front: .92 }), swings = room.figure.order.includes("robeF1");
  const arm = cuffed(room, sleeve(room, { to: wrist, ease: ease * .85, wide: .007, loose: 1.15, pile: 1.6, seed: 6 }), { to: wrist, wide: .03, stand: .0095 });
  const trunk = (x, y, z) => {
    // The skirt hangs straight down from the widest place of the hips; it does not follow the thighs.
    const hung = Math.max(y, .885); let t = smin(room.torso(x, hung, z) + .004, room.calmTorso(x, hung, z), .02); if (t > .16) return t - .06;
    if (y < 1.27 && y > .98) t = smin(t, room.calmTorso(x, 1.27, z) + .008 + .024 * smooth(1.19, 1.27, y) + .13 * (1.27 - y), .03); // and from the chest to the belt likewise
    if (loose && y < 1.32 && y > .98) t = smin(t, smin(room.torso(x, 1.32, z) + .004, room.calmTorso(x, 1.32, z), .02) + .002 + .03 * smooth(1.23, 1.32, y) + .05 * (1.32 - y) + .04 * (1 - loose * smooth(-.03, .04, z)), .03);
    const a = Math.atan2(x, z), r = Math.hypot(x, z) || 1, fall = clamp((skirtTop - y) / (skirtTop - hem), 0, 1.1), l = y < 1.1 ? smin(t, room.leg(x, hung, z), .002 + .098 * smooth(1.1, 1.0, y)) : t; // no step where the legs begin to count
    // Below the belt it falls in wide folds, above it the cloth is pulled up a little and bulges over.
    const wave = flutes(a * folds * 1.25 + 3, fall, 6.1), long = noise(x / r * 1.7, y * 1.5, z / r * 1.7 + 7.7);
    const gather = belted ? hump(y, belted, .035) : 0, over = belted ? smooth(belted + .008, belted + .046, y) * smooth(belted + .22, belted + .05, y) : 0; // full right above the belt, then lost on the way up, or it looks like a swimming ring
    return l - mix(mix(ease, .011, gather), .012, smooth(1.32, 1.42, y)) - flare * fall - .024 * fall ** .8 * (wave - .35) * smooth(0, .25, Math.PI - Math.abs(a)) - over * (.011 + .005 * crumple(y, a, .05, 3)) - .008 * smooth(1.34, 1.2, y) * smooth(1.0, 1.08, y) * smooth(.02, .5, long);
  };
  const cloth = sewnIn(room, trunk, arm, { over: .04 });
  const seamAt = (x, y, z) => (Math.abs(x) > .11 ? seam(x, y, z) - drop : -1);
  const outer = (x, y, z) => { const d = cloth(x, y, z); return d > .08 ? d : d + .001 * smooth(-.002, .002, seamAt(x, y, z)) - .0012 * hump(-hole(x, y, z), .011, .008); };
  const slit = (x, y, z) => (z > 0 ? mix(-.02, .012, smooth(1.35, 1.42, y)) - Math.abs(x) : -.05), end = sleeveEnd(room, wrist);
  const lowest = (x, z) => hem + .006 * noise(x * 14, 2, z * 14), sides = (x, y, z) => smooth(hem + .15, hem, y) * .02 - Math.abs(Math.abs(Math.atan2(x, z)) - Math.PI / 2) * .2;
  const neck = (x, y, z) => smax(hole(x, y, z), slit(x, y, z), .01), cut = (x, y, z) => smax(smax(neck(x, y, z), end(x, y, z), .004), smax(lowest(x, z) - y, !swings && y < hem + .15 ? sides(x, y, z) : -.1, .01), .004);
  const sewn = sleeveWeights(room), arms = room.bind(armhole(room).arm);
  const weigh = swings ? fade(robeWeights(room, { above: sewn }), sewn, (x, y, z) => smooth(.09, .05, arms(x, y, z) / room.unit)) : lapWeights(room, sewn); // the cuffs hang as low as the belt
  const linen = dye(hex, { wear: .25, dirt: "#7a6748", dirtTop: hem + .12, vary: .1, seed: 5 }), dyed = dye(sleeveHex, { wear: .3, vary: .14, seed: 8 }), band = color(trim ?? hex), thread = shade(color(hex), .6);
  const layer = room.layer({
    name: "tunic", surface: "linen", press: .008, triangles, thick: .0055, swell: .006, cell: .003, bounds: around(room, hem, 1.54, .13, .62), outer, cut, under, weigh,
    ...swings && { hides: (x, y) => mix(.3, .014, smooth(hem + .03, hem + .1, y)) }, // one sees the thighs a hand's width up a skirt that swings
    paint(x, y, z, n, info) {
      const s = seamAt(x, y, z), c = (s > 0 ? dyed : linen)(x, y, z, n, info), e = -neck(x, y, z);
      if (trim && e < mix(.006, .018, smooth(-.06, .02, z)) && s < 0) for (let i = 0; i < 3; i++) c[i] = mix(c[i], band[i], .85);
      shade(c, 1 - .3 * hump(s, 0, .003)); tint(c, thread, .5 * stitches(-s, y + z, .007, .009));
      return shade(c, 1 - .18 * hump(y - lowest(x, z), .016, .002));
    },
    density: (x, y, z) => grain(z > .02 ? 2.3 : 3.2), ...o.layer,
  });
  layer.beltEase = .021;
  return layer;
}

/**
 * A doublet: close-fitting, padded, buttoned to the chin, with puffed sleeves slashed so the lining shows, tight cuffs and
 * a short skirt of tabs.
 *   lining  colour in the slashes    edge  colour of piping, wings and buttons    slashes  how many round each puff
 *   collar  how far it stands up round the neck behind; in front it is lower and open
 */
export function doublet(room, o = {}) {
  const { hex = "#6f4f86", lining = "#d8c28e", edge = "#b8893a", hem = .9, waist = 1.03, ease = .0125, puff = .034, slashes = 9, wrist = .53, collar = .036, triangles = 1900 } = o, under = besideArm(room, o.under ?? []);
  const { seam } = armhole(room), tube = neckTube(room), PI2 = Math.PI * 2;
  const trunk = (x, y, z) => {
    // Stuffed, so that it spans shoulder blades and spine instead of clinging to them.
    const s = smin(room.stiff(x, y, z), room.calmTorso(x, y, z) - .003 * smooth(.02, -.05, z), .012), t = y > 1.4 ? smin(s, tube(x, z) + .004 - .22 * Math.max(y - 1.487, 0), .02) : s; if (t > .14) return t - .05;
    const fall = clamp((waist - y) / (waist - hem), 0, 1.1), l = y < waist + .03 ? smin(t, room.leg(x, y, z), .002 + .098 * smooth(waist + .03, waist - .05, y)) : t, a = Math.atan2(x, z);
    // Padded in long panels down to the waist, where the skirt springs out in tabs.
    const panel = .003 * Math.abs(Math.cos(a * 5)) ** .5 * smooth(waist, waist + .05, y) * smooth(1.42, 1.34, y);
    return l - ease - panel - fall * (.02 + .012 * fall) - .003 * smooth(.12, .3, tab(a)) * (fall > .03 ? 1 : 0);
  };
  const tab = (a) => .5 - Math.abs((((a + Math.PI / 12) / (Math.PI / 6)) % 1 + 1) % 1 - .5); // distance to the nearest slit, in tabs
  // The puff ends a hand above the elbow, below it the sleeve is tight.
  const end = .2, blown = (s) => smooth(-.01, .05, s) * smooth(end + .012, end - .05, s);
  const slash = (s, angle, own) => { const p = ((angle / PI2 * slashes + own) % 1 + 1) % 1 - .5; return .23 * hump(s, end * .5, end * .46) - Math.abs(p); }; // in shares of a pane
  const arm = (x, y, z) => {
    const a = smin(room.armUpper(x, y, z), room.armLower(x, y, z), .03); if (a > .14) return a - .06;
    const s = room.downArm(x, y, z), p = room.inArm(x, y, z), angle = Math.atan2(p[2], p[0]), own = x > 0 ? .2 : .6, b = blown(s), cut = slash(s, angle, own);
    const pane = puff * b - .006 * b * smooth(-.02, .03, cut), crook = hump(s, .285, .07) * smooth(-.4, .8, Math.sin(angle));
    return a - .0085 - pane - .0035 * b * Math.sin(angle * slashes * 2 + own * 9) ** 2 * smooth(.02, -.1, cut) - (.001 + .004 * crook) * crumple(s, angle, .036, own * 9);
  };
  const cloth = sewnIn(room, trunk, cuffed(room, arm, { to: wrist, wide: .035, stand: .0105 }), { over: .03, ease: .006 });
  // A stuffed roll covers the seam on the shoulder.
  const wing = (x, y, z) => { if (Math.abs(x) < .12) return 9; const s = seam(x, y, z) - .004, a = Math.min(room.torso(x, y, z), room.armUpper(x, y, z)); return Math.hypot(s, a - .0165) - .0125 * smooth(-.03, .05, y - room.joint("upperArmL")[1] + .03) - .001; };
  const row = spread(1.44, waist + .03, 9), studs = buttons(row, (x, y, z) => cloth(x, y, z) - .0005, { size: .0058, high: .0048, x: .003 });
  const outer = (x, y, z) => { const d = cloth(x, y, z); return d - (z > 0 ? .0016 * smooth(.014, .012, Math.abs(x - .004)) * smooth(waist - .01, waist, y) : 0); };
  const sleeveCut = sleeveEnd(room, wrist), slit = (x, y, z) => (y < waist - .012 ? .02 * (.045 - tab(Math.atan2(x, z))) * 10 : -.05);
  const cut = (x, y, z) => smax(Math.max(y - 1.487 - .03 * smooth(.05, -.03, z) - collar * mix(.35, 1, smooth(.06, -.03, z)), z > 0 ? .006 * smooth(1.45, 1.475, y) + .5 * Math.max(y - 1.478, 0) - Math.abs(x - .002) : -.05), Math.max(sleeveCut(x, y, z), hem - y, slit(x, y, z)), .003);
  const main = dye(hex, { wear: .3, vary: .12, seed: 4 }), inner = dye(lining, { wear: .1, vary: .1, seed: 2 }), gold = color(edge);
  return room.layer({
    name: "doublet", surface: "twill", press: .009, triangles, thick: .0055, swell: .005, cell: .0028, bounds: around(room, hem, 1.54, .09, .6), outer, cut, under, extra: (x, y, z) => Math.min(studs(x, y, z), wing(x, y, z)), weigh: lapWeights(room, sleeveWeights(room)), lenses: [[.25, 1.33, 0, .09, .5]],
    paint(x, y, z, n, info) {
      if (studs.on(x, y, z)) return shade([...gold], .85 + .5 * info.edge);
      if (wing(x, y, z) < .0015) { const c = main(x, y, z, n, info); return Math.sin(Math.atan2(z, y - 1.38) * 14) > .55 ? tint(c, gold, .75) : c; }
      const s = room.downArm(x, y, z), p = room.inArm(x, y, z), onArm = Math.abs(x) > .11 && seam(x, y, z) > .004, k = onArm ? slash(s, Math.atan2(p[2], p[0]), x > 0 ? .2 : .6) : -1;
      const c = (k > 0 && s < end ? inner : main)(x, y, z, n, info);
      if (onArm) { tint(c, gold, .8 * hump(k, -.012, .02) * (s < end - .01 && s > .012 ? 1 : 0)); shade(c, 1 - .35 * hump(s, end + .012, .006)); }
      else { tint(c, gold, .8 * hump(Math.abs(cut(x, y, z)), .004, .003)); shade(c, 1 - .35 * hump(y, waist - .004, .005) - .3 * (z > 0 && y > waist ? hump(x, -.0105, .002) : 0)); shade(c, 1 - .3 * smooth(.1, .02, Math.abs(Math.cos(Math.atan2(x, z) * 5))) * smooth(waist + .01, waist + .04, y) * smooth(1.42, 1.36, y)); }
      return c;
    },
    density: (x, y, z) => grain(z > .02 || Math.abs(x) > .17 ? 2.1 : 3.2), ...o.layer,
  });
}

/** Hose, close as a stocking from the waist into the shoe. `pattern: stripes(room, { colors, size })` for striped ones; `left` gives one leg its own colour. */
export function hose(room, o = {}) {
  const { hex = "#54406a", left = null, pattern = null, top = 1.02, end = .05, triangles = 900, under = [] } = o;
  const main = printed(dye(hex, { wear: .3, vary: .1, seed: 13 }), hex, pattern), other = left && dye(left, { wear: .3, vary: .1, seed: 14 });
  const outer = (x, y, z) => {
    const t = room.torso(x, y, z), l = y < .16 ? smin(room.legLower(x, y, z), room.foot(x, y, z), .03) : room.leg(x, y, z); if (Math.min(t, l) > .08) return Math.min(t, l) - .02;
    const s = room.downLeg(x, y, z), p = room.inThigh(x, y, z), a = Math.atan2(p[2], p[0]), behind = smooth(.02, -.03, p[2]);
    // Only fine creases, behind the knee and at the ankle.
    return smin(t - .006, l - .0035, .035) - .0022 * (hump(s, .43, .06) * behind + hump(y, .11, .05)) * crumple(s, a, .02, x > 0 ? 2 : 6);
  };
  return room.layer({
    name: "hose", surface: "twill", triangles, bounds: [[-.28, end - .02, -.21], [.28, top + .02, .23]], outer, cut: (x, y) => Math.max(y - top, end - y), under, press: .008,
    paint: (x, y, z, n, info) => shade((other && x > 0 ? other : main)(x, y, z, n, info), 1 - .25 * hump(x, 0, .003) * smooth(.8, .84, y)), density: () => grain(3), ...o.layer,
  });
}
