import { bounded, clamp, ellipsoid, hump, loft, mix, mirrored, roundCone, smin, smooth } from "./sdf.mjs";
import { sculptFoot, sculptHand } from "./limbs.mjs";
import { sculptHead } from "./head.mjs";

/** What a body can be, besides the skeleton's own proportions. */
export const averageBody = {
  /** 0 is a man, 1 is a woman. */
  woman: 0,
  /** 0 lean, .3 average, 1 stout with a belly. */
  weight: .3,
  /** From .5 on single muscles and veins show on bare arms. */
  muscle: .4,
  /** 0 grown up, 1 a child of twelve or thirteen: narrow, flat, thin arms. */
  young: 0,
  /** 0 firm, 1 very old: thin limbs with bony joints, a hollow chest, a little belly. */
  old: 0,
  /** How large hands and feet are, and of which kind the hands: average, elegant, coarse, old or child (see limbs.mjs). Unless told otherwise it follows age and sex. */
  hand: 1, foot: 1, hands: null,
  /** How far fingers curl at rest, in radians per joint. */
  curl: .24,
  /** 1 draws the flanks in, so that the trunk runs down to a waist. */
  taper: 0,
};

// Rows: height, half width, front, back, squareness. Real cross-sections of a standing adult.
const man = [
  [.80, .138, .074, -.098, 2.2], [.86, .162, .088, -.124, 2.3], [.92, .170, .096, -.131, 2.35], [.98, .163, .098, -.116, 2.35], [1.04, .154, .097, -.100, 2.35],
  [1.10, .148, .098, -.092, 2.35], [1.16, .149, .102, -.096, 2.4], [1.22, .154, .108, -.107, 2.4], [1.28, .158, .111, -.117, 2.45], [1.34, .160, .107, -.122, 2.45],
  [1.39, .150, .090, -.118, 2.4], [1.425, .120, .066, -.106, 2.25], [1.455, .080, .040, -.088, 2.1], [1.50, .046, .018, -.066, 2],
];
const woman = [
  [.80, .134, .076, -.100, 2.2], [.86, .166, .088, -.128, 2.25], [.92, .175, .092, -.134, 2.3], [.98, .163, .092, -.118, 2.3], [1.04, .139, .088, -.095, 2.3],
  [1.10, .122, .085, -.082, 2.25], [1.16, .125, .089, -.085, 2.25], [1.22, .134, .096, -.095, 2.3], [1.28, .141, .100, -.105, 2.35], [1.34, .143, .095, -.109, 2.35],
  [1.39, .134, .078, -.105, 2.3], [1.425, .108, .058, -.095, 2.2], [1.455, .070, .034, -.079, 2.1], [1.50, .040, .014, -.060, 2],
];

