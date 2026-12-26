import { dice } from "./habits";
import { bump, clamp, ramp, TAU } from "./math";
import { elbowTo, grasp, handTo, reachTo, type Pose, type Side } from "./pose";
import { holding, isFree, realTime, takeArm, type Performance, type Scene } from "./scene";
import { flight } from "./toss";

/** Something hot in a bowl: blow on it, drink with both hands, chew and be content. Returns true while the hands are busy with it. */
export function sip(p: Pose, c: Scene) {
  if (!c.style.eats || c.move > .02 || c.talking || !c.dt) return false;
  const side: Side = holding(c, 0) === "bowl" ? 0 : 1; const other: Side = side ? 0 : 1;
  if (holding(c, side) !== "bowl") return false;
  const long = 12.5; const clock = c.time + c.style.phase * 7; const round = Math.floor(clock / long);
  const t = clock - round * long - 3.2 * dice(round * 5.7 + c.style.phase);
  if (t < 0 || t > 7.6) return false;
  const stage = t < 1.9 ? 1 : t < 4.3 ? 2 : 3;
  p.beat = 512 + (round % 16 * 4 + stage) * 8 + p.beat % 8; p.pace = .8;
  const drink = ramp(t, 2.45, 3) * (1 - ramp(t, 3.75, 4.3));
  if (stage < 3) {
    c.tip = .58 * drink;
    // The rim meets the lower lip, and leans over it.
    const frame = stage === 2 ? "head" : "chest"; const y = stage === 2 ? 1.5 : 1.245; const z = stage === 2 ? .206 : .245;
    const limb = takeArm(p, side); elbowTo(reachTo(limb, frame, .004, y, z), .42, -.95, -.1); handTo(limb, -.76, .05, .64, .64, .1, .76); grasp(limb, .42, .25);
    if (isFree(c, other)) { const help = takeArm(p, other); elbowTo(reachTo(help, frame, .072, y + .04, z + .004), .45, -.95, -.1); handTo(help, -.4, .12, .9, .2, .95, -.05); grasp(help, .4, .3); }
    const blow = stage === 1 ? bump(t, .35, .95) + bump(t, 1, 1.6) : 0;
    p.nod += stage === 1 ? .3 : .06 - .2 * drink; p.jaw = Math.max(p.jaw, .1 * blow + .2 * drink); p.squint = .5 * drink; p.attend *= .15; p.bend += .04 * blow;
    return true;
  }
  // Chewing with a full mouth, and a look around.
  const chew = 1 - ramp(t, 6.6, 7.4);
  p.jaw = Math.max(p.jaw, .09 * chew * (.5 - .5 * Math.cos((t - 4.3) * 9.5))); p.nod -= .05 * chew; p.squint = Math.max(p.squint, .2 * chew);
  return false;
}

/** Until the bowl leaves the hand, and until the mouth closes over it, in seconds of the world. */
const thrown = 1.2;
export const gulped = thrown + flight;
/**
 * Bowl and all, like a peanut, for somebody with a mouth of that size: a look at it on the open hand, up it goes, and then
 * there is something to chew on. Whoever gave it to him takes it away when it is `gulped`.
 */
export const gulp: Performance = (p, c) => {
  const t = realTime(c);
  const side: Side = holding(c, 1) === "bowl" ? 1 : 0; const other: Side = side ? 0 : 1; const s = side ? -1 : 1;
  const eaten = t >= gulped;
  p.beat = eaten ? 2 : 1; p.pace = eaten ? .8 : 1;
  if (!eaten) {
    const looks = ramp(t, .15, .5) * (1 - ramp(t, .9, 1.15)); const dip = bump(t, .82, thrown); const up = ramp(t, thrown - .13, thrown + .05); const back = ramp(t, 1.05, 1.35);
    c.toss = clamp((t - thrown) / flight); c.tip = 1.1 * ramp(c.toss, .45, 1);
    if (isFree(c, other) || holding(c, side) === "bowl") {
      const limb = takeArm(p, side);
      elbowTo(reachTo(limb, "chest", .1, 1.2 - .08 * dip + .24 * up - .14 * ramp(t, thrown + .1, gulped), .42 + .05 * up), .6, -.8, -.35);
      handTo(limb, -.35, .06, .93, .9, .16, .36); grasp(limb, .1, .3);
    }
    p.attend *= .1; p.nod += .34 * looks - .5 * back; p.turn += s * .3 * looks; p.tilt += s * .1 * looks; p.bend += .05 * dip - .1 * back; p.y -= .02 * dip;
    p.jaw = 1.15 * back;
    return;
  }
  // The other hand goes round on the belly, for as long as there is something left of it.
  const since = t - gulped; const chew = 1 - ramp(since, 1.5, 1.9); const bite = since * 9;
  p.jaw = .5 * chew * ramp(since, .12, .3) * (.5 - .5 * Math.cos(bite)); p.squint = .5 * chew; p.nod += .1 * bump(since, 0, .25) + .05 * chew * Math.sin(bite); p.tilt += .06 * chew * Math.sin(bite / 2);
  p.y -= .025 * bump(since, 0, .3); p.attend *= .5;
  if (!isFree(c, other)) return;
  const limb = takeArm(p, other); const round = TAU * 1.1 * since;
  elbowTo(reachTo(limb, "chest", .02 + .05 * Math.cos(round), 1.02 + .05 * Math.sin(round), .17), .85, -.4, -.3);
  handTo(limb, -.93, -.12, .1, -.1, .93, .15); grasp(limb, .2, .15);
};
