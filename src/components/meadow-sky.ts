import * as THREE from "three";
import { createDovecote, poseDove } from "@/components/dove-figure";
import { createDragon, poseDragon } from "@/components/dragon-figure";
import { farCastle } from "@/components/meadow";
import { angleTo, bake, type Toolkit } from "@/components/world-kit";

type Materials = Record<"wood" | "crimson" | "black" | "flame" | "wall", THREE.Material>;

/** The rounds of the old dragon: once about the castle, a long sweep over the field, and home for another two. */
const rounds = [
  [-13, 14.5, -46], [-30, 14, -55], [-13, 15.5, -64], [8, 15, -61], [31, 14.6, -45], [37, 13.8, -27], [24, 10.2, -15], [2, 8.2, -13.5],
  [-19, 9, -15], [-36, 11.6, -25], [-42, 14.5, -42], [-32, 15.5, -60], [-13, 15.5, -66], [4, 14.8, -56], [-13, 14.4, -45], [-31, 14.4, -55], [-13, 15.3, -65], [4.5, 15, -55],
] as const;

/** What there is to see above and behind the field. Nobody ever gets there. */
export function createMeadowSky({ scene, mesh, box, material, noise }: Pick<Toolkit, "scene" | "mesh" | "box" | "material" | "noise">, { wood, crimson, black, flame, wall }: Materials) {
  const coat = material("#ffffff", .85);
  Object.assign(coat, { vertexColors: true, flatShading: false, side: THREE.DoubleSide });
  // White doves wheel over the field.
  const release = createDovecote(scene, coat);
  const doves = Array.from({ length: 6 }, release);
  for (const { root, flyer } of doves) { root.scale.setScalar(1.15); flyer.mesh.castShadow = true; }

  // The castle on the far hill, and the old dragon that circles it.
  const castle = new THREE.Group();
  castle.position.set(farCastle.x, farCastle.y - .4, farCastle.z);
  castle.rotation.y = .35;
  castle.scale.setScalar(2.1);
  scene.add(castle);
  const roof = material("#3f5c74");
  box(5.4, 1.5, .5, wall, 0, .75, 1.9, castle);
  box(5.4, 1.5, .5, wall, 0, .75, -1.9, castle);
  for (const side of [-1, 1]) box(.5, 1.5, 4, wall, side * 2.6, .75, 0, castle);
  for (let i = 0; i < 10; i++) box(.3, .25, .55, wall, -2.5 + i * .55, 1.6, 1.9, castle);
  box(2, 3, 1.8, wall, -.2, 1.5, -.3, castle);
  const keeps: [number, number, number, number][] = [[-2.6, 1.9, 2.6, .5], [2.6, 1.9, 2.6, .5], [-2.6, -1.9, 3, .5], [2.6, -1.9, 3.2, .5], [-.9, -.6, 4.6, .55], [.8, -.1, 3.8, .45]];
  keeps.forEach(([x, z, height, radius]) => {
    mesh(new THREE.CylinderGeometry(radius, radius * 1.1, height, 9), wall, x, height / 2, z, castle);
    mesh(new THREE.ConeGeometry(radius * 1.35, 1.15, 9), roof, x, height + .55, z, castle);
    mesh(new THREE.CylinderGeometry(.02, .02, .6, 4), wood, x, height + 1.3, z, castle);
    mesh(new THREE.PlaneGeometry(.45, .22), crimson, x + .24, height + 1.48, z, castle);
    box(.12, .28, .04, flame, x, height * .72, z + radius, castle);
  });
  box(.8, 1.05, .06, black, 0, .52, 2.17, castle);
  castle.traverse((object) => { object.castShadow = false; });
  bake(castle);
  const dragon = createDragon(scene, coat);
  dragon.root.scale.setScalar(1.9);
  dragon.root.traverse((part) => { part.castShadow = true; });
  const course = new THREE.CatmullRomCurve3(rounds.map((spot) => new THREE.Vector3(...spot)), true);
  const lap = course.getLength() / 5.2;
  const [ahead, soon] = [new THREE.Vector3(), new THREE.Vector3()];
  let strokes = 0;
  /** He crosses in front of the visitor, as far as the trees leave room for his wings. */
  let crossing = 0;

  return {
    doves,
    update(time: number, dt: number, player: THREE.Vector3) {
      doves.forEach((dove, index) => {
        const t = time * .28 + index * .16;
        dove.root.position.set(-5 + Math.cos(t) * (15 + index), 6.2 + Math.sin(t * 2 + index) * .6, -13 + Math.sin(t) * (9 + index * .6));
        dove.root.rotation.set(0, Math.atan2(-Math.sin(t) * 15, Math.cos(t) * 9), -.28, "YXZ");
        poseDove(dove, time + index * 1.3);
      });
      const at = time / lap % 1;
      const { position, rotation } = dragon.root;
      course.getPointAt(at, position);
      course.getTangentAt(at, ahead);
      course.getTangentAt((at + .012) % 1, soon);
      const heading = Math.atan2(ahead.x, ahead.z);
      const turning = angleTo(heading, Math.atan2(soon.x, soon.z));
      crossing += (THREE.MathUtils.clamp(player.z - 2, -6, 3.5) - crossing) * Math.min(1, dt * .4);
      const near = THREE.MathUtils.smoothstep(position.z, -38, -18);
      position.z += crossing * near;
      position.y += Math.max(0, -crossing) * near * .12;
      rotation.set(-Math.asin(ahead.y), heading, -turning * 1.9, "YXZ");
      const done = poseDragon(dragon, time);
      if (done && done !== strokes) noise("gust", position, 30);
      strokes = done;
    },
  };
}
