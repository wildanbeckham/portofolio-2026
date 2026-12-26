import { bow, quiver } from "../kit/bows.mjs";
import { buildOf, faceOf, hairBones } from "../kit/faces.mjs";
import { createFigure } from "../kit/figure.mjs";
import { softShoes } from "../kit/feet.mjs";
import { shirt, trousers, vest } from "../kit/garments.mjs";
import { belt, pouch, strap } from "../kit/gear.mjs";
import { tuckHair } from "../kit/headspace.mjs";
import { hood } from "../kit/hoods.mjs";
import { bracers } from "../kit/small.mjs";

/** Laras, the ranger of the meadow: watchful and quick, green hood, bow in the left hand, quiver on her back. */
export default function ranger() {
  const arch = bow({});
  const figure = createFigure({ name: "ranger", budget: 135, build: buildOf("ranger"), extras: [...hairBones("ranger"), ...arch.bones], style: { energy: 1.05, sway: .8, ...arch.style } });
  const { body, room, skin } = faceOf(figure, "ranger", { hair: { wisps: 7, wisp: 92, beside: [.98, 1.2], volume: 2.2 } });
  const worn = [], shoes = softShoes(room, { height: .34, hex: "#5b4028" }), girdle = belt(room, { on: worn }), sling = strap(room);
  const coat = vest(room, { hex: "#5a4a2c", under: [girdle[0], sling[0]] }), guards = bracers(room), linen = shirt(room, { sleeves: "long", belted: 1.02, under: [coat, girdle[0], guards] });
  worn.push(linen, coat);
  const cowl = hood(room, { over: [linen, coat], reach: .185 });
  tuckHair(figure, body, cowl);
  figure.wear(skin(), linen, coat, guards, trousers(room, { hex: "#4a4433", tuck: .33, end: .26, under: [shoes, linen, girdle[0]] }), shoes, girdle, sling, pouch(room, { on: worn }), arch.layers(room), quiver(room, { on: [linen, coat, sling] }), cowl);
  return figure;
}
