import { holdNeck } from "./acts-craft";
import { bump, clamp, mix, ramp, TAU } from "./math";
import { elbowTo, grasp, handTo, reachTo, tipsTo, type Pose, type Side } from "./pose";
import { freeHand, handOnHip, holding, isFree, takeArm, type Scene } from "./scene";
import { isPole } from "./style";

/**
 * Life while nothing happens. Two layers: how somebody stands for a while (arms down, a hand on the hip, arms crossed ...) and,
 * rarely, one small thing that people do without noticing. Everybody has favourites of their own, given by the seed.
 */

/** Something small that takes `long` seconds. `hands`: 1 needs a free hand, 2 needs both. */
type Habit = { long: number; hands: 0 | 1 | 2; /** Whether it can be done while listening. */ quiet: boolean; /** Goes where a lute would be in the way. */ front?: true; /** Goes where the brim of a hat is. */ bare?: true; /** Goes to the face, where a hand of stone would sink in. */ face?: true; act(p: Pose, c: Scene, t: number, side: Side, s: 1 | -1): void };
/** With the face turned toward the hand that comes up to it, the wrist would end in the shoulder: it comes back to the front first. */
const toFront = (p: Pose, c: Scene, s: 1 | -1) => { p.attend *= .2 / Math.max(s * Math.atan2(c.target[0], c.target[2]), .2); };
/** In and out again within the time of a habit. */
const hold = (t: number, long: number, soft = .35) => ramp(t, 0, soft) * (1 - ramp(t, long - soft, long));

