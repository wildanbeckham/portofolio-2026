import { clamp, dice, ellipsoid, hump, loft, mix, roundCone, smax, smin, smooth } from "./sdf.mjs";
import { growOld } from "./age.mjs";
import { shapeLids } from "./eyes.mjs";

/**
 * Head and neck, sculpted in millimetres with the head joint at the origin, y up and z forward.
 * Landmarks are average adult measurements; every number a face needs to differ in is a parameter.
 */
export const averageFace = {
  /** Whole face. 1 is the average man. */
  width: 1, jaw: 1, chin: 1, cheeks: 1, brow: 1, forehead: 0, fat: 0,
  /** Millimetres: chinDrop makes the lower face longer (below 0 shorter), chinWide the chin broader, crown the skull higher, muzzle the mouth stand out. */
  chinDrop: 0, chinWide: 0, crown: 0, muzzle: 0,
  noseLength: 1, noseWidth: 1, noseBridge: 0, noseTip: 1, noseOut: 0, hook: 0, nostril: 1,
  /** eyeOpen above 1 cannot close any more: for big eyes raise eyeSize. eyeWide: from corner to corner. eyePeak: where the upper lid is highest, 0 the inner third to 1. eyeHood: skin hanging over the outer corner. eyeInner: millimetres the inner corner lies higher. */
  eyeOpen: 1, eyeSize: 1, eyeWide: 1, eyeTilt: 0, eyeInner: 0, eyePeak: 0, eyeHood: 0, eyeCrease: 1, lashes: 0,
  /** eyeLift: how far a smiling cheek pushes the lower lid up, 0 to 1. grin: millimetres the lips stay apart in the middle, so that the upper teeth show, 0 to 4. */
  eyeLift: 0, grin: 0,
  mouthWidth: 1, upperLip: 1, lowerLip: 1, smile: 0,
  neck: 1, throat: 1, ears: 1,
  /** Years: 0 a young adult, .5 fifty, 1 seventy-five. joy: cheeks lifted by a smile. folds, bags, browLines, crowsFeet and frown follow from both unless given (0 to 1.4). */
  age: 0, joy: 0,
};
/** What the years do to a face's own proportions: ears and nose go on growing, lips get thin, lids heavy. */
const ripen = (f) => { const old = clamp(f.age, 0, 1.4); return { ...f, ears: f.ears * (1 + .13 * old), noseLength: f.noseLength + .05 * old, noseTip: f.noseTip * (1 + .08 * old), upperLip: f.upperLip * (1 - .4 * old), lowerLip: f.lowerLip * (1 - .28 * old), eyeHood: f.eyeHood + .45 * old, eyeOpen: f.eyeOpen * (1 - .08 * old), muzzle: f.muzzle - 1.6 * old }; };
export const eye = { x: 31, y: 68, z: 78, r: 12.5 };

/** A clay stroke: pushes the surface out by `amount` around a point, fading to nothing at the radii. */
const stroke = (cx, cy, cz, rx, ry, rz, amount) => (x, y, z) => {
  const q = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2;
  return q < 1 ? amount * (1 - q) ** 2 : 0;
};

