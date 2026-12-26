import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { join } from "@/components/quests/shapes";

const steps = 20;

/** Says whether something was drawn since the last time it was asked. What nobody sees need not move its wings. */
export function watched(mesh: THREE.Mesh) {
  let seen = true;
  mesh.onBeforeRender = mesh.onBeforeShadow = () => { seen = true; };
  return () => { const was = seen; seen = false; return was; };
}

/** The shape of something with wings, in one piece: whatever lies near x = 0 is its body. A whole flock can share it. */
export const winged = (parts: THREE.BufferGeometry[]) => mergeVertices(join(parts));

/** Brings such a shape to life. Its wings reach `span` to both sides, and bend like a drawn bow instead of swinging like a door. */
export function createFlyer(parent: THREE.Object3D, material: THREE.Material, shape: THREE.BufferGeometry, span: number) {
  const geometry = shape.clone();
  const { position, normal } = geometry.attributes;
  const [bent, turned] = [position.array, normal.array];
  const [rest, facing] = [shape.attributes.position.array, shape.attributes.normal.array];
  const mesh = new THREE.Mesh(geometry, material);
  parent.add(mesh);
  const isSeen = watched(mesh);
  /** For every step on the way out: how far, how high, and the cosine and sine of how steep it is there. */
  const path = new Float32Array((steps + 2) * 4);
  return {
    mesh,
    /** `slope` says how steeply a wing climbs at a place between the body (0) and its tip (1), in radians. */
    bend(slope: (out: number) => number) {
      if (!isSeen()) return;
      let [along, up] = [0, 0];
      for (let i = 0; i <= steps + 1; i++) {
        const angle = slope(Math.min(1, i / steps));
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        path.set([along, up, cos, sin], i * 4);
        along += cos * span / steps;
        up += sin * span / steps;
      }
      // Plain arrays and no trigonometry in here: a flock has thousands of points to move in every frame.
      for (let i = 0; i < bent.length; i += 3) {
        const side = rest[i] < 0 ? -1 : 1;
        const at = Math.min(steps, Math.abs(rest[i]) / span * steps);
        const here = Math.floor(at) * 4;
        const mix = at - Math.floor(at);
        const cos = path[here + 2] + (path[here + 6] - path[here + 2]) * mix;
        const sin = path[here + 3] + (path[here + 7] - path[here + 3]) * mix;
        bent[i] = side * (path[here] + (path[here + 4] - path[here]) * mix - sin * rest[i + 1]);
        bent[i + 1] = path[here + 1] + (path[here + 5] - path[here + 1]) * mix + cos * rest[i + 1];
        turned[i] = facing[i] * cos - side * facing[i + 1] * sin;
        turned[i + 1] = side * facing[i] * sin + facing[i + 1] * cos;
      }
      position.needsUpdate = normal.needsUpdate = true;
    },
  };
}
