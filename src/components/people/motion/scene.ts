import { rollAhead, rollUp } from "./feet";
import type { ArmPose, Pose, Side } from "./pose";
import { elbowTo, grasp, handTo, reachTo, restArm } from "./pose";
import { ramp } from "./math";
import { isPole, tempoOf, type Carry, type Style } from "./style";

/** Everything a performance may look at. One per person, updated in place. */
export type Scene = {
  style: Style;
  /** Seconds since this performance began, at the person's own tempo. */
  t: number;
  /** The person's clock, which never restarts. */
  time: number;
  dt: number;
  /** 0 standing to 1 walking, and 0 walking to 1 running. */
  move: number; run: number;
  /** True once nobody would call it walking any more, and true while told to go somewhere. */
  still: boolean; stepping: boolean;
  /** True while there is something to look at, and while there is something to say. */
  looking: boolean; talking: boolean;
  /** Which leg carries: -1 right, 1 left. */
  weight: number;
  /** 0 silent to 1 speaking. */
  voice: number;
  /** Seat height for an adult of this build, how far somebody is on the way down to it (0 stands, 1 sits), and how long the legs are next to an average adult. */
  seat: number; sat: number;
  /** How fast the person is carried to the left while they get onto a seat or off it, in metres a second. */
  slide: number;
  legs: number;
  /** Slow wandering between -1 and 1 on eight channels, and the person's own dice. */
  noise: (channel: number) => number;
  random: () => number;
  /** Set by a performance: 0 to 1, how far a bowstring is drawn or a rod is bent. */
  strain: number;
  /** Set by a performance: there is an arrow on the string. */
  nocked: boolean;
  /** The place to look at, in adult metres as the person sees it: to the left, above the ground, ahead. */
  target: Float64Array;
  /** How far the thing in each hand reaches below the fist, in adult metres. */
  ends: [number, number];
  /** How far each fist has moved down toward that end, metres; only a ladle does that. */
  choke: [number, number];
  /** How far a bowl leans toward whoever drinks from it, in radians. */
  tip: number;
  /** Set by a performance: how far a thrown bowl is on its way from the hand, 0, into the mouth, 1. */
  toss: number;
  /** A lute hangs in front of the chest (bone "lute"): the right hand rests on it, the left one stays clear of its neck or holds it. */
  strapped: boolean;
  /** 0 to 1 on every syllable that carries weight. */
  stress: number;
  talk: Talk;
  /** How the hands rest at the moment, see restHands, and the hip that one of them is on. `lean` 1 asks for the pole in front of the body, where both hands reach it. */
  rest: { pose: number; side: Side; lean: number };
  /** How far a standing pole is lifted for the word that matters, metres; whoever talks sets it anew every frame. */
  tap: [number, number];
  /** The small habit of the moment, see fidget. `seen` is when it was last looked after: whoever starts something else has dropped it. */
  habit: { seen: number; which: number; since: number; wait: number; side: Side; count: number; last: number };
};
/** Which gesture each hand is making, and until when. */
export type Talk = { left: number; right: number; until: number; since: number; count: number };
export type Performance = (p: Pose, c: Scene) => void;

/** Seconds of the world since this performance began, for what has to meet something else in time. */
export const realTime = (c: Scene) => c.t / tempoOf(c.style);
export const holding = (c: Scene, side: Side) => side ? c.style.right : c.style.left;
/** The hand someone gestures with: the right one unless it is busy. With both full, whatever is easier to lift. */
export const freeHand = ({ style: { left, right } }: Scene): Side => right && (!left || isPole(right) || right === "shield") ? 0 : 1;
export const isFree = (c: Scene, side: Side) => !holding(c, side);
/** The hand that works with a certain tool: the one that has it, or else the free one. */
export const toolHand = (c: Scene, tool: Carry): Side => c.style.right === tool ? 1 : c.style.left === tool ? 0 : freeHand(c);
/** Take over an arm completely, forgetting what walking or carrying wanted from it. */
export function takeArm(p: Pose, side: Side): ArmPose {
  return restArm(p.arms[side]);
}
/** A hand resting on the hip bone, fingers to the front and thumb to the back. */
export function handOnHip(p: Pose, side: Side) {
  const limb = takeArm(p, side);
  elbowTo(reachTo(limb, "hips", .176, 1.0, .03), 1, .05, -.35);
  handTo(limb, -.42, -.38, .82, -.8, .5, -.2);
  return grasp(limb, .4, .1);
}

/** A flat hand on top of a knee, seen from that knee. With the flesh and the cloth on it the thigh lies a hand's breadth above the joint. */
export function handOnKnee(p: Pose, c: Scene, side: Side, x = -.01, y = .1, z = -.05) {
  const limb = takeArm(p, side);
  elbowTo(reachTo(limb, "knee", x, y + c.style.lap, z), .9, -.35, -.45);
  handTo(limb, -.3, -.14, .94, -.94, .1, -.3);
  // On the way to a seat the knees are still out of reach at first.
  if (p.seated) limb.reach = ramp(p.seated, .2, .75);
  return grasp(limb, .24, .1);
}

/** Hip joints of an adult stand this high; short or long legs change it. */
export const hipHeight = (c: Scene) => .92 + .835 * (c.legs - 1);
/** Hip joints of somebody who sits on the seat, and whether it is low enough to sit on at all. */
export const seatedHip = (c: Scene) => c.seat + .098;
export const canSit = (c: Scene) => seatedHip(c) <= hipHeight(c) - .07;
/** Lower the pelvis until the hip joints are this far above the ground. */
export function hipsAt(p: Pose, c: Scene, height: number) {
  p.y = height - hipHeight(c);
}
/** Middle of a knee that rests on the ground. */
const kneeling = .064;
/** How high the hip joints are over a knee on the ground, worked out from where that foot and the hips are. */
export function overKnee(c: Scene, hip: number, foot: number, heel: number) {
  const thigh = .42 * c.legs; const shin = .415 * c.legs;
  const rise = rollUp(heel) - kneeling;
  const knee = foot + rollAhead(heel) + Math.sqrt(Math.max(shin * shin - rise * rise, 0));
  return kneeling + Math.sqrt(Math.max(thigh * thigh - (hip - knee) * (hip - knee), .01));
}