/** Builds the bare body. Every part is a field in bind space and most work for both sides at once. */
export function sculptBody(figure, shape = {}, face = {}) {
  const s = { ...averageBody, ...shape };
  const { build, unit, at } = figure, { young, old } = s;
  const extra = (s.weight - .3) / .7, lean = Math.min(extra, 0), stout = Math.max(extra, 0);
  const rows = man.map((row, i) => {
    const [y, w, front, back, n] = row.map((v, c) => mix(v, woman[i][c], s.woman)), high = smooth(1.1, 1.34, y);
    const wide = mix(build.hips, build.shoulders / mix(1, .9, s.woman), smooth(1, 1.34, y)) * (1 - young * mix(.05, .08, high) - old * .05 * high);
    const belly = hump(y, 1.07, .24), seat = hump(y, .92, .16), deep = 1 + lean * .14 - young * .1 - old * .1 * high;
    return [y, w * wide * (1 + lean * .2 + stout * .24 * smooth(1.45, 1.2, y)), front * deep + belly * (.085 * stout + .012 * lean + .024 * old) + .02 * stout, back * deep - seat * .02 * stout - .015 * stout + seat * .012 * old, n];
  });

  /* ----- trunk ----- */
  const barrel = loft(rows, { cap: .03 });
  const bulk = 1 + s.muscle * .16 - s.woman * .12 - young * .14 - old * .14;
  const pec = ellipsoid([.07, 1.322 - .014 * old, .068 - .012 * Math.max(young, old * .6)], [.076, .056, .046 * bulk]);
  const small = -lean * .014, breast = ellipsoid([.068, 1.272, .078 + lean * .012], [.06 - small, .06 - small, .05 - small]); // a bust thins with the rest of her
  const blade = ellipsoid([.078, 1.32, -.092], [.056, .085, .03]);
  const seat = ellipsoid([.078, .895, mix(-.068, -.076, s.woman)], [.08, .085, mix(.064, .068, s.woman) * (1 + lean * .16 - old * .1)]);
  const shoulderX = .185 * build.shoulders;
  const trapezius = roundCone([.026, mix(1.53, 1.5, s.woman), -.042], [shoulderX * .8, mix(1.434, 1.422, s.woman), -.026], mix(.02, .017, s.woman), .027 * bulk);
  const collarbone = roundCone([.018, 1.443, .043], [shoulderX * .9, 1.452, .004], .009, .012);
  const lat = roundCone([.118 * build.shoulders, 1.33, -.05], [.112 - .034 * s.taper, 1.14, -.025], .046 - .004 * s.taper, .03 - .006 * s.taper);
  const spineLine = (x, y, z) => .007 * Math.exp(-((x / .016) ** 2)) * smooth(-.02, -.06, z) * smooth(.95, 1.02, y) * smooth(1.46, 1.38, y);
  const trunk = mirrored((x, y, z) => {
    let d = barrel(x, y, z);
    if (d > .2) return d - .06;
    d = smin(d, trapezius(x, y, z), .06);
    d = smin(d, collarbone(x, y, z), .022);
    d = smin(d, pec(x, y, z), .04);
    if (s.woman > 0) d = smin(d, breast(x, y, z) + (1 - s.woman) * .04, .03);
    d = smin(d, blade(x, y, z), .05);
    d = smin(d, lat(x, y, z), .05);
    d = smin(d, seat(x, y, z), .05);
    const nq = (x / .02) ** 2 + ((y - 1.448) / .022) ** 2; // the dip between the collarbones
    return d + spineLine(x, y, z) + (nq < 1 && z > 0 ? .007 * (1 - nq) ** 2 : 0);
  });

  /** The trunk the way loose cloth sees it: no spine, no shoulder blades, no ribs, only the big forms with every hollow spanned. */
  const draped = mirrored((x, y, z) => {
    let d = barrel(x, y, z) - .004; if (d > .2) return d - .06;
    d = smin(d, trapezius(x, y, z), .07);
    if (s.woman > 0) d = smin(d, breast(x, y, z) + (1 - s.woman) * .04, .07);
    return smin(d, seat(x, y, z), .07);
  });

  /* ----- arms: rows run down the bone, 0 at the joint ----- */
  const slim = mix(1, .86, s.woman) * (1 + lean * .24 + stout * .16 - young * .12 - old * .1);
  // Single muscles show on somebody strong who carries no fat over them; elbows, knees and wrists stand out on the old and the lean.
  const drawn = clamp((s.muscle - .45) / .5, 0, 1) * clamp(1 - stout * 2.5, 0, 1), bony = Math.max(old, -lean * .7), veins = Math.max(drawn, old * .8);
  const upper = .285 * figure.reach.arm, fore = .255 * figure.reach.arm;
  const upperLoft = loft([
    [.018, .035 * slim, .037 * slim, -.039 * slim], [0, .042 * slim, .045 * slim, -.045 * slim], [-upper * .25, .047 * slim, .05 * slim, -.049 * slim], [-upper * .52, .0425 * slim, .047 * slim, -.044 * slim],
    [-upper * .8, .037 * slim, .0375 * slim, -.0395 * slim], [-upper, .0325 * slim, .033 * slim, -.0335 * slim], [-upper - .03, .029 * slim, .03 * slim, -.029 * slim], // slimmer at the joint, where the forearm is blended in
  ], { cap: .03 });
  // Its top lies level with the end of the collarbone; any higher and everybody shrugs.
  const deltoid = ellipsoid([.005, -.046, -.001], [.0525 * bulk * slim, .08, .0585 * bulk * slim]);
  const foreLoft = loft([
    [.03, .029 * slim, .03 * slim, -.031 * slim], [0, .0335 * slim, .034 * slim, -.0355 * slim], [-fore * .22, .0405 * slim, .043 * slim, -.041 * slim], [-fore * .45, .0365 * slim, .041 * slim, -.037 * slim],
    [-fore * .72, .0275 * slim, .033 * slim, -.0305 * slim], [-fore * .92, .0205 * slim, .0275 * slim, -.0265 * slim], [-fore, .0195 * slim, .0265 * slim, -.026 * slim], [-fore - .02, .019 * slim, .0265 * slim, -.026 * slim],
  ], { cap: .02 });
  const ulna = ellipsoid([.012, -fore * .95, -.022 * slim], [.01 + .0015 * bony, .012, .009 + .001 * bony]);
  const olecranon = ellipsoid([0, -.004, -.032 * slim], [.02, .026, .014 + .003 * bony]);
  const k = slim * bulk, heads = [[[-.005, -upper * .56, .02 * k], [.026 * k, .076, .028 * k]], [[.016 * k, -upper * .44, -.02 * k], [.024 * k, .072, .025 * k]], [[-.016 * k, -upper * .43, -.02 * k], [.023 * k, .08, .026 * k]]].map((e) => ellipsoid(...e));
  const cords = [[[.017 * k, -fore * .13, .015 * k], [.021 * k, .078, .022 * k]], [[-.014 * k, -fore * .2, .003], [.024 * k, .078, .03 * k]], [[.012 * k, -fore * .27, -.016 * k], [.02 * k, .085, .02 * k]]].map((e) => ellipsoid(...e));
  /** Muscles as soft swellings with a shallow furrow between them, and a vein or two on top. */
  const flesh = (d, x, y, z, muscles, length, turn) => {
    if (drawn > 0) { let m = 9; for (const muscle of muscles) m = smin(m, muscle(x, y, z), .007); d = smin(d + .003 * drawn, m + .0015 + .006 * (1 - drawn), .01); }
    if (veins > 0 && d < .01) {
      const t = -y / length, a = Math.atan2(z, x), r = Math.hypot(x, z);
      for (const [at, sway, seed] of turn) { const off = Math.atan2(Math.sin(a - at - sway * Math.sin(t * 7 + seed)), Math.cos(a - at - sway * Math.sin(t * 7 + seed))) * r; d -= .0011 * veins * Math.exp(-((off / .0019) ** 2)) * smooth(.12, .3, t) * smooth(1.02, .9, t); }
    }
    return d;
  };
  const armUpper = mirrored(figure.inBone("upperArmL", (x, y, z) => flesh(smin(upperLoft(x, y, z), deltoid(x, y, z), .03), x, y, z, heads, upper * .95, [[1.25, .18, 2]])));
  const armLower = mirrored(figure.inBone("lowerArmL", (x, y, z) => smin(smin(flesh(foreLoft(x, y, z), x, y, z, cords, fore, [[.75, .3, 1], [2.3, .25, 4], [-.5, .3, 0]]), olecranon(x, y, z), .02), ulna(x, y, z), .012)));
  s.hands ??= young > .5 ? "child" : old > .5 ? "old" : s.woman > .5 ? "elegant" : "average";
  const handSize = mix(1, .9, s.woman) * s.hand * (1 + .03 * young), leftHand = sculptHand(s, handSize);
  const hand = mirrored(figure.inBone("handL", leftHand)), nails = figure.inBone("handL", (x, y, z) => leftHand.nails(x, y, z) / unit);
  const elbow = at.lowerArmL.toArray(), wrist = at.handL.toArray();
  const arm = (x, y, z) => smin(armUpper(x, y, z), armLower(x, y, z), .03 * unit);
  const forearm = (x, y, z) => smin(armLower(x, y, z), hand(x, y, z), .02 * unit);

  /* ----- legs ----- */
  const thick = mix(1, 1.02, s.woman) * (1 + lean * .22 + stout * .2 - young * .07 - old * .13), thigh = .42 * figure.reach.leg, shin = .415 * figure.reach.leg;
  const thighLoft = loft([
    [.1, .05 * thick, .06 * thick, -.07 * thick, 2.1], [.06, .067 * thick, .075 * thick, -.088 * thick, 2.1], [0, .082 * thick, .086 * thick, -.097 * thick, 2.1], [-thigh * .2, .083 * thick, .088 * thick, -.094 * thick, 2.1], [-thigh * .5, .071 * thick, .08 * thick, -.076 * thick], [-thigh * .8, .0575 * thick, .063 * thick, -.06 * thick],
    [-thigh, .0465 * thick, .049 * thick, -.047 * thick], [-thigh - .04, .041 * thick, .044 * thick, -.043 * thick],
  ], { cap: .04 });
  const patella = ellipsoid([0, -thigh + .008, .036 * thick], [.026, .034, .024 + .003 * bony]), calf = [-1, 1].map((side) => ellipsoid([side * .017 - .002, -shin * (side < 0 ? .27 : .24), -.034 * thick], [.026 * thick, .092, .034 * thick]));
  const shinLoft = loft([
    [.04, .041 * thick, .042 * thick, -.043 * thick], [0, .0455 * thick, .0455 * thick, -.049 * thick], [-shin * .22, .053 * thick, .046 * thick, -.069 * thick], [-shin * .4, .05 * thick, .043 * thick, -.068 * thick],
    [-shin * .65, .039 * thick, .038 * thick, -.051 * thick], [-shin * .86, .031 * thick, .033 * thick, -.043 * thick], [-shin, .032 * thick, .036 * thick, -.044 * thick], [-shin - .02, .032, .038, -.044],
  ], { cap: .02 });
  const malleolus = ellipsoid([-.003, -shin + .008, -.004], [.037, .015, .016]);
  const legUpper = mirrored(figure.inBone("upperLegL", (x, y, z) => smin(thighLoft(x, y, z), patella(x, y, z), .026)));
  const legLower = mirrored(figure.inBone("lowerLegL", (x, y, z) => smin(smin(shinLoft(x, y, z), smin(calf[0](x, y, z), calf[1](x, y, z), .012), .018), malleolus(x, y, z), .014)));
  const footSize = mix(1, .92, s.woman) * s.foot * (1 + .06 * young), leftFoot = sculptFoot(footSize), foot = mirrored(figure.inBone("footL", leftFoot)), toenails = figure.inBone("footL", (x, y, z) => leftFoot.nails(x, y, z) / unit);
  const leg = (x, y, z) => smin(legUpper(x, y, z), legLower(x, y, z), .035 * unit);

  /* ----- head ----- */
  const head = sculptHead(face);
  const scale = .001 * unit * build.head, headY = at.head.y;
  /** Into head space: millimetres around the head joint. */
  const toHead = (field) => (x, y, z) => field(x / scale, (y - headY) / scale, z / scale) * scale;
  const skull = toHead(head.skin);

  const torso = figure.inTrunk(trunk), calmTorso = figure.inTrunk(draped);
  const farHead = bounded(skull, [0, at.head.y + .02 * unit, 0], .2 * unit, .06);
  const farHand = bounded(forearm, [0, 0, 0], 9);
  /** Everything but the head, as one smooth body to dress. */
  const bare = (x, y, z) => smin(smin(torso(x, y, z), arm(x, y, z), .045 * unit), smin(leg(x, y, z), foot(x, y, z), .02 * unit), .04 * unit);
  const all = (x, y, z) => Math.min(smin(bare(x, y, z), farHead(x, y, z), .03 * unit), farHand(x, y, z));
  return {
    shape: s, face: head.face, head, skull, toHead, headScale: scale, headY,
    torso, calmTorso, arm, armUpper, armLower, forearm, hand, leg, legUpper, legLower, foot, bare, all,
    hand2: handSize, nails: (x, y, z) => nails(Math.abs(x), y, z), footSize, toenails: (x, y, z) => toenails(Math.abs(x), y, z), elbow, wrist, slim, thick, thigh, shin, upper, fore, eye: head.ball,
  };
}

/** Shared by garments that follow the leg or arm: distance along a limb, 0 at its joint, as if it had the usual length. */
export const alongLimb = (figure, bone) => { const m = figure.inverse(bone), k = figure.unit * figure.along(bone); return (x, y, z) => -(m[1] * Math.abs(x) + m[5] * y + m[9] * z + m[13]) / k; };
