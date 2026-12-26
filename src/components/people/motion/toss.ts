import type * as THREE from "three";
import { mix, rotate, unrotate } from "./math";
import { HEAD, type Rig } from "./rig";

/** Seconds something thrown is in the air. */
export const flight = .58;
/** So that is how high it goes. */
const rise = 4.9 * flight * flight;
const v = new Float64Array(3);

/** A bowl on an open hand, or on its way from there into the mouth. */
export function createToss(rig: Rig) {
  const from = new Float64Array(3);
  /** `place` is measured from the fist, by the turn of the bowl, which stands `up` metres above it. `gone` is 0 in the hand and 1 in the mouth. */
  return function toss(place: THREE.Vector3, fist: Float64Array, turn: Float64Array, up: number, gone: number) {
    const { unit, world, at } = rig;
    place.set(0, up * unit, 0);
    if (!gone) {
      rotate(v, 0, turn, 0, 0, place.y, 0);
      for (let k = 0; k < 3; k++) from[k] = fist[k] + v[k];
      return;
    }
    rotate(v, 0, world, HEAD * 4, 0, -.03 * unit, .1 * unit);
    for (let k = 0; k < 3; k++) v[k] = mix(from[k], at[HEAD * 3 + k] + v[k], gone) - fist[k];
    v[1] += rise * gone * (1 - gone);
    unrotate(v, 0, turn, 0, v[0], v[1], v[2]);
    place.set(v[0], v[1], v[2]);
  };
}
