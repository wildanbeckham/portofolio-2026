import { bump, clamp, mix, ramp, TAU, turnWave } from "./math";
import { elbowTo, grasp, handTo, reachTo, type Pose, type Side } from "./pose";
import { holding, isFree, takeArm, type Performance, type Scene } from "./scene";
import { isPole } from "./style";

/** Practised hands: weapon drills, the bow, the lute, and what follows when it all went well. */

type Vector = readonly [number, number, number];
/** A key pose of a drill: when it ends, how fast it is taken, where the fist goes and how the body backs it up. */
type Strike = {
  until: number; pace: number;
  fist: Vector; elbow: Vector; fingers: Vector; thumb: Vector; lean: number;
  twist: number; bend?: number; z?: number; low?: number; front?: number; back?: number; side?: number;
};

const swordDrill: Strike[] = [
  // On guard, point toward the other's face.
  { until: .95, pace: .85, fist: [.1, 1.06, .36], elbow: [.7, -.7, -.3], fingers: [-.1, -.08, .98], thumb: [0, 1, .1], lean: .62, twist: -.12, low: .06 },
  // Over the shoulder, weight on the back foot.
  { until: 1.36, pace: 1.05, fist: [.2, 1.63, -.02], elbow: [1, .15, .25], fingers: [-.1, .86, -.36], thumb: [.05, -.36, -.9], lean: .45, twist: -.52, bend: -.1, z: -.08, low: .05 },
  // Down across the body.
  { until: 2.05, pace: 2.1, fist: [-.12, .96, .44], elbow: [.6, -.5, -.5], fingers: [-.4, -.58, .7], thumb: [-.2, .74, .5], lean: 1.12, twist: .46, bend: .2, z: .07, low: .1, front: .12 },
  // Gathered at the other hip.
  { until: 2.45, pace: 1.1, fist: [-.17, 1.03, .2], elbow: [.3, -.4, .8], fingers: [-.9, -.1, -.12], thumb: [-.05, .98, -.1], lean: 1.1, twist: .62, bend: .08, z: -.02, low: .07, front: .12 },
  // And back out, level with the shoulder.
  { until: 3.1, pace: 2, fist: [.46, 1.27, .33], elbow: [.4, -.7, -.5], fingers: [.72, .02, .64], thumb: [0, 1, 0], lean: 1.15, twist: -.42, bend: .05, z: .05, low: .07, front: .12 },
  { until: 3.5, pace: 1.1, fist: [.2, 1.12, .1], elbow: [.6, -.5, -.7], fingers: [0, -.05, 1], thumb: [.1, 1, 0], lean: 1.3, twist: -.4, z: -.07, low: .08 },
  // Lunge.
  { until: 4.05, pace: 2.2, fist: [.05, 1.3, .66], elbow: [.4, -.9, -.2], fingers: [0, 0, 1], thumb: [0, 1, 0], lean: 1.42, twist: .3, bend: .12, z: .16, low: .15, front: .27, back: -.06 },
  { until: 5.4, pace: .72, fist: [.24, .9, .2], elbow: [.8, -.4, -.4], fingers: [.05, -.6, .8], thumb: [0, .8, .6], lean: .95, twist: -.06 },
];
const spearDrill: Strike[] = [
  { until: 1, pace: .85, fist: [.2, 1.02, -.06], elbow: [.7, .1, -.8], fingers: [-.12, -.98, .1], thumb: [-.08, .12, .99], lean: 0, twist: -.5, low: .08, side: .56 },
  // One.
  { until: 1.35, pace: 2, fist: [.17, 1.1, .2], elbow: [.8, .1, -.7], fingers: [-.12, -.98, .1], thumb: [-.05, .1, .99], lean: 0, twist: -.2, bend: .08, z: .05, low: .1, front: .08, side: .4 },
  { until: 1.75, pace: 1.1, fist: [.21, 1.02, -.08], elbow: [.7, .1, -.8], fingers: [-.12, -.98, .1], thumb: [-.08, .12, .99], lean: 0, twist: -.52, z: -.03, low: .09, front: .08, side: .56 },
  // Two.
  { until: 2.1, pace: 2, fist: [.17, 1.12, .21], elbow: [.8, .1, -.7], fingers: [-.12, -.98, .1], thumb: [-.05, .13, .99], lean: 0, twist: -.2, bend: .08, z: .05, low: .1, front: .08, side: .4 },
  { until: 2.6, pace: 1, fist: [.23, 1.05, -.13], elbow: [.7, .2, -.8], fingers: [-.12, -.98, .1], thumb: [-.08, .1, .99], lean: 0, twist: -.62, z: -.08, low: .1, front: .02, side: .56 },
  // And through.
  { until: 3.25, pace: 2.2, fist: [.19, 1.18, .35], elbow: [.8, -.1, -.6], fingers: [-.12, -.98, .1], thumb: [-.1, .1, .99], lean: 0, twist: .1, bend: .14, z: .17, low: .16, front: .28, back: -.05, side: .3 },
  { until: 4.6, pace: .72, fist: [.2, 1.02, -.04], elbow: [.7, .1, -.8], fingers: [-.12, -.98, .1], thumb: [-.08, .16, .99], lean: 0, twist: -.42, low: .03, side: .54 },
];
const fistDrill: Strike[] = [
  { until: .8, pace: 1, fist: [.1, 1.43, .25], elbow: [.3, -.95, -.1], fingers: [-.12, .9, .42], thumb: [-.5, .3, -.8], lean: 0, twist: -.24, low: .06 },
  { until: 1.05, pace: 1.6, fist: [.13, 1.4, .18], elbow: [.4, -.9, -.2], fingers: [-.1, .85, .5], thumb: [-.5, .35, -.75], lean: 0, twist: -.46, z: -.03, low: .07 },
  { until: 1.45, pace: 2.5, fist: [-.02, 1.44, .62], elbow: [.8, -.5, 0], fingers: [-.04, 0, 1], thumb: [-1, 0, 0], lean: 0, twist: .48, bend: .06, z: .07, low: .08 },
  { until: 2.6, pace: 1, fist: [.1, 1.43, .25], elbow: [.3, -.95, -.1], fingers: [-.12, .9, .42], thumb: [-.5, .3, -.8], lean: 0, twist: -.2, low: .05 },
];

