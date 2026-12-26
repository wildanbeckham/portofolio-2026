import * as THREE from "three";
import type { MapId } from "@/data/maps";
import { sound } from "@/components/sound";
import { petalTones } from "@/components/quests/flora";
import { screenColor } from "@/components/quests/shine";
import { clamp01, flat, type StoryStage } from "@/components/quests/stage";

/**
 * The whole map celebrates for a few seconds once its last story is told. In the swamp fireflies
 * rise around the visitor and swirl off to the altar; in the meadow a storm of petals blows through.
 */
export function createCelebration(map: MapId, { kit, life, visitor, own, still }: StoryStage) {
  const isMeadow = map === "meadow";
  const count = isMeadow ? 620 : 420;
  const seconds = isMeadow ? 9 : 10;
  const seeds = new Float32Array(count * 4).map(() => Math.random());
  const tones = new Float32Array(count * 3);
  const palette = (isMeadow ? petalTones : ["#ffe27a", "#d9ff7d", "#8dffc0", "#ffc861"]).map(screenColor);
  for (let i = 0; i < count; i++) palette[i % palette.length].toArray(tones, i * 3);
  const geometry = own(new THREE.BufferGeometry());
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
  geometry.setAttribute("tone", new THREE.BufferAttribute(tones, 3));
  const uniforms = { time: { value: 0 }, amount: { value: 0 }, center: { value: new THREE.Vector3() }, pointScale: { value: 800 } };
  const material = own(new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 seed; attribute vec3 tone; uniform float time; uniform float amount; uniform vec3 center; uniform float pointScale;
      varying vec3 vTone; varying float vSeed; varying float vShow; varying float vTurn;
      void main() {
        vTone = tone; vSeed = seed.w; vTurn = time * (1.4 + seed.x * 2.2) + seed.y * 40.0;
        vec3 p;
        ${isMeadow ? `
        // Blown along on a strong wind, each on its own height, coming round again.
        float run = time * (3.2 + seed.w * 2.4);
        p.x = mod(seed.x * 30.0 + run, 30.0) - 15.0; p.z = mod(seed.z * 24.0 - run * .35, 24.0) - 12.0;
        p.y = .3 + seed.y * 5.6 + sin(time * 2.1 + seed.x * 30.0 + p.x * .35) * .6; p.xz += vec2(sin(vTurn * .7), cos(vTurn * .6)) * .35;
        vShow = smoothstep(0.0, .12, amount * 1.3 - seed.w * .3) * (1.0 - smoothstep(11.0, 15.0, abs(p.x))) * (1.0 - smoothstep(9.0, 12.0, abs(p.z)));
        float size = .15 + seed.w * .1;` : `
        // Three arms of a rising spiral that keeps turning.
        float climb = fract(seed.y + time * (.07 + seed.w * .05)); float arm = floor(seed.x * 3.0) * 2.0944;
        float angle = arm + climb * 7.5 + time * 1.15 + (seed.z - .5) * .9; float radius = (.7 + 2.5 * sin(climb * 2.6 + .35)) * (.75 + seed.w * .5);
        p = vec3(cos(angle) * radius, .15 + climb * 5.4 + sin(time * 2.0 + seed.x * 20.0) * .12, sin(angle) * radius);
        vShow = smoothstep(0.0, .1, amount * 1.3 - seed.w * .3) * smoothstep(0.0, .1, climb) * (1.0 - smoothstep(.78, 1.0, climb)) * (.55 + .45 * sin(time * 6.0 + seed.z * 50.0));
        float size = .16 + seed.w * .14;`}
        vec4 mv = modelViewMatrix * vec4(p + center, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * pointScale / -mv.z;
        if (vShow < .01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `varying vec3 vTone; varying float vSeed; varying float vShow; varying float vTurn;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0; ${isMeadow ? `
        vec2 q = mat2(cos(vTurn), -sin(vTurn), sin(vTurn), cos(vTurn)) * p; q.y /= .3 + .65 * abs(sin(vTurn * .7 + vSeed * 9.0));
        float alpha = (1.0 - smoothstep(.62, .8, length(q * vec2(1.0 + q.y * .35, .82)))) * vShow;
        gl_FragColor = vec4(vTone * (.84 + .28 * smoothstep(-.6, .7, q.y)) * alpha, alpha);` : `
        float r = length(p); float alpha = (pow(max(0.0, 1.0 - r), 2.2) * .9 + 1.0 - smoothstep(.08, .26, r)) * vShow;
        gl_FragColor = vec4(mix(vTone, vec3(1.0, 1.0, .9), (1.0 - smoothstep(0.0, .3, r)) * .7) * alpha, 0.0);`}
      }`,
  }));
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  points.visible = false;
  const buffer = new THREE.Vector2();
  points.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getDrawingBufferSize(buffer);
    uniforms.pointScale.value = buffer.y * camera.projectionMatrix.elements[5] * .5;
  };
  kit.scene.add(points);

  let left = 0;
  let wave = 0;
  const altar = new THREE.Vector3();

  return {
    start() {
      left = seconds + 1.4;
      wave = 0;
      uniforms.center.value.copy(visitor.position).setY(0);
    },
    stop() { left = 0; points.visible = false; },
    update(time: number, dt: number) {
      if (left <= 0) return;
      const before = left;
      left -= dt;
      const run = seconds - left;
      // A breath after the thanks, so the giver's own moment is not talked over.
      if (before > seconds && left <= seconds) sound.play("finale");
      if (run < 0) return;
      // Everyone around joins in, nearest first, and does it again.
      if (wave < 3 && run > wave * 2.1) {
        wave++;
        for (const who of life.residents) if (flat(who.root.position, visitor.position) < 16) who.cheer();
      }
      points.visible = left > 0 && !still();
      if (!points.visible) return;
      uniforms.time.value = time;
      uniforms.amount.value = Math.min(clamp01(run / 1.6), clamp01(left / 2.2));
      if (isMeadow) uniforms.center.value.copy(visitor.position).setY(0);
      else if (run > 2.6) uniforms.center.value.lerp(altar, Math.min(1, dt * .9));
    },
  };
}
