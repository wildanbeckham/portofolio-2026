import { mix, ramp } from "./math";
import type { Pose, Side } from "./pose";
import { isFree, type Scene } from "./scene";

/**
 * Sinking under wings instead of falling, as whoever carries hens does. There is time for it, so the legs run on in
 * the air and free arms flap along. Nobody has to say that somebody glides: anything else falls faster.
 */
export function createGlide() {
  let last = 0; let speed = 0;
  /** How long somebody has been sinking slower than anything falls. */
  let glided = 0;

  /** After air.ts has shaped the jump. `height` and `rising` are in adult metres. */
  return function glide(p: Pose, c: Scene, up: boolean, height: number, rising: number | undefined) {
    const now = rising ?? (c.dt > 1e-4 ? (height - last) / c.dt : 0);
    glided = up && now < -.05 && speed - now < 7.5 * c.dt ? glided + c.dt : 0;
    last = height; speed = now;
    if (!glided) return;
    const much = ramp(glided, .02, .4); const turn = c.time * 8.2;
    for (let i = 0; i < 2; i++) {
      const leg = p.legs[i]; const swing = Math.sin(turn + i * Math.PI); const late = Math.sin(turn + i * Math.PI - 1.3);
      leg.fore = mix(leg.fore, .24 + .42 * swing, much); leg.knee = mix(leg.knee, .72 - .42 * late, much);
      leg.out = mix(leg.out, .07, much); leg.point = mix(leg.point, .55 + .2 * late, much);
      if (!isFree(c, i as Side)) continue;
      const arm = p.arms[i];
      arm.fore = mix(arm.fore, .2 - .12 * swing, much); arm.out = mix(arm.out, 1.02 + .2 * Math.sin(turn * 1.5), much);
      arm.elbow = mix(arm.elbow, .5, much); arm.curl = mix(arm.curl, .12, much);
    }
    p.pitch += .06 * much; p.lean += .05 * Math.sin(turn * .5) * much;
  };
}
