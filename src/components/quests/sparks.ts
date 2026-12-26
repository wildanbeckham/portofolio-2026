import * as THREE from "three";
import { screenColor } from "@/components/quests/shine";

/**
 * One pool of particles for every quest: embers, droplets, petals and glitter. The shader moves
 * them, so a burst is a single small upload and nothing is ever created while playing.
 */
const capacity = 640;
const shapes = { glow: 0, petal: 1, star: 2, drop: 3 };

export type Burst = {
  at: THREE.Vector3;
  count: number;
  colors: readonly THREE.Color[];
  shape?: keyof typeof shapes;
  /** Units per second away from the center, and extra speed straight up. */
  speed?: number;
  lift?: number;
  /** Pulls down when positive; embers float with a negative value. */
  gravity?: number;
  life?: number;
  size?: number;
  /** Particles start anywhere within this distance. */
  radius?: number;
  /** Spread the starting moments over this many seconds. */
  stagger?: number;
};
export type Sparks = ReturnType<typeof createSparks>;
export const palette = (...colors: string[]) => colors.map(screenColor);

export function createSparks(scene: THREE.Scene, still: () => boolean) {
  const geometry = new THREE.BufferGeometry();
  const attribute = (name: string, size: number) => {
    const value = new THREE.BufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, value);
    return value;
  };
  const position = attribute("position", 3);
  const velocity = attribute("velocity", 3);
  const tone = attribute("tone", 3);
  // Birth, life, size, shape.
  const traits = attribute("traits", 4);
  const gravity = attribute("gravity", 1);
  const all = [position, velocity, tone, traits, gravity];
  const uniforms = { time: { value: 0 }, pointScale: { value: 800 }, near: { value: 1e4 }, far: { value: 1e5 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    // Premultiplied: the same draw call can add light (glow, star) or cover what is behind (petal, drop).
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec3 velocity; attribute vec3 tone; attribute vec4 traits; attribute float gravity;
      uniform float time; uniform float pointScale; varying vec3 vTone; varying float vAge; varying float vShape; varying float vSeed; varying float vDepth;
      void main() {
        float age = time - traits.x;
        vAge = age / max(traits.y, .001); vTone = tone; vShape = traits.w; vSeed = fract(position.x * 17.3 + position.z * 9.1 + velocity.x * 3.7);
        // Air slows everything down a little, petals most of all.
        float drag = traits.w > .5 && traits.w < 1.5 ? 2.2 : .7;
        vec3 p = position + velocity * (1.0 - exp(-drag * age)) / drag;
        float fall = traits.w > .5 && traits.w < 1.5 ? age + exp(-2.2 * age) / 2.2 - .4545 : age * age * .5;
        p.y -= gravity * fall;
        if (gravity > 0.0) p.y = max(p.y, traits.w > 2.5 ? -.12 : .05);
        float sway = traits.w < 1.5 ? .12 : 0.0;
        p.xz += vec2(sin(age * 3.1 + vSeed * 40.0), cos(age * 2.6 + vSeed * 60.0)) * sway * min(age, 1.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = traits.z * pointScale / vDepth;
        if (age < 0.0 || vAge >= 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `varying vec3 vTone; varying float vAge; varying float vShape; varying float vSeed; varying float vDepth; uniform float time; uniform float near; uniform float far;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p); float fade = smoothstep(0.0, .08, vAge) * (1.0 - smoothstep(.55, 1.0, vAge));
        float haze = 1.0 - smoothstep(near, far, vDepth) * .85; float alpha; float cover = 0.0; vec3 color = vTone;
        if (vShape < .5) { alpha = pow(max(0.0, 1.0 - r), 1.7); color = mix(vTone, vec3(1.0, .97, .85), (1.0 - smoothstep(0.0, .45, r)) * .8); alpha *= 1.2; }
        else if (vShape < 1.5) {
          float a = time * (1.5 + vSeed * 2.0) + vSeed * 30.0; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p; q.y /= .35 + .6 * abs(sin(a * .7 + vSeed * 9.0));
          float tip = length(q * vec2(1.0 + q.y * .35, .82)); alpha = 1.0 - smoothstep(.62, .78, tip); color *= .82 + .3 * smoothstep(-.6, .7, q.y); cover = 1.0;
        } else if (vShape < 2.5) {
          float twinkle = .55 + .45 * sin(time * 9.0 + vSeed * 50.0); vec2 q = abs(p);
          alpha = (exp(-q.x * 16.0) * exp(-q.y * 2.6) + exp(-q.y * 16.0) * exp(-q.x * 2.6)) * twinkle * (1.0 - smoothstep(.7, 1.0, r)) * 1.5 + pow(max(0.0, 1.0 - r * 2.4), 2.0);
          color = mix(vTone, vec3(1.0), .35);
        } else { alpha = 1.0 - smoothstep(.55, .8, r); color = mix(vTone, vec3(1.0), 1.0 - smoothstep(.1, .45, length(p - vec2(-.25, -.3)))); cover = .75; }
        alpha *= fade * haze;
        gl_FragColor = vec4(color * alpha, alpha * cover);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  points.visible = false;
  const buffer = new THREE.Vector2();
  points.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getDrawingBufferSize(buffer);
    uniforms.pointScale.value = buffer.y * camera.projectionMatrix.elements[5] * .5;
    if (!(scene.fog instanceof THREE.Fog)) return;
    uniforms.near.value = scene.fog.near;
    uniforms.far.value = scene.fog.far;
  };
  scene.add(points);

  // Born long ago, so the unused rest of the pool stays invisible.
  for (let i = 0; i < capacity; i++) traits.setX(i, -1e5);
  let next = 0;
  let clock = 0;
  let quiet = 0;

  return {
    burst({ at, count, colors, shape = "glow", speed = 1, lift = 0, gravity: pull = 0, life = 1, size = .12, radius = .05, stagger = 0 }: Burst) {
      if (still()) return;
      const from = next;
      for (let i = 0; i < count; i++) {
        const turn = Math.random() * Math.PI * 2;
        const rise = Math.random() * 1.4 - .4;
        const flat = Math.sqrt(Math.max(0, 1 - rise * rise));
        const reach = Math.sqrt(Math.random()) * radius;
        const push = speed * (.45 + Math.random() * .75);
        const color = colors[Math.floor(Math.random() * colors.length)];
        position.setXYZ(next, at.x + Math.cos(turn) * reach, at.y + (Math.random() - .5) * radius, at.z + Math.sin(turn) * reach);
        velocity.setXYZ(next, Math.cos(turn) * flat * push, rise * push + lift * (.6 + Math.random() * .6), Math.sin(turn) * flat * push);
        tone.setXYZ(next, color.r, color.g, color.b);
        traits.setXYZW(next, clock + Math.random() * stagger, life * (.6 + Math.random() * .5), size * (.6 + Math.random() * .8), shapes[shape]);
        gravity.setX(next, pull * (.8 + Math.random() * .4));
        next = (next + 1) % capacity;
      }
      const wrapped = from + count > capacity;
      for (const value of all) {
        value.addUpdateRange(wrapped ? 0 : from * value.itemSize, (wrapped ? capacity : count) * value.itemSize);
        value.needsUpdate = true;
      }
      quiet = Math.max(quiet, clock + stagger + life * 1.1);
      points.visible = true;
    },
    update(dt: number) {
      clock += dt;
      uniforms.time.value = clock;
      if (clock > quiet) points.visible = false;
    },
    dispose() { geometry.dispose(); material.dispose(); points.removeFromParent(); },
  };
}
