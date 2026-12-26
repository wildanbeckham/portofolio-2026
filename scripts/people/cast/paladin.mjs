import { capeBones } from "../../../src/components/people/skeleton.ts";
import { couters, cuirass, emblem, fauld, gauntlets, gorget, legHarness, pauldrons, shoulderBones, vambraces } from "../kit/armour.mjs";
import { cape } from "../kit/cloak.mjs";
import { coarser } from "../kit/cloth.mjs";
import { faceOf, hairBones } from "../kit/faces.mjs";
import { createFigure } from "../kit/figure.mjs";
import { gambeson, trousers } from "../kit/garments.mjs";
import { belt } from "../kit/gear.mjs";
import { braid } from "../kit/hair.mjs";
import { longSkirt, robeBones } from "../kit/robe.mjs";
import { scabbardBones, sheathedSword } from "../kit/scabbards.mjs";
import { kiteShield } from "../kit/shields.mjs";

/** Ayunda, a knight of the meadow: silver plate, little gold, ivory cloth, a long braid over her shoulder and a kite shield. */
export default function paladin() {
  const shield = kiteShield({}), figure = createFigure({
    name: "paladin", budget: 142, style: { energy: .9, belly: .03, brow: .025, ...shield.style }, build: { height: 1.74, shoulders: .91, hips: .95, legs: 1.02, arms: .98, head: .98 },
    extras: [...capeBones(1, 5), ...robeBones({ hem: .5, air: .014 }), ...hairBones("paladin"), ...shoulderBones(), ...shield.bones, ...scabbardBones()],
  });
  const { room, skin } = faceOf(figure, "paladin");
  const breast = cuirass(room, { collar: true, triangles: 610 }), collar = gorget(room, { triangles: 320 }), hoops = fauld(room, { triangles: 300 }), shoulders = pauldrons(room, { over: [breast], triangles: 220 });
  const girdle = belt(room, { y0: 1.062, ease: .026, tail: 0, hex: "#4a3020", metal: "#c69a48", triangles: 150 });
  const over = ({ shape }) => (x, y, z) => Math.max(shape.outer(x, y, z), shape.cut(x, y, z)), plate = over(breast), ring = over(collar);
  const on = (x, y, z) => Math.min(plate(x, y, z), ring(x, y, z), room.torso(x, y, z) - .018, room.skull(x, y, z));
  const band = braid(room, { over: on, tie: .0112, path: [[.008, 1.607, -.087], [.024, 1.58, -.094], [.046, 1.552, -.085], [.066, 1.528, -.062], [.073, 1.5, -.02], [.075, 1.462, .035], [.076, 1.395, .105], [.077, 1.32, .15], [.078, 1.23, .165], [.078, 1.14, .152]] });
  const elbows = couters(room, { triangles: 200 }), arms = vambraces(room, { triangles: 270 }), legs = legHarness(room, { triangles: [210, 280, 390], layer: { hides: .04 } });
  // Closed all round, and the hose stays whole beneath it: when she kneels one looks under the hem.
  const skirt = longSkirt(room, { over: [legs[0]], under: [hoops], hex: "#b9ac92", trim: "#b8893a", dirt: "#6d5f47", waist: 1.0, hem: .5, folds: 11, deep: .026, soft: .6, triangles: 680, layer: { hides: (x, y) => (y > .86 ? .03 : 9) } });
  figure.wear(
    skin({ arms: false }),
    gambeson(room, { under: [breast, collar, ...shoulders, elbows, arms], plate: shoulders, triangles: 490 }), breast, emblem(room, breast), collar, hoops, girdle, shoulders, elbows, arms, gauntlets(room, { triangles: 430, plates: 290 }), skirt, coarser(.75, shield.layers(room)),
    sheathedSword(room, { rich: true, hex: "#23303f", belt: 1.062, on: [skirt, hoops, girdle, legs] }),
    coarser(.6, trousers(room, { hex: "#2f2c30", top: .95, end: .165, ease: .007, folds: .3, slim: .03, tuck: -1, triangles: 370, under: legs })), legs, cape(room, { over: [breast, hoops], triangles: 540 }), band,
  );
  return figure;
}
