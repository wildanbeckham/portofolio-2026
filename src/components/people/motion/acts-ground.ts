import { gesture } from "./acts-social";
import { bump, clamp, mix, ramp, TAU } from "./math";
import { sip } from "./meal";
import { elbowTo, grasp, handTo, reachTo, type Pose, type Side } from "./pose";
import { canSit, freeHand, handOnKnee, hipHeight, hipsAt, holding, isFree, overKnee, seatedHip, takeArm, type Performance, type Scene } from "./scene";

/** Getting down and up again: kneeling, sitting, picking things up, praying and falling apart. */

/** Drop the everyday sway of a standing body, which would look like a wobble down here. */
function settleDown(p: Pose) {
  p.x = p.roll = p.yaw = p.lean = p.twist = p.lift = 0;
}
/** Once the body is low: a lantern is held clear of the knees, a bow stands beside the foot, and a hand on a pole has slid down along with it. */
function lowerHands(p: Pose, c: Scene, low = 0) {
  for (const side of [0, 1] as const) {
    const limb = p.arms[side];
    if (holding(c, side) === "lantern") { limb.x += .1; limb.y += .07; }
    // A shield goes beside the leg, or the thigh would come through it. Close to the ground it leans back along the shin.
    if (holding(c, side) === "shield") { elbowTo(reachTo(grasp(takeArm(p, side), 1, .9), "body", .315, mix(1.1, 1.32, low), mix(.25, .3, low)), .08, -.7, -.7); continue; }
    if (holding(c, side) === "bow") {
      // On its lower tip, all but upright, the string away from leg and arm.
      elbowTo(reachTo(grasp(takeArm(p, side), .95, .8), "ground", .37, c.ends[side] + .015, p.z + .42), .5, -.65, -.6);
      handTo(limb, -.12, -.12, .98, .1, .99, -.04);
      limb.spin = 1.15;
    }
    if (limb.planted) limb.y += .62 * p.y;
  }
}
/** One knee on the ground, the other up. `down` is the side of the knee that rests. The foot steps back first, then the hips sink over it by `low`. */
function genuflect(p: Pose, c: Scene, down: Side, hip: number, spread = 0, low = 1) {
  settleDown(p);
  const up: Side = down ? 0 : 1;
  const front = p.feet[up]; const back = p.feet[down];
  front.x = .14; front.z = .28 + spread; front.yaw = .1; front.heel = 0;
  back.x = .1; back.z = -.49; back.yaw = .03; back.heel = 1.32;
  const { y } = p;
  p.z = hip;
  hipsAt(p, c, overKnee(c, hip, back.z, back.heel));
  p.y = mix(y, p.y, low);
  lowerHands(p, c);
}

export const kneel: Performance = (p, c) => {
  p.beat = 1; p.pace = .8;
  // The knee goes down first, slowly under plate and years, and then the head.
  const long = .95 + .3 * c.style.weight; const low = ramp(c.t, .1, long); const bowed = ramp(c.t, long - .3, long + .5);
  genuflect(p, c, 1, -.06, 0, low);
  p.pitch = .1 + .2 * bump(low, 0, 1); p.bend = .16 + .2 * bowed + .008 * c.noise(0); p.follow = .8;
  p.nod = .1 + .34 * bowed + .012 * c.noise(1);
  p.attend = .08; p.squint = .55 * bowed;
  if (isFree(c, 0)) handOnKnee(p, c, 0, -.02, .09);
  const held = holding(c, 1);
  if (!held) {
    // The other hand comes to rest on top of the first.
    const limb = takeArm(p, 1);
    elbowTo(reachTo(limb, "across", .02, .1, -.02), .75, -.6, -.2);
    handTo(limb, -.8, -.24, .55, -.55, .12, -.8);
    grasp(limb, .25, .15);
  } else if (held === "sword") {
    const limb = takeArm(p, 1);
    elbowTo(reachTo(limb, "ground", .27, .6, .13), .7, -.3, -.7);
    handTo(limb, .06, -.93, .3, .06, .3, .95);
    grasp(limb, 1, 1); limb.cant = .72;
  }
};

/** Where a sword goes while its owner sits: along the leg on the ground, or beside the seat with its tip on the ground behind. */
function restBlade(p: Pose, c: Scene, side: Side) {
  const limb = takeArm(p, side);
  if (c.seat < .2) {
    elbowTo(reachTo(limb, "ground", .42, .085, -.02), .8, .3, -.6);
    handTo(limb, .1, -1, .1, .08, .1, 1);
  } else {
    elbowTo(reachTo(limb, "body", .37, .86, .02), .9, .1, -.5);
    handTo(limb, .1, -.96, .12, -.12, -.1, -.98);
    limb.cant = .5;
  }
  grasp(limb, 1, .9);
}
/**
 * Somewhere between standing and sitting, see `c.sat`. The feet stay on the ground in front of the seat while the hips go back and
 * down behind them, and the trunk leans over the feet to keep the balance. Legs that walked to the seat would go through it.
 */
