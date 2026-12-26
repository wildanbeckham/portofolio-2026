import * as THREE from "three";
import { join, tint } from "@/components/quests/shapes";
import { seeded } from "@/components/world-kit";

/** A china bowl with a red ring: noodles, broth, four meatballs and something green. Its foot stands on y = 0. */
export function serveBakso() {
  const random = seeded(8);
  const turned = (outline: [number, number][], color: string) => tint(new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), 26), color);
  const ring = (radius: number, y: number, thick: number) => tint(new THREE.TorusGeometry(radius, thick, 5, 30).rotateX(Math.PI / 2).translate(0, y, 0), "#a4392c");
  const parts = [
    turned([[.001, .006], [.043, 0], [.047, .004], [.046, .014], [.078, .038], [.099, .078], [.0985, .083], [.094, .081], [.076, .044], [.04, .024], [.001, .02]], "#f1ecdd"),
    ring(.0935, .066, .0026), ring(.0965, .0725, .0014),
    tint(new THREE.CircleGeometry(.0885, 26).rotateX(-Math.PI / 2).translate(0, .066, 0), "#c08f4b"),
  ];
  for (let i = 0; i < 15; i++) {
    const angle = random() * 6.3;
    const far = random() * .04;
    parts.push(tint(new THREE.TorusGeometry(.018 + random() * .022, .0033, 4, 14, 2 + random() * 3).rotateX(Math.PI / 2 + (random() - .5) * .5).rotateY(random() * 6).translate(Math.cos(angle) * far, .066 + random() * .005, Math.sin(angle) * far), i % 3 ? "#e6bd5e" : "#f0ead8"));
  }
  for (const [x, z, r] of [[.036, .018, .0235], [-.012, .044, .0215], [-.038, -.004, .0245], [.01, -.034, .022]]) parts.push(tint(new THREE.SphereGeometry(r, 14, 10).translate(x, .074, z), "#9b7f6c", (_x, y) => .75 + (y - .06) * 9));
  for (let i = 0; i < 16; i++) parts.push(tint(new THREE.CylinderGeometry(.0045, .0045, .0035, 7).rotateX((random() - .5) * .8).translate((random() - .5) * .12, .0735 + random() * .004, (random() - .5) * .12), i % 3 ? "#6fae49" : "#b3d47e"));
  return join(parts);
}