export const habits: Habit[] = [
  // Scratch a cheek.
  { long: 1.9, hands: 1, quiet: true, face: true, act(p, c, t, side, s) {
    const rub = Math.sin(t * 27) * bump(t, .3, 1.6);
    tipsTo(takeArm(p, side), "head", .047, 1.564 + .009 * rub, .072 + .004 * rub, -.53, .8, -.27, -.3, -.3, -.8, .34 + .06 * rub);
    p.tilt += s * .07; p.nod += .04; p.squint = .2; toFront(p, c, s);
  } },
  // Rub the nose with a knuckle.
  { long: 1.3, hands: 1, quiet: true, face: true, act(p, c, t, side, s) {
    tipsTo(takeArm(p, side), "head", .004 + .008 * Math.sin(t * 19), 1.592, .128, -.7, .5, -.45, -.4, -.5, -.8, .7);
    p.nod += .07; p.squint = .4; toFront(p, c, s);
  } },
  // The back of the head.
  { long: 2.2, hands: 1, quiet: true, bare: true, act(p, c, t, side, s) {
    const rub = Math.sin(t * 23) * bump(t, .4, 1.9);
    const limb = takeArm(p, side);
    tipsTo(limb, "head", .035 + .006 * rub, 1.655 + .012 * rub, -.088, -.62, .2, -.6, -.2, -.9, -.1, .4 + .08 * rub);
    elbowTo(limb, .95, .35, .2); limb.shrug = .06;
    p.nod += .12; p.tilt += s * .06;
  } },
  // Wipe the brow with the back of the wrist, from the middle outwards.
  { long: 1.8, hands: 1, quiet: false, bare: true, act(p, c, t, side, s) {
    const limb = takeArm(p, side); const over = ramp(t, .35, 1.25);
    elbowTo(reachTo(limb, "head", mix(-.03, .115, over), 1.69 - .012 * over, mix(.15, .115, over)), 1, .1, .25);
    handTo(limb, -.95, .12, -.1, .05, -.75, .65); grasp(limb, .5, .3); limb.shrug = .05;
    p.nod += .1; p.turn += s * mix(-.1, .06, over); p.squint = .55;
  } },
  // Roll the shoulders that carried too much.
  { long: 2.5, hands: 0, quiet: false, act(p, c, t, side) {
    const turn = TAU * t / 1.15; const much = hold(t, 2.5);
    for (const i of [0, 1] as const) { const amount = much * (i === side ? 1 : .45); p.arms[i].shrug += .1 * amount * (.5 - .5 * Math.cos(turn)); p.arms[i].push -= .12 * amount * Math.sin(turn); p.arms[i].out += .05 * amount; }
    p.bend -= .05 * much; p.nod += .03 * much;
  } },
  // Ease a stiff neck, one side and then the other.
  { long: 3.4, hands: 0, quiet: false, act(p, c, t, side, s) {
    const over = bump(t, .1, 1.8) - bump(t, 1.6, 3.3);
    p.tilt += s * .3 * over; p.nod += .1 * Math.abs(over); p.arms[side].shrug -= .02; p.squint = .35 * Math.abs(over); p.attend *= .4;
  } },
  // What does the sky say?
  { long: 3.6, hands: 0, quiet: false, act(p, c, t, side, s) {
    const up = hold(t, 3.6, .7);
    p.nod -= .5 * up; p.turn += s * (.24 + .16 * Math.sin(t * 1.1)) * up; p.bend -= .05 * up; p.squint = .22 * up; p.jaw = .08 * up; p.attend *= 1 - up;
  } },
  // A yawn behind a polite hand.
  { long: 3.1, hands: 1, quiet: false, face: true, act(p, c, t, side, s) {
    const wide = bump(t, .25, 2.7);
    const limb = takeArm(p, side);
    tipsTo(limb, "head", -.045, 1.572, .138, -.82, .52, .06, .3, .8, -.5, .16);
    p.jaw = .95 * wide; p.squint = .95 * ramp(t, .4, 1) * (1 - ramp(t, 2.2, 2.8)); p.nod -= .12 * wide; p.bend -= .05 * wide; toFront(p, c, s); for (const arm of p.arms) arm.shrug += .04 * wide;
  } },
  // Hitch up the belt.
  { long: 1.7, hands: 2, quiet: false, act(p, c, t) {
    const tug = bump(t, .4, .9) + .7 * bump(t, .85, 1.3);
    for (const i of [0, 1] as const) {
      const limb = takeArm(p, i);
      elbowTo(reachTo(limb, "hips", .115, .985 + .02 * tug, .135), .95, -.1, -.5); handTo(limb, -.45, -.8, .3, -.2, .35, .9); grasp(limb, .7, .6); limb.shrug = .03 * tug;
    }
    p.nod += .16 * hold(t, 1.7); p.bend -= .03 * tug; p.y += .004 * tug;
  } },
  // Straighten the strap or the collar on the other shoulder.
  { long: 1.6, hands: 1, quiet: true, act(p, c, t, side, s) {
    const tug = bump(t, .4, .85) + bump(t, .8, 1.25);
    tipsTo(takeArm(p, side), "chest", -.085, 1.4 + .015 * tug, .115, -.75, .62, .0, .3, .5, -.75, .55);
    p.turn += s * .12; p.nod += .1; p.tilt += s * .05; p.arms[side ? 0 : 1].shrug += .03 * tug;
  } },
  // Brush the dust off the front.
  { long: 1.9, hands: 1, quiet: false, front: true, act(p, c, t, side) {
    const stroke = (t * 1.7) % 1; const limb = takeArm(p, side);
    // Down along the cloth, and up again a little way off it.
    elbowTo(reachTo(limb, "chest", .015, mix(1.27, 1.1, ramp(stroke, .06, .56) - ramp(stroke, .6, 1)), .138 + .035 * bump(stroke, .54, 1)), .9, -.4, -.2);
    handTo(limb, -.85, -.35, .1, -.35, .85, .2); grasp(limb, .1, .1);
    p.nod += .34; p.attend *= .3;
  } },
  // Dig a toe into the ground.
  { long: 2.6, hands: 0, quiet: true, act(p, c, t) {
    const free = c.weight > 0 ? 1 : 0; const foot = p.feet[free]; const much = hold(t, 2.6, .5);
    foot.heel = .55 * much; foot.z += .07 * much; foot.yaw += .3 * Math.sin(t * 6.5) * much;
    p.nod += .2 * much; p.attend *= 1 - .6 * much;
  } },
  // A deep breath and a sigh.
  { long: 2.7, hands: 0, quiet: true, act(p, c, t) {
    const full = ramp(t, .1, 1.1) * (1 - ramp(t, 1.25, 2)); const out = bump(t, 1.3, 2.6);
    p.bend -= .07 * full - .05 * out; p.nod -= .06 * full - .07 * out; p.y += .004 * full; p.jaw = .13 * out;
    for (const arm of p.arms) { arm.shrug += .055 * full - .025 * out; arm.out += .05 * full; }
  } },
  // Up and down on the toes.
  { long: 2.2, hands: 0, quiet: false, act(p, c, t) {
    const up = bump(t, .1, .95) + bump(t, .95, 1.8);
    for (const foot of p.feet) foot.heel = .4 * up;
    p.y += .05 * up; p.z += .02 * up; p.bend -= .02 * up;
  } },
  // Did somebody call? A look over the shoulder.
  { long: 2.3, hands: 0, quiet: false, act(p, c, t, side, s) {
    const turned = hold(t, 2.3, .4);
    p.turn -= s * .78 * turned; p.twist -= s * .28 * turned; p.yaw -= s * .1 * turned; p.nod -= .03; p.attend *= 1 - turned;
  } },
];
/** The old and weary yawn, sigh and ease their necks; the young bounce, scuff and look about. */
const tired = [0, 0, 0, .6, .5, .9, 0, 1, 0, 0, -.2, -.6, 1, -1, -.2];

