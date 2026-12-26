import * as THREE from "three";
import type { Own } from "@/components/quests/stage";

/** The golden signs of this world: "!" is news, "?" is waiting for an answer. Round, solid and outlined. */
function exclamation() {
  const outline = [[.001, .19], [.03, .2], [.046, .225], [.062, .36], [.088, .52], [.1, .6], [.094, .665], [.066, .71], [.03, .728], [.001, .732]];
  return [new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), 20), new THREE.SphereGeometry(.07, 18, 12).translate(0, .07, 0)];
}
function question() {
  const path = new THREE.CatmullRomCurve3([[-.165, .545], [-.13, .665], [0, .725], [.135, .66], [.155, .53], [.06, .42], [.005, .335], [0, .215]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const radius = .054;
  return [
    new THREE.TubeGeometry(path, 40, radius, 12),
    new THREE.SphereGeometry(radius, 12, 8).translate(-.165, .545, 0),
    new THREE.SphereGeometry(radius, 12, 8).translate(0, .215, 0),
    new THREE.SphereGeometry(.07, 18, 12).translate(0, .07, 0),
  ];
}

export type SignMaker = ReturnType<typeof createSignMaker>;

export function createSignMaker(own: Own) {
  // Signs stay bright in the mist: they are for the visitor, not part of the weather.
  const gold = own(new THREE.MeshStandardMaterial({ color: "#ffc63f", emissive: "#d98a12", emissiveIntensity: .75, roughness: .32, metalness: .1, fog: false }));
  const rim = own(new THREE.MeshBasicMaterial({ color: "#4a2a08", side: THREE.BackSide, fog: false }));
  rim.onBeforeCompile = (shader) => { shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position + normal * .024;"); };
  const shapes = { news: exclamation(), back: question() };
  return (kind: keyof typeof shapes) => {
    const sign = new THREE.Group();
    for (const geometry of shapes[kind]) sign.add(new THREE.Mesh(geometry, gold), new THREE.Mesh(geometry, rim));
    return sign;
  };
}