function towardSeat(p: Pose, c: Scene, low: number) {
  // From the side the feet go first, past the front of the seat.
  const down = ramp(c.sat, .08, 1); const step = Math.max(ramp(c.sat, 0, .92), clamp(3 * Math.abs(c.slide))); const over = bump(c.sat, 0, 1.04);
  const { y, z } = p;
  hipsAt(p, c, seatedHip(c));
  p.y = mix(y, p.y, down); p.z = mix(z, mix(-.04, -.17, low), down) - .03 * over;
  p.pitch = mix(p.pitch, mix(-.1, -.34, low), down) + .42 * over;
  p.bend = mix(p.bend, mix(.2, .66, low), down) + .1 * over;
  p.seated = Math.max(down, .001);
  const reach = mix(.4, .47, low) * mix(1, c.legs, .9) + mix(-.04, -.17, low);
  const lead = c.style.phase % 1 > .5 ? 1 : 0;
  for (let i = 0; i < 2; i++) {
    const foot = p.feet[i];
    foot.x = mix(foot.x, .125 + .02 * low, step); foot.z = mix(foot.z, reach + (i === lead ? .07 : -.02), step);
    foot.yaw = mix(foot.yaw, i === lead ? .22 : .14, step); foot.heel *= 1 - step;
  }
}
/** Up from a seat again, whatever the head is doing by now. `busy` hands have something else to do already. */
export function leaveSeat(p: Pose, c: Scene, fast: boolean, busy: boolean) {
  c.sat = Math.max(c.sat - c.dt / (fast ? .25 : busy ? .6 : .9), 0);
  if (!c.sat) return;
  towardSeat(p, c, 1 - ramp(c.seat, .1, .3));
  if (fast || busy || c.sat < .5) return;
  // The hands push off from the knees.
  p.beat += 512;
  for (const side of [0, 1] as const) if (isFree(c, side) && !c.strapped) handOnKnee(p, c, side, 0, .1, -.04);
}
/** Settle on a seat, or on the bare ground when there is none. False if the seat is as high as the hips. */
export function takeSeat(p: Pose, c: Scene) {
  if (!canSit(c)) return false;
  const low = 1 - ramp(c.seat, .1, .3);
  c.sat = Math.min(c.sat + c.dt / mix(.9, 1.2, low), 1);
  settleDown(p);
  towardSeat(p, c, low);
  lowerHands(p, c, low);
  p.follow = .3; p.nod = .03; p.yaw = .03 * c.noise(6);
  p.x = .012 * c.noise(4); p.lean = .03 * c.noise(5);
  for (const side of [0, 1] as const) if (holding(c, side) === "sword") restBlade(p, c, side);
  return true;
}
export const sit: Performance = (p, c) => {
  p.pace = .72;
  if (!takeSeat(p, c)) { p.beat = 0; return; }
  // Now upright, now leaning on the knees.
  const turn = Math.floor(c.t / 8.5 + .4 * c.noise(3));
  const lazy = turn % 3 === 1 && c.seat > .2 && !c.style.eats && !c.strapped;
  // Far apart from the gestures of a talk, which are counted on top of it.
  p.beat = 1 + (turn & 3) * 256;
  if (lazy) { p.pitch += .3; p.bend += .22; p.z -= .02; p.follow = .2; }
  for (const side of [0, 1] as const) {
    if (!isFree(c, side) || (side && c.strapped)) continue;
    if (c.seat < .2 || lazy) {
      // Forearms on the knees, hands hanging.
      const limb = takeArm(p, side);
      elbowTo(reachTo(limb, "knee", lazy ? -.09 : -.05, lazy ? .06 : .045, lazy ? .06 : .1), 1, -.35, -.3);
      handTo(limb, -.42, -.5, .75, -.75, .45, -.12);
      grasp(limb, .36, .2);
    } else handOnKnee(p, c, side, 0, .1, side ? -.05 : -.08);
  }
  if (c.talking) gesture(p, c); else sip(p, c);
};