/** The same number for the same seed, between 0 and 1. */
export const dice = (seed: number) => { const x = Math.sin(seed) * 43758.5453; return x - Math.floor(x); };
/** How much somebody is given to a habit: most people have three or four that keep coming back. */
function liking(c: Scene, index: number) {
  const own = dice(index * 12.9898 + c.style.phase * 78.233);
  return own * own * Math.max(.08, 1 + tired[index] * 2.2 * (1 - c.style.energy)) + .02;
}
/** Take up a habit now and then, one at a time. Returns true while the hands are busy with it. */
export function fidget(p: Pose, c: Scene, listening = false) {
  const { habit } = c;
  const lively = clamp(c.style.energy, .5, 1.5);
  if (c.time - habit.seen > .1 && habit.which >= 0) { habit.which = -1; habit.count++; habit.wait = Math.max(habit.wait, 2.5); }
  habit.seen = c.time;
  if (c.move > .02 || c.talking || !c.dt) { habit.which = -1; habit.wait = Math.max(habit.wait, 2.5); p.beat += 8 * habit.count; return false; }
  if (habit.which < 0) {
    habit.wait -= c.dt * mix(.55, 1.25, lively - .5) * (listening ? .6 : 1);
    if (habit.wait <= 0) {
      const hands = isFree(c, 0) && isFree(c, 1) && !c.strapped ? 2 : isFree(c, 0) || isFree(c, 1) ? 1 : 0;
      let sum = 0; let best = -1;
      for (let i = 0; i < habits.length; i++) {
        const { hands: needs, quiet, front, bare, face } = habits[i];
        if (i === habit.last || needs > hands || (front && c.strapped) || (bare && c.style.brim) || (face && c.style.palm) || (listening && !quiet) || (c.looking && !quiet && !needs)) continue;
        const weight = liking(c, i); sum += weight;
        if (c.random() * sum < weight) best = i;
      }
      habit.which = best; habit.since = 0; habit.count++;
      habit.side = hands === 2 ? c.random() < .7 ? 1 : 0 : freeHand(c);
    }
  } else {
    habit.since += c.dt * mix(.82, 1.12, lively - .5);
    if (habit.since > habits[habit.which].long) { habit.last = habit.which; habit.which = -1; habit.count++; habit.wait = 7 + c.random() * 12; }
  }
  p.beat += 8 * habit.count;
  if (habit.which < 0) return false;
  const { act, hands } = habits[habit.which];
  p.pace = .82;
  act(p, c, habit.since, habit.side, habit.side ? -1 : 1);
  return hands > 0;
}

