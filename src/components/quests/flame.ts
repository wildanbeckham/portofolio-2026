import * as THREE from "three";
import { screenColor } from "@/components/quests/shine";

/**
 * A painted flame on one upright quad: it always faces the camera around its own axis, licks
 * upward with moving noise, and keeps clear color bands so it belongs next to low-poly stone.
 */
export type Flame = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> & { burn: (amount: number, time: number) => void };

export function createFlame(width: number, height: number, seed: number): Flame {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 }, amount: { value: 0 }, seed: { value: seed }, size: { value: new THREE.Vector2(width, height) },
      core: { value: screenColor("#fff3c4") }, middle: { value: screenColor("#ffb63d") }, edge: { value: screenColor("#ee5a1c") },
    },
    vertexShader: `uniform vec2 size; varying vec2 vUv;
      void main() {
        vUv = uv; vec4 foot = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vec3 side = normalize(cross(foot.xyz, up));
        gl_Position = projectionMatrix * vec4(foot.xyz + side * position.x * size.x + up * (position.y + .5) * size.y, 1.0);
      }`,
    fragmentShader: `varying vec2 vUv; uniform float time; uniform float amount; uniform float seed; uniform vec3 core; uniform vec3 middle; uniform vec3 edge;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + seed) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main() {
        vec2 p = vec2(vUv.x * 2.0 - 1.0, vUv.y / max(amount, .05));
        if (p.y > 1.0) discard;
        // Wind bends the tip far more than the foot.
        float lick = noise(vec2(p.x * 1.6, p.y * 2.2 - time * 2.6)) - .5;
        float fine = noise(vec2(p.x * 4.5 + 7.0, p.y * 4.4 - time * 4.2)) - .5;
        p.x += (lick * .75 + fine * .28) * p.y + sin(time * 1.7 + seed) * .1 * p.y * p.y;
        float body = .74 * pow(clamp(p.y * 5.0 + .28, 0.0, 1.0), .55) * pow(1.0 - p.y, .72) + fine * .1 * p.y;
        float inside = body - abs(p.x);
        float soft = fwidth(inside) * 1.4 + .012;
        float heat = clamp(inside / .5, 0.0, 1.0) * (1.0 - p.y * .75);
        vec3 color = mix(edge, middle, smoothstep(.08, .2, heat)); color = mix(color, core, smoothstep(.36, .52, heat));
        float alpha = smoothstep(-soft, soft, inside) * (1.0 - smoothstep(.72, 1.0, p.y) * .6);
        gl_FragColor = vec4(color, alpha * min(1.0, amount * 3.0));
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material) as unknown as Flame;
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 3;
  mesh.burn = (amount, time) => {
    mesh.visible = amount > .01;
    material.uniforms.amount.value = amount;
    material.uniforms.time.value = time + seed;
  };
  return mesh;
}