/** Bend down to something on the ground just ahead. */
function crouch(p: Pose, c: Scene, side: Side) {
  settleDown(p);
  const other: Side = side ? 0 : 1;
  p.feet[other].z = .15; p.feet[other].x = .13;
  p.feet[side].z = -.2; p.feet[side].x = .12; p.feet[side].heel = .8;
  p.z = -.07;
  hipsAt(p, c, hipHeight(c) * .5);
  lowerHands(p, c);
  p.pitch = .5; p.bend = .5; p.twist = side ? .14 : -.14; p.follow = .55; p.nod = .3; p.attend = .15;
  if (isFree(c, other)) handOnKnee(p, c, other, 0, .09, -.03).shrug = .04;
}
function handToGround(p: Pose, c: Scene, side: Side, grip: number) {
  if (!isFree(c, side)) return;
  const limb = takeArm(p, side);
  elbowTo(reachTo(limb, "ground", .0, .1, .47), .75, .1, -.6);
  handTo(limb, -.1, -.92, .36, -.55, .25, .7);
  grasp(limb, grip, grip * .9);
}
/** Look at the thing in the hand, close to the chest. */
function regard(p: Pose, c: Scene, side: Side, grip: number) {
  if (!isFree(c, side)) return;
  const limb = takeArm(p, side);
  elbowTo(reachTo(limb, "chest", .06, 1.2, .3), .6, -.8, -.3);
  handTo(limb, -.52, .35, .78, -.1, .9, -.4);
  grasp(limb, grip, grip);
  p.nod += .24; p.bend += .05; p.attend *= .4;
}
export const pick: Performance = (p, c) => {
  const side = freeHand(c);
  if (c.t < .74) {
    p.beat = 1; p.pace = 1.18;
    crouch(p, c, side);
    handToGround(p, c, side, ramp(c.t, .5, .66) * .85 + .1);
  } else if (c.t < 2) {
    p.beat = 2; p.pace = .86;
    regard(p, c, side, .85);
  } else { p.beat = 3; p.pace = .7; }
};
export const place: Performance = (p, c) => {
  const side = freeHand(c);
  if (c.t < .34) { p.beat = 1; p.pace = 1.1; regard(p, c, side, .85); }
  else if (c.t < 1.3) {
    p.beat = 2; p.pace = .95;
    crouch(p, c, side);
    handToGround(p, c, side, .85 - ramp(c.t, .92, 1.1) * .75);
  } else { p.beat = 3; p.pace = .8; }
};

export const warm: Performance = (p, c) => {
  // Now and then the palms rub together before they go back to the heat.
  const cycle = c.t % 7.4;
  const rub = cycle > 4.4 && cycle < 6.1;
  p.beat = Math.floor(c.t / 7.4) * 2 + (rub ? 2 : 1); p.pace = .78;
  p.pitch += .1; p.bend += .13; p.nod += .12; p.y -= .03; p.z -= .035;
  const slide = Math.sin(TAU * 2.6 * cycle);
  for (const side of [0, 1] as const) {
    if (!isFree(c, side)) continue;
    const limb = takeArm(p, side);
    const drift = c.noise(side + 1);
    if (rub) {
      elbowTo(reachTo(limb, "chest", .016, 1.13, .3 + (side ? -.035 : .035) * slide), .85, -.5, -.2);
      handTo(limb, -.3, .1, .95, 0, .99, -.1);
      grasp(limb, .1, .1); limb.shrug = .05;
    } else {
      // Fingers up and palms out, the way everyone does it.
      elbowTo(reachTo(limb, "body", .15 + .012 * drift, 1.04 + .014 * drift, .45), .6, -.8, -.3);
      handTo(limb, -.08, .72, .69, -.97, .02, -.12);
      grasp(limb, .08 + .05 * drift, 0); limb.shrug = .03;
    }
  }
};

export const worship: Performance = (p, c) => {
  // Arms to the sky, a long look up, then the whole body folds toward the ground.
  const cycle = c.t % 4.3;
  const up = cycle < 1.75;
  p.beat = Math.floor(c.t / 4.3) * 2 + (up ? 1 : 2); p.pace = up ? .74 : .7;
  p.attend = .1;
  settleDown(p);
  if (up) {
    p.bend -= .2; p.pitch -= .05; p.z += .03; p.nod -= .3; p.follow = .25;
    const tremble = .008 * Math.sin(c.t * 17);
    for (const side of [0, 1] as const) {
      if (!isFree(c, side)) continue;
      const limb = takeArm(p, side);
      elbowTo(reachTo(limb, "chest", .36, 1.97 + tremble, .17), .9, -.1, -.35);
      handTo(limb, .3, .93, .12, .25, -.1, -.95);
      grasp(limb, .06, 0);
    }
  } else {
    p.pitch += .74; p.bend += .44; p.nod += .2; p.follow = .95;
    p.z -= .17; p.y -= .1; p.squint = .6;
    for (const side of [0, 1] as const) {
      if (!isFree(c, side)) continue;
      const limb = takeArm(p, side);
      elbowTo(reachTo(limb, "ground", .19, .5, .5), .8, .1, -.4);
      handTo(limb, -.12, -.42, .9, -.95, .1, -.1);
      grasp(limb, .1, 0);
    }
  }
};