/** Step through a drill with the weapon in the `side` hand and the `leading` foot in front. Returns the pose that is due now. */
function drill(p: Pose, c: Scene, strikes: Strike[], side: Side, leading: Side) {
  const length = strikes[strikes.length - 1].until;
  const cycle = c.t % length;
  let index = 0;
  while (cycle >= strikes[index].until) index++;
  const { pace, fist, elbow, fingers, thumb, lean, twist, bend = 0, z = 0, low = 0, front = 0, back = 0 } = strikes[index];
  p.beat = 1 + Math.floor(c.t / length) * strikes.length + index;
  p.pace = pace * mix(.9, 1.08, clamp(c.style.energy - .5));
  const s = side ? 1 : -1;
  p.x = p.roll = p.lean = 0;
  p.y -= low; p.z += z; p.yaw = s * twist * .32; p.twist = s * twist * .68; p.bend += .05 + bend;
  p.nod += .02; p.attend = .4;
  // One foot leads, the other turns out and carries.
  const lead = p.feet[leading]; const rear = p.feet[leading ? 0 : 1];
  lead.x = .1; lead.z = .19 + front; lead.yaw = .02; lead.heel = 0;
  rear.x = .11; rear.z = -.22 + back; rear.yaw = .75; rear.heel = z > .1 ? .5 : 0;
  const limb = takeArm(p, side);
  elbowTo(reachTo(limb, "body", fist[0], fist[1], fist[2]), elbow[0], elbow[1], elbow[2]);
  handTo(limb, fingers[0], fingers[1], fingers[2], thumb[0], thumb[1], thumb[2]);
  grasp(limb, 1, 1);
  limb.cant = lean;
  return strikes[index];
}
export const train: Performance = (p, c) => {
  // Any pole will do for the spear drill.
  const spear = isPole(holding(c, 1)) ? 1 : isPole(holding(c, 0)) ? 0 : -1;
  if (spear >= 0) {
    const side = spear as Side;
    const other: Side = side ? 0 : 1;
    // With a spear the free side goes first, and its hand steers the shaft.
    const { side: along = .5 } = drill(p, c, spearDrill, side, other);
    if (isFree(c, other)) {
      const guide = takeArm(p, other);
      elbowTo(reachTo(guide, "tool", 0, along, 0), .5, -.85, -.1);
      handTo(guide, -.3, 0, .95, 0, 1, 0);
      grasp(guide, .95, .8);
    }
    return;
  }
  const side: Side = holding(c, 0) === "sword" ? 0 : 1;
  const other: Side = side ? 0 : 1;
  const armed = holding(c, side) === "sword";
  const strike = drill(p, c, armed ? swordDrill : fistDrill, side, armed ? side : other);
  if (holding(c, other) === "shield") {
    const limb = p.arms[other];
    limb.fore = .62; limb.out = .28; limb.turn = .55; limb.elbow = 1.5;
  } else if (isFree(c, other)) {
    const limb = takeArm(p, other);
    if (armed) { limb.fore = -.12 + .4 * strike.twist; limb.out = .5; limb.elbow = .95; limb.turn = -.2; grasp(limb, .5, .3); }
    else {
      elbowTo(reachTo(limb, "body", .1, 1.41, .34), .3, -.95, -.1);
      handTo(limb, -.12, .88, .46, -.5, .34, -.8);
      grasp(limb, 1, 1);
    }
  }
};

