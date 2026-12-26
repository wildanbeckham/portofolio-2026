import { buildOf, faceOf, hairBones } from "../kit/faces.mjs";
import { bareFeet } from "../kit/feet.mjs";
import { createFigure } from "../kit/figure.mjs";
import { shirt, trousers, vest } from "../kit/garments.mjs";
import { tuckHair } from "../kit/headspace.mjs";
import { kettleHat } from "../kit/helmets.mjs";
import { mended, patch } from "../kit/mend.mjs";

/** Pak Banyu, 65: retired from the wars to sit by the water. The helmet stays on, some fish fight back. */
export default function angler() {
  const figure = createFigure({
    name: "angler", build: buildOf("angler"), budget: 110, extras: hairBones("angler"),
    style: { energy: .7, hunch: .22, brim: .15, belly: .05 },
  });
  const tone = "#8b5a3a", { body, room, skin } = faceOf(figure, "angler", {
    face: { smile: 1.9, joy: 1.2, crowsFeet: 1.4, eyeLift: .65, grin: 1.8, mouthWidth: 1.12 }, skin: { tone },
    brows: { tilt: -1.4, height: 1.4 }, beard: { moustache: { length: 18, wide: 1.05, thick: 1.4, count: 28, droop: .5 } },
  });
  const helmet = kettleHat(room);
  tuckHair(figure, body, helmet);
  const coat = vest(room, { hex: "#4c5d3a", cloth: true, gap: .045, hem: .94, ease: .019, triangles: 780 });
  const linen = shirt(room, { collar: "band", stand: .032, sleeves: "pushed", hem: .9, under: [coat], triangles: 1000 });
  const legs = mended(room, trousers(room, { hex: "#5c5346", rolled: true, end: .36, top: 1, under: [linen, coat], triangles: 760 }), [{ draw: patch({ hex: "#7d6b4c", wide: .03, high: .034 }), at: [0, -.3, .06], frame: room.inThigh, side: -1 }]);
  figure.wear(skin(), linen, coat, legs, bareFeet(room, { tone, top: .46, calf: 1, triangles: 1300 }), helmet);
  return figure;
}
