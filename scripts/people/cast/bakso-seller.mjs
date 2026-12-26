import { apron } from "../kit/apron.mjs";
import { peakedCap } from "../kit/brims.mjs";
import { buildOf, faceOf, hairBones } from "../kit/faces.mjs";
import { bareFeet, sandals } from "../kit/feet.mjs";
import { createFigure } from "../kit/figure.mjs";
import { shirt, trousers } from "../kit/garments.mjs";
import { tuckHair } from "../kit/headspace.mjs";
import { baksoBowl, ladle } from "../kit/kitchen.mjs";
import { patch, spots } from "../kit/mend.mjs";
import { checks } from "../kit/pattern.mjs";
import { robeBones, robeWeights } from "../kit/robe.mjs";
import { trunkWeights } from "../kit/setin.mjs";
import { mantleBones, towel } from "../kit/wraps.mjs";

/** Kang Ujang, 40: round, good company, and quite sure that the market must be around the next corner. */
export default function seller() {
  const spoon = ladle({ metal: "#a9adb0" }), bowl = baksoBowl();
  const figure = createFigure({
    name: "bakso-seller", build: { ...buildOf("bakso-seller"), shoulders: 1, head: 1.03 }, budget: 121,
    extras: [...hairBones("bakso-seller"), ...mantleBones(), ...robeBones({ hem: .56, girth: 1.15 }), ...spoon.bones, ...bowl.bones],
    style: { energy: 1.1, weight: 1.1, belly: .1, ...spoon.style, ...bowl.style },
  });
  const { person, body, room, skin } = faceOf(figure, "bakso-seller", {
    shape: { weight: 1.18, muscle: .3, hands: "coarse" },
    face: { smile: 2.15, joy: 1.5, grin: 3.2, eyeOpen: .82, eyeLift: .65, crowsFeet: 1, folds: 1.2, mouthWidth: 1.22, upperLip: .9, fat: 1.25, jaw: 1.14, width: 1.09, chin: .74 },
    brows: { thick: .95, arch: 1.2, height: 2.6, tilt: -1.1 },
    beard: { moustache: { length: 9.5, wide: .88, thick: 1, count: 22, droop: .05 } },
    hair: { count: 80, side: 20, strays: 5 },
  }), { tone } = person.skin;
  const cap = peakedCap(room, { hex: "#1f3550", faded: .35, triangles: 800 });
  tuckHair(figure, body, cap);
  const [linen, points] = shirt(room, { collar: "turned", sleeves: "rolled", hem: .86, triangles: 1200, pattern: checks(room, { colors: ["#c9b994", "#824035", "#2c3a4a"], size: .06, line: .08 }) });
  const legs = trousers(room, { hex: "#4a453f", rolled: true, end: .27, triangles: 540, under: [linen] });
  const mend = patch({ hex: "#7a5a4a", wide: .024, high: .028, turn: -.14 }), stains = spots({ reach: [.1, .16], amount: .3 });
  const bib = apron(room, { on: [linen, legs], collar: points, hex: "#364c60", hem: .56, bib: 1.27, wide: .18, fall: .2, triangles: 440, print: (u, v, c) => { stains(u, v - .4, c); mend(u + .085, v - .13, c); }, layer: { weigh: robeWeights(room, { above: trunkWeights(room) }) } });
  const cloth = towel(room, { on: [linen, bib[0]], hex: "#cfc5ab", stripe: "#a33a30", at: .106, half: .05, low: [1.17, 1.22], triangles: 320 });
  figure.wear(skin(), linen, points, legs, bib, cloth, bareFeet(room, { tone, top: .36, triangles: 900 }), sandals(room, { hex: "#2f6fa0", sole: "#ebe6d8", triangles: 380 }), cap, spoon.layers(room), bowl.layers(room));
  return figure;
}
