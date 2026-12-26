import { sash, tabard } from "../kit/apron.mjs";
import { couters, cuirass, gauntlets, gorget, legHarness, pauldrons, shoulderBones, vambraces } from "../kit/armour.mjs";
import { standard } from "../kit/banners.mjs";
import { cape, capeFor, roomy } from "../kit/cloak.mjs";
import { buildOf, faceOf, hairBones } from "../kit/faces.mjs";
import { createFigure } from "../kit/figure.mjs";
import { gambeson, trousers } from "../kit/garments.mjs";
import { longSkirt, robeBones } from "../kit/robe.mjs";
import { shade, smooth } from "../kit/sdf.mjs";
import { scroll } from "../kit/trinkets.mjs";

/** Seams from waist to hem, one every four centimetres, with the wadding bulging between them. */
const quilted = (u, v, c) => { const from = Math.abs(((u / .04) % 1 + 1) % 1 - .5) * .04; shade(c, 1.1 - .5 * smooth(.0035, .001, from) - .16 * smooth(.012, .003, from)); };

/** Kapten Padang, the guide of the meadow: a broad man with laughing eyes, azure cloth over good steel, and the standard he plants wherever he stands. */
export default function captain() {
  const flag = standard({});
  const figure = createFigure({
    name: "captain", build: buildOf("captain"), extras: [...capeFor(.42), ...robeBones({ hem: .5, girth: 1.1, air: .014 }), ...hairBones("captain"), ...shoulderBones(), ...flag.bones],
    style: { weight: 1.2, belly: .1, ...flag.style },
  });
  const { room, skin } = faceOf(figure, "captain", {
    face: { joy: 1.4, smile: 2.1, brow: .95, eyeOpen: .9, bags: .1, frown: 0, browLines: .2, crowsFeet: 1.15 }, brows: { tilt: -.3, arch: 1.25, height: 2.3, thick: 1.35 }, skin: { triangles: 2020 },
    hair: { comb: "part", part: 24, top: 56, side: 22, nape: 18, fringe: 62, volume: [10, 3], mess: .22, wide: 12.5, count: 66, strays: 0 },
    beard: { beard: { length: 18, chin: 24, lift: .3, count: 98, wide: 8, thick: 6 } },
  });
  const look = { steel: "#87939a", gold: "#c79a45", worn: .2 };
  const breast = cuirass(room, { collar: true, look, triangles: 560 }), collar = gorget(room, { look, wide: .131, lift: .012, triangles: 420 }), shoulders = pauldrons(room, { over: [breast], look, triangles: 205 });
  const elbows = couters(room, { look, triangles: 210 }), arms = vambraces(room, { look, triangles: 280 }), legs = legHarness(room, { look, triangles: [200, 300, 390] });
  const quilt = gambeson(room, { hex: "#2f3a4a", under: [breast, collar, ...shoulders, elbows, arms], plate: shoulders, triangles: 540 });
  // The tabard is open at both sides: there one sees the skirt of his quilted coat, which swings on the same bones.
  const kilt = longSkirt(room, { name: "kilt", hex: "#2f3a4a", surface: "twill", waist: 1.066, hem: .6, full: .75, ease: .012, folds: 13, deep: .016, soft: .2, dirt: "#4a4236", trim: "#a98246", print: quilted, triangles: 530, layer: { hides: .06 } });
  // It runs up under the collar, whose steel rim covers its edge. Below the belt it may swing away from the legs.
  const coat = tabard(room, { hex: "#35608a", gold: "#c79a45", over: [breast, ...kilt], triangles: 1150, robe: { neck: 1.6, full: .7, ease: .024, cinch: .026, under: [collar], layer: { hides: (x, y) => (y > 1.1 ? .014 : y > .67 ? .05 : 9), density: (x, y, z) => (z > 0 ? 1.4 : .4) } } });
  // The cape touches the tabard on the shoulder blades and hangs free of its folds below them.
  const blades = coat.map(({ shape }) => ({ shape: { ...shape, cut: (x, y, z) => Math.max(shape.cut(x, y, z), 1.2 - y) } }));
  const band = sash(room, { on: [...coat, ...kilt], hex: "#7c2f28", at: -.8, ends: .3, triangles: 380 });
  figure.wear(
    skin({ arms: false }), quilt, breast, collar, shoulders, elbows, arms, gauntlets(room, { look, triangles: 460, plates: 300 }), legs, kilt, coat, band,
    trousers(room, { hex: "#2f2c30", top: 1, end: .165, ease: .007, slim: .03, folds: .3, tuck: -1, triangles: 320, under: legs }),
    cape(room, { over: [breast, ...blades], rows: roomy(.042), hex: "#35608a", trim: "#c79a45", triangles: 760 }), flag.layers(room), scroll(room, { ribbon: null, seal: "#7a1f1c", at: [.13, .08, .09], on: [...kilt, ...coat, ...band] }),
  );
  return figure;
}
