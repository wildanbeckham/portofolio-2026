import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { merge, seeded } from "@/components/world-kit";

type Place = { x?: number; y?: number; z?: number; turn?: [number, number, number] };

/** Puts a thing together from painted parts and makes it one mesh, so fifty pieces cost one draw call. */
export function createWorkbench(seed: number, { height }: { height: number }) {
  const random = seeded(seed);
  const parts: THREE.BufferGeometry[] = [];
  const spot = new THREE.Object3D();
  function add(source: THREE.BufferGeometry, color: string, { x = 0, y = 0, z = 0, turn = [0, 0, 0] }: Place = {}, wear = .14) {
    spot.position.set(x, y, z);
    spot.rotation.set(...turn);
    spot.updateMatrix();
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    geometry.deleteAttribute("uv");
    geometry.applyMatrix4(spot.matrix);
    // Every piece has its own shade, and dirt gathers toward the ground.
    const base = new THREE.Color(color).multiplyScalar(1 - wear / 2 + random() * wear);
    const place = geometry.attributes.position;
    const colors = new Float32Array(place.count * 3);
    for (let i = 0; i < place.count; i++) {
      const light = .62 + .38 * THREE.MathUtils.smoothstep(place.getY(i), -.1, height * .55);
      colors.set([base.r * light, base.g * light, base.b * light], i * 3);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  return {
    random, add,
    /** A board or a beam, with its edges taken off. */
    board: (w: number, h: number, d: number, color: string, place?: Place, wear?: number) =>
      add(new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * .22), color, place, wear),
    rod: (length: number, radius: number, color: string, place?: Place, end = radius) => add(new THREE.CylinderGeometry(end, radius, length, 9), color, place),
    /** Turned or pressed: bowls, bottles, pots. Points of the outline as [radius, height]. */
    turned: (outline: [number, number][], color: string, place?: Place, sides = 18) => add(new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), sides), color, place),
    finish(parent: THREE.Object3D, material: THREE.Material) {
      const mesh = new THREE.Mesh(merge(parts), material);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    },
  };
}
