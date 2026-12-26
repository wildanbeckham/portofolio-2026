import { apron } from "../kit/apron.mjs";
import { witchHat } from "../kit/brims.mjs";
import { buildOf, faceOf, hairBones } from "../kit/faces.mjs";
import { createFigure } from "../kit/figure.mjs";
import { boots } from "../kit/garments.mjs";
import { tuckHair } from "../kit/headspace.mjs";
import { checks } from "../kit/patterns.mjs";
import { longSkirt, robe, robeBones } from "../kit/robe.mjs";
import { earrings } from "../kit/trinkets.mjs";
import { basket, rootCane } from "../kit/witchcraft.mjs";
import { mantleBones, shawl } from "../kit/wraps.mjs";

/** Nyai Lumut, bent and amused: purple rags under a woven moss-green shawl, mushrooms on the hat and in the basket, a cane that glows. */
export default function witch() {
  const cane = rootCane({}), harvest = basket({});
  const figure = createFigure({
    name: "witch", build: buildOf("witch"), extras: [...robeBones({ hem: .12 }), ...mantleBones(), ...hairBones("witch"), ...cane.bones, ...harvest.bones],
    style: { energy: .7, hunch: .9, limp: .3, brim: .2, ...cane.style, ...harvest.style }, budget: 132, size: 896,
  });
  const { body, room, skin } = faceOf(figure, "witch", { skin: { triangles: 2200 }, hair: { wisps: 9, wisp: 175, full: 1.7, volume: 2.4 } });
  const [blouse, sleeves] = robe(room, { name: "blouse", hex: "#5b4768", surface: "linen", hem: .86, full: .3, ease: .014, drape: .5, folds: 9, deep: .009, dirt: null, triangles: 850, sleeves: { wrist: .21, wide: .07, triangles: 800 } });
  const [skirt] = longSkirt(room, { hex: "#3f3548", hem: .12, ragged: .03, folds: 12, deep: .034, under: [blouse], triangles: 1280 });
  const rags = apron(room, { on: [blouse, skirt], hex: "#7d6f52", bib: null, hem: .5, triangles: 430 });
  const wrap = shawl(room, { on: [blouse, sleeves, ...rags], hex: "#56683f", tail: .98, reach: .12, ragged: .014, thick: 1.5, drape: .8, air: .008, print: checks({ hex: "#9a9a62", second: "#6d3029", size: .062 }), triangles: 1110 });
  const hat = witchHat(room, { triangles: [1300, 480] });
  tuckHair(figure, body, hat);
  figure.wear(skin(), earrings(room), skirt, blouse, sleeves, rags, wrap, boots(room, { triangles: 420, folded: false, hex: "#33271d" }), hat, cane.layers(room), harvest.layers(room));
  return figure;
}