/** A head in clay, in millimetres around the middle of the skull. `face` changes numbers of the average face. */
export function sculptHead(face = {}) {
  const f = ripen({ ...averageFace, ...face }), years = growOld(f), drop = f.chinDrop;
  const w = f.width, ball = { ...eye, r: eye.r * f.eyeSize };

  /* ----- skull and mask ----- */
  const back = ellipsoid([0, 100 + f.crown * .5, -20], [75 * w, 82 + f.crown * .5, 75]);
  const front = ellipsoid([0, 104 + f.crown * .5, 22], [63 * w, 78 + f.crown * .5, 73 + f.forehead]);
  const j = f.jaw, chin = (f.chin - 1) * 10, fat = f.fat * 5;
  const mask = loft([
    [160, 30 * w, 40, -40, 2.1], [140, 50 * w, 66, -40, 2.1], [120, 60 * w, 84, -40, 2.2], [102, 65 * w, 91, -40, 2.25], [84, 68 * w, 92, -40, 2.3], [66, 69 * w, 89.5, -40, 2.35],
    [48, 67.5 * w, 90.5, -40, 2.35], [30, 63 * w + fat, 93.5, -36, 2.35], [12, 58 * w * mix(1, j, .5) + fat * 1.3, 95.5, -34, 2.3],
    [-6, 53 * j + fat * 1.4, 95, -32, 2.25], [-22 - drop * .4, 47 * j + fat, 92.5 + chin * .5, -28, 2.2], [-36 - drop * .8, 39 * j + fat * .6 + f.chinWide, 92 + chin, -22, 2.15], [-49 - drop, 29 * j + f.chinWide * 1.4, 86 + chin, -16, 2.1],
  ], { cap: 8 });
  // The jaw line climbs from the chin to the ear.
  const under = (x, y, z) => (-(y + 48.5 + drop) * 79 + (z - 84) * -26) / 83.2;
  const strokes = [
    stroke(29, 89, 90, 27, 11, 22, 3 * f.brow), stroke(0, 87, 98, 17, 13, 14, 1.4 * f.brow), // brow ridge
    stroke(24, 122, 86, 26, 24, 26, 1.8), // forehead eminence
    stroke(66, 94, 52, 20, 24, 28, -3.2), // temple
    stroke(31, 66, 90, 24, 17, 20, -3 * mix(.55, 1, f.brow)), stroke(30, 81, 92, 20, 9, 14, 1.4), // orbit, and the fuller skin under the brow
    stroke(49, 66, 76, 15, 21, 18, 3.4), // flesh around the outer corner of the eye
    stroke(15, 69, 90, 9, 12, 14, -1.8), // inner corner, beside the bridge
    stroke(47, 45, 72, 32, 25, 32, 4.4 * f.cheeks), stroke(66, 52, 38, 18, 24, 44, 1.7 * f.cheeks), // cheekbone and arch
    stroke(56, 10, 48, 24, 30, 36, -2 + f.fat * 5), // hollow of the cheek
    stroke(0, -2, 94, 36, 26, 26, 4.2 + f.muzzle), // muzzle
    stroke(0, -36 - drop * .8, 94, 19 + f.chinWide, 14, 18, 4.4 * f.chin), stroke(0, -23.5 - drop * .4, 97, 22, 7.5, 14, -3.2), // chin, and the dip above it
    stroke(52, -8, 18, 14, 24, 24, 3 * j - 1), // jaw muscle
    stroke(36, -22, 70, 18, 14, 22, -1.6 + f.fat * 3), // beside the chin
    stroke(28, 20, 88, 9, 20, 16, -1.2), // laugh line
    stroke(34, 49, 86, 20, 13, 15, 1.5 - f.age * .8), stroke(27, 53, 88, 15, 6, 12, -.2), // full lower lid
  ];

  /* ----- neck ----- */
  const girth = f.neck;
  const deep = (z) => -18 + (z + 18) * mix(1, girth, .75);
  const spine = loft([[30, 48, 20, -66], [0, 48.5, 24, -66], [-40, 49.5, 27, -66], [-75, 52, 29, -70], [-125, 60, 34, -84]].map(([y, wide, front, rear]) => [y, wide * girth, deep(front), deep(rear), 2]), { cap: 10 });
  const mastoid = roundCone([12, -92, 25], [50 * girth, 20, -16], 9, 12);
  const nape = roundCone([18, -90, -46], [17, 34, -44], 24, 20);
  const throat = ellipsoid([0, -72, deep(27)], [11, 14, 11]);
  const floor = ellipsoid([0, -33, 40], [32 * j, 13, 40]);

  /* ----- nose ----- */
  const nl = f.noseLength, nw = f.noseWidth, bridge = f.noseBridge;
  const tipY = 31 - (nl - 1) * 26, tipZ = 109.5 + (nl - 1) * 14 + f.noseOut;
  const dorsum = roundCone([0, 77, 85.5 + bridge], [0, 53, 96 + bridge * .7 + f.hook * 3], 6, 6.6);
  const dorsum2 = roundCone([0, 53, 96 + bridge * .7 + f.hook * 3], [0, tipY + 5, tipZ - 2.5], 6.6, 7.6 * f.noseTip);
  // Fills the wedge between the ridge and the face; its sides are the slopes of the nose.
  const wedge = roundCone([0, 72, 80 + bridge], [0, tipY, tipZ - 13], 7.4, 10.4 * nw);
  const tip = ellipsoid([0, tipY, tipZ - .4], [7.4 * f.noseTip, 7.4, 9.8 * f.noseTip]), small = mix(1, nw, .55);
  const lobule = ellipsoid([4.2 * nw, tipY - 1.6, tipZ - 1], [5.4 * f.noseTip, 5.9, 7.4 * f.noseTip]);
  const wing = ellipsoid([12.6 * nw, tipY - 7.4, 98.6 + f.noseOut * .4], [5.7 * small, 7 * small, 9.2 * small]);
  const bridgeWing = ellipsoid([9.4 * nw, tipY - 5.6, 105 + f.noseOut * .7], [5, 6.4, 7]);
  const base = ellipsoid([0, tipY - 10.4, 98], [11 * nw, 5, 7]);
  const columella = roundCone([0, tipY - 7, tipZ + .5], [0, tipY - 11.5, 101], 3.4 * nw, 3.8 * nw);
  const nostril = turned([7.1 * mix(1, nw, .7), tipY - 13.6, 103.6 + f.noseOut * .7], -.42, [3 * f.nostril, 7.6, 5.8 * f.nostril]);

  /* ----- mouth ----- */
  const half = 24.5 * f.mouthWidth;
  const mouth = {
    half,
    /** Height of the line where the lips meet. */
    line(x) { const s = Math.min(Math.abs(x) / half, 1.15); return -4.6 - .9 * hump(x, 0, 6) + .5 * hump(Math.abs(x), 9, 8) + (f.smile * 3.2 - .4) * s * s * s; },
    top(x) { const a = Math.abs(x), s = Math.min(a / half, 1); return (6.4 * Math.pow(1 - Math.pow(s, 1.7), .72) + 1.5 * hump(a, 6.2, 7)) * f.upperLip; },
    low(x) { const s = Math.min(Math.abs(x) / half, 1); return 9.6 * Math.pow(1 - Math.pow(s, 2.3), .62) * f.lowerLip; },
  };
  function lips(x, y) {
    const a = Math.abs(x);
    if (a > half + 6) return 0;
    const v = y - mouth.line(x), end = smooth(half + 1, half * .55, a);
    if (v >= 0) {
      const t = v / Math.max(mouth.top(x), .6);
      if (t > 1.7) return 0;
      // Fullest a third of the way up, tucked in where the lips meet, a fine rim at the border.
      return end * f.upperLip * (3.1 * Math.sqrt(clamp(t * 3.4, 0, 1)) * smooth(1.12, .3, t) + .8 * hump(t, 1.08, .3) - 1.5 * smooth(.3, 0, t));
    }
    const t = -v / Math.max(mouth.low(x), .6);
    if (t > 1.6) return 0;
    return end * f.lowerLip * (3.9 * Math.sqrt(clamp(t * 3, 0, 1)) * smooth(1.16, .38, t) - 1.5 * smooth(.25, 0, t));
  }

  /* ----- eyes ----- */
  const lid = shapeLids(f, ball), { inner, outer } = lid, er = ball.r;

  /* ----- ears ----- */
  const ear = sculptEar(f.ears);

  function skin(sx, y, z, slitted = true) {
    const x = Math.abs(sx);
    let d = smin(back(x, y, z), front(x, y, z), 26);
    if (d > 90 && y > -30) return d - 45;
    let m = mask(x, y, z);
    m = smax(m, under(x, y, z), 17);
    d = smin(d, m, 20);
    if (z > -20) for (let i = 0; i < strokes.length; i++) d -= strokes[i](x, y, z);
    if (years.any) d += years.sag(x, y, z);
    if (z > 40) {
      const wide = smooth(74, 54, y);
      let n = smin(smin(dorsum(x, y, z), dorsum2(x, y, z), 5), wedge(x, y, z), 6);
      n = smin(n, smin(tip(x, y, z), lobule(x, y, z), 5), 8);
      n = smin(n, smin(base(x, y, z), columella(x, y, z), 4), 4);
      n = smin(n, bridgeWing(x, y, z), 5);
      const alar = wing(x, y, z);
      n = smin(n, alar, 3.4);
      d = smin(d, n, mix(12, 7, wide) - 3.6 * smooth(9, 0, alar));
      d = smax(d, -nostril(x, y, z), 1.8);
      // Groove between the nostrils and the bow of the upper lip.
      d += 1.5 * hump(x, 0, 4.2) * smooth(19, 15, y) * smooth(1, 6, y);
      if (y < 14 && y > -24) d -= lips(x, y) * smooth(60, 80, z);
      d = eyes(x, y, z, d);
      d = parting(sx, x, y, z, d, slitted);
    }
    // Neck.
    let c = smin(spine(x, y, z), nape(x, y, z), 24);
    c = smin(c, mastoid(x, y, z), 13);
    c = smin(c, throat(x, y, z) + 3.5 - 4 * f.throat, 12);
    c = smin(c, floor(x, y, z), 16) + years.throat(x, y, z);
    d = smin(d, c, 11);
    if (x > 54) d = ear(x, y, z, d);
    return d;
  }

  function eyes(x, y, z, d) {
    const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z;
    const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (r > 34) return d;
    const t = lid.span(dx), up = lid.up(t), down = lid.down(t);
    // The skin is a shell around the eyeball, with room for the lid that slides out below it. Above it runs under the brow, below it melts into the cheek.
    const shell = r - er - 1.7;
    const k = mix(1.4 + (1 - f.eyeCrease) * 5, 9, smooth(4, -5, dy)) + 3 * smooth(4, 13, Math.abs(dx));
    d = smin(d, shell, k);
    // A fold above the upper lid, following its edge.
    const crease = dy - up - mix(2.2, 3.4, hump(t, .55, .6)) * f.eyeCrease;
    d += .75 * f.eyeCrease * Math.exp(-(crease * crease) / .9) * hump(t, .52, .56) * smooth(4, 9, dz);
    if (dz > -4) {
      const open = Math.max(dy - up, down - dy, inner - dx, dx - outer);
      const floorZ = lid.floor(t);
      d = smax(d, -smax(open, floorZ - dz, 1), .7);
      d = smax(d, -(r - er - .15), .35);
    }
    return d;
  }

  /** How far the lips are held apart while the surface is cut out of the grid. */
  const spread = 2.6, give = 24;
  const apart = (x) => spread * Math.sqrt(Math.max(1 - (x / (half - .3)) ** 2, 0));
  /** Millimetres above the line where the lips meet, negative below, read on the parted mouth: which lip is it, and how far from its edge? */
  const aboveLips = (x, y) => { const gap = apart(Math.abs(x)), v = y - mouth.line(x); return v > -gap / 2 ? Math.max(v, 1e-3) : Math.min(v + gap, -1e-3); };
  const opened = (wide) => (sx, y, z) => {
    const x = Math.abs(sx), gap = wide(x);
    if (z < 60 || gap < .02) return skin(sx, y, z, false);
    const line = mouth.line(sx), v = line - y;
    if (v <= 0 || v >= give) return skin(sx, y, z, false);
    if (v < gap) return Math.max(skin(sx, line, z, false), Math.min(v, gap - v) * .9);
    return skin(sx, line - (v - gap) * give / (give - gap), z, false);
  };
  /** The same head with the mouth held open, so both lips become surfaces of their own. */
  const sculpt = opened(apart);
  /** Who shows his teeth is not closed again all the way: how far his lips stay apart, and the head as the game shows it. */
  const laugh = (x) => f.grin * Math.pow(Math.max(1 - (x / (half - 1.5)) ** 2, 0), .6), shown = f.grin ? opened(laugh) : skin;
  /** From a height on the face as it is shown to the same place on closed lips, where paint and lip lines are known. */
  const shut = (sx, y, z) => {
    const gap = f.grin ? laugh(Math.abs(sx)) : 0, line = mouth.line(sx), v = line - y;
    if (gap < .02 || z < 60 || v <= 0 || v >= give) return y;
    return v < gap ? line - (v < gap / 2 ? -.05 : .05) : line - (v - gap) * give / (give - gap);
  };
  /** Closes the mouth again: moves a point of the open head to where it belongs. */
  function settle(p) {
    const gap = apart(Math.abs(p[0])), line = mouth.line(p[0]), v = line - p[1];
    if (p[2] < 60 || gap < .02 || v <= 0 || v >= give) return p;
    if (f.grin) { const stay = laugh(Math.abs(p[0])); return [p[0], v < gap / 2 ? line - .05 : line - stay - .1 - Math.max(v - gap, 0) * (give - stay) / (give - gap), p[2]]; }
    // On a broad smile the lower lip slips behind the edge of the upper one, or the few points there would leave a chink between them.
    return [p[0], line - Math.max(v - gap, 0) * give / (give - gap) - .1 + mix(.1, .55, smooth(1.1, 1.6, f.smile)) * smooth(9, 0, v - gap) * Math.min(gap / 1.2, 1), p[2]];
  }

  /** Opens the parted mouth of `sculpt` wide, for laying the face flat: closed, its lips would land on each other. */
  function yawn(p) {
    const s = p[0] / (half + 1), v = mouth.line(p[0]) - p[1];
    return p[2] < 40 || v < apart(Math.abs(p[0])) / 2 || v > 50 ? p : [p[0], p[1] - 10 * Math.sqrt(Math.max(1 - s * s, 0)) * (1 - v / 50), p[2]];
  }

  function parting(sx, x, y, z, d, slitted) {
    if (x > half + 16 || y > 14 || y < -26) return d;
    const line = mouth.line(sx), s = x / half;
    const lipZ = 101 - 12.5 * Math.pow(Math.min(s, 1.2), 1.9);
    // A hair's breadth between the lips, opening into a real mouth so the jaw can move.
    const slit = Math.max(Math.abs(y - line) - .34 * Math.sqrt(Math.max(1 - (x / (half - .5)) ** 2, 0)), x - half + .5, lipZ - 13 - z);
    if (slitted) d = smax(d, -slit, .5);
    const cavity = ellipsoidDistance(x, y - line - 1, z - 74, half * .86, 9, 19);
    d = smax(d, -Math.max(cavity, z - lipZ + 5.5), 1);
    // The corners sit in a small dimple.
    return d + 1.1 * Math.exp(-(((x - half - 1.4) / 3.6) ** 2 + ((y - line) / 4) ** 2));
  }

  /** Where paint goes: 0..1 masks and coordinates shared by colour, weights and mesh density. */
  const region = {
    lips(x, y, z) {
      const a = Math.abs(x);
      if (z < 70 || a > half + 1) return 0;
      const v = y - mouth.line(x);
      const edge = v >= 0 ? v / Math.max(mouth.top(x) * 1.02, .3) : -v / Math.max(mouth.low(x) * 1.02, .3);
      return smooth(1.1, .92, edge) * smooth(half + .8, half - 2.5, a);
    },
    /** Signed distance in front view to the edge of the eye opening, negative inside. */
    eyeEdge(x, y, z) {
      const dx = Math.abs(x) - eye.x, dy = y - eye.y;
      if (z < eye.z - 6 || Math.abs(dx) > 26 || Math.abs(dy) > 24) return 30;
      const t = lid.span(dx);
      return Math.max(dy - lid.up(t), lid.down(t) - dy, inner - dx, dx - outer);
    },
    /** The wall of a nostril, down to its rim. */
    nostril: (x, y, z) => smooth(1.8, .5, Math.abs(nostril(Math.abs(x), y, z))) * smooth(tipY - 15, tipY - 12, y),
    mouth, lid, half, aboveLips,
  };
  const browHairs = plantBrow(f);
  /** Coverage 0..1 of brow hair at a point of the face. */
  region.brow = (sx, y, z) => {
    const x = Math.abs(sx) * 1.1;
    if (z < 40 || x < 6 || x > 62 || y < 74 || y > 102) return 0;
    let ink = 0;
    for (const [ax, ay, bx, by, wide, dark, side] of browHairs) {
      if (side !== 0 && side !== Math.sign(sx)) continue;
      const ex = bx - ax, ey = by - ay, t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey), 0, 1);
      const q = Math.hypot(x - ax - ex * t, y - ay - ey * t), r = wide * (1 - t * .75);
      if (q < r) ink = Math.max(ink, dark * smooth(r, r * .3, q) * (1 - t * .35));
    }
    return ink;
  };
  return { face: f, ball, skin, shown, shut, sculpt, settle, yawn, region, years };
}

