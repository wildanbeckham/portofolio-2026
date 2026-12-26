import { sash } from "../kit/apron.mjs";
import { bareTorso, bodyPaint } from "../kit/bare.mjs";
import { capeFor, cloak } from "../kit/cloak.mjs";
import { coarser, dye, grain } from "../kit/cloth.mjs";
import { buildOf, faceOf, hairBones } from "../kit/faces.mjs";
import { bareFeet } from "../kit/feet.mjs";
import { createFigure } from "../kit/figure.mjs";
import { furMantle } from "../kit/fur.mjs";
import { trousers } from "../kit/garments.mjs";
import { tuckHair } from "../kit/headspace.mjs";
import { antlerSkull } from "../kit/masks.mjs";
import { boneNecklaces } from "../kit/necklaces.mjs";
import { border, device, stripes } from "../kit/patterns.mjs";
import { longSkirt, robeBones } from "../kit/robe.mjs";
import { mantleBones } from "../kit/wraps.mjs";

/** The sign on his back, put on with a finger dipped in clay: a tree whose crown is a pair of antlers, under the moon. */
const lines = [
  [[0, -.27], [0, .17]], [[0, -.27], [.05, -.295], [.115, -.285]],
  [[0, -.15], [.07, -.115], [.125, -.05], [.135, .02]], [[.092, -.087], [.15, -.085]],
  [[0, -.045], [.055, -.01], [.09, .05], [.095, .105]], [[0, .055], [.035, .085], [.055, .13], [.055, .17]],
];
const sign = (x, y) => {
  let d = Math.abs(Math.hypot(x, y - .255) - .042); const ax = Math.abs(x);
  for (const line of lines) for (let i = 1; i < line.length; i++) {
    const [ex, ey] = [line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]], [px, py] = [ax - line[i - 1][0], y - line[i - 1][1]], t = Math.min(Math.max((px * ex + py * ey) / (ex * ex + ey * ey), 0), 1);
    d = Math.min(d, Math.hypot(px - ex * t, py - ey * t));
  }
  return d - .0078 - .0025 * Math.sin(x * 61 + y * 47);
};

/** Ki Rimba: an antlered skull above a painted, stern face, a dark pelt on a rust cloak, bare painted arms. */
export default function shaman() {
  const figure = createFigure({
    name: "shaman", build: buildOf("shaman"), budget: 135, size: 896, extras: [...capeFor(.18), ...mantleBones(), ...robeBones({ hem: .44 }), ...hairBones("shaman")],
    look: { hair: ["#15110f", "#7d746a"] }, style: { energy: .8, weight: 1.1, lap: .03 },
  });
  const { body, person, room, skin, hang } = faceOf(figure, "shaman", {
    face: { age: .8, folds: 1.15, bags: .8, frown: 1, browLines: .7, eyeOpen: .73 }, skin: { triangles: 1960, shadow: .35, stubble: .25 }, brows: { tilt: 1.1, thick: 1.4 },
    hair: { wisps: 2, wisp: 120, strays: 8, count: 18, tresses: 21 },
  }), { tone } = person.skin;
  const clay = device({ hex: "#cdbf9e", shape: (u, v) => sign(u, v - .68), worn: .55, seed: 4 });
  const mantle = cloak(room, {
    hex: "#68402b", trim: null, hem: .18, hood: false, clasp: null, ease: .02, ragged: .045, wide: 1.08, folds: 2.6, triangles: 920, pelt: true,
    layer: { paint: dye("#68402b", { wear: .1, dirt: "#4d4632", dirtTop: .34, vary: .16, seed: 4, fade: .22, print: (x, y, z, c) => { if (z < -.08 && y < 1.1) clay(x, y, c); } }), density: (x, y) => grain(y > 1.2 ? 4.5 : 3) },
  });
  const pelt = furMantle(room, { on: mantle[0], open: .052, reach: .12, drop: [1.13, 1.09], thick: .024, rim: .4, hex: "#241b14", second: "#77604a", strands: .3, tufts: 21, count: 40, long: .115, relief: .6, triangles: 1400 });
  const kilt = longSkirt(room, { hex: "#4a3323", hem: .44, cinch: -.002, ease: .012, deep: .022, folds: 8, ragged: .02, print: border({ hex: "#5d2720", light: "#cdb68a", high: .15, size: .075, inner: stripes({ hex: "#c4a878", size: .3, widths: [[.1, .05], [.17, .02], [.6, .05], [.67, .02]], amount: .6 }) }), triangles: 850, layer: { hides: (x, y) => (y > .6 ? .014 : .07) } });
  const girdle = sash(room, { on: kilt[0], hex: "#5e2c20", trim: "#c2a067", wide: .027, ends: .3, at: .5, triangles: 460 });
  const skull = antlerSkull(room, { size: 1.14, tilt: 19, spread: 1.05, pelt: null, plumes: [1], triangles: [680, 670, 240] });
  hang(mantle, (x, y, z) => Math.max(pelt[0].shape.outer(x, y, z), pelt[0].shape.cut(x, y, z)) - .008); tuckHair(figure, body, skull);
  const [head, arms, ...rest] = skin(), bare = bareTorso(room, arms, { tone, painted: bodyPaint(room, { rings: [[.09, .016], [.115, .008], [.342, .013], [.372, .013], [.402, .013], [.5, .014]] }), hair: .2, triangles: 1340 });
  figure.wear(
    head, bare, rest, kilt, girdle, mantle, pelt, skull, coarser(.45, boneNecklaces(room, { on: [bare], stations: [22, 26] })),
    coarser(.4, trousers(room, { hex: "#2f2620", rolled: true, ease: .008, top: .95, end: .36, triangles: 330, under: [kilt[0]] })), coarser(.8, bareFeet(room, { tone, calf: 1, soft: .036, triangles: 740 })),
  );
  return figure;
}
