import { takeSeat } from "./acts-ground";
import { gesture } from "./acts-social";
import { dice, habits } from "./habits";
import { bump, mix, ramp } from "./math";
import { elbowTo, grasp, handTo, reachTo, type Pose, type Side } from "./pose";
import { handOnKnee, isFree, realTime, takeArm, toolHand, type Performance, type Scene } from "./scene";

/** With a rod at the water: throwing the line out, waiting, and hauling in what has taken the hook. Seated, or standing when `style.seat` is as high as the hips. */

/** A rod in one hand, `rise` radians above the horizon; `both` brings the other hand to it, unless that has something else to hold. */
function holdRod(p: Pose, c: Scene, side: Side, rise: number, x: number, y: number, z: number, both: boolean) {
  const other: Side = side ? 0 : 1;
  const limb = takeArm(p, side);
  elbowTo(reachTo(limb, "body", x, y, z), .75, -.65, -.4);
  handTo(limb, -.12, -.22, .97, .06, .97, .22);
  grasp(limb, 1, .9);
  limb.cant = 1.34 - rise;
  if (!isFree(c, other)) return;
  if (!both) { handOnKnee(p, c, other); return; }
  const help = takeArm(p, other);
  elbowTo(reachTo(help, "tool", 0, .27, 0), .6, -.8, -.1);
  handTo(help, -.3, 0, .95, 0, 1, 0);
  grasp(help, .95, .8);
}
/** One foot back, the way somebody stands who expects to be pulled. */
function brace(p: Pose, side: Side, wide = 1) {
  const front = p.feet[side ? 0 : 1]; const rear = p.feet[side];
  front.x += .02; front.z += .16 * wide; rear.x += .03; rear.z -= .13 * wide; rear.yaw += .2;
}

/** What an angler does while nothing bites: `free` is the hand without the rod, and s its side of the body. */
type Pastime = { long: number; act(p: Pose, c: Scene, t: number, free: Side, s: 1 | -1): void };
/** Nods off, starts up, and looks whether anybody has seen it. */
const doze: Pastime = { long: 6.4, act(p, c, t, free, s) {
  const sunk = ramp(t, 0, 3.1) * (1 - ramp(t, 3.5, 3.72)); const start = bump(t, 3.48, 4.3);
  p.nod += .4 * sunk - .16 * start; p.bend += .1 * sunk - .07 * start; p.tilt += s * .12 * sunk;
  p.squint = ramp(t, .3, 1.5) * (1 - ramp(t, 3.45, 3.55)); p.attend *= 1 - ramp(t, 0, 1) * (1 - ramp(t, 4.4, 5.6));
  p.turn += .34 * (bump(t, 4.1, 5.1) - bump(t, 5, 6.2));
  p.arms[free ? 0 : 1].cant += .12 * sunk - .16 * start;
} };
/** The knee that feels the weather. */
const rub: Pastime = { long: 3.4, act(p, c, t, free, s) {
  const much = ramp(t, .1, .6) * (1 - ramp(t, 2.7, 3.3)); const round = t * 6.2;
  handOnKnee(p, c, free, -.01 + .02 * Math.sin(round) * much, .1, -.05 - .04 * (1 - Math.cos(round)) * much);
  p.nod += .2 * much; p.bend += .07 * much; p.tilt += s * .06 * much; p.squint = .25 * much; p.attend *= 1 - .7 * much;
} };
/** A hand in the small of the back, and the back straight for once. */
const ease: Pastime = { long: 3.3, act(p, c, t, free, s) {
  const much = ramp(t, .2, .9) * (1 - ramp(t, 2.3, 3.1)); const limb = takeArm(p, free);
  elbowTo(reachTo(limb, "hips", .1, 1.05, -.14), .75, -.1, -.9); handTo(limb, -.35, -.93, .1, .93, -.35, 0); grasp(limb, .2, .1);
  p.bend -= .24 * much; p.pitch -= .05 * much; p.nod -= .14 * much; p.lean -= s * .04 * much; p.squint = .6 * much; p.jaw = .12 * much; p.attend *= 1 - much;
} };
/** Closer to the float: was that something? */
const peer: Pastime = { long: 4.4, act(p, c, t, free, s) {
  const much = ramp(t, 0, .8) * (1 - ramp(t, 3.4, 4.3));
  p.pitch += .22 * much; p.bend += .12 * much; p.nod -= .1 * much; p.tilt += s * .16 * (bump(t, .8, 2.6) - bump(t, 2.3, 4)); p.attend *= 1 - .85 * much;
  p.arms[free ? 0 : 1].cant += .14 * much;
} };
/** Fingers that count the hours on a knee. */
const drum: Pastime = { long: 3.3, act(p, c, t, free, s) {
  const on = ramp(t, .1, .3) * (1 - ramp(t, 2.8, 3)); const bar = t % .74; const tap = (bump(bar, 0, .17) + bump(bar, .15, .32) + bump(bar, .3, .47)) * on;
  grasp(handOnKnee(p, c, free, -.01, .1 + .012 * tap, -.05), .2 + .34 * tap, .1);
  p.nod += .02 * tap; p.turn += s * .3 * bump(t, .4, 2.9); p.tilt -= s * .06 * on;
} };
/** Two men who never meet, and each has his own. */
const pastimes = { old: [rub, habits[6], doze, ease, habits[7], habits[14]], lean: [peer, drum, habits[14], habits[5], habits[6]] };
/** Now and then one of them, never two in a row and never by the clock. */
function whileAway(p: Pose, c: Scene, free: Side) {
  const spell = 13.5; const round = Math.floor(c.t / spell); const own = c.style.phase + round * 2.3;
  const list = c.style.hunch > .1 ? pastimes.old : pastimes.lean; const { long, act } = list[round % list.length];
  const t = c.t - round * spell - 2.2 - (spell - 2.4 - long) * dice(own);
  if (t <= 0 || t >= long) return;
  p.beat += 1 + round % 9;
  act(p, c, t, free, free ? -1 : 1);
}

