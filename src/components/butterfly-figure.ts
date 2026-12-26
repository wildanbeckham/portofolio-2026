import * as THREE from "three";
import { createFlyer, winged } from "@/components/flyer";
import { tint } from "@/components/quests/shapes";

export type Wings = { wing: string; edge: string; spot: string };

/** The outline of a wing on the left, seen from above: reach to the side, then ahead. */
function outline(points: readonly (readonly [number, number])[]) {
  const curve = new THREE.SplineCurve([...points, points[0]].map(([x, z]) => new THREE.Vector2(x, z)));
  return new THREE.Shape(curve.getPoints(22));
}
const fore = outline([[.004, .012], [.05, .075], [.115, .108], [.142, .082], [.128, .03], [.07, .004], [.02, 0]]);
const rear = outline([[.004, .008], [.05, .006], [.098, -.018], [.098, -.07], [.06, -.1], [.028, -.07], [.01, -.025]]);

/** A butterfly or a moth, .28 across. */
export function butterflyShape({ wing, edge, spot }: Wings) {
  const flat = (shape: THREE.Shape, color: string, size: number, [x, z]: readonly [number, number], height: number, side: number) =>
    tint(new THREE.ShapeGeometry(shape).translate(-x, -z, 0).scale(size, size, 1).translate(x, z, 0).rotateX(Math.PI / 2).scale(side, 1, 1).translate(0, height, 0), color);
  const dot = (x: number, z: number, r: number, height: number, side: number) => tint(new THREE.CircleGeometry(r, 7).rotateX(Math.PI / 2).translate(side * x, height, z), spot);
  return winged([
    tint(new THREE.SphereGeometry(1, 7, 6).scale(.0075, .0075, .05).translate(0, .003, .012), "#1d1712"),
    tint(new THREE.SphereGeometry(.01, 7, 6).translate(0, .005, .066), "#1d1712"),
    ...[-1, 1].flatMap((side) => [
      tint(new THREE.CylinderGeometry(.0012, .0012, .055, 3).rotateX(1.15).rotateY(side * .45).translate(side * .012, .016, .092), "#1d1712"),
      flat(rear, edge, 1, [0, 0], 0, side), flat(fore, edge, 1, [0, 0], .001, side),
      // The pattern lies on both faces.
      ...[-1, 1].flatMap((face) => [
        flat(rear, wing, .78, [.045, -.03], face * .0022, side), flat(fore, wing, .8, [.055, .04], .001 + face * .0022, side),
        dot(.12, .087, .0075, .001 + face * .0034, side), dot(.108, .062, .0055, .001 + face * .0034, side), dot(.07, -.058, .009, face * .0034, side),
      ]),
    ]),
  ]);
}

/** `glow` has to take its colors from the shape. */
export function createButterfly(parent: THREE.Object3D, glow: THREE.Material, shape: THREE.BufferGeometry) {
  const root = new THREE.Group();
  parent.add(root);
  const flyer = createFlyer(root, glow, shape, .15);
  return { root, flap(angle: number) { flyer.bend((out) => out < .1 ? 0 : angle); } };
}
