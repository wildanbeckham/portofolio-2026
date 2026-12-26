import * as THREE from "three";
import type { Point } from "@/components/world-kit";

type Body = { root: Pick<THREE.Object3D, "position">; top: number; wide?: number };
/** Something with gaps in it that hides whoever stands behind it all the same: a pot in its steam, the turning sails of a mill. */
export type Blind = Point & { top: number; wide: number };
/** Lower things hide nobody's face from a camera that looks over them. */
const tall = 1.2;
const shoulders = .28;

/** What can be seen from where: whether anything solid, or anybody, stands between a lens and a face. */
export function createSight(scene: THREE.Scene, visitor: THREE.Object3D, people: readonly Body[], blinds: readonly Blind[]) {
  const caster = new THREE.Raycaster();
  const box = new THREE.Box3();
  const way = new THREE.Vector3();
  let things: THREE.Object3D[] = [];
  let bodies: Body[] = [];
  const screens: Body[] = blinds.map(({ x, z, top, wide }) => ({ root: { position: new THREE.Vector3(x, 0, z) }, top, wide }));

  function hides(node: THREE.Object3D) {
    if (!(node instanceof THREE.Mesh) || Array.isArray(node.material)) return false;
    // Light, mist and water let the eye through. The swirl of a gate does not, thin as it is.
    if ((!node.material.depthWrite || node.material.transparent) && node.name !== "vortex") return false;
    // Trees and banners step out of the picture by themselves.
    if (node.geometry.hasAttribute("shown")) return false;
    if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
    return box.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld).max.y > tall;
  }
  function gather(node: THREE.Object3D) {
    if (!node.visible || bodies.some(({ root }) => root === node)) return;
    if (hides(node)) things.push(node);
    node.children.forEach(gather);
  }

  return {
    /** Take stock of what stands around: once before every search, because stories bring things along and take them away. */
    survey() {
      things = [];
      bodies = [{ root: visitor, top: 2.05 }, ...people, ...screens];
      gather(scene);
    },
    clear(from: THREE.Vector3, to: THREE.Vector3) {
      way.subVectors(to, from);
      for (const { root: { position: { x, y, z } }, top, wide = shoulders } of bodies) {
        const along = ((x - from.x) * way.x + (z - from.z) * way.z) / (way.x ** 2 + way.z ** 2);
        // Whoever stands where the line ends is the one it leads to.
        if (along <= 0 || along >= 1 || Math.hypot(x - to.x, z - to.z) < .45) continue;
        if (Math.hypot(from.x + way.x * along - x, from.z + way.z * along - z) < wide && from.y + way.y * along < y + top - .25) return false;
      }
      caster.far = way.length() - .15;
      caster.set(from, way.normalize());
      return !caster.intersectObjects(things, false).length;
    },
  };
}
