import * as THREE from "three";
import { bake, type Obstacle, type Point, type Toolkit } from "@/components/world-kit";

type Colors = { low: string; high: string; energy: string; glow: number };
type Paint = Record<"dark" | "pale" | "accent", THREE.Material>;

/** Keeps a portal turning, in the world as well as in a portrait of it. */
export function animatePortal(root: THREE.Object3D) {
  const surface = root.getObjectByName("vortex") as THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  const orbit = root.getObjectByName("orbit")!;
  const beacon = root.getObjectByName("beacon")!;
  return (time: number, active = false) => {
    surface.material.uniforms.time.value = time;
    surface.material.uniforms.strength.value = active ? 1 : 0;
    orbit.rotation.z = -time * .32;
    orbit.scale.setScalar((active ? 1.06 : 1) + Math.sin(time * 2) * .018);
    beacon.rotation.y = time;
    beacon.position.y = 3 + Math.sin(time * 2) * .12;
  };
}

const swirl = (low: string, high: string) => new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 }, strength: { value: 0 }, low: { value: new THREE.Color().setStyle(low, THREE.LinearSRGBColorSpace) }, high: { value: new THREE.Color().setStyle(high, THREE.LinearSRGBColorSpace) } },
  vertexShader: `varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `varying vec2 vUv; uniform float time; uniform float strength; uniform vec3 low; uniform vec3 high;
    void main() {
      vec2 p = (vUv - 0.5) * 2.0;
      float r = length(p);
      float angle = atan(p.y, p.x);
      float spiral = pow(0.5 + 0.5 * sin(angle * 3.0 + r * 19.0 - time * 2.2), 3.0);
      float ripple = 0.5 + 0.5 * sin(r * 32.0 - time * 3.0);
      float rim = smoothstep(0.65, 0.98, r);
      vec3 color = mix(low, high, spiral * 0.65 + rim * 0.35);
      float alpha = (0.4 + spiral * 0.28 + rim * 0.22 + ripple * 0.06 + strength * 0.08) * (1.0 - smoothstep(0.94, 1.0, r));
      gl_FragColor = vec4(color, alpha);
    }`,
  transparent: true, side: THREE.DoubleSide, depthWrite: false,
});

/** The open gates of a map: two posts and an arch, the vortex between them, and a light in front of each. Null where a station is something else. */
export function createPortals({ scene, mesh, box, glow }: Pick<Toolkit, "scene" | "mesh" | "box" | "glow">, stations: readonly (Point & { kind: string })[], colors: Colors, { dark, pale, accent }: Paint) {
  /** The bright lines of a gate. */
  const energy = glow(colors.energy);
  const materials: THREE.Material[] = [];
  const obstacles: Obstacle[] = [];
  /** Nobody bumps into a swirl, but a close camera should not look through it. */
  const curtains: Obstacle[] = [];
  const gates = stations.map((station, index) => {
    if (station.kind !== "portal") return null;
    const root = new THREE.Group();
    root.position.set(station.x, 0, station.z);
    scene.add(root);
    obstacles.push(...[-.96, .96].map((side) => ({ x: station.x + side, z: station.z, r: .35 })));
    curtains.push({ x: station.x, z: station.z, r: .95 });
    mesh(new THREE.CylinderGeometry(1.05, 1.15, .17, 24), dark, 0, .06, 0, root);
    box(.26, 1.6, .4, pale, -.96, .85, 0, root);
    box(.26, 1.6, .4, pale, .96, .85, 0, root);
    const arch = mesh(new THREE.TorusGeometry(.96, .14, 8, 24, Math.PI), pale, 0, 1.65, 0, root);
    arch.castShadow = false;
    const ring = mesh(new THREE.TorusGeometry(.82, .045, 6, 40), energy, 0, 1.25, 0, root);
    ring.scale.y = 1.35;
    // Each one swirls on its own.
    const surfaceMaterial = swirl(colors.low, colors.high);
    materials.push(surfaceMaterial);
    const surface = mesh(new THREE.CircleGeometry(.8, 40), surfaceMaterial, 0, 1.25, .015, root);
    surface.name = "vortex";
    surface.scale.y = 1.35;
    surface.castShadow = false;
    const ellipse = new THREE.Group();
    ellipse.position.set(0, 1.25, .08);
    ellipse.scale.y = 1.35;
    root.add(ellipse);
    const orbit = new THREE.Group();
    orbit.name = "orbit";
    ellipse.add(orbit);
    for (let i = 0; i < 3; i++) {
      const arc = mesh(new THREE.TorusGeometry(.72 - i * .12, .012, 4, 32, Math.PI * 1.15), energy, 0, 0, i * .02, orbit);
      arc.rotation.z = i * Math.PI * .7;
    }
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      mesh(new THREE.OctahedronGeometry(i % 3 ? .027 : .045), energy, Math.cos(a) * .9, Math.sin(a) * .9, Math.sin(a * 3) * .13, orbit);
    }
    const light = new THREE.PointLight(colors.energy, colors.glow, 9, 1.8);
    light.position.set(station.x, 1.5, station.z + .9);
    scene.add(light);
    const beacon = mesh(new THREE.OctahedronGeometry(.16, 0), accent, 0, 3, 0, root);
    beacon.name = "beacon";
    bake(root, [surface, beacon]);
    return { root, orbit, update: animatePortal(root), index };
  });
  return { gates, obstacles, curtains, materials };
}