/** One hand over the other in front of the belt. */
export function foldHands(p: Pose) {
  for (const i of [0, 1] as const) {
    const limb = takeArm(p, i);
    elbowTo(reachTo(limb, "chest", i ? .012 : -.004, i ? .985 : .97, i ? .188 : .162), .75, -.6, -.35);
    handTo(limb, -.86, -.44, .22, -.3, .88, .3);
    grasp(limb, i ? .5 : .35, .2);
  }
}
/** Arms crossed: one hand on the other upper arm, the other tucked under it. */
function crossArms(p: Pose, top: Side) {
  for (const i of [0, 1] as const) {
    const limb = takeArm(p, i); const over = i === top;
    elbowTo(reachTo(limb, "chest", over ? -.15 : -.09, over ? 1.215 : 1.15, over ? .182 : .16), .8, -.75, -.1);
    if (over) handTo(limb, -.8, .2, -.56, .2, .92, .1); else handTo(limb, -.95, .1, .05, .05, .95, .25);
    grasp(limb, over ? .3 : .2, .15); limb.push = .06;
  }
  p.bend += .02;
}
/** Hands behind the back, one holding the other. */
function handsBehind(p: Pose) {
  for (const i of [0, 1] as const) {
    const limb = takeArm(p, i);
    elbowTo(reachTo(limb, "hips", i ? -.005 : .012, i ? .985 : .965, i ? -.2 : -.175), .85, .2, -.5);
    handTo(limb, -.8, -.55, -.1, -.45, .6, -.6);
    grasp(limb, i ? .35 : .6, .3); limb.push = -.05;
  }
  p.bend -= .035;
}
/** What free hands do for the next while. `pose` 0 simply lets them hang. */
export function restHands(p: Pose, c: Scene, pose: number) {
  const { rest } = c;
  // On the side of the resting leg, where the hip drops away. It stays there when the weight goes over to the other one.
  if (pose === 1 && rest.pose !== 1) { rest.side = c.weight > 0 ? 1 : 0; if (!isFree(c, rest.side)) rest.side = rest.side ? 0 : 1; }
  rest.pose = pose;
  if (c.move > .02 || !pose) return;
  if (c.strapped) { if (isFree(c, 0)) holdNeck(p); return; }
  const both = isFree(c, 0) && isFree(c, 1);
  if (pose === 1) { if (isFree(c, rest.side)) handOnHip(p, rest.side); } else if (both) { if (pose === 2) foldHands(p); else if (pose === 3) crossArms(p, c.style.phase % 1 > .5 ? 1 : 0); else handsBehind(p); }
  else for (const side of [0, 1] as const) {
    const other: Side = side ? 0 : 1;
    if (!isPole(holding(c, side)) || !isFree(c, other)) continue;
    // Whoever leans on a staff does it with both hands after a while, and brings it round in front of the chest for that.
    const limb = takeArm(p, other);
    elbowTo(reachTo(limb, "tool", 0, .105, 0), .7, -.75, 0); handTo(limb, side ? -.93 : .93, 0, .36, 0, 1, 0); grasp(limb, .95, .8);
    c.rest.lean = 1; p.bend += .06; p.z += .015;
  }
}
/** Which of those a person falls into this time. Everybody has a favourite: the old keep their hands behind them, children let their arms hang. */
export function restPose({ style }: Pick<Scene, "style">, turn: number) {
  const roll = dice(turn * 12.9898 + style.phase * 78.233);
  const hang = clamp(.36 + .6 * (style.energy - 1), .2, .75);
  if (roll < hang) return 0;
  const own = style.hunch > .4 ? 1 : dice(style.phase * 41.7);
  return 1 + Math.floor(((roll - hang) / (1 - hang) * .5 + own * .5) * 3.999);
}