export const aim: Performance = (p, c) => {
  const bowSide: Side = holding(c, 1) === "bow" ? 1 : 0;
  const pull: Side = bowSide ? 0 : 1;
  const s = bowSide ? -1 : 1;
  const cycle = c.t % 6;
  const round = Math.floor(c.t / 6) * 5;
  const stage = cycle < .55 ? 1 : cycle < 1.12 ? 2 : cycle < 3.5 ? 3 : cycle < 4.35 ? 4 : 5;
  p.beat = round + stage; p.pace = stage === 4 ? 1.7 : stage === 5 ? .72 : .95;
  // Side-on: the bow shoulder points at the target and the head looks over it.
  const turned = stage === 5 ? .5 : 1;
  p.x = p.roll = p.lean = 0;
  p.yaw = -s * .88 * turned; p.twist = -s * .46 * turned; p.y -= .02;
  const near = p.feet[bowSide]; const far = p.feet[pull];
  near.x = .05; near.z = .19; near.yaw = -.55; far.x = .06; far.z = -.2; far.yaw = 1.15;
  const grip = takeArm(p, bowSide); const hand = takeArm(p, pull);
  grasp(grip, 1, .8);
  if (stage === 1) {
    // Back over the shoulder for an arrow, the bow still low.
    elbowTo(reachTo(grip, "body", .1, 1.06, .42), .8, -.5, -.3); handTo(grip, -.1, -.5, .86, .1, .8, .5);
    elbowTo(reachTo(hand, "chest", .1, 1.52, -.12), .7, .7, .2); handTo(hand, -.2, -.6, -.7, -.7, .3, 0);
    grasp(hand, .5, .6);
    p.nod += .04;
  } else if (stage === 2) {
    // On the string.
    c.nocked = cycle > .8;
    elbowTo(reachTo(grip, "body", .06, 1.14, .46), .8, -.5, -.3); handTo(grip, -.1, -.3, .95, .1, .92, .35);
    elbowTo(reachTo(hand, "body", .0, 1.16, .3), 1, -.2, -.2); handTo(hand, -.1, -.2, .97, -.1, .97, .2);
    grasp(hand, .75, .8);
    p.nod += .28; p.attend = .2;
  } else {
    const drawn = ramp(cycle, 1.35, 2.15);
    const loosed = stage === 4;
    c.strain = loosed || stage === 5 ? 0 : drawn;
    c.nocked = stage === 3;
    const shake = .003 * Math.sin(c.t * 29) * drawn;
    if (stage < 5) {
      // The line of the arrow runs just in front of the chest and under the chin; the bow arm is all but straight.
      elbowTo(reachTo(grip, "body", -.05, 1.43 + shake, .8), .1, -.8, -.5); handTo(grip, 0, 0, 1, 0, 1, 0);
      grip.stretch = .99;
      const z = loosed ? -.08 : mix(.55, .03, drawn);
      elbowTo(reachTo(hand, "body", loosed ? .16 : mix(.05, .085, drawn), mix(1.42, 1.485, drawn) + shake, z), 1, .05, -.2);
      handTo(hand, loosed ? .1 : -.04, .02, 1, -.25, .97, 0);
      grasp(hand, loosed ? .1 : .7, loosed ? .1 : .5);
      p.bend -= .03 * drawn; p.lean = -s * .04 * drawn; p.squint = .22 * drawn; p.attend = .3;
      p.tilt = -s * .06 * drawn;
    } else {
      elbowTo(reachTo(grip, "body", .22, .98, .34), .8, -.5, -.3); handTo(grip, 0, -.6, .8, .1, .75, .6);
      hand.elbow = .4;
    }
  }
};

