import * as THREE from "three";
import { thinning } from "@/components/world-kit";

/** What is wide about a plant, in metres at scale 1: from which height to which, and how far from its middle. */
type Crown = {
  from: number;
  to: number;
  wide: number;
  /** Leaves hide everything behind them, so they also stay out of the middle of the picture. */
  dense?: boolean;
  /** The foot of the trunk always stays, because somebody might walk into it. */
  solid?: boolean;
};
type Outline = { left: number; right: number; low: number; high: number; far: number };

const outline = (): Outline => ({ left: 0, right: 0, low: 0, high: 0, far: 0 });
/** All of this is measured in the picture of a lens one metre away. */
const margin = .045;
const middle = .42;
/** How long it takes one of them to go, in seconds. */
const parting = .3;

/** How the wind bends a tree. */
export const swaying = `
    float windPhase = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .4;
    transformed.x += sin(windTime * 1.1 + windPhase) * position.y * position.y * .0045;
    transformed.z += cos(windTime * .8 + windPhase) * position.y * position.y * .003;`;

/** Trees and banners that would hide somebody from the camera step out of the picture, each as a whole. */
export function createThicket(time: { value: number }) {
  const stands: { crown: Crown; shown: THREE.InstancedBufferAttribute; matrices: ArrayLike<number>; gone: boolean[] }[] = [];
  const trunk = outline();
  const top = outline();
  const bodies = [outline(), outline()];
  let view: number[] = [];

  /** Where the picture shows something upright that stands at a place. */
  function trace(out: Outline, x: number, y: number, z: number, from: number, to: number, wide: number) {
    const across = view[0] * x + view[4] * y + view[8] * z + view[12];
    const up = view[1] * x + view[5] * y + view[9] * z + view[13];
    out.far = -(view[2] * x + view[6] * y + view[10] * z + view[14]);
    // Seen from above, the upper end is closer.
    const low = Math.max(out.far - from * view[6], .1);
    const high = Math.max(out.far - to * view[6], .1);
    out.left = (across - wide) * 2 / (low + high);
    out.right = (across + wide) * 2 / (low + high);
    out.low = (up + from * view[5]) / low;
    out.high = (up + to * view[5]) / high;
  }
  const covers = (a: Outline, b: Outline, room: number) => a.far < b.far + .3 && a.left < b.right + room && a.right > b.left - room && a.low < b.high + room && a.high > b.low - room;

  function hides({ from, to, wide, dense }: Crown, matrices: ArrayLike<number>, at: number, gone: boolean) {
    const x = matrices[at + 12];
    const y = matrices[at + 13];
    const z = matrices[at + 14];
    // Trees stand upright, so the second column is nothing but their height.
    const high = matrices[at + 5];
    const scale = Math.sqrt(matrices[at] ** 2 + matrices[at + 2] ** 2);
    const [visitor, other] = bodies;
    trace(top, x, y, z, from * high, to * high, wide * scale);
    // Leaves reach out toward the lens, so they also hide whoever stands under them with the trunk behind him.
    const near = dense ? top.far - Math.max(0, wide * scale - .3) : top.far;
    if (near > visitor.far + .3 && near > other.far + .3) return false;
    // Whatever towers right before the lens goes anyway. It comes back a little later than it went, so that nothing flickers.
    if (to > 3 && top.far < visitor.far * (gone ? .64 : .62)) return true;
    const room = gone ? margin * 1.6 : margin;
    if (dense && top.far < visitor.far - 1 && top.left < visitor.right + middle + room && top.right > visitor.left - middle - room) return true;
    trace(trunk, x, y, z, .9, Math.max(from * high, .9), .3 * scale);
    top.far = near;
    return covers(top, visitor, room) || covers(trunk, visitor, room) || covers(top, other, room) || covers(trunk, other, room);
  }

  return {
    /** For whatever is added here. `sway` moves it in the wind, with `windTime` as the clock. */
    material(sway: string, parameters: THREE.MeshStandardMaterialParameters = {}) {
      const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, ...parameters, ...thinning });
      material.onBeforeCompile = (shader, renderer) => {
        shader.uniforms.windTime = time;
        shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float windTime; attribute vec2 shown; varying vec3 vShown;").replace("#include <begin_vertex>", `#include <begin_vertex>
          vShown = vec3(shown, position.y);
          ${sway}`);
        // Where a pixel has only one sample it is there or it is not, in a fine pattern.
        const smooth = renderer.getContext().getContextAttributes()?.antialias;
        shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vShown;").replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
          float stays = mix(vShown.y, vShown.x, smoothstep(.45, .7, vShown.z));
          float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
          diffuseColor.a = ${smooth ? "stays < 1. ? stays + (grain - .5) * .25 : 1." : "step(grain, stays)"};
          if (diffuseColor.a < .125) discard;`);
      };
      material.customProgramCacheKey = () => sway;
      return material;
    },
    add(instances: THREE.InstancedMesh, crown: Crown) {
      const { count, geometry } = instances;
      const shown = new THREE.InstancedBufferAttribute(new Float32Array(count * 2).fill(1), 2);
      // Several stands may share one shape, but each has its own list of who is there.
      const own = new THREE.BufferGeometry();
      own.setIndex(geometry.index);
      Object.entries(geometry.attributes).forEach(([name, attribute]) => own.setAttribute(name, attribute));
      own.setAttribute("shown", shown);
      instances.geometry = own;
      stands.push({ crown, shown, matrices: instances.instanceMatrix.array, gone: Array.from({ length: count }, () => false) });
    },
    /** The first of the two is the visitor. Without `dt` everything takes its place at once. */
    update(camera: THREE.Camera, people: readonly [THREE.Vector3, THREE.Vector3], dt: number) {
      view = camera.matrixWorldInverse.elements;
      people.forEach(({ x, y, z }, i) => trace(bodies[i], x, y, z, .1, 1.95, .3));
      const step = dt ? dt / parting : 1;
      for (const { crown, shown, matrices, gone } of stands) {
        let changed = false;
        gone.forEach((was, i) => {
          gone[i] = hides(crown, matrices, i * 16, was);
          const now = shown.getX(i);
          const next = THREE.MathUtils.clamp(gone[i] ? 0 : 1, now - step, now + step);
          if (next === now) return;
          shown.setXY(i, next, crown.solid ? 1 : next);
          changed = true;
        });
        if (changed) shown.needsUpdate = true;
      }
    },
  };
}
