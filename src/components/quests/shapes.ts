import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** One slice through a soft shape: where it sits, how wide and how tall it is, and its color. */
export type Slice = { at: [number, number, number]; w: number; h?: number; color?: string };

const forward = new THREE.Vector3(0, 0, 1);

/** Skin stretched over slices along a path, for everything that grew instead of being built. */
export function loft(slices: Slice[], sides = 12, smoothness = 3) {
  const path = new THREE.CatmullRomCurve3(slices.map(({ at }) => new THREE.Vector3(...at)));
  const count = (slices.length - 1) * smoothness;
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const turn = new THREE.Quaternion();
  const point = new THREE.Vector3();
  const tones = slices.map(({ color: tone }) => new THREE.Color(tone ?? "#ffffff"));
  const tone = new THREE.Color();
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const along = t * (slices.length - 1);
    const from = Math.min(Math.floor(along), slices.length - 2);
    const mix = along - from;
    const soft = THREE.MathUtils.smoothstep(mix, 0, 1);
    const [a, b] = [slices[from], slices[from + 1]];
    const w = THREE.MathUtils.lerp(a.w, b.w, soft);
    const h = THREE.MathUtils.lerp(a.h ?? a.w, b.h ?? b.w, soft);
    tone.lerpColors(tones[from], tones[from + 1], mix);
    const center = path.getPoint(t);
    turn.setFromUnitVectors(forward, path.getTangent(t));
    for (let side = 0; side < sides; side++) {
      const angle = side / sides * Math.PI * 2;
      point.set(Math.cos(angle) * w, Math.sin(angle) * h, 0).applyQuaternion(turn).add(center);
      position.push(point.x, point.y, point.z);
      color.push(tone.r, tone.g, tone.b);
      if (i === count) continue;
      const next = (side + 1) % sides;
      const row = i * sides;
      index.push(row + side, row + next, row + sides + side, row + next, row + sides + next, row + sides + side);
    }
  }
  // Close both ends.
  for (const [ring, flip] of [[0, true], [count, false]] as const) for (let side = 1; side < sides - 1; side++) {
    const row = ring * sides;
    index.push(row, row + (flip ? side + 1 : side), row + (flip ? side : side + 1));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Give any shape one color, so differently colored parts can share a mesh. */
export function tint(geometry: THREE.BufferGeometry, color: string, shade?: (x: number, y: number, z: number) => number) {
  const { position } = geometry.attributes;
  const base = new THREE.Color(color);
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const light = shade ? shade(position.getX(i), position.getY(i), position.getZ(i)) : 1;
    colors.set([base.r * light, base.g * light, base.b * light], i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** Merge colored parts into one shape. Accepts indexed and plain geometry side by side. */
export function join(parts: THREE.BufferGeometry[]) {
  const plain = parts.map((part) => {
    const geometry = part.index ? part.toNonIndexed() : part;
    if (geometry !== part) part.dispose();
    for (const name of Object.keys(geometry.attributes)) if (!["position", "normal", "color"].includes(name)) geometry.deleteAttribute(name);
    return geometry.attributes.color ? geometry : tint(geometry, "#ffffff");
  });
  const merged = mergeGeometries(plain);
  plain.forEach((part) => part.dispose());
  return merged;
}

/** Where a body bends, with everything beyond that hanging on it. */
export function joint(to: THREE.Object3D, x = 0, y = 0, z = 0) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  to.add(group);
  return group;
}
/** Puts shapes of one material on a joint, as one mesh. What glows throws no shadow, so it is not `solid`. */
export function wear(to: THREE.Object3D, parts: THREE.BufferGeometry[], material: THREE.Material, solid = true) {
  const mesh = new THREE.Mesh(join(parts), material);
  mesh.castShadow = mesh.receiveShadow = solid;
  to.add(mesh);
  return mesh;
}

/** Smooth, colored by its shapes. Matte like everything else in this world unless told otherwise. */
export const softMaterial = (roughness = .75) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, side: THREE.DoubleSide });

/** Light a shape from above and age it a little, so one color becomes a coat. */
export function groom(geometry: THREE.BufferGeometry, under: string, dapple = 0) {
  const { position, normal, color } = geometry.attributes;
  const [tone, low] = [new THREE.Color(), new THREE.Color(under)];
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    tone.fromBufferAttribute(color as THREE.BufferAttribute, i).lerp(low, THREE.MathUtils.smoothstep(-normal.getY(i), -.1, .95) * .85);
    const spots = Math.sin(x * 23 + z * 9) * Math.sin(y * 27 + x * 6) * Math.sin(z * 25 - y * 8);
    tone.multiplyScalar(1 + spots * dapple).toArray(color.array, i * 3);
  }
  return geometry;
}
/** A lock of hair that ends in a point. */
export const strand = (points: [number, number, number][], width: number, color: string, flat = .55) => loft(points.map((at, i): Slice => {
  const t = i / (points.length - 1);
  const w = width * (i === 0 ? .75 : 1.08 - t * t) + .003;
  return { at, w, h: w * flat, color };
}), 7, 3);
export const ball = (radius: number, color: string, [x, y, z]: number[], [sx, sy, sz] = [1, 1, 1]) => tint(new THREE.SphereGeometry(radius, 14, 10).scale(sx, sy, sz).translate(x, y, z), color);
