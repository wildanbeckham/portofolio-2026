import { buildOf, faceOf, hairBones } from "../kit/faces.mjs";
import { createFigure } from "../kit/figure.mjs";
import { boots } from "../kit/garments.mjs";
import { caping } from "../kit/hats.mjs";
import { tuckHair } from "../kit/headspace.mjs";
import { crookedStaff } from "../kit/lights.mjs";
import { buttons, robe, robeBones } from "../kit/robe.mjs";
import { scroll } from "../kit/trinkets.mjs";
import { mantleBones, shawl } from "../kit/wraps.mjs";

/** Penjaga Rawa, the guide of the swamp: a lean old man in oilcloth and moss-green wool, under a woven hat, with the lamp on his staff. */
export default function ferryman() {
  const staff = crookedStaff({});
  const figure = createFigure({
    name: "ferryman", build: buildOf("ferryman"), extras: [...robeBones({ hem: .17 }), ...mantleBones(), ...hairBones("ferryman"), ...staff.bones],
    style: { energy: .6, hunch: .3, brim: .22, ...staff.style },
  });
  const { body, room, skin } = faceOf(figure, "ferryman", {
    face: { joy: 1, smile: 2.2, mouthWidth: 1.1, crowsFeet: 1.35, frown: .1, browLines: .45 }, skin: { triangles: 2250, stubble: .4 }, brows: { arch: 1.3, height: 1.4, tilt: -.6 }, hair: { count: 100 },
    beard: { moustache: { length: 11, wide: .84, count: 22, droop: .15 }, beard: { cut: "chin", chin: 34, count: 60 } },
  });
  const coat = robe(room, {
    hex: "#2b302d", hem: .17, folds: 9, soft: .8, deep: .034, front: "buttoned", ragged: .012, triangles: 1850,
    sleeves: { wide: .054, cuff: .045, triangles: 880 }, collar: { stand: .032, wide: .05, point: .02 }, belt: { hex: "#75643f", triangles: 170 },
  });
  const wrap = shawl(room, { on: coat.slice(0, 3), hex: "#46543a", tail: .94, reach: .15, thick: 1.6, drape: 1.3, triangles: 950 }), hat = caping(room, { hex: "#8f7a4e", worn: .35, cord: null, triangles: 1050 });
  tuckHair(figure, body, hat);
  figure.wear(
    skin(), coat, wrap, buttons(room, coat[0], { from: .95, to: .5, count: 5, x: .012, hex: "#8a7a52" }),
    boots(room, { triangles: 520, hex: "#2f251c", folded: false }), hat, staff.layers(room), scroll(room, { on: coat, at: [.1, .02, .1] }),
  );
  return figure;
}
