import { cuirass, shinGuards } from "../kit/armour.mjs";
import { cape, capeFor } from "../kit/cloak.mjs";
import { buildOf } from "../kit/faces.mjs";
import { createFigure } from "../kit/figure.mjs";
import { boots, gambeson, trousers } from "../kit/garments.mjs";
import { belt } from "../kit/gear.mjs";
import { scabbardBones, sheathedSword } from "../kit/scabbards.mjs";
import { backShield, pinnedCape } from "../kit/shields.mjs";
import { gloves } from "../kit/small.mjs";
import { hisFace } from "../kit/wayfarer.mjs";
import { armingSword } from "../kit/weapons.mjs";
import { mantleBones } from "../kit/wraps.mjs";

/** The visitor on the meadow map: a light breastplate over a quilted blue coat, a short crimson cape, the round shield on his back, the sword in his right hand. */
export default function meadow() {
  const blade = armingSword({});
  // The cape lies still down to the lower rim of the shield and only flies below it.
  const figure = createFigure({ name: "traveler-meadow", build: buildOf("traveler"), extras: [...pinnedCape(capeFor(.6), 2), ...mantleBones(), ...scabbardBones(), ...blade.bones], style: { energy: 1.1, belly: .03, ...blade.style } });
  const { room, skin } = hisFace(figure, { hair: { count: 150 } });
  const look = { steel: "#a7adb4", gold: null, worn: .3 }, [breast, ...edges] = cuirass(room, { look, straps: "#4a2f1e", triangles: 780 }), girdle = belt(room, { y0: 1.055, ease: .0235, tail: 0 });
  const shoes = boots(room, { hex: "#3a2a20", inner: "#5a412e", cuff: .055, triangles: 690 }), hands = gloves(room, { cuff: .075, triangles: 850 }), guards = shinGuards(room, { over: [shoes], look });
  const coat = gambeson(room, { hex: "#345c82", hem: .82, edge: "#22394f", puff: .0056, whole: true, triangles: 1110, layer: { loosen: .05 }, wrist: .225, under: [breast, girdle[0], hands] }), mantle = cape(room, { hex: "#a3322d", hem: .6, wide: .84, over: [breast, coat], triangles: 940 });
  figure.wear(skin({ arms: false }), coat, breast, edges, girdle, trousers(room, { hex: "#33302f", triangles: 570, under: [shoes, ...guards, coat] }), shoes, hands, guards, mantle,
    blade.layers(room), sheathedSword(room, { empty: true, belt: 1.055, at: [0, .012, -.012], splay: .05, on: [coat, breast, girdle] }), backShield(room, { hex: "#35608a", metal: "#9aa0a4", y: 1.295, lean: .17, off: .02, on: [coat, breast, mantle] }));
  return figure;
}
