import * as THREE from "three";
import { createFlyer, winged } from "@/components/flyer";
import { ball, groom, loft, tint, type Slice } from "@/components/quests/shapes";

const white = "#fbf6ea";
const shade = "#c9c3b8";
const grey = "#dcd6cb";

/** A feather, flat on the wind, that points away from the bird: `turn` 0 is straight back, `side` times 1.57 straight out. */
const feather = (long: number, wide: number, turn: number, [x, y, z]: [number, number, number], color: string) =>
  tint(new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2).scale(wide, 1, long).translate(0, 0, -long * .8).rotateY(-turn).translate(x, y, z), color);

function doveShape() {
  return winged([
    groom(loft(([[0, -.14, .012, .01], [.002, -.09, .032, .026], [0, -.01, .05, .05], [.006, .07, .05, .052], [.018, .125, .034, .036], [.03, .155, .031, .031], [.028, .185, .019, .02], [.024, .196, .008, .008]] as const).map(([y, z, w, h]): Slice => ({ at: [0, y, z], w, h, color: white })), 11, 3), shade),
    tint(new THREE.ConeGeometry(.0085, .03, 6).rotateX(Math.PI / 2 + .25).translate(0, .021, .206), "#d59a55"),
    ...[-1, 1].map((side) => ball(.0055, "#1b1512", [side * .025, .036, .17])),
    // The tail opens like a fan.
    ...[-2, -1, 0, 1, 2].map((i) => feather(.078, .026, i * .2, [i * .008, .004 - Math.abs(i) * .0015, -.1], i % 2 ? grey : white)),
    ...[-1, 1].flatMap((side) => [
      groom(loft(([[.02, .012, .035, .062, .016], [.1, .016, .05, .07, .013], [.2, .014, .046, .06, .009], [.3, .01, .018, .042, .006], [.38, .006, -.02, .02, .003]] as const).map(([x, y, z, w, h]): Slice => ({ at: [side * x, y, z], w, h, color: white })), 8, 3), shade),
      // Long feathers at the tip, short ones behind the arm, one over the other.
      ...[0, 1, 2, 3, 4].map((i) => feather(.074 - i * .004, .021, side * (1.42 - i * .25), [side * (.378 - i * .026), .006 - i * .0008, -.016 - i * .004], i % 2 ? grey : white)),
      ...[0, 1, 2, 3, 4].map((i) => feather(.05, .034, side * (.26 - i * .05), [side * (.27 - i * .05), .0075 + i * .0008, .006 + i * .002], i % 2 ? white : grey)),
    ]),
  ]);
}

export type DoveFigure = ReturnType<ReturnType<typeof createDovecote>>;

/** Lets out white doves, .42 long, already in flight. +z is ahead. */
export function createDovecote(parent: THREE.Object3D, feathers: THREE.Material) {
  const shape = doveShape();
  return () => {
    const root = new THREE.Group();
    parent.add(root);
    return { root, flyer: createFlyer(root, feathers, shape, .48) };
  };
}

/** Quick strokes, then a stretch on open wings. */
export function poseDove({ flyer }: DoveFigure, time: number) {
  const effort = THREE.MathUtils.smoothstep(Math.sin(time * .9), -.55, .1);
  const stroke = time * 13;
  flyer.bend((out) => THREE.MathUtils.smoothstep(out, .08, .2) * (.16 - out * .1 + Math.sin(stroke - out * 1.5) * (.55 + out * .4) * effort));
}
