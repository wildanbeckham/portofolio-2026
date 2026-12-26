import type { Gait } from "./gait";
import { clamp, createDecay, createFollower, follow, hold, mix, ramp, setDecay } from "./math";
import type { Pose, Side } from "./pose";
import { isFree, type Scene } from "./scene";
import type { Style } from "./style";

export type Air = ReturnType<typeof createAir>;

/** Everything off the ground: hovering, jumping, falling, and taking the weight again on landing. */
export function createAir(style: Style, gait: Gait) {
  const decay = createDecay();
  const squash = createFollower();
  let lead: Side = 0;
  let leap = 0;
  let vertical = 0; let fastest = 1; let last = 0;

  const air = {
    /** True while the root itself has left the ground. */
    up: false,
    reset() { air.up = false; hold(squash, 0); last = 0; },
    /** `height` and `rising` are in adult metres. */
    update(dt: number, height: number, rising: number | undefined, moving: boolean) {
      const speed = rising ?? (dt > 1e-4 ? (height - last) / dt : 0);
      last = height;
      const up = height > .012 || (rising ?? 0) > .5;
      if (up && !air.up) {
        // The leg that is swinging forward leads the leap.
        lead = gait.phase > .5 ? 0 : 1;
        leap = moving ? clamp(.45 + .55 * gait.run) : 0;
        fastest = Math.max(speed, 2.5);
      } else if (!up && air.up) air.land(-Math.min(vertical, -1));
      air.up = up;
      vertical = speed;
      follow(squash, 0, setDecay(decay, 10, .72, dt));
    },
    /** Take up a fall with knees, hips and back. */
    land(speed: number) {
      squash.speed -= speed * mix(.66, .36, gait.run);
    },
    /** Hovering: the ground is only a memory and the feet trail after the body. */
    float(p: Pose, c: Scene) {
      const amount = clamp(style.floats);
      if (!amount) return;
      const { time } = c;
      p.lift += amount * (.15 + .035 * Math.sin(time * 1.25 + style.phase));
      p.x += .02 * c.noise(4) * amount;
      p.pitch += .08 * c.move * amount;
      p.bend += (.05 + .06 * c.move) * amount;
      for (let i = 0; i < 2; i++) {
        const leg = p.legs[i];
        const lag = Math.sin(time * 1.25 + style.phase - 1.1 - i * .7);
        leg.fore = .1 + .05 * lag - .27 * c.move - (i ? .1 : 0);
        leg.out = .02;
        leg.knee = .26 + .08 * lag + (i ? .16 : 0) - .04 * c.move;
        leg.point = .85 + .05 * lag;
        const arm = p.arms[i];
        if (!isFree(c, i as Side)) continue;
        arm.out += .07 * amount; arm.fore += (.06 * lag - .16 * c.move) * amount; arm.elbow += .12 * amount;
      }
    },
    /** Shape a jump from how fast it still rises, so any jump height works. */
    jump(p: Pose, c: Scene) {
      const sink = squash.value;
      if (Math.abs(sink) > 1e-4) {
        p.y += Math.max(sink, -.3);
        p.bend -= sink * 1.6; p.pitch -= sink * 1.5; p.z += sink * .35; p.nod += sink * .8;
        for (let i = 0; i < 2; i++) if (isFree(c, i as Side)) { p.arms[i].out -= sink * 1.3; p.arms[i].fore += sink * 1.5; p.arms[i].elbow -= sink * 2.4; }
      }
      if (!air.up) return;
      // 1 at the start, 0 at the highest point, -1 on the way back down.
      const rise = clamp(vertical / fastest, -1, 1);
      const push = ramp(rise, .55, 1);
      const reach = ramp(-rise, .25, .95);
      const top = 1 - push - reach;
      p.y += .01 - .02 * top;
      p.bend += .1 * top + .1 * reach + .06 * leap;
      p.pitch += .05 * push + .06 * leap;
      p.nod += .1 * reach;
      for (let i = 0; i < 2; i++) {
        const leg = p.legs[i];
        const ahead = i === lead;
        // Both legs together for a hop on the spot, a long scissor step for a leap at speed.
        const hopFore = (ahead ? .24 : -.08) * push + (ahead ? .92 : .42) * top + (ahead ? .36 : .24) * reach;
        const hopKnee = (ahead ? .5 : .14) * push + (ahead ? 1.25 : 1.05) * top + (ahead ? .42 : .36) * reach;
        const leapFore = ahead ? .8 * push + 1.02 * top + .62 * reach : -.5 * push - .42 * top - .05 * reach;
        const leapKnee = ahead ? .95 * push + .85 * top + .42 * reach : .25 * push + .85 * top + .95 * reach;
        leg.fore = mix(hopFore, leapFore, leap);
        leg.knee = mix(hopKnee, leapKnee, leap);
        leg.out = .06; leg.point = ahead || leap < .5 ? .75 * push + .4 * top - .06 * reach : .8 * push + .7 * top + .5 * reach;
        if (!isFree(c, i as Side)) continue;
        const arm = p.arms[i];
        // Arms fly up with the push and balance on the way down; in a leap they counter the legs.
        const swing = mix(1.15 * push + (ahead ? .35 : .85) * top + .2 * reach, ahead ? -.75 : .8, leap);
        arm.fore = swing; arm.out = .22 + .42 * top + .85 * reach - .15 * leap;
        arm.elbow = mix(.95 * push + .8 * top + .5 * reach, 1.05, leap); arm.turn = .15; arm.reach = 0; arm.aim = 0;
        arm.curl = .35;
      }
    },
  };
  return air;
}
