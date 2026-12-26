import { bump, clamp, mix, ramp } from "./math";
import { elbowTo, grasp, handTo, reachTo, tipsTo, type Side } from "./pose";
import { freeHand, isFree, takeArm, type Performance } from "./scene";

/** What bursts out of people: laughing, pointing the way, and a good stretch. */

export const laugh: Performance = (p, c) => {
  const cycle = c.t % 7.2; const side = freeHand(c); const other: Side = side ? 0 : 1; const s = side ? -1 : 1;
  const lively = clamp(c.style.energy, .5, 1.4);
  // A breath, head back, doubled over, and upright again with a tear to wipe away.
  const stage = cycle < .24 ? 1 : cycle < 1.75 ? 2 : cycle < 3.35 ? 3 : cycle < 4.9 ? 4 : 5;
  p.beat = Math.floor(c.t / 7.2) * 6 + stage; p.pace = stage < 3 ? 1.1 : stage === 5 ? .7 : .85;
  const strong = (stage === 1 ? 0 : stage === 2 ? 1 : stage === 3 ? .8 : stage === 4 ? .35 : .22 * bump(cycle, 5.1, 6)) * lively;
  // Ha, ha, ha: every one a push from the belly, quick at first and then slower.
  const beat = Math.pow(Math.max(0, Math.sin(cycle * (29 - 1.6 * cycle) + .4 * Math.sin(cycle * 3.1))), 1.4) * strong;
  p.jaw = stage === 1 ? .35 : strong * (.42 + .4 * beat); p.squint = .55 * clamp(strong); p.attend = stage === 2 || stage === 3 ? .25 : .8;
  p.y -= .008 * beat; p.bend += .035 * beat; p.nod += .03 * beat;
  for (const limb of p.arms) limb.shrug += .05 * beat + .02 * strong;
  if (stage === 1) { p.bend -= .07; p.nod -= .12; return; }
  if (stage === 2) { p.bend -= .19; p.pitch -= .06; p.nod -= .4; p.tilt += s * .07; p.z += .012; }
  if (stage === 3) { p.pitch += .2; p.bend += .3; p.nod += .06; p.z -= .05; p.y -= .03; p.tilt -= s * .06; p.twist += s * .08; }
  if (stage === 4) { p.bend += .05; p.nod += .08; p.tilt += s * .08; }
  if (stage === 5) { p.nod += .05 * bump(cycle, 4.9, 6.4); return; }
  if (isFree(c, side) && (stage === 4 || !c.strapped)) {
    const limb = takeArm(p, side); limb.shrug += .05 * beat;
    if (stage === 4) tipsTo(limb, "head", .034 - .012 * Math.sin(c.t * 7), 1.628, .098, -.62, .62, -.5, -.35, -.55, -.75, .5);
    else {
      // A hand on the belly, to hold it together.
      elbowTo(reachTo(limb, "chest", -.005, 1.05, .128 + .008 * beat), .95, -.3, -.2);
      handTo(limb, -.93, -.2, .02, -.1, .95, .1); grasp(limb, .22, .15);
    }
  }
  if (stage === 3 && isFree(c, other)) {
    const limb = takeArm(p, other);
    // The other one slaps the thigh.
    elbowTo(reachTo(limb, "hips", .13, .79 + .05 * Math.max(0, Math.sin(cycle * 11)), .15), .9, .1, -.5);
    handTo(limb, -.15, -.85, .5, -.75, .3, .55); grasp(limb, .15, .1);
  }
};

