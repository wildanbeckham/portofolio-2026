import { bagBones, satchel } from "../kit/bags.mjs";
import { capeFor } from "../kit/cloak.mjs";
import { createFigure } from "../kit/figure.mjs";
import { boots, shirt, trousers, vest } from "../kit/garments.mjs";
import { belt, pouch, strap } from "../kit/gear.mjs";
import { lantern } from "../kit/lights.mjs";
import { hisFace, underMantle, wayCloak } from "../kit/wayfarer.mjs";
import { mantleBones } from "../kit/wraps.mjs";

/** The visitor on the swamp map: teal cloak with the hood down, leather vest, a satchel, and the lantern in his left hand. */
export default function traveler() {
  const light = lantern({ hand: "left" });
  const figure = createFigure({ name: "traveler", extras: [...capeFor(.46), ...mantleBones(), ...bagBones("right"), ...light.bones], style: { energy: 1.1, ...light.style } });
  const { room, skin } = hisFace(figure);
  const worn = []; // what the loose end of the belt hangs over; filled once it is made
  const cape = wayCloak(room, { bag: -1, triangles: 1790 }), shoes = boots(room, { triangles: 740 }), girdle = belt(room, { on: worn });
  const sling = strap(room, { triangles: 235, from: [.108, 1.46], to: [-.168, .985], under: [cape[0], girdle[0]] });
  const coat = vest(room, { triangles: 740, under: [cape[0], girdle[0], sling[0]] });
  const linen = shirt(room, { hem: .935, triangles: 860, under: [cape[0], coat, girdle[0]], layer: { lit: underMantle(room) } });
  worn.push(linen, coat);
  const legs = trousers(room, { triangles: 690, under: [shoes, linen, coat, girdle[0]] });
  figure.wear(skin(), linen, coat, legs, shoes, girdle, sling, cape, light.layers(room), satchel(room, { side: "right", on: [linen, coat, legs, girdle] }), pouch(room, { on: [linen, coat, legs], triangles: 200 }));
  return figure;
}
