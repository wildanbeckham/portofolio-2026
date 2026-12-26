import { buildOf, faceOf, hairBones } from "../kit/faces.mjs";
import { softShoes } from "../kit/feet.mjs";
import { createFigure } from "../kit/figure.mjs";
import { hose, tunic } from "../kit/fitted.mjs";
import { belt, pouch, strap } from "../kit/gear.mjs";
import { robeBones } from "../kit/robe.mjs";
import { backShield } from "../kit/shields.mjs";
import { neckerchief } from "../kit/small.mjs";
import { spear } from "../kit/weapons.mjs";

/** Bima, thirteen: a linen tunic he still has to grow into, the captain's blue on his legs and on the shield, and a spear much taller than he is. */
export default function squire() {
  const lance = spear({ ribbon: "#a3322d" });
  const figure = createFigure({ name: "squire", build: buildOf("squire"), extras: [...hairBones("squire"), ...robeBones({ hem: .62, air: .006 }), ...lance.bones], style: { energy: 1.3, ...lance.style }, budget: 135 });
  const { room, skin } = faceOf(figure, "squire", { face: { folds: 0 }, hair: { volume: [9, 7], strays: 0, mess: .1, count: 118 } });
  const worn = [], shoes = softShoes(room, { height: .15 }), girdle = belt(room, { ease: .022, on: worn, layer: { naked: true } }), sling = strap(room);
  const cloth = tunic(room, { hex: "#bca67b", sleeveHex: "#bca67b", trim: null, hem: .62, flare: .012, ease: .012, loose: 1, triangles: 2550, under: [girdle[0], sling[0]] });
  worn.push(cloth);
  for (const part of girdle) part.weigh = cloth.weigh; // belt and cloth move as one
  figure.wear(
    skin(), cloth, neckerchief(room, { hex: "#8c3b2c", back: 0 }), girdle, sling, pouch(room, { on: worn }), hose(room, { hex: "#3c5673", under: [shoes, cloth] }), shoes,
    lance.layers(room), backShield(room, { on: [cloth, sling], hex: "#35608a", metal: "#8d8f92", sun: true }),
  );
  return figure;
}
