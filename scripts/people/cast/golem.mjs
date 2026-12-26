import { boulder, boulderPaint, mossLayer, stoneLayer, stones } from "../kit/boulders.mjs";
import { sculptBody } from "../kit/body.mjs";
import { dressingRoom, grain } from "../kit/cloth.mjs";
import { eyeLayer } from "../kit/eyes.mjs";
import { createFigure } from "../kit/figure.mjs";
import { bent, cut, join, placed } from "../kit/parts.mjs";
import { piece, timber } from "../kit/props.mjs";
import { blend, clamp, color, ellipsoid, loft, mirrored, noise, roundCone, shade, smax, smin, smooth, tint } from "../kit/sdf.mjs";
import { crystal, innerLight, mushroomPaint, mushrooms } from "../kit/witchcraft.mjs";

/** Si Gempal: a hill that learned to walk. Boulders fitted like muscles, moss where the rain stays, a kind face. */
export default function golem() {
  const figure = createFigure({
    name: "golem", build: { height: 2, shoulders: 1.42, hips: 1.3, legs: .86, arms: 1.12, head: 1.55 }, style: { weight: 1.8, energy: .6, belly: .13, palm: .045, hunch: .12 }, look: { eyes: "#ffa63a", shine: 1 }, budget: 126,
    extras: [{ name: "sprout", parent: "head", at: [.035, .236, -.02], spring: { length: -.13, stiffness: .45, drag: .25, weight: .1 } }],
  });
  const { at } = figure, room = dressingRoom(figure, sculptBody(figure, { weight: 1, muscle: .3 }, {}));
  const heart = [0, 1.405, .165]; // a crystal in a hollow between the two plates of the chest
  const trunk = stones(figure, [
    // chest: two broad plates in front, a cleft between them, slabs behind, a hump that carries the head
    { bone: "chest", family: 1, at: [.146, .115, .1], size: [.175, .155, .135], turn: [.1, .34, -.14], cuts: 7, flats: [[.12, .22, 1, .84]], pair: true },
    { bone: "chest", family: 1, at: [0, .335, -.13], size: [.21, .165, .145], turn: [-.3, 0, 0], cuts: 8, moss: .4 },
    { bone: "chest", family: 1, at: [.14, .1, -.125], size: [.17, .19, .115], turn: [-.08, -.3, .1], cuts: 7, pair: true },
    { bone: "chest", family: 1, at: [.17, .335, .02], size: [.155, .105, .135], turn: [0, 0, -.34], pair: true, moss: .3 },
    { bone: "chest", family: 1, at: [.235, .02, .0], size: [.095, .15, .14], pair: true },
    // belly and loins
    { bone: "spine", family: 1, at: [0, .02, .085], size: [.26, .195, .19], cuts: 7, bite: .16, soft: .026 },
    { bone: "spine", family: 1, at: [.225, .0, -.03], size: [.115, .165, .15], pair: true },
    { bone: "spine", family: 1, at: [0, .0, -.14], size: [.2, .17, .11] },
    { bone: "hips", family: 1, at: [0, -.035, .035], size: [.25, .088, .15], turn: [.16, 0, 0], cuts: 6, bite: .16, flats: [[0, -.35, 1, .8], [0, -1, .1, .8]] },
    { bone: "hips", family: 1, at: [.18, -.04, .0], size: [.115, .12, .145], pair: true },
    { bone: "hips", family: 1, at: [.1, -.03, -.1], size: [.135, .105, .11], pair: true },
  ]);
  const hollow = ellipsoid([0, 1.405, .235], [.062, .105, .1]), chest = trunk.field; trunk.field = (x, y, z) => { const d = chest(x, y, z); return d > .05 ? d : smax(d, -hollow(x, y, z), .016); };
  const arms = stones(figure, [
    { bone: "lowerArm*.half", at: [.0, .0, -.012], size: [.118, .115, .122], gap: .006, pair: true, whole: true },
    { bone: "upperArm*.lift", at: [.035, .02, 0], size: [.19, .195, .19], turn: [0, 0, -.5], cuts: 8, bite: .22, pair: true, moss: .4, whole: true, right: { size: [.2, .19, .195] } },
    { bone: "upperArm*", at: [.004, -.19, .0], size: [.138, .205, .138], cuts: 7, bite: .18, pair: true, whole: true },
    { bone: "lowerArm*", at: [.03, -.17, .015], size: [.143, .212, .143], turn: [0, .3, .06], cuts: 7, pair: true, moss: .2, meet: "wrist", whole: true },
    { bone: "lowerArm*", at: [-.05, -.165, -.03], size: [.1, .18, .105], cuts: 6, pair: true, meet: "wrist", whole: true },
    { bone: "hand*", at: [.024, -.062, .0], size: [.08, .112, .136], flats: [[-1, 0, 0, .8], [1, 0, 0, .84]], cuts: 6, bite: .2, pair: true, meet: "wrist" },
  ]);
  // Fingers lie side by side like hewn logs: flat where they touch, one long stone and a shorter tip.
  const beside = [[0, 0, 1, .84], [0, 0, -1, .84], [1, 0, 0, .86], [-1, 0, 0, .86]];
  const finger = (z, y, r, long) => [
    { bone: "fingers*", at: [.004, -.02 + y, z], size: [r * 1.1, long * .86, r * 1.16], flats: beside, cuts: 5, bite: .1, soft: .011, edge: .013, pair: true, cracks: 0 },
    { bone: "fingers*.again", at: [-.008, -.03 + y, z * 1.02], size: [r * 1.02, long * .84, r * 1.1], turn: [0, 0, -.2], flats: beside, cuts: 5, bite: .1, soft: .011, edge: .013, pair: true, cracks: 0 },
  ];
  const hands = stones(figure, [...finger(.086, .002, .045, .07), ...finger(.0, -.004, .047, .076), ...finger(-.086, .008, .044, .066), { bone: "thumb*", at: [-.03, -.058, .068], size: [.052, .092, .054], turn: [.55, 0, -.14], cuts: 6, bite: .14, soft: .012, pair: true, cracks: 0 }], { gap: .004, soft: .01 });
  const legs = stones(figure, [
    { bone: "lowerLeg*.half", at: [0, .0, .014], size: [.142, .128, .15], cuts: 8, bite: .2, gap: .006, pair: true, whole: true },
    { bone: "upperLeg*", at: [.012, -.2, .005], size: [.156, .265, .164], cuts: 7, bite: .22, pair: true, whole: true },
    { bone: "lowerLeg*", at: [.008, -.21, .0], size: [.152, .25, .158], cuts: 7, pair: true, meet: "ankle", whole: true },
    { bone: "foot*", at: [.008, -.032, .045], size: [.138, .088, .182], flats: [[0, -1, 0, .8]], cuts: 6, bite: .2, pair: true, meet: "ankle" },
    { bone: "toes*", at: [-.066, .006, .036], size: [.06, .05, .07], flats: [[0, -1, 0, .7]], pair: true, cracks: 0 },
    { bone: "toes*", at: [.03, .006, .046], size: [.058, .05, .07], flats: [[0, -1, 0, .7]], pair: true, cracks: 0 },
    { bone: "toes*", at: [.108, .004, .014], size: [.048, .044, .064], flats: [[0, -1, 0, .7]], pair: true, cracks: 0 },
  ]);

  /* ---------- the face ---------- */
  const eye = at.eyeL.clone().sub(at.head).toArray(), R = .032, jawAt = at.jaw.clone().sub(at.head).toArray();
  const smile = (x) => .002 + 2.9 * x * x + .06 * x, socket = mirrored((x, y, z) => Math.hypot((x - eye[0]) * .86, y - eye[1] + .001, z - eye[2] - .004) - R * 1.16);
  const cranium = boulder({ at: [0, .17, -.012], size: [.178, .155, .17], cuts: 8, bite: .2, seed: 5, flats: [[0, .25, 1, .86]] }), brows = [[8, -.2], [9, -.25]].map(([seed, slope]) => boulder({ at: [.08, .178, .128], size: [.1, .036, .06], turn: [.1, .24, slope], cuts: 6, seed }));
  const cheek = boulder({ at: [.104, .062, .102], size: [.07, .052, .066], turn: [0, .5, .15], cuts: 6, seed: 3 }), nose = boulder({ at: [0, .078, .166], size: [.036, .042, .042], turn: [-.2, 0, 0], cuts: 7, seed: 4, soft: .014 }), lip = boulder({ at: [0, .034, .104], size: [.118, .042, .082], cuts: 6, seed: 6 });
  const face = (x, y, z) => {
    let d = cranium(x, y, z); if (d > .12) return d;
    d = smin(d, x > 0 ? brows[0](x, y, z) : brows[1](-x, y, z), .006); d = smin(d, cheek(Math.abs(x), y, z), .007); d = smin(d, lip(x, y, z), .007); d = smin(d, nose(x, y, z), .008);
    return smax(smax(d, -socket(x, y, z), .008), smile(x) + .0025 - y, .007);
  };
  const chin = boulder({ at: [0, -.008, .078], size: [.128, .098, .108], cuts: 8, seed: 15, bite: .1, soft: .03, flats: [[.75, -.8, .1, .84], [-.75, -.8, .1, .84]] });
  const jaw = (x, y, z) => { const a = x + jawAt[0], b = y + jawAt[1], c = z + jawAt[2]; return smax(chin(a, b, c), b - smile(a) + .0025, .009); };
  const head = stones(figure, [
    { bone: "head", at: [0, .12, 0], far: .25, field: face, moss: .32, cracks: 0 },
    { bone: "jaw", at: [0, -.09, .05], far: .17, field: jaw, over: ["head 0"], cracks: 0 },
  ], { gap: .003 });
  const lids = stones(figure, [{ bone: "lid*", at: [0, 0, 0], far: R + .008, pair: true, cracks: 0, field: (x, y, z) => { const r = Math.hypot(x, y, z), a = Math.atan2(y, z); return Math.max(Math.abs(r - R - .003) - .0025, (.42 - a) * r, (a - 2.4) * r); } }]);

  /* ---------- earth between the stones ---------- */
  const limb = (bone, a, b, ra, rb) => mirrored(figure.inBone(bone, roundCone(a, b, ra, rb), 1));
  const earth = blend(.05, loft([[.84, .16, .08, -.1], [.95, .24, .13, -.14], [1.08, .27, .17, -.16], [1.25, .27, .16, -.17], [1.42, .25, .15, -.17], [1.55, .2, .1, -.16], [1.64, .1, .08, -.1]], { cap: .04 }), ellipsoid([0, 1.76, 0], [.12, .12, .12]),
    limb("upperArmL", [0, -.05, -.02], [0, -.34, 0], .085, .085), limb("lowerArmL", [0, 0, 0], [0, -.31, 0], .085, .06), limb("handL", [.01, -.01, 0], [.012, -.1, 0], .045, .04), limb("upperLegL", [0, -.02, 0], [0, -.4, 0], .115, .09), limb("lowerLegL", [0, 0, 0], [0, -.38, 0], .09, .085), limb("footL", [0, -.02, -.02], [0, -.05, .12], .05, .04));
  const soil = color("#1b1f17"), sprig = color("#38432c");

  /* ---------- what grows on him and in him ---------- */
  const light = join(crystal(-.075, .095, .034, { at: heart, turn: [.3, 0, .1] }), crystal(-.05, .055, .022, { at: [.034, heart[1] - .03, heart[2] + .004], turn: [.45, 0, -.42], twist: .4 }), crystal(-.05, .05, .02, { at: [-.034, heart[1] - .022, heart[2]], turn: [.4, 0, .5], twist: .2 }));
  const shone = color("#48d487"), lit = (paint) => (x, y, z, n, info) => { const c = paint(x, y, z, n, info), dx = heart[0] - x, dy = heart[1] - y, dz = heart[2] + .08 - z, far = Math.hypot(dx, dy, dz); return far > .22 ? c : tint(c, shone, .62 * smooth(.21, .05, far) * clamp(.45 + .55 * (n[0] * dx + n[1] * dy + n[2] * dz) / far, 0, 1)); };
  const twig = bent([[0, -.03, 0, .0115], [.004, .03, .004, .0098], [-.008, .07, .0, .0078], [.006, .115, -.006, .005], [.012, .14, -.004, .003]], { sides: 5, stations: 6 }), shoot = bent([[-.004, .055, 0, .0058], [-.03, .085, .006, .0044], [-.052, .1, .01, .0026]], { sides: 4, stations: 4 });
  const blade = (long, wide) => cut([[0, 0], [wide * .7, long * .2], [wide, long * .5], [wide * .55, long * .82], [0, long], [-wide * .55, long * .82], [-wide, long * .5], [-wide * .7, long * .2]], -.0011, .0011, { place: "z", bulge: (u, v) => -.35 * v * v / long + 1.6 * Math.abs(u) * .2 });
  const leaves = join(placed(blade(.075, .021), { at: [.012, .136, -.004], turn: [.5, .5, -.75] }), placed(blade(.068, .02), { at: [.01, .134, -.002], turn: [.35, -.4, .55] }), placed(blade(.07, .021), { at: [-.05, .098, .01], turn: [.6, -.3, 1.15] }), placed(blade(.056, .017), { at: [-.045, .094, .008], turn: [-.3, .5, .3] }), placed(blade(.05, .016), { at: [.004, .085, 0], turn: [.4, .2, -1.25] }));
  const bark = timber("#54452f", { seed: 2, coarse: .5 }), fresh = color("#7d9a3c"), old = color("#4c6a2e");
  const caps = [{ at: [.02, .172, .055], turn: [.25, 0, -.12], r: .042, high: .062, bell: .35 }, { at: [.085, .15, .07], turn: [.4, 0, -.45], r: .028, high: .045, bell: .6 }, { at: [.055, .168, .015], turn: [0, 0, -.3], r: .022, high: .036, bell: .5 }, { at: [-.045, .172, .075], turn: [.45, 0, .2], r: .019, high: .034, bell: .7 }];
  figure.wear(
    { name: "earth", surface: "leather", triangles: 620, cell: .006, bend: .008, bounds: [[-.85, .02, -.3], [.85, 1.9, .3]], field: earth, weigh: room.weigh, paint: (x, y, z) => tint([...soil], sprig, clamp(noise(x * 30, y * 30, z * 30) + .3, 0, 1)), density: () => grain(7), inside: (x, y, z) => [trunk, arms, legs, hands].some((body) => body.buried(x, y, z, .04, .06)) },
    stoneLayer("trunk", trunk, { earth, triangles: 2550, paint: lit(boulderPaint(trunk)) }), stoneLayer("arms", arms, { earth, triangles: 2500, paint: boulderPaint(arms) }), stoneLayer("hands", hands, { triangles: 1250, cell: .004, paint: boulderPaint(hands, { moss: .3 }) }), stoneLayer("legs", legs, { earth, triangles: 2500, paint: boulderPaint(legs) }),
    stoneLayer("head", head, { triangles: 1450, cell: .0035, paint: lit(boulderPaint(head, { spare: (x, y, z) => smooth(.05, .1, z) * smooth(1.9, 1.8, y) })), density: () => grain(1.6) }), stoneLayer("lids", lids, { triangles: 200, cell: .002, paint: boulderPaint(lids, { moss: 0 }), density: () => grain(1.6) }),
    mossLayer("moss", [trunk, arms, head], { triangles: 1150 }),
    { name: "crystal", surface: "glow", strength: 2.2, boxed: true, cell: .003, bounds: light.box, field: light.field, mesh: () => ({ positions: Float32Array.from(light.mesh.positions.flat()), indices: Uint32Array.from(light.mesh.indices) }), weigh: (x, y, z, out = new Map()) => out.set(figure.order.indexOf("chest"), 1), paint: innerLight({}), density: () => grain(1.6), over: { includes: () => true } },
    piece(room, { name: "sprout", bone: "sprout", surface: "gloves", part: join(twig, shoot, leaves), mm: 1.6, paint: (x, y, z, n, info) => { if (leaves.field(x, y, z) > Math.min(twig.field(x, y, z), shoot.field(x, y, z))) return bark(x, y, z, n, info); return shade(tint([...old], fresh, clamp(.5 + 1.5 * noise(x * 30, y * 30, z * 30) + .3 * n[1], 0, 1)), 1 - .3 * info.hollow); } }),
    piece(room, { name: "mushrooms", bone: "upperArmL.lift", surface: "gloves", part: mushrooms(caps).all, mm: 1.8, paint: mushroomPaint(caps, { colors: ["#9a4a30", "#8a5a34"] }) }),
  );
  // The kit's eyes, larger, with an iris that fills the opening.
  const eyes = eyeLayer(figure, { headScale: 1, head: { ball: { r: R } } }, 5, 16); eyes.uvs = eyes.uvs.map((v) => .5 + (v - .5) * .74);
  figure.models.push(eyes);
  return figure;
}
