import * as THREE from "three";
import { thinning } from "@/components/world-kit";
import type { Look, Surface } from "./read";
import { EDGE } from "./unpack";
import { fragmentHead, fragmentParts, grainSize, surfaceLimit, vertexBody, vertexHead, vertexNormal } from "./shader";

const kinds: Surface["kind"][] = ["skin", "eye", "hair", "cloth", "leather", "metal", "stone", "wood", "glow"];
let seed = 7;
const grain = Uint8Array.from({ length: grainSize ** 3 }, () => (seed = seed * 48271 % 0x7fffffff) / 0x800000);

/**
 * Two materials from one shader dress a whole person: each vertex knows which surface it belongs to. The second
 * is for hair, which thins out by covering fewer samples of a pixel. That needs no sorting, but a body drawn the
 * same way would let single samples of what lies behind through the edges of its triangles.
 */
export function createClayMaterials({ header, bump, color }: { header: { surfaces: Surface[]; look: Look }; bump?: ImageBitmap; color?: ImageBitmap }, renderer: THREE.WebGLRenderer, head: THREE.Vector3) {
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4), smooth = renderer.getContext().getContextAttributes()?.antialias;
  // The shader decodes colour itself, because the same picture also carries light and strands.
  const [paint, relief] = [color, bump].map((image) => {
    const map = new THREE.Texture(image);
    map.flipY = false;
    map.anisotropy = anisotropy;
    map.needsUpdate = true;
    return map;
  });
  const noise = new THREE.Data3DTexture(grain, grainSize, grainSize, grainSize);
  Object.assign(noise, { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, needsUpdate: true });
  const surfaces = Array.from({ length: surfaceLimit }, (_, i) => {
    const s = header.surfaces[i];
    // Roughness below zero marks a sheet; the inside of anything else stays dark. The last number is how coarse cloth is woven, or how often the trim of a stepped plate repeats.
    // Wood needs the way its fibres run instead, and light its strength.
    return s ? new THREE.Vector4(kinds.indexOf(s.kind), s.open ? -s.rough : s.rough, ...s.fibre ?? [s.metal, s.strength ?? s.weave ?? (s.trim?.every ? s.trim.every / s.trim.wide : 0)]) : new THREE.Vector4();
  });
  // Edging: its colour, and its width in metres, negative for lace.
  const trims = surfaces.map((_, i) => {
    const trim = header.surfaces[i]?.trim, { r, g, b } = new THREE.Color(trim?.color ?? 0);
    return new THREE.Vector4(r, g, b, trim ? trim.wide * (trim.lace ? -1 : 1) : 0);
  });
  const { eyes = "#3b2314", hair = ["#0b0908", "#30241e"], shine = 0, ghost } = header.look;
  const { color: cold = "#7fd8cc", from = .52, to = .06, solid = .86, glow = 1 } = ghost ?? {}, chill = new THREE.Color(cold);
  const uniforms = {
    surfaces: { value: surfaces }, trims: { value: trims }, clayGrain: { value: noise },
    iris: { value: new THREE.Color(eyes) }, skull: { value: head },
    hairTones: { value: hair.map((tone) => new THREE.Color(tone)) },
    clayThin: { value: smooth ? .12 : .5 }, // without several samples a pixel there is hair or there is none
    clayHere: { value: 1 }, clayWorld: { value: 1 }, clayTime: { value: 0 }, clayShine: { value: shine },
    veilSpan: { value: new THREE.Vector2(from, to) }, veil: { value: new THREE.Vector4(chill.r, chill.g, chill.b, solid) }, veilGlow: { value: glow },
  };
  // The body, its hair, and for a ghost both once more for depth alone.
  const materials = [false, true, ...ghost ? [false, true] : []].map((strands, i) => {
    // Locks of hair and sheets of cloth have no lining, so both sides are drawn, and both cast shadows.
    const material = new THREE.MeshStandardMaterial({ map: paint, normalMap: relief, roughness: 1, metalness: 1, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide });
    if (strands) material.defines = { ...material.defines, STRANDS: "" };
    if (ghost) {
      const veil = i > 1;
      material.defines = { ...material.defines, GHOST: "", ...veil && { VEIL: "" } };
      // Depth lies a hair's breadth deeper, so that rounding never hides the second pass.
      Object.assign(material, { transparent: true, forceSinglePass: true, depthWrite: veil, colorWrite: !veil, polygonOffset: veil, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    } else if (strands) {
      Object.assign(material, thinning);
    }
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${vertexHead}`)
        .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n${vertexNormal}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>\n${vertexBody(EDGE)}`);
      let source = shader.fragmentShader.replace("#include <common>", `#include <common>\n${fragmentHead}`);
      for (const [name, change] of Object.entries(fragmentParts)) source = source.replace(`#include <${name}>`, () => change(`#include <${name}>`));
      shader.fragmentShader = source;
    };
    material.customProgramCacheKey = () => "clay";
    return material;
  });
  // For the shadow map, set exactly as three will set it, so that its shader can be built beforehand. Three would also
  // switch it between body and hair in every frame; both are solid here, so that is not allowed to happen.
  const shade = new THREE.MeshDepthMaterial({ map: paint, side: THREE.DoubleSide });
  Object.defineProperty(shade, "alphaTest", { get: () => 0, set() {} });
  return {
    materials,
    /** To be handed to the graphics card one by one, before the first drawing would do it all at once. */
    pictures: [paint, relief],
    shade,
    /** From 0, not to be seen yet, to 1. */
    appear(here: number) { uniforms.clayHere.value = here; },
    /** At night there is hardly a sky left to mirror. */
    setNight(night: boolean) { uniforms.clayWorld.value = night ? .3 : 1; },
    /** For what flickers and drifts by itself. */
    tick(dt: number) { uniforms.clayTime.value = (uniforms.clayTime.value + Math.min(dt, .1)) % 3600; },
    dispose() {
      for (const material of [...materials, shade]) material.dispose();
      noise.dispose();
      for (const map of [paint, relief]) { map.dispose(); (map.image as ImageBitmap | null)?.close(); }
    },
  };
}