/** Shows the way to `look` with a flat, friendly hand: first a glance there, then back to whoever asked, then there again. */
export const point: Performance = (p, c) => {
  const cycle = c.t % 5.6; const [x, y, z] = c.target;
  const angle = c.looking ? Math.atan2(x, z) : -.7;
  // The arm on that side, if it has nothing to do; across the body only when that is not too far.
  const near: Side = c.strapped ? 1 : angle > .12 ? 0 : angle < -.12 ? 1 : freeHand(c); const far: Side = near ? 0 : 1;
  const side = isFree(c, near) ? near : isFree(c, far) && Math.abs(angle) < 1 ? far : near;
  const s = side ? -1 : 1;
  const up = cycle > .14 && cycle < 4.1;
  p.beat = Math.floor(c.t / 5.6) * 8 + (up ? 1 : 0) + (c.looking ? 2 : 0) + side * 4; p.pace = up ? 1 : .72;
  const turned = clamp(angle, -1.7, 1.7);
  p.yaw += turned * .2 * (up ? 1 : .3); p.twist += turned * (up ? .32 : .1);
  const back = ramp(cycle, 1.5, 1.95) * (1 - ramp(cycle, 2.8, 3.2));
  p.attend = 1 - back;
  if (!c.looking) p.turn += (1 - back) * turned * .4;
  if (!up) return;
  p.nod += .09 * bump(cycle, 1.95, 2.45); p.bend += .02;
  if (!isFree(c, side)) { p.nod -= .16 * bump(cycle, .3, .9); return; }
  // Twice a little push along the arm: there, that way.
  const push = bump(cycle, .55, 1.05) + .8 * bump(cycle, 3.1, 3.6);
  const gx = c.looking ? x : Math.sin(angle) * 5; const gy = c.looking ? y : 1.5; const gz = c.looking ? z : Math.cos(angle) * 5;
  const limb = takeArm(p, side);
  const dx = s * gx - .19; const dy = gy + .12 * Math.sqrt(gx * gx + gz * gz) * .3 - 1.42; const dz = gz;
  elbowTo(reachTo(limb, "ground", .19 + dx, 1.42 + dy, dz), .45, -.9, -.15);
  limb.stretch = .93 + .045 * push;
  handTo(limb, dx, dy, dz, .55, .8, 0);
  grasp(limb, .07, .1);
  limb.push = .06 + .04 * push; limb.shrug = .02;
};

/** Up on the toes, arms to the sky, a yawn as wide as it gets, and a shake of the shoulders afterwards. */
export const stretch: Performance = (p, c) => {
  const cycle = c.t % 13; const reach = cycle > .3 && cycle < 3.2; const open = cycle >= 3.2 && cycle < 4;
  p.beat = Math.floor(c.t / 13) * 4 + (cycle <= .3 ? 1 : reach ? 2 : open ? 3 : 4); p.pace = reach ? .62 : open ? .9 : .75;
  const pull = ramp(cycle, .8, 1.9); const tremble = .004 * Math.sin(c.t * 31) * pull * (reach ? 1 : 0);
  if (cycle <= .3) { p.bend += .08; p.nod += .08; for (const limb of p.arms) limb.shrug += .03; return; }
  if (reach) {
    const sway = Math.sin((cycle - .8) * 1.9) * pull;
    p.x = p.roll = 0; p.bend -= .14 * pull; p.pitch -= .03 * pull; p.nod -= .3 * pull; p.lean = .1 * sway; p.y += .055 * pull; p.z += .02 * pull;
    p.jaw = 1.05 * bump(cycle, .75, 3); p.squint = Math.max(p.squint, ramp(cycle, .7, 1.3)); p.attend = .1;
    for (const foot of p.feet) foot.heel = .42 * pull;
    for (const side of [0, 1] as const) {
      if (!isFree(c, side)) continue;
      const limb = takeArm(p, side); const single = !isFree(c, side ? 0 : 1);
      elbowTo(reachTo(limb, "chest", single ? .14 : .045, mix(1.72, 1.985, pull) + tremble + (side ? .012 : 0), .06 - .08 * pull), 1, .1, .1);
      if (single) handTo(limb, .05, .98, .05, -.3, 0, -.95); else handTo(limb, -.93, .3, 0, 0, -.25, .97);
      grasp(limb, single ? .75 : .45, .3); limb.shrug = .1 * pull;
    }
    return;
  }
  for (const side of [0, 1] as const) {
    const limb = p.arms[side]; const s = side ? -1 : 1;
    if (open && isFree(c, side)) { takeArm(p, side); limb.out = 1.25; limb.fore = .05; limb.elbow = .5; limb.turn = -.2; limb.curl = .15; limb.shrug = .02; }
    // Everything falls back into place.
    const loose = bump(cycle, 4, 5.4);
    limb.shrug += .07 * loose * (.5 + .5 * Math.sin(cycle * 9 + s)); limb.push += .05 * loose * Math.cos(cycle * 9 + s);
  }
  p.tilt += .12 * Math.sin((cycle - 4) * 3.4) * bump(cycle, 4, 5.9); p.jaw = .12 * bump(cycle, 3.2, 3.9);
};
