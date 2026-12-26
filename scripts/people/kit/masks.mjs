import { clamp, color, ellipsoid, fbm, hump, loft, mix, noise, roundCone, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { curve } from "./hair.mjs";
import { cordOf, headLayer, inMetres, onHead } from "./headspace.mjs";
import { hide } from "./cloth.mjs";
import { feathers } from "./feathers.mjs";
import { turning } from "./hoods.mjs";

/** Masks and headdresses: the plague doctor's beak and the shaman's antlered skull. */

const TAU = Math.PI * 2;

/**
 * The beak mask of a plague doctor: two halves of thick, bone-coloured leather sewn along the ridge, round eyes of
 * dark glass in brass rings, breathing holes, and straps around the head over a black cowl that hides everything else.
 * The cowl runs down below the collar and leaves out the whole head behind it, ears too. Returns [mask, glass, cowl].
 * hex: the leather; long: how far the beak stands out beyond the nose, in mm; bend: how far its tip drops;
 * glint: colour of the light in the glass; cowl: colour of the cloth below, or null.
 * root: half width and half height of the beak where it leaves the face, axis: how high that is; jaw: below 1 the mask
 * runs to a point under the beak; aged 0 to 1: brown where the leather bends away to temples and jaw, dark at the tip.
 */
export function beakMask(room, o = {}) {
  const { hex = "#b9a98c", long = 118, bend = 44, glint = "#7fe0a0", cowl = "#191a1d", strap = "#3a2a1e", metal = "#9a7a42", root = [31, 40], axis = 38, jaw = 1, aged = 0, triangles = [1150, 240, 640], seed = 2 } = o, { body } = room, w = body.face.width;
  const face = loft([[140, 58 * w, 96, 0, 2], [112, 70 * w, 101, -10, 2.1], [84, 75 * w, 103, -10, 2.1], [56, 74 * w, 100, -10, 2.1], [20, 68 * w * mix(1, jaw, .35), 98, -10, 2.1], [-18, 58 * w * mix(1, jaw, .8), 95, -8, 2.1], [-52, 42 * w * jaw, 88, 0, 2.1], [-70, 30 * w * jaw, 78, 10, 2.1]], { cap: 12 });
  const sunk = 38 - axis, grown = ([a, b], i) => [a * mix(root[0] / 31, 1, i / 4), b * mix(root[1] / 40, 1, i / 4), 0];
  const at = curve([[0, 38 - sunk, 62], [0, 40 - sunk, 104], [0, 30 - sunk * .6, 104 + long * .36], [0, 12 - sunk * .2, 104 + long * .72], [0, 38 - bend - 14, 104 + long]]), wide = curve([[31, 40], [29, 36], [23, 28], [14.5, 17], [4.2, 4.6]].map(grown));
  const steps = 22, beads = Array.from({ length: steps + 1 }, (_, i) => ({ p: at(i / steps), r: wide(i / steps) }));
  /** The beak: a cone of leather, deeper than wide, following its bend. */
  const beak = (x, y, z) => {
    let best = 1e9; const ax = Math.abs(x);
    for (let i = 0; i < steps; i++) {
      const a = beads[i], b = beads[i + 1], ey = b.p[1] - a.p[1], ez = b.p[2] - a.p[2], f = clamp(((y - a.p[1]) * ey + (z - a.p[2]) * ez) / (ey * ey + ez * ez), 0, 1), l = Math.hypot(ey, ez);
      const along = ((y - a.p[1]) * ey + (z - a.p[2]) * ez) / l - f * l, off = ((y - a.p[1]) * ez - (z - a.p[2]) * ey) / l, rx = mix(a.r[0], b.r[0], f), ry = mix(a.r[1], b.r[1], f), k = Math.hypot(ax / rx, off / ry), d = Math.hypot((k - 1) * Math.min(rx, ry) * (k < 1 ? 1 : mix(1, Math.hypot(ax, off) / Math.max(k * Math.min(rx, ry), 1), .8)), along);
      if (d < best || k < 1 && along === 0) best = k < 1 && Math.abs(along) < 1e-6 ? Math.min(best, (k - 1) * Math.min(rx, ry)) : Math.min(best, d);
    }
    return best;
  };
  const eye = [40 * w, 74], socket = (x, y) => Math.hypot(Math.abs(x) - eye[0], y - eye[1]);
  const outer = (x, y, z) => {
    const f = face(x, y, z); if (f > 70 && z < 90) return f - 10;
    let d = smin(f, beak(x, y, z), 26);
    d -= 3 * Math.exp(-((x / 3.2) ** 2)) * smooth(60, 90, z); // the halves stand up where they are sewn together
    d += 4 * smooth(30, 15, socket(x, y)) * (z > 40 ? 1 : 0) - 2.5 * noise(x * .025, y * .03, z * .03 + seed);
    return d;
  };
  /** The mask ends at the temples, over the brow and under the chin. */
  const end = (x, y, z) => Math.max(18 + 10 * smooth(60, -40, y) - z, Math.hypot(Math.max(Math.abs(x) - 40, 0) * .4, y - 32) - 88);
  const glassAt = (x, y) => 17 - socket(x, y);
  const ridge = (x, z) => z > 55 && Math.abs(x) < 14, along = (y, z) => (z - y * .4);
  const holes = (x, y, z) => { const ax = Math.abs(x); let d = 9; for (const [u, v] of [[136, 16], [147, 11], [158, 5], [141, 5], [152, -1]]) d = Math.min(d, Math.hypot(z - u, y - v) - 2.7); return ax > 4 ? d : 9; };
  const stitch = (d, run, at_, pitch = 7) => { const s = Math.abs(((run / pitch) % 1 + 1) % 1 - .5) * pitch; return Math.max(1 - Math.hypot(Math.max(Math.abs(d - at_) - 1.6, 0) / 1.2, Math.max(s - 1.1, 0) / 1.1), 0); };
  const seams = (x, y, z) => (z < 40 ? 0 : Math.max(ridge(x, z) ? stitch(Math.abs(x), along(y, z), 5.5) : 0, stitch(Math.abs(end(x, y, z)), y + z * .5, 6), Math.abs(z - 98) < 30 && Math.abs(x) > 10 ? stitch(Math.abs(z - 98 + .16 * (y - 40)), y, 4, 6.4) : 0));
  const cheek = (x, y, z) => hump(z - 98 + .16 * (y - 40), 0, 2.4) * smooth(8, 14, Math.abs(x)); // where the beak was sewn to the face
  const leather = inMetres(hide(hex, { scuff: .7, seed: 5, dirtTop: 0 })), thread = color("#4a3a28"), stain = color("#5f4a33");
  const mask = headLayer(room, {
    name: "beak mask", surface: "leather", over: ["cowl"], triangles: triangles[0], cell: 2.3, thick: 3.4, swell: 3, round: 1.4, bend: 4, reach: 7, fineness: 1.5, bounds: [[-86, -84, 6], [86, 142, 112 + long]], outer, cut: (x, y, z) => smax(end(x, y, z), z > 40 ? glassAt(x, y, z) - 6 : -40, 1),
    relief: (x, y, z) => 1.5 * seams(x, y, z) - 1.8 * cheek(x, y, z) - 2.2 * smooth(.8, -.6, holes(x, y, z)) + .55 * fbm(x * .07, y * .07, z * .07 + seed, 3) + .5 * noise(x * .3, y * .3, z * .3),
    paint: (x, y, z, n, info) => {
      const c = leather(x, y, z, n, info);
      tint(c, stain, .5 * smooth(.02, .4, fbm(x * .022, y * .022, z * .022 + 7, 3)) + .45 * info.hollow + .3 * smooth(34, 22, socket(x, y)) + .25 * smooth(170, 215, z) + aged * (.75 * smooth(84, 44, z) + .35 * smooth(150, 205, z)));
      tint(c, thread, .85 * smooth(.25, .6, seams(x, y, z))); return tint(c, [.03, .025, .02], smooth(.7, -.4, holes(x, y, z)));
    },
  });
  // Round goggles: a brass ring screwed to the leather, and a dome of dark glass.
  const depth = (x, y) => { let z = 130; for (let i = 0; i < 24; i++) z -= outer(x, y, z) * .8; return z; }, eyeZ = depth(eye[0], eye[1]), tiltIn = .42, light = color(glint), brass = color(metal);
  const lens = (x, y, z) => { const ax = Math.abs(x) - eye[0], dz = z - eyeZ - 1; return [ax * Math.cos(tiltIn) - dz * Math.sin(tiltIn), y - eye[1], ax * Math.sin(tiltIn) + dz * Math.cos(tiltIn)]; };
  const ringed = (x, y, z) => { const [u, v, q] = lens(x, y, z), r = Math.hypot(u, v); return Math.min(smax(Math.abs(r - 18.6) - 3.4, Math.abs(q - 1) - 5.5, 1.6), smax(Math.hypot(u, v, q + 24) - 30.5, r - 17.4, .5)); };
  const glass = headLayer(room, {
    name: "goggles", surface: "gold", over: ["cowl"], triangles: triangles[1], cell: 1.7, round: .6, reach: 3, fineness: 1.2, bounds: [[-70, 42, eyeZ - 24], [70, 102, eyeZ + 20]], outer: ringed, relief: (x, y, z) => { const [u, v] = lens(x, y, z), r = Math.hypot(u, v), a = Math.atan2(v, u); return r > 16.8 ? .8 * Math.max(1 - Math.hypot((((a / (TAU / 6)) % 1 + 1) % 1 - .5) * 21, r - 19.4) / 2.2, 0) : 0; },
    paint: (x, y, z, n, info) => {
      const [u, v] = lens(x, y, z), r = Math.hypot(u, v); if (r > 16.6) return shade([...brass], .55 + .5 * info.edge - .35 * info.hollow);
      const c = color("#0c1512"); tint(c, light, .5 * Math.exp(-(((u + 5.5) ** 2 + (v - 6.5) ** 2) / 15)) + .2 * smooth(6, 17, r) * smooth(4, -12, v)); return c;
    },
  });
  if (!cowl) return [mask, glass];
  // Under the mask a cowl of thin black cloth covers head and neck; two straps hold the beak.
  const rx = 80 * w + 2, dark = color(cowl), belt = color(strap), under = loft([[150, rx, 90, -98, 2.1], [100, rx, 94, -102, 2.1], [62, rx - 1, 92, -99, 2.1], [28, rx - 8, 86, -85, 2.1], [0, rx - 17, 80, -76, 2.1], [-30, rx - 24, 70, -74, 2.1], [-62, rx - 24, 62, -77, 2.1], [-98, rx - 18, 60, -86, 2.1], [-150, rx - 8, 58, -98, 2.2]], { cap: 6 });
  const scalp = (x, y, z) => { if (y < 98) return under(x, y, z); const a = x / rx, b = (y - 98) / 92, c = (z + 3) / 97, k = Math.hypot(a, b, c); return (k - 1) * 90; };
  // At the foot of the neck it spreads over collarbones and shoulders, so no skin shows in an open collar.
  const chest = onHead(room).ofRoom(room.torso), hull = (x, y, z) => (y > 0 ? scalp(x, y, z) : smin(scalp(x, y, z), chest(x, y, z) - 4, 1 + 25 * smooth(0, -40, y)));
  const bib = (x, y, z) => smax(Math.hypot(x, z + 12) - 120, -190 - y, 10);
  const bands = (x, y, z) => (z > 40 ? 0 : Math.max(smooth(9, 7.4, Math.abs(y - 88 + .1 * z)), smooth(8, 6.4, Math.abs(y - 12 - .16 * z)), z < 10 ? smooth(7.5, 6, Math.abs(x)) * smooth(80, 92, y) : 0));
  const cloth = headLayer(room, {
    name: "cowl", surface: "wool", triangles: triangles[2], cell: 3, round: 1.5, fineness: 2.8, bounds: [[-128, -200, -140], [128, 200, 134]], outer: hull, cut: bib, weigh: turning(room),
    // The skin of the head and nothing else: mask and hat are in this box too.
    hides: (x, y, z) => (y > -80 ? Math.abs(body.head.skin(x, y, z)) < 3 : hull(x, y, z) < 2 && bib(x, y, z) < -14),
    // Drawn in below the ears, it lies round the neck in slack folds that sag behind.
    relief: (x, y, z) => 3 * bands(x, y, z) + 2 * noise(x * .03, y * .06, z * .03) * smooth(60, -20, y) + 3.4 * Math.sin((y + .3 * z) * .21 + 2.6 * noise(x * .016, y * .02, z * .016)) * smooth(26, -22, y),
    paint: (x, y, z, n, info) => { const b = bands(x, y, z), c = shade([...dark], .85 + .35 * noise(x * .06, y * .06, z * .06) - .3 * info.hollow); return b > .3 ? shade([...belt], .9 + .3 * noise(x * .2, y * .2, z * .2) + .4 * info.edge) : c; },
    inside: (x, y, z) => mask.shape && end(x, y, z) < -12 && scalp(x, y, z) < 4 && z > 45,
  });
  return [mask, glass, cloth];
}

/**
 * The skull of a deer worn above the brow like a headdress, with branching antlers, tied on with leather and hung
 * with beads and feathers. The wearer's own face stays free. Returns [skull, antlers, ties, hide, feathers left, right].
 * pelt: colour of the hide it came with, a cap of short fur, or null;
 * nape: how far down the hide it came with covers the back of the head, in head millimetres: 56 ends above hair that is
 * tied back, -96 runs over the whole neck; size: 1 fits an adult head; spread: how far the antlers reach out; tilt: degrees the skull looks down over the brow;
 * bone, horn: colours; moss 0 to 1; beads: colours of the beads; feather: colour, or null; plumes: at which ears, 1 his left, -1 his right.
 */
export function antlerSkull(room, o = {}) {
  const { size = 1, spread = 1, tilt = 9, pelt = "#5a4530", nape = 56, feather = "#a58d66", plumes = [1, -1], bone = "#c9bb9c", horn = "#6f5a42", moss = .3, tie = "#4a3323", beads = ["#9a3b2c", "#d0b070", "#3f6a66"], triangles = [1150, 1000, 420], seed = 3 } = o, { body } = room, w = body.face.width;
  // Its own frame: +z towards the muzzle, y up, the middle between the eye sockets at the origin.
  const base = [0, 176, 34], a = tilt * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), into = (f) => (x, y, z, n, info) => { const dy = y - base[1], dz = z - base[2]; return f(x / size, (dy * ca + dz * sa) / size, (-dy * sa + dz * ca) / size, n, info); };
  const outOf = ([x, y, z]) => [x * size, (y * ca - z * sa) * size + base[1], (y * sa + z * ca) * size + base[2]];
  const crown = ellipsoid([0, 2, -46], [41, 33, 50]), brow = ellipsoid([0, 6, -8], [40, 24, 34]), muzzle = loft([[0, 40, 27, -26, 2.2], [35, 33, 22, -24, 2.3], [72, 24, 15, -21, 2.4], [105, 19.5, 9, -17, 2.4], [132, 15.5, 4, -13, 2.3], [146, 10, 0, -9, 2.2]], { cap: 5 });
  const socket = ellipsoid([41, 0, 2], [17, 16, 18]), rimmed = (x, y, z) => { const r = Math.hypot((y - 0) / 1, (z - 2) / 1.1); return Math.hypot(r - 17.5, Math.abs(x) - 37) - 4.6; };
  const cheek = roundCone([39, -10, 6], [31, -15, 52], 7, 5), nose = ellipsoid([0, 7, 118], [11.5, 11, 27]), hollow = ellipsoid([30, 4, 40], [9, 7, 17]);
  const skullShape = (x, y, z) => {
    const ax = Math.abs(x); let d = smin(crown(x, y, z), brow(x, y, z), 18); d = smin(d, muzzle(x, z, y - 0), 16);
    d = smin(d, cheek(ax, y, z), 7); d = smin(d, rimmed(x, y, z), 4);
    d = smax(d, -socket(ax, y, z), 4); d = smax(d, -nose(x, y - 6, z), 3); d = smax(d, -hollow(ax, y, z), 6);
    d = smin(d, roundCone([26, 26, -32], [30, 42, -40], 13, 11)(ax, y, z), 8); // the stumps the antlers grow from
    return d;
  };
  const cracks = (x, y, z) => { const n = Math.abs(noise(x * .035 + seed, y * .05, z * .03) + .3 * noise(x * .12, y * .1, z * .1)); return smooth(.05, .0, n); };
  const seam = (x, y, z) => { const u = x + 1.6 * Math.sin(z * .55) + 1.1 * Math.sin(z * 1.27 + 1); return y > -4 ? smooth(1.5, .3, Math.abs(u)) : 0; };
  const white = color(bone), brown = color("#6a5334"), dark = color("#221910"), green = color("#56603a");
  const lowest = (x, y, z) => -13 - 5 * smooth(-10, -40, z) - y; // sawn off flat, so that it lies on the head
  const skull = headLayer(room, {
    name: "deer skull", surface: "gloves", triangles: triangles[0], cell: 2.4, round: 1.5, bend: 4, reach: 6, fineness: 1.6, bounds: [[-60, 60, -60], [60, 225, 220]], outer: into(skullShape), cut: into(lowest),
    relief: into((x, y, z) => -1.5 * cracks(x, y, z) - 1.5 * seam(x, y, z) + .8 * fbm(x * .08, y * .08, z * .08, 3) - 1.2 * Math.max(noise(x * .16, y * .16, z * .16) - .35, 0) * smooth(60, 130, z)),
    paint: into((x, y, z, n, info) => {
      const ax = Math.abs(x), c = shade([...white], .92 + .14 * fbm(x * .04, y * .04, z * .04, 3)); tint(c, brown, clamp(.6 * info.hollow + .45 * cracks(x, y, z) + .5 * seam(x, y, z) + .3 * smooth(.05, .4, fbm(x * .02 + 4, y * .02, z * .02, 3)) + .25 * smooth(30, 45, y), 0, .85));
      tint(c, dark, clamp(1.1 * smooth(5, -3, socket(ax, y, z)) * smooth(41, 30, ax + 0) + smooth(3, -2, nose(x, y - 6, z)), 0, .94));
      if (moss) tint(c, green, clamp(moss * 1.6 * smooth(.05, .35, fbm(x * .045 + 9, y * .05, z * .045, 3)) * smooth(-.1, .6, n[1]), 0, .8)); return c;
    }), hides: into((x, y, z) => skullShape(x, y, z) < -5 && lowest(x, y, z) < -2),
  });
  /* antlers: a beam that sweeps out, back and up, with tines pointing forward and up */
  const beam = curve([[29, 36, -38], [48, 74, -62], [92 * spread, 118, -84], [132 * spread, 176, -70], [138 * spread, 240, -30], [120 * spread, 286, 8]]), thick = (t) => mix(11.5, 3.6, t ** .8);
  const tines = [[.1, [44, 84, 4], [48, 104, 36]], [.34, [92 * spread, 140, -40], [94 * spread, 186, -16]], [.56, [122 * spread, 206, -104], [116 * spread, 252, -132]], [.74, [160 * spread, 252, -52], [178 * spread, 296, -58]], [.86, [108 * spread, 276, -34], [94 * spread, 316, -38]]];
  const limbs = []; const N = 15; for (let i = 0; i < N; i++) limbs.push([beam(i / N), beam((i + 1) / N), thick(i / N), thick((i + 1) / N)]);
  for (const [t, mid, tip] of tines) { const from = beam(t), r = thick(t); limbs.push([from, mid, r * .72, r * .52], [mid, tip, r * .52, 1.7]); }
  const cones = limbs.map(([p, q, r0, r1]) => { const f = roundCone(p, q, r0, r1), low = p.map((v, i) => Math.min(v, q[i]) - r0), high = p.map((v, i) => Math.max(v, q[i]) + r0); return (x, y, z) => { const away = Math.max(low[0] - x, x - high[0], low[1] - y, y - high[1], low[2] - z, z - high[2]); return away > 14 ? away : f(x, y, z); }; });
  const antler = (x, y, z) => { const ax = Math.abs(x) + (x < 0 ? 5 * smooth(60, 260, y) * Math.sin(y * .02 + 1) : 0), q = y + (x < 0 ? 4 * Math.sin(z * .03) * smooth(80, 220, y) : 0); let d = 60; for (const cone of cones) d = smin(d, cone(ax, q, z), 4); const burr = Math.hypot(Math.hypot(ax - 31, (y - 41) * .5 + (z + 39) * .5) - 11, (y - 41) * .85 - (z + 39) * .3) - 4; return Math.min(d, smin(d, burr, 4)); };
  const bark = color(horn), pale = color("#b59c74"), antlers = headLayer(room, {
    name: "antlers", surface: "gloves", triangles: triangles[1], cell: 2.8, round: 1, bend: 5, reach: 5, fineness: 2.6, bounds: [outOf([0, 0, 0]).map((v, i) => [-190 * spread, 150, -160][i]), [190 * spread, 500, 150]], outer: into(antler),
    relief: into((x, y, z) => 1.3 * noise(x * .16 + y * .02, y * .035, z * .16) + .9 * Math.max(noise(x * .22, y * .16, z * .22), 0)),
    paint: into((x, y, z, n, info) => { const c = shade([...bark], .85 + .3 * noise(x * .1, y * .03, z * .1)); tint(c, pale, clamp(.7 * info.edge + .75 * smooth(150, 300, y + .4 * Math.abs(x)) * .7, 0, .85)); tint(c, dark, .6 * info.hollow); if (moss) tint(c, green, clamp(moss * 1.3 * smooth(.1, .4, fbm(x * .03, y * .03, z * .03 + 2, 3)) * smooth(-.2, .5, n[1]), 0, .7)); return c; }),
  });
  /* what holds it: a band around the brow, thongs down both temples, beads at their ends */
  const { skin } = body.head, lift = 4, thong = color(tie), dye_ = beads.map((b) => color(b)), side = 77 * w;
  const cord = cordOf(body, [[side - 8, 118, 40, 2], [side + 1, 92, 26, 2], [side + 3, 50, 30, 2.4], [side - 3, 8, 38, 2.4], [side - 8, -34, 44, 3], [side - 8, -70, 48]], 2.4), string = [[side - 1, 30, 38], [side - 4, 6, 42], [side - 7, -20, 47], [side - 8, -44, 50], [side - 8, -62, 51]];
  const pearls = string.map((p, i) => ({ p, r: [5, 6.4, 5.2, 7, 5.4][i], c: i % 3 }));
  const bead = (x, y, z) => { let d = 60; const ax = Math.abs(x); for (const { p, r } of pearls) d = Math.min(d, Math.hypot(ax - p[0], (y - p[1]) * 1.15, z - p[2]) - r); return d; };
  const bandAt = (x, y, z) => Math.abs(y - 112 - .1 * z) - 8, wrap = (x, y, z) => smax(Math.abs(skin(x, y, z) - lift) - 1.8, bandAt(x, y, z), 1.4);
  const ties = headLayer(room, {
    name: "ties", surface: "leather", triangles: triangles[2], cell: 1.9, round: .8, reach: 4, fineness: 2, bounds: [[-side - 14, -84, -108], [side + 14, 142, 112]], outer: (x, y, z) => Math.min(wrap(x, y, z), cord(Math.abs(x), y, z), bead(x, y, z)),
    paint: (x, y, z, n, info) => { if (bead(x, y, z) < 1) { let k = 0, best = 1e9; for (const { p, r, c } of pearls) { const d = Math.hypot(Math.abs(x) - p[0], y - p[1], z - p[2]) - r; if (d < best) { best = d; k = c; } } return shade([...dye_[k]], .8 + .5 * info.edge - .4 * info.hollow); } return shade([...thong], .85 + .3 * noise(x * .12, y * .12, z * .12) + .3 * info.edge - .4 * info.hollow); },
  });
  /** Lower edge of the hide: high over the brow, down past the temples, deepest behind. */
  const edge = (x, y, z) => { const a = Math.abs(Math.atan2(x, z)); return mix(116, mix(66, nape, smooth(1.75, 2.5, a)), smooth(.7, 1.75, a)) + 9 * noise(a * 7, x * .03, 2) + 5 * noise(a * 19, 1, 4); };
  skull.lining = (x, y, z) => skin(x, y, z) - 5 - (pelt ? 60 * smooth(2, -16, y - edge(x, y, z)) : 60); skull.conceals = (x, y, z) => Boolean(pelt) && y > edge(x, y, z) + 24;
  const out = [skull, antlers, ties];
  if (pelt) { // the hide it came with: a cap of short fur that runs down over the nape and ends in rags
    const furry = [color(pelt), shade(color(pelt), .6), tint(shade(color(pelt), 1.35), [.8, .7, .55], .3)], strand = (x, y, z) => noise(x * .32, y * .05 + z * .05, z * .32) + .5 * noise(x * .7, y * .12, z * .7);
    out.push(headLayer(room, {
      name: "pelt", surface: "wool", triangles: 620, cell: 2.8, thick: 5, swell: 3, round: 1.6, fineness: 2.4, bounds: [[-side - 24, -130, -170], [side + 24, 205, 112]],
      outer: (x, y, z) => { const back = smooth(20, -70, z), fall = smooth(70, -60, y) * back; return skin(x, y, z) - 9 - 13 * fall - 5 * noise(x * .03, y * .03, z * .03) - 3 * Math.abs(Math.sin(Math.atan2(x, -z) * 5 + y * .02)) * fall - (y < 20 ? smooth(20, -90, y) * 14 * back : 0); },
      cut: (x, y, z) => edge(x, y, z) - y,
      relief: (x, y, z) => 1.6 * strand(x, y, z), paint: (x, y, z, n, info) => { const s = strand(x, y, z), c = shade([...furry[0]], .9 + .3 * s); tint(c, furry[1], clamp(.7 * info.hollow - .2 * s, 0, .8)); return tint(c, furry[2], clamp(.35 * smooth(.1, .8, s) + .25 * info.edge, 0, .6)); },
      hides: (x, y, z) => skin(x, y, z) < -2 && y > 100 && z < 60,
    }));
  }
  if (feather) for (const s of plumes) out.push(feathers(room, { name: s > 0 ? "feathers" : "feathers 2", hex: feather, swing: ["head"], seed: 5 + s, feathers: [[0, 0], [7, -17], [-6, 13]].map(([dy, dz], i) => ({ width: 13, soft: .1, tufts: 7, droop: 0, bare: .12, side: [.25 * s, 0, 1], path: [[s * (side + 6), 96 + dy, 14 + dz * .4], [s * (side + 13), 62 + dy, 6 + dz], [s * (side + 14 + 3 * i), 22 + dy, 0 + dz * 1.5], [s * (side + 10 + 4 * i), -18 + dy, -3 + dz * 1.9]] })) }));
  return out;
}
