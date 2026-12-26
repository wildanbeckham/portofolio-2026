import * as THREE from "three";
import type { Person } from "@/components/people/cast";
import { createPassage } from "@/components/passage";
import type { Toolkit } from "@/components/world-kit";

const length = 2.15;
/** What the hand covers and what sticks out behind it. */
const butt = .24;
const sag = .1;

/** A rod that bends toward whatever pulls at its line. The grip is at the origin and the tip far up its own y axis, the way a fist holds things. */
export function createRod({ mesh, material }: Pick<Toolkit, "mesh" | "material">, wood: THREE.Material) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const cane = mesh(new THREE.CylinderGeometry(.004, .013, length + butt, 7, 16).translate(0, (length - butt) / 2, 0), wood, 0, 0, 0, body);
  const cork = material("#8a6a44", .95);
  mesh(new THREE.CylinderGeometry(.017, .019, .3, 9), cork, 0, -.02, 0, body);
  const winding = mesh(new THREE.CylinderGeometry(.034, .034, .03, 12).rotateX(Math.PI / 2), material("#3a332b", .5), 0, .17, .035, body);
  winding.receiveShadow = false;
  const place = cane.geometry.attributes.position;
  const straight = (place.array as Float32Array).slice();
  let curve = NaN;
  /** Further out it gives way more, like any cane. */
  const drop = (y: number) => curve * (Math.max(y, 0) / length) ** 2;
  function bend(amount: number) {
    const next = sag + Math.min(Math.abs(amount), 1.2) * .62;
    if (Math.abs(next - curve) < .002) return;
    curve = next;
    for (let i = 0; i < place.count; i++) {
      const y = straight[i * 3 + 1];
      place.setXYZ(i, straight[i * 3], y - drop(y) * curve * .42, straight[i * 3 + 2] + drop(y));
    }
    place.needsUpdate = true;
  }
  bend(0);
  return {
    root, bend,
    ...createPassage(root, body),
    /** Into the right hand, or to where that is going to be: a quest cannot wait for its owner. */
    give({ root: owner, figure }: Person) {
      if (figure) { figure.motion.style.right = "rod"; figure.motion.grip("right", root); return; }
      owner.add(root);
      root.position.set(-.12, .95, .45);
      root.rotation.set(.95, 0, 0);
    },
    /** Where the line leaves it, in world space. */
    tip: (out: THREE.Vector3) => body.localToWorld(out.set(0, length - curve * curve * .42, curve)),
  };
}