export const fish: Performance = (p, c) => {
  p.beat = 1; p.pace = .75;
  const seated = takeSeat(p, c);
  // Patience, with a small lift of the rod now and then to wake the bait. Nobody does that by the clock.
  const long = 8.6; const clock = c.t + 2; const round = Math.floor(clock / long); const own = c.style.phase + round * 3.7;
  const cycle = clock - round * long - (round ? 5 * dice(own) - 3.4 : 0);
  const twitch = bump(cycle, 5.4, 5.95) + (round && dice(own + 1.3) < .4 ? 0 : .65) * bump(cycle, 6.05, 6.5);
  c.strain = .06 + .12 * twitch;
  p.bend += .06 - .03 * twitch;
  p.nod += .1 - .04 * twitch;
  const side = toolHand(c, "rod");
  if (!seated) brace(p, side);
  holdRod(p, c, side, .6 + .16 * twitch + .02 * c.noise(2), .15, 1.09 + .035 * twitch, .3 - .02 * twitch, !seated);
  if (!seated) return;
  if (c.talking) gesture(p, c, side); else if (isFree(c, side ? 0 : 1)) whileAway(p, c, side ? 0 : 1);
};

export const reel: Performance = (p, c) => {
  const side = toolHand(c, "rod");
  p.pace = 1.25;
  const seated = takeSeat(p, c);
  // Haul with the whole back, give a little, haul again.
  const cycle = c.t % 1.9;
  const haul = cycle < .85;
  p.beat = Math.floor(c.t / 1.9) * 2 + (haul ? 1 : 2);
  const shake = .5 * Math.sin(c.t * 31) + .5 * Math.sin(c.t * 23 + 1);
  c.strain = haul ? 1 - .12 * shake : .55;
  if (haul) {
    p.pitch -= .24; p.bend -= .12; p.z -= seated ? .02 : .13; p.y -= seated ? 0 : .1;
    p.nod += .16; p.lean += side ? .05 : -.05;
  } else { p.pitch += .1; p.bend += .1; p.nod += .06; }
  if (seated) for (const foot of p.feet) { foot.x += .04; foot.z += .05; } else brace(p, side, 1.25);
  // Standing it stays beside the face, which somebody across the water would like to see.
  holdRod(p, c, side, haul ? 1.24 + .012 * shake : .82, seated ? .09 : .16, haul ? 1.27 + .006 * shake : 1.14, haul ? .27 : .34, true);
  for (const limb of p.arms) limb.shrug += haul ? .1 : .02;
};

/**
 * Throws the line out: the rod goes back over the shoulder and whips forward. The float leaves its tip after .32 seconds, and after
 * .9 everything has flowed into "fish". Seconds of the world, whatever the temper, because that is what flies.
 */
export const cast: Performance = (p, c) => {
  const t = realTime(c);
  const side = toolHand(c, "rod"); const other: Side = side ? 0 : 1; const s = side ? 1 : -1;
  p.beat = 1; p.pace = 2.1;
  const seated = takeSeat(p, c);
  const whip = ramp(t, .19, .37); const wound = ramp(t, -.03, .17) * (1 - whip); const through = whip * (1 - ramp(t, .48, .9));
  if (!seated) brace(p, side);
  // The body winds up and goes along, from the rear foot onto the front one. More slowly than the arm, or a cloak flies up behind it as in a storm.
  const goes = ramp(t, .12, .56); const back = ramp(t, -.05, .2) * (1 - goes); const over = goes * (1 - ramp(t, .6, 1.05));
  p.yaw += s * (.05 * over - .06 * back); p.twist += s * (.14 * over - .24 * back);
  p.pitch += .05 * over - .03 * back; p.bend += .06 + .09 * over - .09 * back;
  if (!seated) { p.z += .055 * over - .045 * back; p.y -= .015 + .02 * over; p.feet[side].heel += .4 * over; }
  // The eyes follow the float: up with it, across, and down to where it falls.
  p.nod += .1 * ramp(t, .6, .9) - .1 * wound - .14 * through; p.attend = .3 + .7 * ramp(t, .4, .9);
  const limb = takeArm(p, side);
  elbowTo(reachTo(limb, "body", .15 + .1 * wound - .02 * through, 1.09 + .45 * wound + .14 * through, .3 - .27 * wound + .2 * through), .75, -.65 + .3 * wound, -.4 + .8 * wound);
  // Hand and forearm turn from straight up to straight ahead, and the rod with them.
  const up = -.22 + 1.75 * wound - .16 * through; const cos = Math.cos(up); const sin = Math.sin(up);
  handTo(limb, -.12 * (1 - wound), sin, cos, .06, cos, -sin);
  grasp(limb, 1, .9);
  limb.cant = .74 + .12 * through; limb.shrug = .05 * wound;
  if (!isFree(c, other)) return;
  if (seated) { handOnKnee(p, c, other); return; }
  // The free arm keeps the balance.
  const free = takeArm(p, other); free.fore = mix(.25, .5, wound) - .5 * through; free.out = .3 + .15 * wound; free.elbow = .8;
};
