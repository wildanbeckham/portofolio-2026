import { apron } from "../kit/apron.mjs";
import { coarser } from "../kit/cloth.mjs";
import { buildOf, faceOf } from "../kit/faces.mjs";
import { bareFeet, sandals } from "../kit/feet.mjs";
import { createFigure } from "../kit/figure.mjs";
import { tunic } from "../kit/fitted.mjs";
import { hijab } from "../kit/hoods.mjs";
import { ladle } from "../kit/kitchen.mjs";
import { spots } from "../kit/mend.mjs";
import { border, kawung } from "../kit/patterns.mjs";
import { longSkirt, robeBones, robeWeights } from "../kit/robe.mjs";
import { sleeveWeights } from "../kit/sleeves.mjs";
import { mantleBones } from "../kit/wraps.mjs";

/** Bu Sari, 45: feeds a whole camp of knights and takes no nonsense from anybody. */
export default function cook() {
  const spoon = ladle({});
  const figure = createFigure({
    name: "cook", build: { ...buildOf("cook"), shoulders: .9, head: 1.05 }, budget: 112,
    extras: [...robeBones({ hem: .1, girth: 1.1 }), ...mantleBones(), ...spoon.bones],
    style: { energy: .95, weight: 1.1, sway: 1.15, belly: .1, pot: { ahead: .85, rim: 1.01, radius: .32 }, ...spoon.style },
  });
  const tone = "#ab7850", { room, skin } = faceOf(figure, "cook", {
    hair: false, shape: { weight: .9 },
    face: { age: .2, smile: 1.9, joy: 1.35, eyeOpen: .86, eyeSize: 1.12, eyeLift: .5, crowsFeet: .55, folds: .65, mouthWidth: 1.1, grin: 2.5, jaw: .9, chin: .72, chinDrop: -3.5, upperLip: 1.1, lowerLip: 1.2 },
    brows: { thick: .8, arch: 1.05, height: 1.4, tilt: -.9 }, skin: { tone, lips: "#9a4a42", triangles: 2480 },
  });
  const blouse = tunic(room, { hex: "#4f6a63", sleeveHex: "#4f6a63", trim: "#3d534d", hem: .66, belted: 0, flare: .03, wrist: .43, triangles: 1300, layer: { weigh: robeWeights(room, { above: sleeveWeights(room) }), lit: (x, y, z, seen) => Math.max(seen, y > figure.tall(1.4) ? .55 : 0) } }); // what the scarf bares when an arm goes up is not black
  const [skirt] = longSkirt(room, { hem: .1, hex: "#4b3329", under: [blouse], print: border({ hex: "#3a2620", light: "#c9a468", size: .07 }), triangles: 1200 });
  const stains = spots({ reach: [.12, .18], amount: .25, count: 7 }), batik = kawung({ light: "#dccda8", dark: "#6b4326", size: .062 });
  const bib = apron(room, { on: [blouse, skirt], hex: "#d9cfb6", waist: 1.078, bib: 1.34, strap: false, hem: .46, fall: .7, print: (u, v, c) => { batik(u, v, c); stains(u, v - .5, c); }, tape: "#cdbf9d", triangles: 560 });
  figure.wear(skin(), skirt, blouse, bib, coarser(.6, bareFeet(room, { tone, top: .2, worn: .4, triangles: 700 }), sandals(room, { hex: "#7a4a2c", sole: "#8a6a48", kind: "bands", triangles: 420 })), hijab(room, { hex: "#8c3f2d", over: [blouse], bib: bib[0], front: 1.185, reach: .2, triangles: 1350 }), spoon.layers(room));
  return figure;
}
