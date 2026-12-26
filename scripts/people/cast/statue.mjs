import { buildOf } from "../kit/faces.mjs";
import { createFigure } from "../kit/figure.mjs";
import { boots, shirt, trousers, vest } from "../kit/garments.mjs";
import { belt, strap } from "../kit/gear.mjs";
import { fill, rained, slab, slabTop, standing, stoneCloak } from "../kit/monument.mjs";
import { frameOf } from "../kit/props.mjs";
import { smooth } from "../kit/sdf.mjs";
import { petrify } from "../kit/stone.mjs";
import { laptop } from "../kit/trinkets.mjs";
import { hisFace } from "../kit/wayfarer.mjs";

/** The statue on the altar: the traveler in pale old stone, calm in his cloak, an open laptop in the crook of his left arm like a book he has just looked up from. */
export default function statue() {
  const book = laptop({ hand: "left", shift: [0, 0, 0], relief: .0034, open: 1.92 });
  const figure = createFigure({ name: "statue", build: buildOf("traveler"), extras: [...book.bones], style: { ...book.style }, still: true, stance: { tune: standing } });
  const { room, skin } = hisFace(figure, { hair: { count: 92, wide: 12.5, mess: .6, strays: 0 } }), worn = [];
  const shoes = boots(room, { triangles: 800 }), girdle = belt(room, { on: worn });
  const sling = strap(room, { triangles: 235, under: [girdle[0]] }), coat = vest(room, { triangles: 690, under: [girdle[0], sling[0]] });
  const linen = shirt(room, { triangles: 760, under: [coat, girdle[0]] });
  worn.push(linen, coat);
  const bare = skin(), over = [linen, coat, bare.flat().find(({ name }) => name === "arms")];
  figure.wear(bare, linen, coat, trousers(room, { triangles: 640, under: [shoes, linen, coat, girdle[0]] }), shoes, girdle, sling, book.layers(room), stoneCloak(room, { over, triangles: 4260 }), slab(room, { triangles: 240 }), fill(room));
  petrify(figure, { hair: 1480, rough: .28, chips: 0 });
  // The moss keeps to the damp gap between his soles and the slab; the sign on the lid is black with soot.
  const { into } = frameOf(figure, book.bone), stone = rained({ moss: .64 }), face = rained({ moss: .02 }), carved = rained({ moss: .3, cuts: .95, bare: (x, y) => smooth(slabTop + .01, slabTop + .028, y) });
  const lid = rained({ moss: 0, cuts: .7, streaks: .5, drawn: (x, y, z) => .8 * book.soot(...into(x, y, z)) });
  for (const layer of figure.layers) layer.paint = layer.name === "laptop" ? lid : /boots|belt|buckle/.test(layer.name) ? carved : /head|arms|lids|eyes/.test(layer.name) ? face : stone;
  return figure;
}
