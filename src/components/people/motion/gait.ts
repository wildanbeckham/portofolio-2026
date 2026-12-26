import type { PersonSkeleton } from "@/components/people/skeleton";
import { clamp, createDecay, createFollower, follow, hold, mix, ramp, setDecay, turnWave } from "./math";
import type { Pose } from "./pose";
import { heaviness, type Style } from "./style";

export type Gait = ReturnType<typeof createGait>;

/**
 * How someone walks and runs at the present speed. One cycle is two steps: phase 0 is the left heel
 * touching down, .5 the right. Lengths are metres for an adult; the numbers follow measured human gait,
 * with steps a little shorter and quicker than life so they read from a distance.
 */
export function createGait(person: PersonSkeleton, style: Style) {
  const decay = createDecay();
  const pace = createFollower();
  const gait = {
    phase: 0,
    /** Counts how often the cycle was set to another point instead of rolling on: after a landing, or at the first step. */
    skips: 0,
    /** 0 standing to 1 walking, and 0 walking to 1 running. */
    move: 0, run: 0,
    /** Speed in adult terms, smoothed. */
    pace: 0,
    /** World units covered per cycle, cycles per second, and how much a limp rushes this part of the cycle. */
    stride: 1, rate: 0, hurry: 1,
    /** Part of a cycle each foot stays down, and how far ahead of the hips it lands. */
    duty: .62, front: .3, travel: .8,
    /** Half the distance between the two tracks. */
    width: .1,
    /** Foot roll: toes up at the heel strike, heel up when it leaves. On the way: heel kick, clearance, folded shin. */
    strike: 0, off: 0, kick: 0, clear: 0, fold: 0,
    /** The bounce of the pelvis, kept apart from the pose because it is not part of any transition. */
    bobX: 0, bobY: 0, bobZ: 0,
    reset() { hold(pace, 0); gait.move = gait.run = gait.pace = 0; },
    update(dt: number, speed: number, scale: number) {
      // Legs decide how far a step carries: a child takes more steps than a tall captain at the same speed.
      const size = Math.sqrt(person.unit * scale * mix(1, person.build.legs, .9));
      const v = follow(pace, speed / size, setDecay(decay, 11, 1, dt));
      gait.pace = v;
      gait.move = ramp(v, .04, .42);
      const run = gait.run = ramp(v, 1.55, 2.4);
      const heavy = heaviness(style);
      const lively = clamp(style.energy, .4, 1.6) - 1;
      const slow = Math.max(v, .12);
      const walkStride = 1.21 * Math.pow(slow, .52);
      const runStride = slow * (.745 - .024 * slow);
      gait.stride = mix(walkStride, runStride, run) * style.stride * size * size * (1 - .1 * heavy) * (1 - .12 * style.limp) * (1 - .15 * style.hunch);
      gait.duty = mix(clamp(.66 - .035 * slow, .58, .68) + .02 * heavy, mix(.4, .31, clamp((slow - 2) / 2)), run);
      gait.travel = gait.duty * gait.stride;
      gait.front = gait.travel * mix(.41, .28, run);
      gait.width = mix(mix(.092, .06, clamp(v / 1.1)), .032, run) + .05 * heavy + .15 * style.belly + .05 * Math.max(person.build.hips - 1, 0);
      gait.strike = mix(-.12 - .165 * Math.min(v, 1.5), -.07, run) * (1 - .5 * clamp(heavy));
      gait.off = mix(.52 + .38 * Math.min(v, 1.5), 1.1, run);
      const fast = clamp((slow - 2) / 2);
      gait.kick = mix(.18 + .22 * lively, mix(.5, .95, fast), run);
      // A child picks up its feet, the weary hardly do.
      gait.clear = mix((.012 + .01 * v) * (1 + lively), .055, run);
      gait.fold = mix(0, mix(.08, .23, fast), run);
      gait.rate = speed / gait.stride;
      gait.hurry = 1 + .42 * style.limp * turnWave(gait.phase - .82);
    },
    /** What the rest of the body does about those steps. */
    pose(p: Pose) {
      const { phase, run } = gait;
      // Whoever hovers has no steps to answer to.
      const move = gait.move * (1 - clamp(style.floats));
      const w = move * (1 - run);
      const r = move * run;
      const v = Math.min(gait.pace, 1.6);
      const heavy = heaviness(style);
      const brisk = .35 + .5 * v;
      const sway = style.sway * style.sway * (1 + .5 * heavy) * (1 + 1.5 * style.belly);
      const lively = clamp(style.energy, .4, 1.6) - 1;
      // Highest over the standing leg when walking, highest in the air when running.
      gait.bobY = w * (-.01 - .012 * brisk + (.008 + .011 * brisk) * (1 + 1.1 * lively) * turnWave(2 * (phase - .3)))
        + r * (-.052 + .036 * turnWave(2 * (phase - .405)));
      gait.bobX = (w * .021 * sway + r * .008) * turnWave(phase - .3);
      gait.bobZ = w * .008 * turnWave(2 * (phase - .08));
      // A bad right leg is hurried over: the body dips onto it and gets off again as soon as it can.
      const hurt = style.limp * w * Math.max(0, turnWave(phase - .78));
      gait.bobY -= .045 * hurt;
      p.lean += .16 * hurt;
      p.bend += .05 * style.limp * w;
      const side = turnWave(phase - .17);
      const stride = turnWave(phase - .01);
      p.pitch += w * (.03 + .02 * v) + r * .105;
      p.yaw += -stride * (w * .075 * brisk * 1.3 + r * .11);
      p.roll += side * (w * .062 * sway + r * .045);
      // The chest turns against the hips and the head cancels what is left.
      p.bend += w * .01 + r * .085;
      p.twist += stride * (w * .15 * brisk * 1.2 + r * .3);
      p.lean += -side * (w * .058 * sway + r * .05) + turnWave(phase - .3) * heavy * .06 * move;
      p.follow *= 1 - .3 * move;
      p.nod += w * (.012 + .06 * Math.max(lively, 0)) * turnWave(2 * (phase - .16)) + r * .03;
      for (let i = 0; i < 2; i++) {
        const limb = p.arms[i];
        // An arm swings with the opposite leg; the forearm drags behind and the hand behind that.
        const at = phase - (i ? 0 : .5);
        const swing = turnWave(at - .02);
        const drag = turnWave(at - .1);
        const reach = style.armSwing * (1 - .25 * heavy) * (1 + .6 * lively) * (1 - .3 * style.hunch);
        const walkSwing = w * reach * .31 * Math.pow(v, .7);
        limb.fore += walkSwing * swing + w * .03 + r * (reach * .62 * swing - .16);
        limb.elbow += w * (.04 + .2 * reach * v * (.5 + .5 * drag)) + r * (1.22 + .2 * drag);
        limb.out += w * .02 + r * (.1 - .05 * swing);
        limb.turn += w * .05 * swing + r * (.17 + .14 * swing);
        limb.wrist += w * .1 * turnWave(at - .2) + r * .05 * turnWave(at - .15);
        limb.roll += r * (.1 - .3);
        limb.curl += w * .06 + r * .52;
        limb.thumb += r * .5;
        limb.push += .05 * swing * (w + r);
      }
    },
  };
  return gait;
}
