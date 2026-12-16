import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Pieces shared by every map: geometry builders, the see-through tree material, and creature spacing. */
export type Point = { x: number; z: number };
export type Obstacle = Point & { r: number };
export type Toolkit = {
  scene: THREE.Scene;
  mesh: (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D) => THREE.Mesh;
  box: (w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D) => THREE.Mesh;
  material: (color: string, roughness?: number) => THREE.MeshStandardMaterial;
  glow: (color: string) => THREE.MeshBasicMaterial;
  /** Free ground for wanderers: land, trees and buildings, but not other creatures. */
  isFree: (x: number, z: number) => boolean;
  /** Where the player can be teleported; residents keep away from these. */
  landings: Point[];
};
export type LandOptions = { trails: Point[][]; clearings: Obstacle[] };

export const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function limb(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, sides = 5) {
  const direction = to.clone().sub(from);
  const geometry = new THREE.CylinderGeometry(r1, r0, direction.length(), sides, 1, true);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), direction.normalize()));
  const middle = from.clone().add(to).multiplyScalar(.5);
  return geometry.translate(middle.x, middle.y, middle.z);
}

export function paint(source: THREE.BufferGeometry, color: string, random: () => number) {
  const geometry = source.index ? source.toNonIndexed() : source;
  if (geometry !== source) source.dispose();
  geometry.deleteAttribute("uv");
  const base = new THREE.Color(color);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 3) {
    const shade = .82 + random() * .36;
    for (let j = 0; j < 3; j++) colors.set([base.r * shade, base.g * shade, base.b * shade], (i + j) * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function merge(parts: THREE.BufferGeometry[]) {
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return geometry;
}

/** Trees sway in the wind and open a dithered window so they never hide the player. */
export function createTreeMaterial(uniforms: { time: { value: number }; focus: { value: THREE.Vector3 } }) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = uniforms.time;
    shader.uniforms.focus = uniforms.focus;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float windTime;").replace("#include <begin_vertex>", `#include <begin_vertex>
      float windPhase = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .4;
      transformed.x += sin(windTime * 1.1 + windPhase) * position.y * position.y * .0045;
      transformed.z += cos(windTime * .8 + windPhase) * position.y * position.y * .003;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 focus;").replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
      vec3 seen = -vViewPosition;
      float gap = length(seen.xy / seen.z - focus.xy / focus.z);
      float behind = smoothstep(-.4, .4, focus.z + .9 - seen.z);
      float opacityHere = max(behind, smoothstep(.14, .34, gap)) * smoothstep(.48, .74, seen.z / focus.z);
      float dither = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
      if (opacityHere <= dither) discard;`);
  };
  return material;
}

export const turnTo = (from: number, to: number, amount: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;

export function createSpacing(creatures: { root: THREE.Object3D; radius: number }[], { isFree, landings }: Pick<Toolkit, "isFree" | "landings">) {
  /** Creatures block each other, but a step that moves away is always allowed so nobody gets stuck. */
  function isBlocked(x: number, z: number, from: THREE.Vector3, radius: number, self?: THREE.Object3D) {
    return creatures.some(({ root, radius: other }) => {
      if (root === self) return false;
      const next = Math.hypot(x - root.position.x, z - root.position.z);
      return next < radius + other && next < Math.hypot(from.x - root.position.x, from.z - root.position.z);
    });
  }
  function canRoam(x: number, z: number, root: THREE.Object3D, radius: number, player: THREE.Vector3) {
    const apart = Math.hypot(x - player.x, z - player.z);
    if (apart < radius + .6 && apart < Math.hypot(root.position.x - player.x, root.position.z - player.z)) return false;
    return isFree(x, z) && !landings.some((spot) => Math.hypot(x - spot.x, z - spot.z) < radius + .6) && !isBlocked(x, z, root.position, radius, root);
  }
  return { isBlocked, canRoam };
}

/**
 * Merge the rigid meshes inside each group into one mesh per material. Groups stay separate,
 * so joints still animate, while a figure made of dozens of parts needs only a few draw calls.
 */
export function bake(group: THREE.Object3D, moving: THREE.Object3D[] = []) {
  const batches = new Map<string, { material: THREE.Material; castShadow: boolean; parts: THREE.BufferGeometry[] }>();
  const spent: THREE.Mesh[] = [];
  function collect(node: THREE.Object3D, parentMatrix: THREE.Matrix4) {
    for (const child of [...node.children]) {
      if (moving.includes(child)) continue;
      if (!(child instanceof THREE.Mesh)) { bake(child, moving); continue; }
      child.updateMatrix();
      const matrix = parentMatrix.clone().multiply(child.matrix);
      const material = child.material as THREE.Material;
      const key = `${material.uuid}${child.castShadow}`;
      const part = (child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone()) as THREE.BufferGeometry;
      for (const name of Object.keys(part.attributes)) if (name !== "position" && name !== "normal") part.deleteAttribute(name);
      const batch = batches.get(key) ?? { material, castShadow: child.castShadow, parts: [] };
      batch.parts.push(part.applyMatrix4(matrix));
      batches.set(key, batch);
      spent.push(child);
      collect(child, matrix);
    }
  }
  collect(group, new THREE.Matrix4());
  for (const part of spent) { part.removeFromParent(); part.geometry.dispose(); }
  for (const { material, castShadow, parts } of batches.values()) {
    const merged = new THREE.Mesh(merge(parts), material);
    merged.castShadow = castShadow;
    merged.receiveShadow = true;
    group.add(merged);
  }
}
