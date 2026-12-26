import * as THREE from "three";

/** Light without lights: soft additive shapes that cost one quad each and fade out in the mist. */
type Kind = "halo" | "pool" | "shaft";
const quad = () => new THREE.PlaneGeometry(1, 1);

/** Colors in these shaders are screen colors, written down exactly as they should appear. */
export const screenColor = (color: string) => new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace);

const place: Record<Kind, string> = {
  // Faces the camera.
  halo: `vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * size; mv.z += lift;`,
  // Lies on the ground.
  pool: `vec4 mv = modelViewMatrix * vec4(position.x * size.x, 0.0, -position.y * size.y, 1.0);`,
  // Stands upright and turns around its own axis.
  shaft: `vec4 foot = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    vec3 side = normalize(cross(foot.xyz, up)); vec4 mv = vec4(foot.xyz + side * position.x * size.x + up * (position.y + .5) * size.y, 1.0);`,
};
const shape: Record<Kind, string> = {
  halo: `float r = length(p); alpha = pow(max(0.0, 1.0 - r), 2.4) + pow(max(0.0, 1.0 - r), 9.0) * .8;`,
  pool: `alpha = pow(max(0.0, 1.0 - length(p)), 1.8);`,
  // In bright daylight added light alone disappears, so a shaft also covers a little of what is behind it.
  shaft: `float beam = exp(-p.x * p.x * 7.0) * (.72 + .28 * sin(p.x * 9.0 + time * .8) * sin(p.x * 5.0 - time * .5)) + exp(-p.x * p.x * 90.0) * .5;
    alpha = beam * pow(1.0 - vUv.y, 1.2) * smoothstep(0.0, .04, vUv.y) * (1.0 - smoothstep(.75, 1.0, abs(p.x))); cover = .6;`,
};

export type Shine = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> & { setPower: (power: number) => void; tick: (time: number) => void };

export function createShine(kind: Kind, color: string, width: number, height = width): Shine {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tone: { value: screenColor(color) }, power: { value: 0 }, time: { value: 0 },
      size: { value: new THREE.Vector2(width, height) }, lift: { value: kind === "halo" ? width * .3 : 0 },
      near: { value: 1e4 }, far: { value: 1e5 },
    },
    vertexShader: `uniform vec2 size; uniform float lift; varying vec2 vUv; varying float vDepth;
      void main() { vUv = uv; ${place[kind]} vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 tone; uniform float power; uniform float time; uniform float near; uniform float far; varying vec2 vUv; varying float vDepth;
      void main() {
        vec2 p = vUv * 2.0 - 1.0; float alpha = 0.0; float cover = 0.0;
        ${shape[kind]}
        alpha *= power * (1.0 - smoothstep(near, far, vDepth) * .85);
        gl_FragColor = vec4(tone * alpha, alpha * cover);
      }`,
    transparent: kind !== "pool", depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(quad(), material) as Shine;
  mesh.frustumCulled = false;
  mesh.visible = false;
  // Light on the ground comes right after the ground itself, so it never lies on anybody's feet.
  mesh.renderOrder = kind === "pool" ? -1 : 3;
  mesh.onBeforeRender = (_renderer, scene) => {
    if (!(scene.fog instanceof THREE.Fog)) return;
    material.uniforms.near.value = scene.fog.near;
    material.uniforms.far.value = scene.fog.far;
  };
  mesh.setPower = (power) => { material.uniforms.power.value = power; mesh.visible = power > .002; };
  mesh.tick = (time) => { material.uniforms.time.value = time; };
  return mesh;
}