/** An ellipsoid turned around the vertical axis. */
const turned = ([cx, cy, cz], angle, [rx, ry, rz]) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return (x, y, z) => ellipsoidDistance((x - cx) * c - (z - cz) * s, y - cy, (x - cx) * s + (z - cz) * c, rx, ry, rz);
};
const ellipsoidDistance = (x, y, z, rx, ry, rz) => {
  const a = x / rx, b = y / ry, c = z / rz, k = Math.sqrt(a * a + b * b + c * c);
  return k < 1e-3 ? -Math.min(rx, ry, rz) : k * (k - 1) / Math.sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2);
};

/** Rim, bowl, inner fold, tragus and lobe, in a plane that leans back and stands off the skull. */
function sculptEar(size) {
  const lean = .2, flare = .3;
  const cl = Math.cos(lean), sl = Math.sin(lean), cf = Math.cos(flare), sf = Math.sin(flare);
  // Outline of the rim as angle => radius, measured from the middle of the ear.
  const rim = [], N = 26;
  for (let i = 0; i <= N; i++) {
    const a = mix(-.62, 3.95, i / N); // from the root above the ear hole, over the top and down the back
    const ry = 30 * size, rz = 16.5 * size;
    rim.push([Math.cos(a) * rz + 1, Math.sin(a) * ry * (Math.sin(a) > 0 ? 1 : .78) + 2]);
  }
  return (x, y, z, d) => {
    // Into the ear's own plane: u forward, v up, h outward.
    const low = smax(56 - y, 0, 14), px = x - 70 + .24 * low, py = y - 50, pz = z + 4; // the lobe grows out of the cheek
    const zz = pz * cf - px * sf, h = px * cf + pz * sf;
    const u = zz * cl - py * -sl, v = py * cl + zz * -sl;
    const near = Math.sqrt(u * u + v * v + h * h);
    if (near > 52) return d;
    const plate = ellipsoidDistance(u - .5, v - 1, h - 3.5 + u * .12, 16.5 * size, 30 * size, 4.6);
    let best = 1e9, at = 0;
    for (let i = 0; i < N; i++) {
      const [au, av] = rim[i], [bu, bv] = rim[i + 1];
      const eu = bu - au, ev = bv - av, t = clamp(((u - au) * eu + (v - av) * ev) / (eu * eu + ev * ev), 0, 1);
      const q = (u - au - eu * t) ** 2 + (v - av - ev * t) ** 2;
      if (q < best) { best = q; at = (i + t) / N; }
    }
    const height = 6.4 + 2.2 * Math.sin(at * 2.6), thick = mix(3, 2.1, smooth(.1, .8, at)) * smooth(-.02, .08, at);
    const helix = Math.sqrt(best + (h - height) ** 2) - thick;
    const anti = Math.abs(Math.sqrt(((u + 1.5) / .62) ** 2 + ((v + 1) / 1.02) ** 2) - 18.5 * size);
    const fold = Math.sqrt(anti * anti * .36 + (h - 6.2) ** 2) - 2.5 + 3 * smooth(4, 12, u) + 2 * smooth(16, 24, v);
    const bowl = ellipsoidDistance(u - 3, v + 4, h - 9.5, 9.5 * size, 12.5 * size, 9);
    const scoop = ellipsoidDistance(u - 1, v - 16, h - 11, 11 * size, 11 * size, 7);
    const lobe = ellipsoidDistance(u - 5, v + 23 * size, h - 4.5, 7.6 * size, 9.5 * size, 4.4);
    const tragus = ellipsoidDistance(u - 12.5, v + 6, h - 5.4, 3.6, 6.2, 4);
    let e = smin(plate, lobe, 6);
    e = smax(e, -scoop, 3);
    e = smin(e, fold, 3);
    e = smax(e, -bowl, 2.4);
    e = smin(e, helix, 2.2);
    e = smin(e, tragus, 3);
    return smin(d, e, 4);
  };
}

/** Single brow hairs in front view: upright near the nose, lying down towards the temple. */
function plantBrow(f) {
  const random = dice(77), hairs = [], thick = f.browThick ?? 1, arch = f.browArch ?? 1, y0 = 85.5 + (f.browHeight ?? 0);
  for (const side of [1, -1]) for (let i = 0; i < 210; i++) {
    const t = Math.pow(random(), .9), across = random() * 2 - 1;
    const x = mix(11, 56, t), middle = y0 + arch * 6 * Math.sin(Math.PI * Math.pow(t, 1.3) * .86) + (f.browTilt ?? 0) * (t - .4) * 6;
    const half = 4.4 * thick * smooth(-.12, .16, t) * mix(1, .3, smooth(.5, 1, t));
    const y = middle + across * half, lean = mix(1.15, -.25, smooth(0, .45, t)) - across * .35 + (random() - .5) * .35;
    const length = mix(6, 8, random()) * mix(1, .75, t);
    hairs.push([x, y, x + Math.cos(lean) * length, y + Math.sin(lean) * length * .7, .62 + random() * .3, .55 + random() * .45, side]);
  }
  return hairs;
}
