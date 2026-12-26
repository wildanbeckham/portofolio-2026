import { buildOf, faceOf, hairBones } from "../kit/faces.mjs";
import { createFigure } from "../kit/figure.mjs";
import { gown, gownBones } from "../kit/gown.mjs";
import { robeBones } from "../kit/robe.mjs";

/** Sela, the gentle ghost of the swamp. Long dark hair and a torn dress drift as if under water; below the knees she is mist. */
export default function wraith() {
  const figure = createFigure({
    // Nobody sees her legs, so they hardly push the skirt (air).
    name: "wraith", budget: 135, build: buildOf("wraith"), extras: [...robeBones({ hem: .04, girth: .9, air: -.045 }), ...gownBones(), ...hairBones("wraith")],
    look: { shine: .45, ghost: { solid: .88 } }, style: { energy: .5, sway: 1.2, floats: 1 },
  });
  const { room, skin, hang } = faceOf(figure, "wraith"), [dress] = gown(room, { hex: "#c2c7c1", triangles: 4800, deep: .027, soft: .24, ink: .14, neck: [.112, .082, .066] });
  // Hair falls on the trunk alone: the arms are raised here, and it would keep their shape when they come down.
  hang((x, y, z) => (y > 1.47 ? .1 : dress.shape.trunk(x, y, z) - .009));
  figure.wear(skin(), dress);
  return figure;
}