/** Where a lute hangs in front of the chest, see strapLute() in motion.ts: its sound hole in standing coordinates, and the slant of the neck. */
export const lutePlace = { x: -.05, y: 1.1, z: .175, slant: 1.08 };
const neckX = Math.sin(lutePlace.slant); const neckY = Math.cos(lutePlace.slant);
/** The left hand on the neck of the lute, `along` metres from the sound hole. */
export function holdNeck(p: Pose, along = .31, close = .6) {
  const limb = takeArm(p, 0);
  // Palm under the neck, thumb behind it, the fingers come up in front.
  elbowTo(reachTo(limb, "chest", lutePlace.x + neckX * along + .006, lutePlace.y + neckY * along - .012, lutePlace.z + .008), .75, -.75, -.1);
  handTo(limb, -.71 * neckY, .71 * neckX, .7, neckX, neckY, 0);
  return grasp(limb, close, .55);
}
/** While nobody plays, the right forearm lies over the bowl and the hand near the bridge. */
export function restOnLute(p: Pose) {
  const limb = takeArm(p, 1);
  elbowTo(reachTo(limb, "chest", .035 - lutePlace.x, lutePlace.y - .02, lutePlace.z + .046), .95, -.25, -.35);
  handTo(limb, -.72, -.6, -.12, -.6, .72, 0);
  grasp(limb, .3, .3);
}
export const lute: Performance = (p, c) => {
  const beat = c.t * 1.05;
  const bar = Math.floor(beat / 2);
  p.beat = 1 + bar; p.pace = .95;
  // The song goes through the whole body: hips first, then the shoulders, then the head.
  if (c.still) {
    p.x += .034 * turnWave(beat / 2); p.roll += .066 * turnWave(beat / 2); p.lean -= .1 * turnWave(beat / 2 - .06);
    p.yaw += .05 * turnWave(beat / 4); p.feet[1].heel = 0;
    p.feet[1].x += .03; p.feet[1].z += .05;
    p.y -= .012 - .008 * turnWave(beat);
  }
  p.bend += .06; p.twist -= .05;
  p.tilt += .11 * turnWave(beat / 2 - .13); p.nod += .07 + .035 * turnWave(beat - .1); p.turn += .16 * Math.sin(bar * 2.1);
  // Fretting hand: along the neck from chord to chord.
  const along = .37 + .055 * ((bar * 7) % 4 - 1);
  holdNeck(p, along, .72 + .1 * Math.sin(bar * 1.3));
  // Strumming hand: down on the beat, up in between, sometimes only half a stroke.
  const stroke = Math.sin(TAU * beat * 2) * (.72 + .28 * Math.sin(beat * 2.3));
  const right = takeArm(p, 1);
  const cx = -lutePlace.x - .012; const cy = lutePlace.y;
  elbowTo(reachTo(right, "chest", cx + neckY * .06 * stroke, cy + neckX * .06 * stroke, lutePlace.z + .062), .95, -.25, -.35);
  handTo(right, -.72, -.6 + .3 * stroke, -.12, -.6 + .3 * stroke, .72, 0);
  grasp(right, .42, .45);
};

export const cheer: Performance = (p, c) => {
  const cycle = c.t % 2.9;
  const lively = clamp(c.style.energy, .4, 1.4);
  const first = clamp((cycle - .17) / .4); const second = clamp((cycle - .74) / .4);
  const hop = 4 * (first * (1 - first) + second * (1 - second));
  const dip = bump(cycle, -.04, .3) * .8 + bump(cycle, .5, .86) + .7 * bump(cycle, 1.08, 1.5);
  const up = cycle > .1 && cycle < 2.25;
  p.beat = Math.floor(c.t / 2.9) * 2 + (up ? 1 : 0); p.pace = up ? 1.25 : .8;
  if (c.still) { p.lift = Math.max(p.lift, hop * .17 * lively); p.y -= .085 * dip; }
  p.pitch += .05 * dip; p.bend += .08 * dip - .1 * (up ? 1 : 0); p.nod -= up ? .1 : 0;
  for (const side of [0, 1] as const) {
    const leg = p.legs[side];
    leg.fore = .16; leg.knee = .42; leg.point = .75; leg.out = .07;
    const held = holding(c, side);
    if (!up) continue;
    // A staff or a spear stays upright and is thrust into the air instead.
    if (isPole(held) && c.still) c.tap[side] = p.lift + (.13 + .06 * Math.sin(TAU * 2.4 * cycle)) * ramp(cycle, .1, .35) * (1 - ramp(cycle, 1.9, 2.25));
    if (held && held !== "sword" && held !== "bow") continue;
    const limb = takeArm(p, side);
    const shake = Math.sin(TAU * 2.4 * cycle + side * 1.3);
    // Fists above the head, elbows out, shaking with joy.
    elbowTo(reachTo(limb, "chest", .29 - .02 * shake, 1.87 + .055 * shake, .07 + .03 * shake), 1, .05, .15);
    handTo(limb, -.08, .97, .1 + .2 * shake, -.98, -.08, 0);
    limb.shrug = .1; grasp(limb, 1, held ? 1 : .8);
    limb.cant = held ? 1.15 : 0;
  }
};
