import { couters, cuirass, cuisses, fauld, gauntlets, gorget, legHarness, pauldrons, shoulderBones, vambraces } from "../kit/armour.mjs";
import { cape, capeFor, roomy } from "../kit/cloak.mjs";
import { grain } from "../kit/cloth.mjs";
import { buildOf, faceOf, hairBones } from "../kit/faces.mjs";
import { plume, plumeBones } from "../kit/feathers.mjs";
import { createFigure } from "../kit/figure.mjs";
import { gambeson, trousers } from "../kit/garments.mjs";
import { belt } from "../kit/gear.mjs";
import { tuckHair } from "../kit/headspace.mjs";
import { openHelmet } from "../kit/helmets.mjs";
import { longSkirt, robeBones } from "../kit/robe.mjs";
import { scabbardBones, sheathedSword } from "../kit/scabbards.mjs";
import { hump, shade } from "../kit/sdf.mjs";
import { longsword } from "../kit/weapons.mjs";

/** Rings of mail: every row lies half a ring beside the one below. */
const mail = (u, v, c) => { const row = Math.floor(v / .0092), across = ((u / .0112 + row * .5) % 1 + 1) % 1 - .5; shade(c, .5 + 1.05 * hump(Math.hypot(across, v / .0092 - row - .5), .34, .24)); };

/** Raka: dark steel and gold, a crimson cape, and a plume he is very proud of. */
export default function knight() {
  const blade = longsword({}), figure = createFigure({
    name: "knight", budget: 138, build: buildOf("knight"), style: { energy: 1.2, belly: .03, brow: .025, ...blade.style },
    extras: [...hairBones("knight"), ...capeFor(.5), ...robeBones({ hem: .76, air: .014 }), ...shoulderBones(), ...plumeBones, ...scabbardBones(), ...blade.bones],
  });
  const { body, room, skin } = faceOf(figure, "knight", { hair: { count: 110 } }), look = { steel: "#5f6d76", gold: "#c79a45", worn: .15 };
  const helm = openHelmet(room, { steel: "#5f6d76", gold: "#c08f3e", triangles: 1050 });
  tuckHair(figure, body, helm);
  const breast = cuirass(room, { collar: true, look, triangles: 700 }), collar = gorget(room, { look, triangles: 320 }), hoops = fauld(room, { look, triangles: 360 }), shoulders = pauldrons(room, { over: [breast], look, triangles: 235 });
  const elbows = couters(room, { look, triangles: 220 }), arms = vambraces(room, { look, triangles: 300 }), legs = [cuisses(room, { look, triangles: 340 }), ...legHarness(room, { look, triangles: [240, 320, 460] })], girdle = belt(room, { y0: 1.062, ease: .026, tail: 0, hex: "#4a2a1c", metal: "#c69a48", triangles: 150 });
  const rings = longSkirt(room, { name: "mail", surface: "iron", hex: "#646c74", under: [hoops], waist: 1, hem: .77, full: .45, folds: 9, deep: .009, soft: .7, dirt: null, trim: "#a5803f", print: mail, triangles: 420, layer: { hides: .05, density: () => grain(2) } });
  figure.wear(
    skin({ arms: false }), helm, plume(room, { hex: "#7c2023", size: 1.4, count: 5, at: [0, 192, -44], fall: 60 }), gambeson(room, { hex: "#262a31", under: [breast, collar, ...shoulders, elbows, arms], plate: shoulders, triangles: 560 }), breast, collar, hoops, girdle, shoulders, elbows, arms, rings,
    gauntlets(room, { look, triangles: 480, plates: 330 }), trousers(room, { hex: "#212328", top: .95, end: .165, ease: .007, folds: .3, tuck: -1, triangles: 360, under: legs }), legs,
    cape(room, { hex: "#722120", trim: "#b98a3c", hem: .5, rows: roomy(.062), over: [breast, hoops], triangles: 640 }), sheathedSword(room, { empty: true, belt: 1.062, on: [rings, hoops, girdle, legs] }), blade.layers(room),
  );
  return figure;
}
