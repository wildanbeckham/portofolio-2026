import { bardHat } from "../kit/brims.mjs";
import { buildOf, faceOf, hairBones } from "../kit/faces.mjs";
import { featherBones, longFeather } from "../kit/feathers.mjs";
import { createFigure } from "../kit/figure.mjs";
import { softShoes } from "../kit/feet.mjs";
import { doublet, hose } from "../kit/fitted.mjs";
import { belt } from "../kit/gear.mjs";
import { tuckHair } from "../kit/headspace.mjs";
import { lute, luteStrap } from "../kit/music.mjs";
import { stripes } from "../kit/pattern.mjs";

/** Damar, the bard of the meadow: vain, charming, colourful, with his lute and one very long feather. */
export default function bard() {
  const music = lute({});
  const figure = createFigure({ name: "bard", budget: 145, build: buildOf("bard"), extras: [...hairBones("bard"), ...featherBones, ...music.bones], style: { sway: 1.3, energy: 1.1, brim: .18, ...music.style } });
  const { body, room, skin, hang } = faceOf(figure, "bard");
  const shoes = softShoes(room, { height: .27, hex: "#4a2f22", point: 16 }), girdle = belt(room, { y0: 1.022, ease: .0235, tail: 0, half: .014, hex: "#2f2018" }), coat = doublet(room, { under: girdle.slice(0, 1) });
  const sling = luteStrap(room, { from: [.1, 1.46], on: [coat], under: girdle.slice(0, 1), layer: { weigh: coat.weigh } }); // it moves with the shoulder it lies on
  const hat = bardHat(room);
  hang(coat);
  tuckHair(figure, body, hat);
  figure.wear(skin(), coat, girdle, sling, hose(room, { pattern: stripes(room, { colors: ["#54406a", "#c9b27c"], size: .026 }), under: [shoes, coat] }), shoes, music.layers(room), hat, longFeather(room));
  return figure;
}
