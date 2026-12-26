import * as THREE from "three";

type Options = {
  /** How wide the pot is, and how high the steam still shows, in world units. */
  width: number; height: number;
  /** Color of the light it hangs in. */
  tone: string;
  strength: number;
};

/** Soft puffs that rise from something hot. One draw call, and only the clock moves them. */
export function createSteam(parent: THREE.Object3D, { width, height, tone, strength }: Options) {
  const puffs = 11;
  const geometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(2, 2);
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.attributes.position);
  geometry.setAttribute("seed", new THREE.InstancedBufferAttribute(Float32Array.from({ length: puffs }, (_, index) => index / puffs), 1));
  geometry.instanceCount = puffs;
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, width: { value: width }, height: { value: height }, strength: { value: strength }, drift: { value: new THREE.Vector2() }, tone: { value: new THREE.Color(tone) }, near: { value: 1e4 }, far: { value: 1e5 } },
    vertexShader: `attribute float seed; uniform float time; uniform float width; uniform float height; uniform vec2 drift; varying vec2 vUv; varying float vLife; varying float vSeed; varying float vDepth;
      void main() {
        vLife = fract(seed + time * (.13 + .05 * fract(seed * 7.3)));
        vSeed = seed; vUv = position.xy;
        float round = seed * 40.0 + floor(seed + time * (.13 + .05 * fract(seed * 7.3))) * 2.4;
        vec3 at = vec3(cos(round) * width * .3, vLife * height, sin(round) * width * .3);
        // The draught takes it: straight up first, then in slow curls.
        at.x += (sin(time * .7 + vLife * 4.0 + seed * 9.0) * .22 + .12) * vLife * vLife * height;
        at.xz += drift * vLife * (.6 + vLife);
        vec4 mv = modelViewMatrix * vec4(at, 1.0);
        mv.xy += position.xy * width * (.3 + vLife * .95);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float time; uniform float strength; uniform vec3 tone; uniform float near; uniform float far; varying vec2 vUv; varying float vLife; varying float vSeed; varying float vDepth;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float wisp = noise(vUv * 1.7 + vec2(vSeed * 31.0, -time * .5)) * .65 + noise(vUv * 3.6 + vec2(vSeed * 17.0, -time * .8)) * .35;
        float puff = (1.0 - smoothstep(.1, 1.0, length(vUv))) * smoothstep(.22, .75, wisp);
        float alpha = puff * smoothstep(0.0, .12, vLife) * pow(1.0 - vLife, 1.4) * strength * (1.0 - smoothstep(near, far, vDepth) * .85);
        if (alpha < .004) discard;
        gl_FragColor = vec4(tone, alpha);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.onBeforeRender = (_renderer, scene) => {
    if (!(scene.fog instanceof THREE.Fog)) return;
    material.uniforms.near.value = scene.fog.near;
    material.uniforms.far.value = scene.fog.far;
  };
  parent.add(mesh);
  return {
    mesh,
    update(time: number) { material.uniforms.time.value = time; },
    /** How much is left of it, from 0 to 1. */
    setHeat(heat: number) { material.uniforms.strength.value = strength * heat; mesh.visible = heat > .01; },
    /** Which way the air takes it, in units over its whole rise. */
    drift: material.uniforms.drift.value as THREE.Vector2,
    dispose() { geometry.dispose(); material.dispose(); },
  };
}
