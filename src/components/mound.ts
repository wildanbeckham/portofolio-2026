import * as THREE from "three";
import { flower, grassClump, lightFromAbove, wildflowers } from "@/components/meadow-flora";
import { merge, seeded } from "@/components/world-kit";

/** Which way the weary knight looks. */
export const outlook = -.85;

/** What stands on the ground before him, seen from him: across, ahead and the room it takes. The stone under his left foot, then his right boot. */
const steps = [[.29, .45, .34], [-.19, .62, .19], [-.19, .92, .19]] as const;

/** Height of the rise in the middle of the field above the ground around it: level where he sits, and gone before anybody can walk into it. */
export function moundAt(x: number, z: number) {
  const reach = Math.hypot(x, z);
  if (reach > 2.2) return 0;
  return .395 * (1 - THREE.MathUtils.smoothstep(reach + Math.sin(Math.atan2(z, x) * 3 + 1) * .07, 1.1, 2));
}

/** The flowery rise he sits on, as a thing of its own: his portrait shows it without the field. */
export function createMound(parent: THREE.Object3D, keep: (material: THREE.Material) => void) {
  const random = seeded(41);
  const rings = [0, .4, .75, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.15];
  const sides = 30;
  const [soil, turf, tone] = [new THREE.Color("#7d6538"), new THREE.Color("#66702a"), new THREE.Color()];
  const dome = new THREE.PlaneGeometry(1, 1, sides, rings.length - 1);
  const { position } = dome.attributes;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const ring = Math.floor(i / (sides + 1));
    const angle = i % (sides + 1) % sides / sides * Math.PI * 2;
    const [x, z] = [Math.sin(angle) * rings[ring], Math.cos(angle) * rings[ring]];
    // The rim goes into the ground.
    position.setXYZ(i, x, moundAt(x, z) - (ring === rings.length - 1 ? .08 : 0), z);
    tone.lerpColors(soil, turf, THREE.MathUtils.smoothstep(rings[ring], .6, 1.4)).multiplyScalar(.88 + Math.sin(angle * 7 + ring * 2.3) * .06 + random() * .1).toArray(colors, i * 3);
  }
  dome.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  dome.computeVertexNormals();

  const plants: THREE.BufferGeometry[] = [];
  const at = new THREE.Object3D();
  function plant(geometry: THREE.BufferGeometry, angle: number, reach: number, size: number) {
    at.position.set(Math.sin(angle) * reach, 0, Math.cos(angle) * reach);
    at.position.y = moundAt(at.position.x, at.position.z) - .02;
    at.rotation.y = random() * Math.PI * 2;
    at.scale.setScalar(size * (.8 + random() * .4));
    at.updateMatrix();
    plants.push(geometry.applyMatrix4(at.matrix));
  }
  /** Everywhere but where he sits, and where his cloak lies behind him. */
  function grow(count: number, size: number, seed: (index: number) => THREE.BufferGeometry) {
    for (let i = 0; i < count; i++) {
      const angle = random() * Math.PI * 2;
      const behind = Math.cos(angle - (outlook + Math.PI)) > .45;
      const reach = (behind ? 1.4 : .8) + Math.sqrt(random()) * (behind ? .62 : 1.22);
      plant(seed(i), angle, reach, size * (.62 + reach * .22));
    }
  }
  grow(84, .72, (i) => grassClump(i, 9, .3));
  wildflowers.forEach(([petal, heart, petals, wide, tall], kind) => grow(9, .8, (i) => flower(petal, heart, petals, wide, tall, kind * 20 + i)));
  // Around his feet it is short.
  for (let i = 0; i < 84; i++) {
    const [turn, reach] = [(random() - .5) * 3.3, .6 + random() * .55];
    if (steps.some(([across, ahead, room]) => Math.hypot(Math.sin(turn) * reach - across, Math.cos(turn) * reach - ahead) < room)) continue;
    const [petal, heart, petals, wide, tall] = wildflowers[i % 10 ? 3 : 1];
    if (i % 5) plant(grassClump(200 + i, 7, .4), outlook + turn, reach, .24 + reach * .12);
    else plant(flower(petal, heart, petals, wide, tall, 200 + i), outlook + turn, reach, .42);
  }

  const earth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const green = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  green.onBeforeCompile = lightFromAbove;
  for (const [geometry, material] of [[dome, earth], [merge(plants), green]] as const) {
    keep(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
}
