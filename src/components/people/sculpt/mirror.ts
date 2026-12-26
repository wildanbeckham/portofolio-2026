import * as THREE from "three";

/**
 * What people mirror, as a formula: pale sky, a bright window of light high in front, a dark line of trees and
 * the ground they stand on. Steel has something to show, eyes catch a spark, and there is no cube map to paint and blur
 * first, which cost half a second on the main thread. The tints come from the lights of the scene, so
 * armour takes on the gold of the meadow or the green of the swamp by itself.
 *
 * Blurring is part of the formula. A hard edge blurred is a soft step, and a round light blurred is a wider,
 * weaker round light, so everything is blurred exactly as far as a highlight of that roughness is wide.
 */
const lights: { at: [number, number, number]; sharp: number; color: [number, number, number]; sun?: boolean }[] = [
  { at: [-.55, .62, .56], sharp: 26, color: [5.4, 5, 4.5], sun: true }, { at: [.75, .3, .6], sharp: 9, color: [.75, .84, .95] },
  { at: [.35, .45, -.82], sharp: 14, color: [2.2, 2.3, 2.5] }, { at: [-.9, .12, -.4], sharp: 10, color: [.9, .86, .74] },
];
const number = (v: number) => (Number.isInteger(v) ? `${v}.` : `${v}`);
const vector = (v: readonly number[]) => `vec3(${v.map(number).join(", ")})`;

export const mirror = /* glsl */`
uniform float clayWorld;
/** Where a blurred edge at 0 lets through how much. */
float clayStep(float x, float wide) { return .5 + .5 * x / sqrt(x * x + wide * wide); }
/** The colour of a light without its strength. */
vec3 clayTint(vec3 c) { return c / max(max(c.r, max(c.g, c.b)), 1e-4); }
/** Light from a direction in the world, as a surface of this roughness gathers it. */
vec3 claySky(vec3 d, float rough) {
  vec3 above = vec3(.93, .97, 1.), below = vec3(1., .9, .66), sun = vec3(1., .96, .9);
#if NUM_HEMI_LIGHTS > 0
  above = mix(vec3(.93, .97, 1.), clayTint(hemisphereLights[0].skyColor), .45);
  below = mix(vec3(1.), clayTint(hemisphereLights[0].groundColor), .7);
#endif
#if NUM_DIR_LIGHTS > 0
  sun = mix(clayTint(directionalLights[0].color), vec3(1.), .35);
#endif
  float a = max(rough * rough, .004), wide = .03 + 1.1 * a, lobe = .5 / (a * a);
  // Treetops are not level. Where the picture is blurred this goes unnoticed, on clean steel it is what makes it a reflection.
  float trees = .07 + .035 * sin(d.x * 7. + 1.7) * cos(d.z * 6. + .6) * (1. - smoothstep(.1, .5, rough));
  vec3 ground = below * (.2 + .14 * max(-d.y, 0.)), sky = above * mix(.92, .4, smoothstep(-.1, .95, d.y));
  vec3 color = mix(mix(ground, vec3(.09, .1, .085) * above, clayStep(d.y + .05, wide)), sky, clayStep(d.y - trees, wide));
${lights.map(({ at, sharp, color, sun }) => `  { float k = lobe / (lobe + ${number(sharp)}); color += ${vector(color)} * ${sun ? "sun" : "above"} * k * exp((dot(d, ${vector(new THREE.Vector3(...at).normalize().toArray().map((v) => +v.toFixed(4)))}) - 1.) * ${number(sharp)} * k); }`).join("\n")}
  return color * clayWorld;
}`;