export const haunt: Performance = (p, c) => {
  // A deep breath toward the ground, then up into the air with everything spread.
  const ready = c.t < .3;
  p.beat = ready ? 1 : 2; p.pace = ready ? 1.1 : .52;
  if (ready) {
    p.bend += .34; p.nod += .2; p.y -= .06;
    for (const side of [0, 1] as const) if (isFree(c, side)) { const limb = takeArm(p, side); limb.fore = .5; limb.out = .12; limb.turn = .7; limb.elbow = 1.1; limb.curl = .7; }
    return;
  }
  settleDown(p);
  const wave = Math.sin(c.t * 1.9);
  p.lift = .56 + .045 * wave; p.x = .03 * c.noise(4);
  p.pitch = -.06; p.bend = -.24; p.nod = -.14 + .3 * ramp(c.t, 1.2, 2.2); p.follow = .5; p.tilt = .1 * c.noise(2);
  p.attend = .7;
  const shiver = Math.sin(c.t * 27) * .02;
  for (const side of [0, 1] as const) {
    const limb = takeArm(p, side);
    // Wide and high, claws hanging over whoever stands in front.
    const late = Math.sin(c.t * 1.9 - .7 - side * .5);
    elbowTo(reachTo(limb, "chest", .57 + .02 * wave, 1.67 + .05 * late + shiver * .4, .25), .5, -.9, -.3);
    handTo(limb, .3, .22 + .16 * late, .93, -.93, .3, .2);
    grasp(limb, isFree(c, side) ? .36 + shiver * 2 : 1, .1);
    const leg = p.legs[side];
    leg.fore = side ? -.12 : .1; leg.knee = (side ? .62 : .3) + .05 * wave; leg.out = .04; leg.point = .95;
  }
};

export const crumble: Performance = (p, c) => {
  // The strings are cut, the heap lies still for a moment, then someone puts themselves together again.
  const cycle = c.t % 8;
  const round = Math.floor(c.t / 8) * 6;
  if (cycle < .24) {
    p.beat = round + 1; p.pace = 1.2;
    p.y -= .06; p.bend += .2; p.nod += .35; p.tilt += .2; p.follow = .8; p.attend = .3;
    for (const limb of p.arms) { limb.shrug -= .1; limb.elbow = .1; }
  } else if (cycle < 2.5) {
    p.beat = round + 2; p.pace = 1.02;
    settleDown(p);
    // The knees give way over the toes: feet stay where they are, the rest comes down in front of them.
    for (let i = 0; i < 2; i++) { const foot = p.feet[i]; foot.x = .11; foot.z = i ? -.06 : -.02; foot.heel = 1.32; foot.yaw = .1; }
    p.z = .18;
    hipsAt(p, c, overKnee(c, p.z, -.04, 1.32));
    p.pitch = .78; p.bend = .98; p.lean = .1; p.twist = .12; p.follow = 1; p.nod = .3; p.tilt = .2; p.attend = 0; p.squint = 1;
    for (const side of [0, 1] as const) {
      const limb = takeArm(p, side);
      elbowTo(reachTo(limb, "ground", side ? .3 : .24, isFree(c, side) ? .057 : .08, side ? .76 : .88), .8, .3, -.3);
      handTo(limb, .1, -.04, .99, -.98, .05, .1);
      grasp(limb, isFree(c, side) ? .08 : 1, .1);
    }
  } else if (cycle < 3.35) {
    p.beat = round + 3; p.pace = .8;
    genuflect(p, c, 1, -.03);
    p.z += .18; p.feet[0].z += .18; p.feet[1].z += .18;
    p.pitch = .3; p.bend = .34; p.nod = .1; p.attend = .3;
    if (isFree(c, 0)) handOnKnee(p, c, 0).shrug = .12;
    if (isFree(c, 1)) { const limb = takeArm(p, 1); limb.fore = .3; limb.out = .2; limb.elbow = .5; }
  } else if (cycle < 4.5) {
    // Upright again, with a shake of the head to clear it.
    p.beat = round + 4; p.pace = .8;
    p.turn += .24 * Math.sin((cycle - 3.8) * 15) * bump(cycle, 3.75, 4.5);
  } else { p.beat = round + 5; p.pace = .7; }
};
