import { clamp, createDecay, createFollower, follow, hold, mix, ramp, setDecay, TAU } from "./math";
import type { Gait } from "./gait";
import type { Pose } from "./pose";
import { heaviness, type Style } from "./style";
import type { Track } from "./track";

export type Stand = ReturnType<typeof createStand>;

/** Everything a body does while it does nothing: breathe, sway, and shift its weight from leg to leg. */
export function createStand(style: Style, track: Track, gait: Gait, random: () => number) {
  const decay = createDecay();
  const weight = createFollower();
  const curve = createFollower();
  const seeds = Array.from({ length: 8 }, () => random() * TAU);
  /** Small habits that make two people with the same style stand differently. */
  const lead = random() < .5 ? 0 : 1;
  const open = random();
  let goal = random() < .5 ? -.8 : .8;
  /** 1 while the leading foot has nothing to carry and rests a little further out. */
  let idle = 0;
  let wait = 1 + random() * 4;
  let breath = random();
  hold(weight, goal);

  const stand = {
    /** Which leg carries: -1 right, 1 left. */
    weight: goal,
    /** 0 rested, 1 out of breath after a long run. */
    tired: 0,
    /** Slow wandering between -1 and 1, different on every channel. */
    noise(time: number, channel: number) {
      const a = seeds[channel % 8];
      return Math.sin(time * (.61 + channel * .047) + a) * .6 + Math.sin(time * (1.37 + channel * .081) + a * 2.3) * .4;
    },
    /** No curve is left to lean into. */
    reset() { hold(curve, 0); },
    /** `busy` keeps the weight where it is, so nobody shuffles in the middle of a performance. */
    update(dt: number, busy: boolean) {
      if (!busy) wait -= dt * mix(.7, 1.2, clamp(style.energy - .3));
      if (wait <= 0) {
        // Mostly from one leg to the other, now and then evenly on both.
        goal = random() < .16 ? (random() - .5) * .3 : -Math.sign(goal || 1) * (.55 + random() * .45);
        wait = 3 + random() * 5.5;
      }
      stand.weight = follow(weight, goal, setDecay(decay, mix(3.4, 2.4, clamp(heaviness(style))), 1, dt));
      // The foot steps back under the body just before the weight returns to it.
      const side = lead ? -1 : 1;
      idle = goal * side < -.3 && stand.weight * side < -.25 ? 1 : 0;
      const effort = gait.run;
      // Turning on the run means leaning into the curve, like a rider: gradually, and no longer than the curve lasts.
      follow(curve, clamp(gait.pace * track.spin / 9.8 * .85, -.22, .22) * ramp(gait.move), setDecay(decay, 14, 1, dt));
      stand.tired += (effort - stand.tired) * (1 - Math.exp(-dt / (effort > stand.tired ? 6 : 9)));
      breath = (breath + dt * mix(.21, .52, stand.tired)) % 1;
    },
    pose(p: Pose, time: number) {
      const still = 1 - gait.move;
      const { hunch, sway, belly } = style;
      const heavy = heaviness(style);
      // In through the nose, out a little slower.
      const air = .5 - .5 * Math.cos(TAU * Math.pow(breath, .82));
      const deep = 1 + 1.7 * stand.tired;
      p.y = .002 - .02 * hunch - .025 * heavy + .0015 * air;
      // Age rounds the upper back and lets the pelvis sink; a belly pulls the shoulders back to keep the balance.
      p.bend = .02 + .2 * hunch - .75 * belly - .014 * air * deep;
      p.round = .56 * hunch;
      p.pitch = .015 - .1 * hunch;
      p.nod = .02 + .01 * air * deep - .02 * hunch;
      p.follow = .12 + .22 * hunch;
      for (let i = 0; i < 2; i++) {
        const limb = p.arms[i];
        const foot = p.feet[i];
        limb.shrug = (.02 * air - .008) * deep;
        limb.push = .22 * hunch;
        limb.out += .012 * air * deep + .16 * heavy + belly;
        // Arms hang straight down from shoulders that have come forward.
        limb.fore += .56 * hunch - .5 * belly + .03 * stand.noise(time, i) * still - track.lagZ * 1.6;
        limb.elbow += .03 * stand.noise(time, i + 2) * still + .15 * hunch + Math.max(0, -track.lagZ) * 1.5;
        foot.x = .098 + .05 * heavy + .2 * belly + .012 * open + (i === lead ? .022 * idle : 0);
        foot.z = i === lead ? .005 + .055 * idle : -.045;
        foot.yaw = (i === lead ? .1 + .1 * idle : .2) + .1 * open + belly;
      }
      const w = stand.weight * still;
      const sideways = sway * (1 + .3 * heavy);
      p.x = (.036 * w + .003 * stand.noise(time, 4)) * sideways;
      p.z = .004 * stand.noise(time, 5) * still - .01 - .03 * hunch;
      p.roll = .068 * w * sideways;
      p.yaw = .05 * w + .008 * stand.noise(time, 6) * still;
      p.lean = -.104 * w * sideways;
      p.twist = -.055 * w;
      p.tilt = .022 * w + .012 * stand.noise(time, 7) * still;
      const pull = curve.value;
      p.roll -= pull * .6;
      p.lean -= pull * .55;
      p.x += pull * .1;
      p.tilt -= pull * .3;
    },
  };
  return stand;
}
