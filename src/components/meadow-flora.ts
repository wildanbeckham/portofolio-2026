import * as THREE from "three";
import { limb, merge, paint, seeded, v } from "@/components/world-kit";

/** Petals, heart, how many petals, how wide and how tall. */
export const wildflowers = [
  ["#ff8a1f", "#7a3c12", 7, .15, .46], ["#ffd02e", "#b5701a", 6, .12, .36], ["#e0301e", "#2a1612", 5, .15, .5],
  ["#f7f1dd", "#e0a526", 8, .12, .34], ["#e8488f", "#f3c14a", 6, .13, .44], ["#8f62c9", "#f1cf5c", 5, .11, .4],
] as const;

/** One clump of tapered, curved blades with upward normals for soft, painterly light. */
export function grassClump(seed: number, blades: number, spread: number) {
  const random = seeded(seed);
  const positions: number[] = [];
  const colors: number[] = [];
  const root = new THREE.Color("#59611f");
  const middle = new THREE.Color("#8f9535");
  const tip = new THREE.Color("#d8c963");
  for (let i = 0; i < blades; i++) {
    const a = random() * Math.PI * 2;
    const facing = random() * Math.PI;
    const x = Math.cos(a) * spread * Math.sqrt(random());
    const z = Math.sin(a) * spread * Math.sqrt(random());
    const h = .32 + random() * .34;
    const lean = .06 + random() * .2;
    const w = .022 + random() * .014;
    const [cx, cz, lx, lz] = [Math.cos(facing) * w, Math.sin(facing) * w, Math.cos(a) * lean, Math.sin(a) * lean];
    const mid = [x + lx * .3, h * .55, z + lz * .3];
    const quad = [[x - cx, 0, z - cz], [x + cx, 0, z + cz], [mid[0] + cx * .8, mid[1], mid[2] + cz * .8], [mid[0] - cx * .8, mid[1], mid[2] - cz * .8], [x + lx, h, z + lz]];
    for (const index of [0, 1, 2, 0, 2, 3, 3, 2, 4]) {
      positions.push(...quad[index]);
      const color = index < 2 ? root : index < 4 ? middle : tip;
      colors.push(color.r, color.g, color.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(positions.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

export function flower(petal: string, heart: string, petals: number, size: number, height: number, seed: number) {
  const random = seeded(seed);
  const parts: THREE.BufferGeometry[] = [paint(limb(v(0, 0, 0), v(.02, height, 0), .012, .008, 3), "#66752c", random)];
  for (let i = 0; i < petals; i++) {
    const leaf = new THREE.CircleGeometry(size * .48, 3).scale(.75, 1, 1).translate(0, size * .55, 0).rotateX(-Math.PI / 2 + .45).rotateY(i / petals * Math.PI * 2).translate(.02, height, 0);
    parts.push(paint(leaf, petal, random));
  }
  parts.push(paint(new THREE.OctahedronGeometry(size * .28).translate(.02, height + .015, 0), heart, random));
  const geometry = merge(parts);
  const normal = geometry.attributes.normal;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  return geometry;
}

/** Keep the upward normals on both faces, otherwise half of every clump turns black. */
export function lightFromAbove(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
}
