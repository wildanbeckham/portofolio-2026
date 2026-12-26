import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { watched } from "@/components/flyer";
import { ball, groom, join, loft, strand, tint, type Slice } from "@/components/quests/shapes";

/** A thin fin: its outline as [aside, back] pairs, lying flat. */
const fin = (points: readonly (readonly [number, number])[], color: string) =>
  tint(new THREE.ShapeGeometry(new THREE.Shape(new THREE.SplineCurve([...points, points[0]].map(([x, z]) => new THREE.Vector2(x, z))).getPoints(16))).rotateX(Math.PI / 2), color);

/** A koi, .42 long, its nose toward +z. `seed` decides where the patches lie. */
export function koiShape(skin: string, patch: string, seed: number) {
  const body = groom(loft(([[-.2, .006, .012], [-.15, .013, .024], [-.06, .034, .042], [.03, .046, .05], [.1, .042, .044], [.155, .028, .03], [.185, .012, .014]] as const).map(([z, w, h]): Slice => ({ at: [0, 0, z], w, h, color: skin })), 12, 4), skin);
  const { position, color } = body.attributes;
  const [tone, mark] = [new THREE.Color(), new THREE.Color(patch)];
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const blot = Math.sin(z * 31 + seed * 2.1) + Math.sin(x * 46 + z * 17 + seed * 4.3) * .8 + y * 14;
    tone.fromBufferAttribute(color as THREE.BufferAttribute, i).lerp(mark, THREE.MathUtils.smoothstep(blot, .35, .7)).toArray(color.array, i * 3);
  }
  return mergeVertices(join([
    body,
    // The tail stands upright, but a koi is mostly seen from above: a little of it lies on the side.
    fin([[0, 0], [.03, -.05], [.062, -.115], [.03, -.1], [0, -.075], [-.03, -.1], [-.062, -.115], [-.03, -.05]], skin).rotateZ(1.05).translate(0, 0, -.185),
    fin([[0, .03], [.03, .01], [.036, -.06], [.006, -.075]], patch).rotateZ(Math.PI / 2).translate(0, .042, 0),
    ...[-1, 1].flatMap((side) => [
      fin([[0, .012], [.05, .004], [.078, -.036], [.04, -.034], [0, -.016]], skin).scale(side, 1, 1).rotateZ(side * -.25).translate(side * .034, -.02, .085),
      fin([[0, .01], [.03, -.004], [.04, -.03], [0, -.014]], skin).scale(side, 1, 1).rotateZ(side * -.3).translate(side * .024, -.026, -.05),
      ball(.0055, "#15110f", [side * .026, .014, .15]),
      strand([[side * .014, -.008, .172], [side * .024, -.018, .184], [side * .032, -.022, .18]], .001, skin, 1),
    ]),
  ]));
}

/** What is left of a fish, .46 long: skull, spine, ribs and the fan of its tail. */
export const boneFishShape = (bone = "#c9c6ae", dark = "#6f7262") => mergeVertices(join([
  groom(loft(([[.1, .02, .03], [.14, .043, .05], [.18, .04, .044], [.225, .02, .022], [.245, .006, .008]] as const).map(([z, w, h]): Slice => ({ at: [0, 0, z], w, h, color: bone })), 9, 3), dark),
  strand([[0, .006, .12], [0, .012, .02], [0, .008, -.09], [0, 0, -.19]], .009, bone, 1),
  ...Array.from({ length: 7 }, (_, i) => i).flatMap((i) => {
    const z = .085 - i * .036; const long = .062 * (1 - (i / 8) ** 1.6);
    return [-1, 1].flatMap((side) => [
      strand([[0, .01, z], [side * long * .75, .004, z - .012], [side * long, -.034, z - .03]], .0045, bone, 1),
      strand([[0, .012, z], [side * .006, .035 * (1 - i / 9), z - .012], [side * .003, .062 * (1 - i / 9), z - .03]], .0035, bone, 1),
    ]);
  }),
  ...[-2, -1, 0, 1, 2].map((i) => strand([[0, 0, -.18], [i * .014, i * .012, -.215], [i * .026, i * .022, -.25]], .005, bone, 1)),
]));

/** Brings a fish to life: a wave runs through it from the gills to the tail. */
export function createSwimmer(parent: THREE.Object3D, material: THREE.Material, shape: THREE.BufferGeometry) {
  const geometry = shape.clone();
  const [now, rest] = [geometry.attributes.position, shape.attributes.position];
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(geometry, material);
  root.add(mesh);
  parent.add(root);
  const isSeen = watched(mesh);
  return {
    root,
    swim(time: number) {
      if (!isSeen()) return;
      for (let i = 0; i < now.count; i++) {
        const back = Math.max(0, (.13 - rest.getZ(i)) / .33);
        now.setX(i, rest.getX(i) + Math.sin(time - back * 2.4) * back * back * .045);
      }
      now.needsUpdate = true;
    },
  };
}
