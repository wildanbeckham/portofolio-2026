import { bagBones, doctorsBag } from "../kit/bags.mjs";
import { flatHat } from "../kit/brims.mjs";
import { coarser, layOver } from "../kit/cloth.mjs";
import { buildOf, faceOf } from "../kit/faces.mjs";
import { createFigure } from "../kit/figure.mjs";
import { boots } from "../kit/garments.mjs";
import { strap } from "../kit/gear.mjs";
import { lantern } from "../kit/lights.mjs";
import { beakMask } from "../kit/masks.mjs";
import { buttons, robe, robeBones } from "../kit/robe.mjs";
import { gloves } from "../kit/small.mjs";
import { capelet, mantleBones, scarf, scarfBones } from "../kit/wraps.mjs";

/** Tabib Gagak: tall, thin and upright, black waxed leather from hat to hem, and a beak the colour of bone. */
export default function plagueDoctor() {
  const light = lantern({ hand: "right" });
  const figure = createFigure({
    name: "plague-doctor", build: { ...buildOf("plague-doctor"), shoulders: .9 }, budget: 116, size: 896, extras: [...robeBones({ hem: .16 }), ...mantleBones(), ...bagBones(), ...scarfBones({ long: .27 }), ...light.bones],
    style: { energy: .9, brim: .18, armSwing: .45, lap: .03, ...light.style },
  });
  // Nobody ever sees his face, so it is not made: his skin is never worn.
  const { room } = faceOf(figure, "plague-doctor", { hair: false, beard: false }), sling = strap(room, { hex: "#241c17", ease: .036, low: 1.045, triangles: 220 });
  const coat = robe(room, {
    hex: "#141312", surface: "leather", hem: .16, waist: 1.06, cinch: .012, blouse: .002, ease: .015, folds: 8, soft: .8, deep: .028, full: .95, front: "buttoned", split: { back: .52 }, dirt: "#3d382c", under: [sling[0]],
    belt: { hex: "#17120f", metal: "#a5803f" }, sleeves: { wide: .05, cuff: .07 }, triangles: 2500,
  });
  const cape = capelet(room, { on: coat.slice(0, 2), hex: "#181615", surface: "leather", drop: 1.22, reach: .2, folds: 9, deep: .013, corner: .07, air: .012 }), shoes = boots(room, { triangles: 620, hex: "#17130f", folded: false });
  layOver(sling, cape[0]);
  figure.wear(
    coarser(.75, coat), cape, coarser(.6, sling, shoes), buttons(room, coat[0], { from: .98, to: .5, count: 6, x: .012 }), gloves(room, { hex: "#1f1a17", triangles: 1000 }),
    scarf(room, { on: [coat[0], cape[0]], hex: "#522823", rise: .03, long: .27 }),
    beakMask(room, { hex: "#a99773", root: [38, 45], axis: 31, jaw: .82, aged: .9 }), flatHat(room, { dusty: .15 }),
    coarser(.45, doctorsBag(room, { on: [coat[0], sling[0]], at: [-.02, -.05, -.18], turn: -.95, way: [-.6, 0, .8], size: .92, from: [[.142, 1.058, .11], [.112, 1.058, -.13]] })), coarser(.35, light.layers(room)),
  );
  return figure;
}
