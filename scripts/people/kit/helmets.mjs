import { clamp, color, fbm, hump, loft, mix, noise, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { dome, headLayer, inMetres, overSkull, tipped } from "./headspace.mjs";
import { hide } from "./cloth.mjs";
import { withJaw } from "./hats.mjs";

/** Helmets: steel shells around the head, hammered, riveted, and used. */

/**
 * Steel that has seen weather: darker in the hollows, bright where hands and blows rub it, scratches, and as much
 * rust as `rust` allows. Places in millimetres.
 */
export function wornSteel(hex, { rust = 0, bright = 1.25, seed = 0, grime = "#2b2620" } = {}) {
  const base = color(hex), light = shade([...base], bright).map((v) => Math.min(v, .9)), dark = color(grime), red = [color("#5a3420"), color("#8a5530")];
  return (x, y, z, n, info) => {
    const c = shade([...base], 1 + .1 * noise(x * .04 + seed, y * .04, z * .04) + .06 * noise(x * .22, y * .02, z * .22 + seed));
    tint(c, light, clamp(info.edge * 1.1 + .3 * smooth(.5, .75, noise(x * .33 + seed, y * .06, z * .3)), 0, 1) * .75);
    tint(c, dark, .75 * clamp(info.hollow * 1.3 - .1, 0, 1) + .22 * smooth(.1, .5, fbm(x * .018 + seed, y * .02, z * .018, 3)));
    if (rust) {
      const bloom = rust * smooth(.02, .42, fbm(x * .03 + seed * 3, y * .036, z * .03, 4) + .25 * info.hollow + .12 * rust);
      tint(c, tint([...red[0]], red[1], clamp(.5 + noise(x * .2, y * .2, z * .2), 0, 1)), clamp(bloom * 1.25, 0, .85));
    }
    return c;
  };
}
/** Round heads of rivets: `at` lists their places [x, y, z] on one side. Returns 0 to 1, highest in the middle. */
const studs = (at, r) => (x, y, z) => { const a = Math.abs(x); let h = 0; for (const [u, v, w] of at) { const q = ((a - u) ** 2 + (y - v) ** 2 + (z - w) ** 2) / (r * r); if (q < 1) h = Math.max(h, Math.sqrt(1 - q)); } return h; };
/** Finds the place on a surface that a ray from the middle of the head hits, for rivets and hinges. */
const onShell = (field, a, y, middle = -4) => { let near = 20, far = 240; for (let i = 0; i < 26; i++) { const r = (near + far) / 2; if (field(Math.sin(a) * r, y, Math.cos(a) * r + middle) < 0) near = r; else far = r; } return [Math.sin(a) * near, y, Math.cos(a) * near + middle]; };

/** The shell every helmet here starts from: a deep skull that clears hair and ears, closing in towards the neck. */
function skullShell(body, { ease = 0, flare = 0 }) {
  const w = body.face.width, wide = 83 * w + 4 + ease, front = 106 + ease, back = -106 - ease;
  const walls = loft([
    [170, wide, front, back, 2.1], [100, wide, front, back, 2.1], [70, wide + 2, front, back + 1, 2.15], [35, wide + 1, front + 1, back + 6, 2.15], [0, wide - 3, front, back + 14 - flare * .3, 2.15], [-30, wide - 6, front - 4, back + 14 - flare, 2.15], [-60, wide - 2, front - 8, back + 8 - flare * 1.6, 2.15], [-110, wide, front - 8, back - flare * 2, 2.15],
  ], { cap: 3 });
  return dome({ y0: 100, high: 98 + ease, oval: [wide, front, back], walls });
}

/**
 * An open helmet: a skull with a low comb, a brow band, cheek pieces that leave the whole face free, and a neck guard.
 * Returns [helmet, lining]. steel, gold: colours (gold: null for plain edges); rust 0 to 1; liner: the padded cap that
 * shows around the face, or null. For a plume on top wear plume(room) from feathers.mjs as well.
 */
export function openHelmet(room, o = {}) {
  const { steel = "#5f6d76", gold = "#b98a3c", rust = 0, liner = "#6a4a33", triangles = 1250, seed = 3 } = o, { body } = room, w = body.face.width, wide = 83 * w + 4;
  const shell = skullShell(body, { flare: 16 });
  const comb = (x, y) => Math.exp(-((x / 5) ** 2)) * smooth(92, 120, y) * 9 + 3 * Math.exp(-((x / 17) ** 2)) * smooth(92, 130, y);
  const outer = (x, y, z) => { const d = shell(x, y, z); return d > 90 ? d - 14 : d - comb(x, y) - 2.6 * smooth(-8, -34, y) * smooth(-10, -60, z); };
  /** Positive where the face looks out: an arch over the brow, then along the temples, with cheek pieces that swing forward to the corner of the mouth. */
  const face = (x, y, z) => {
    const ax = Math.abs(x); if (z < 0) return -40;
    const half = mix(37, 66 * w + 3, smooth(4, 44, y)) + 9 * hump(y, 74, 40), arch = 113 - 13 * (ax / 70) ** 2 - y;
    return smax(-40, smin(arch, (half - ax) * .9 + .25 * (z - 70) * smooth(80, 40, z), 16), 2);
  };
  // Below, the cheek pieces end in a point under the jaw; behind, the neck guard reaches down to the collar.
  const lowest = (x, y, z) => mix(-34, -14, smooth(20, -10, z)) - 26 * smooth(-10, -70, z) + 10 * smooth(46, 92, Math.abs(x)) * hump(z, 6, 50);
  const cut = (x, y, z) => smax(face(x, y, z), lowest(x, y, z) - y, 5);
  const nails = studs([.0, .42, .84, 1.26, 1.7, 2.15, 2.6, Math.PI].map((a) => onShell((x, y, z) => outer(x, y, z) - 2, a, 121)), 4.4), hinge = onShell(outer, 1.32, 78), cheek = studs([hinge, onShell(outer, 1.0, 12), onShell(outer, 1.75, 4)], 5);
  const paint = wornSteel(steel, { rust, seed }), brass = wornSteel(gold ?? steel, { seed: seed + 4, bright: 1.35, grime: "#3a2714" });
  const isGold = (x, y, z) => gold && (Math.abs(y - 121) < 9 || nails(x, y, z) > .1 || cheek(x, y, z) > .1);
  const helmet = headLayer(room, {
    name: "helmet", surface: "steel", triangles, cell: 2.4, thick: 4.5, swell: 6, round: 1.3, bend: 3, fineness: (x, y, z) => (z > 0 ? 1.8 : 2.4), bounds: [[-wide - 14, -80, -150], [wide + 14, 215, 124]], outer, cut,
    trim: gold && { hex: gold, wide: 6.5, even: true },
    relief: (x, y, z) => 2.4 * smooth(9.5, 7, Math.abs(y - 121)) + 1.9 * nails(x, y, z) + 2.4 * cheek(x, y, z) + 1.4 * hump(face(x, y, z), -17, 3.5) * smooth(100, 70, y),
    paint: (x, y, z, n, info) => (isGold(x, y, z) ? brass : paint)(x, y, z, n, info),
    hides: (x, y, z) => (y > 128 && shell(x, y, z) < -7 && (z < 70 || y > 136)) || (y > -12 && y < 130 && z < 34 && face(x, y, z) < -16 && shell(x, y, z) < 5), // ears and scalp are out of sight
  });
  helmet.lining = (x, y, z) => shell(x, y, z) + 9 - (y < -20 ? (-20 - y) * .6 : 0);
  helmet.conceals = (x, y, z) => y > 124 || (z < 20 && y > 10 && shell(x, y, z) > -32);
  if (!liner) return [helmet];
  // A quilted cap peeps out between steel and skin.
  const cloth = color(liner), pale = shade(color(liner), 1.35), skin = body.head.skin;
  return [helmet, headLayer(room, {
    name: "arming cap", surface: "twill", triangles: 260, cell: 2.6, thick: 4, swell: 3, round: 1.5, fineness: 2.6, bounds: [[-wide - 4, -50, -40], [wide + 4, 150, 112]], outer: (x, y, z) => shell(x, y, z) + 6.4,
    cut: (x, y, z) => Math.max(face(x, y, z) - 6.5, -face(x, y, z) - 14, -30 - y, -4 - z, 3 - skin(x, y, z)), relief: (x, y, z) => 1.4 * Math.abs(Math.sin((Math.atan2(x, z) * 60 + y * .1) * .16)),
    paint: (x, y, z, n, info) => tint(shade([...cloth], .8 + .3 * noise(x * .1, y * .1, z * .1) - .3 * info.hollow), pale, .5 * info.edge),
  })];
}

/** A kettle hat: a riveted iron bowl with a sloping brim, dented and rusty. Sits over short hair and has a leather strap under the chin. */
export function kettleHat(room, o = {}) {
  const { steel = "#6d6f6c", brass = "#a8813f", rust = .75, brim = 57, tilt = 13, aside = 2, strap = "#4b301d", triangles = 1000, seed = 5 } = o, { body } = room, w = body.face.width, tip = tipped(tilt, aside);
  const rx = 82 * w + 3, front = 102, back = -106, cz = (front + back) / 2, rz = (front - back) / 2, y0 = 108, bowl = dome({ y0, high: 92, oval: [rx, front, back] });
  const reach = (x, z) => { const k = Math.hypot(x / rx, (z - cz) / rz) || 1e-3; return (k - 1) * Math.hypot(x, z - cz) / k; }; // metres out from the bowl
  const turn = (x, z) => Math.atan2(x, z - cz), rim = (a) => brim + 3 * Math.cos(a * 2) + 2.4 * noise(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6, 3);
  const sag = (r, a) => y0 + 6 - 3 * Math.exp(-r / 6) - .43 * r + .0016 * r * r + (r / brim) ** 2 * 7 * noise(Math.cos(a) * 1.4 + 2, Math.sin(a) * 1.4 + seed, 1);
  const dents = [[.7, 150, 26, 7], [-1.9, 132, 22, 6], [2.6, 165, 30, 8], [-.5, 178, 18, 4]].map(([a, y, r, deep]) => ({ at: onShell(bowl, a, y), r, deep }));
  const dented = (x, y, z) => { let d = bowl(x, y, z); for (const { at, r, deep } of dents) { const q = ((x - at[0]) ** 2 + (y - at[1]) ** 2 + (z - at[2]) ** 2) / (r * r); if (q < 1) d += deep * (1 - q) ** 2; } return d - 4.5 * Math.exp(-((x / 5) ** 2)) * smooth(118, 140, y); };
  const outer = tip((x, y, z) => { const d = dented(x, y, z); if (d > 90 || y < 30) return Math.max(d - 60, 40 - y, 9); const r = reach(x, z), a = turn(x, z), plate = (y - sag(Math.max(r, 0), a)) * .89; return smin(d, smax(plate, -60 + 0 * r, 2), 9); });
  const cut = tip((x, y, z) => { const r = reach(x, z); return Math.max(r - rim(turn(x, z)), r < -2 ? y0 - 1 - y : -40); });
  const nails = Array.from({ length: 9 }, (_, i) => onShell(bowl, i / 8 * Math.PI, y0 + 17)), studded = studs(nails, 4.6);
  const iron = wornSteel(steel, { rust, seed, bright: 1.3 }), metal = wornSteel(brass, { seed: seed + 2, bright: 1.35, grime: "#33240f" });
  const hat = headLayer(room, {
    name: "kettle hat", surface: "steel", triangles, cell: 2.5, thick: 3.6, swell: 5, round: 1.2, fineness: 2, bounds: [[-rx - 70, 50, back - 75], [rx + 70, 222, front + 72]], outer: overSkull(room, outer), cut,
    trim: { hex: brass, wide: 7, even: true },
    relief: tip((x, y, z) => 2.2 * hump(y, y0 + 17, 8) ** .5 + 2 * studded(x, y, z) + 1.1 * noise(x * .06, y * .06, z * .06 + seed) + .9 * smooth(.3, .6, noise(x * .05 + 9, y * .05, z * .05))),
    paint: tip((x, y, z, n, info) => (studded(x, y, z) > .08 ? metal : iron)(x, y, z, n, info)),
    hides: tip((x, y, z) => y > y0 + 14 && bowl(x, y, z) < -6),
  });
  hat.lining = tip((x, y, z) => bowl(x, y, z) + 7 - Math.max(y0 - 10 - y, 0) * .45); hat.conceals = tip((x, y) => y > y0 + 18);
  return strap ? [hat, chinStrap(room, { hex: strap, y: 108 })] : [hat];
}

/** A leather strap from both temples to a small buckle under the chin. */
export function chinStrap(room, { hex = "#4b301d", y = 106, triangles = 230, metal = "#b58a48" } = {}) {
  const { body } = room, w = body.face.width, skin = body.head.skin, leather = inMetres(hide(hex, { scuff: .6, seed: 8 }));
  // The strap lies in a plane that leans forward from the ear to the chin.
  const plane = (x, py, z) => (z - 22 - (70 - py) * .19), lie = (x, py, z) => skin(x, py, z);
  const outer = (x, py, z) => smin(lie(x, py, z) - 3, 60, 1), cut = (x, py, z) => Math.max(Math.abs(plane(x, py, z)) - 6.5, py - y, z < 0 ? 5 : -40);
  const buckle = (x, py, z) => { const q = [x - 57 * w, py - 14, 0], r = lie(x, py, z) - 3.5; return x < 20 ? 30 : Math.hypot(Math.max(Math.abs(Math.max(Math.abs(q[1]), Math.abs(plane(x, py, z))) - 8.5) - .6, 0), r) - 1.5; };
  return headLayer(room, {
    name: "chin strap", surface: "leather", triangles, cell: 1.8, thick: 2.6, swell: 1.5, round: .8, reach: 3, fineness: 2.2, bounds: [[-w * 84, -66, 8], [w * 84, y + 6, 74]], outer, cut, extra: buckle,
    paint: (x, py, z, n, info) => (buckle(x, py, z) < .8 ? color(metal) : leather(x, py, z, n, info)), weigh: withJaw(room),
  });
}

/**
 * A closed helm for someone who has come a long way: a steel skull with a comb, a pierced brass visor hinged at the
 * temples, a slit to look out of, and nothing but darkness behind it. The head inside need not be built.
 * Returns [skull, visor, dark]. steel, brass: colours; rust 0 to 1; open: degrees the visor is lifted; holes: size of the
 * breathing holes, below 1 they are fainter as well.
 */
export function closedHelm(room, o = {}) {
  const { steel = "#66757f", brass = "#a87f3c", rust = .45, triangles = [1100, 900], seed = 7, open = 0, holes: size = 1 } = o, { body } = room, w = body.face.width, wide = 83 * w + 4;
  const shell = skullShell(body, { ease: 1, flare: 14 }), comb = (x, y) => Math.exp(-((x / 6) ** 2)) * smooth(88, 118, y) * 11 + 3 * Math.exp(-((x / 19) ** 2)) * smooth(88, 130, y);
  // The chin runs into a bevor that rings the neck, stepped like the lames it is made of.
  const step = (y) => { const f = clamp((y + 100) / 26, 0, 3); return 2.6 * (1 - (f - Math.floor(f))) * smooth(-20, -28, y); };
  const outer = (x, y, z) => { const d = shell(x, y, z); return d > 90 ? d - 18 : d - comb(x, y) - step(y) - 5 * smooth(30, 80, z) * smooth(30, -20, y); };
  const window_ = (x, y, z) => (z < 30 ? -30 : Math.min(98 - y, y - 6, 62 * w - Math.abs(x)));
  const iron = wornSteel(steel, { rust, seed, bright: 1.3 }), yellow = wornSteel(brass, { seed: seed + 3, bright: 1.4, grime: "#2c2413" }), pale = color("#54695a");
  const pins = [.5, .9, 1.35, 1.8, 2.3, 2.8].map((a) => onShell(outer, a, 112)), nails = studs(pins, 4.2);
  const skull = headLayer(room, {
    name: "helm", surface: "steel", triangles: triangles[0], cell: 2.6, thick: 4.5, swell: 6, round: 1.3, fineness: (x, y, z) => (z > 10 ? 2 : 2.4), bounds: [[-wide - 16, -112, -152], [wide + 16, 220, 128]], outer, cut: (x, y, z) => Math.max(window_(x, y, z), -100 - 12 * hump(z, 90, 80) - y),
    trim: { hex: brass, wide: 7, at: (x, y, z) => y + 100 + 12 * hump(z, 90, 80), even: true },
    relief: (x, y, z) => 2 * nails(x, y, z) + 1.6 * hump(y, 104, 5) * (z < 60 ? 1 : 0) + 1.2 * noise(x * .05, y * .05, z * .05 + seed),
    paint: (x, y, z, n, info) => (nails(x, y, z) > .1 || Math.exp(-((x / 6) ** 2)) * smooth(100, 118, y) > .55 ? yellow : iron)(x, y, z, n, info), hides: (x, y, z) => shell(x, y, z) < -8 && y > -70,
  });
  /* the visor */
  const lift = open * Math.PI / 180, co = Math.cos(lift), si = Math.sin(lift), hx = 74, hz = 2;
  const swung = (f) => (lift ? (x, y, z, n, info) => { const dy = y - hx, dz = z - hz; return f(x, dy * co - dz * si + hx, dy * si + dz * co + hz, n, info); } : f);
  const snout = loft([[126, wide + 1, 107, -104, 2.1], [108, wide + 5, 113, -104, 2.1], [84, wide + 7, 122, -104, 2.1], [60, wide + 7, 133, -104, 2.1], [36, wide + 5, 142, -104, 2.1], [12, wide + 1, 137, -104, 2.1], [-14, wide - 4, 123, -104, 2.1], [-44, wide - 8, 110, -104, 2.1]], { cap: 2 });
  const face = swung((x, y, z) => smin(snout(x, y, z), outer(x, y, z) - 5, 4) - 5.5 * Math.exp(-Math.abs(x) / 9) * smooth(118, 92, y) * smooth(40, 90, z));
  const slit = (x, y, z) => { const ax = Math.abs(x); return z < 20 ? -40 : Math.min(4.6 - Math.abs(y - 69 - .05 * ax), ax - 9, 66 - ax); };
  const cut = swung((x, y, z) => {
    const f = smooth(-8, 78, z), top = 84 + 26 * f + 4 * Math.cos(x * .06) * f, bottom = 58 - 104 * f ** .8, disc = Math.hypot(y - 72, z - 4) - 20;
    return Math.max(smin(smax(Math.max(y - top, bottom - y), -4 - z, 4), disc, 6), slit(x, y, z));
  });
  /** Breathing holes: a rose on each cheek and a row below the slit. */
  const holes = (x, y, z) => {
    if (z < 40) return 9; const ax = Math.abs(x), u = ax - 36, v = y - 18; let d = 9;
    const r = Math.hypot(u, v), a = Math.atan2(v, u); d = Math.min(d, r - 3.2 * size);
    const p = ((a / (TAU / 8)) % 1 + 1) % 1 - .5; d = Math.min(d, Math.hypot(r - 11, p * TAU / 8 * 11) - 2.9 * size);
    const q = ((a / (TAU / 12)) % 1 + 1) % 1 - .5; d = Math.min(d, Math.hypot((r - 19.5) * .7, q * TAU / 12 * 19.5) - 2.5 * size);
    const s = ((ax - 13) / 7.4 % 1 + 1) % 1 - .5; if (ax > 13 && ax < 58) d = Math.min(d, Math.max(Math.abs(s * 7.4) - 1.7, Math.abs(y - 51 - .05 * ax) - 5));
    return d;
  };
  const pivot = (x, y, z) => { const r = Math.hypot(y - 72, z - 4); return Math.abs(x) < 40 ? 0 : 2.4 * smooth(15, 13, r) + 2 * Math.sqrt(Math.max(1 - (r / 7) ** 2, 0)) + .8 * Math.abs(Math.cos(Math.atan2(y - 72, z - 4) * 4)) * smooth(13, 11, r) * smooth(6, 8, r); };
  const visor = headLayer(room, {
    name: "visor", surface: "brass", triangles: triangles[1], cell: 2, thick: 3.4, swell: 4, round: 1, fineness: 1.45, bounds: [[-wide - 14, -60, -26], [wide + 14, 135 + open, 165]], outer: face, cut, reach: 5,
    relief: swung((x, y, z) => 1.8 * hump(cut(x, y, z), -5, 4) - 3 * smooth(.6, -.6, holes(x, y, z)) + pivot(x, y, z) + .8 * hump(holes(x, y, z), 1.6, 1.4)),
    paint: swung((x, y, z, n, info) => {
      const c = yellow(x, y, z, n, info); tint(c, pale, .4 * smooth(.05, .4, fbm(x * .05, y * .05, z * .05 + 3, 3)) * (.4 + info.hollow));
      return tint(c, [.012, .01, .01], Math.min(size, 1) * smooth(.7, -.5, holes(x, y, z)));
    }), hides: () => false,
  });
  const dark = headLayer(room, { name: "dark", surface: "wool", triangles: 70, cell: 6, round: 1, fineness: 14, bounds: [[-80, 20, 30], [80, 104, 116]], outer: (x, y, z) => face(x, y, z) + 11, cut: (x, y, z) => Math.max(34 - z, Math.abs(y - 62) - 34), paint: () => [.016, .014, .014], over: ["helm", "visor"], inside: (x, y, z) => face(x, y, z) < -15 });
  skull.lining = shell; skull.conceals = () => true;
  return [skull, visor, dark];
}
const TAU = Math.PI * 2;
