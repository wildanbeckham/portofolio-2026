import { gesture } from "./acts-social";
import { bump, clamp, mix, ramp, TAU } from "./math";
import { elbowTo, grasp, handTo, reachTo, type Pose, type Side } from "./pose";
import { handOnHip, holding, isFree, realTime, takeArm, toolHand, type Performance, type Scene } from "./scene";

/** Day after day the same work: the cook at her pot, the seller with bowl and spoon, somebody with a book. */

/** How far the tool reaches below the fist. An empty hand works as if it had a short ladle, whatever it held before. */
const below = (c: Scene, side: Side) => isFree(c, side) ? .3 : c.ends[side];
/**
 * Down into the pot with the lower end of whatever is in the fist, (x, z) away from the middle of the soup. The fist goes along with it
 * above the pot; when the pot stands out of reach the handle leans toward the body instead.
 */
function dip(p: Pose, c: Scene, side: Side, ahead: number, aside: number, rim: number, x: number, z: number) {
  const limb = takeArm(p, side); const long = below(c, side);
  const far = clamp((ahead - .44) / .34);
  let ux = .055 - .3 * x; let uy = .316; let uz = -.08 - .35 * far - .3 * z;
  const size = 1 / Math.sqrt(ux * ux + uy * uy + uz * uz);
  ux *= size; uy *= size; uz *= size;
  // Close by the forearm points at the pot; for a far one the elbow goes up and out and the handle lies aslant in the fist.
  elbowTo(reachTo(limb, "ground", aside + x + ux * long, rim - .13 + uy * long, ahead + z + uz * long), mix(.8, 1, far), mix(-.35, .1, far), mix(-.5, -.3, far));
  let ex = mix(-.6, -.9, far); let ey = mix(-.12, .05, far); let ez = mix(.79, .45, far);
  const along = ex * ux + ey * uy + ez * uz; ex -= along * ux; ey -= along * uy; ez -= along * uz;
  const wide = 1 / Math.sqrt(ex * ex + ey * ey + ez * ez); ex *= wide; ey *= wide; ez *= wide;
  const slant = .4 * far; const cos = Math.cos(slant); const sin = Math.sin(slant);
  handTo(limb, ex * cos - ux * sin, ey * cos - uy * sin, ez * cos - uz * sin, ux * cos + ex * sin, uy * cos + ey * sin, uz * cos + ez * sin);
  limb.cant = -slant;
  return grasp(limb, 1, .9);
}
/** Hold a long ladle further down where the work is fine. Returns what is left of it below the fist. */
function shorten(c: Scene, side: Side, most: number) {
  c.choke[side] = Math.max(below(c, side) - most, 0);
  return Math.min(below(c, side), most);
}
/**
 * The ladle over the bowl: the point `long` below the fist comes to (x, y, z), seen from the chest, and the handle leans from there
 * along (tx, ty, tz) up to the hand. A belly holds the bowl farther off, so the ladle goes there as well and stays out of the apron.
 */
function overBowl(p: Pose, c: Scene, side: Side, x: number, y: number, z: number, long: number, tx: number, ty: number, tz: number) {
  const limb = takeArm(p, side); const size = long / Math.sqrt(tx * tx + ty * ty + tz * tz);
  elbowTo(reachTo(limb, "chest", x + tx * size, y + ty * size, z + .9 * c.style.belly + tz * size), .95, -.35, -.2);
  handTo(limb, -.58, .54, .6, tx, ty, tz);
  return grasp(limb, 1, .9);
}
/** A pinch of something, rubbed over the pot. */
function sprinkle(p: Pose, c: Scene, side: Side, x: number, y: number, z: number) {
  const limb = takeArm(p, side); const rub = Math.sin(c.t * 17);
  elbowTo(reachTo(limb, "ground", x + .02 * Math.sin(c.t * 5), y + .006 * rub, z + .015 * Math.cos(c.t * 4.1)), .75, -.4, -.4);
  handTo(limb, -.35, -.82, .45, -.55, .2, .8);
  grasp(limb, .62, .75 + .15 * rub);
}

/**
 * The cook. Unless `style.pot` says otherwise the middle of the pot is .44 ahead of her, its rim .72 high and .2 in radius. The ladle, or
 * whatever else is in the hand, goes round in slow uneven circles; now and then she tastes, thinks about it and adds a pinch of something.
 */
export const stir: Performance = (p, c) => {
  const side = toolHand(c, "ladle"); const other: Side = side ? 0 : 1; const s = side ? -1 : 1;
  const { pot } = c.style; const ahead = pot?.ahead ?? .44; const aside = pot?.aside ?? 0; const rim = pot?.rim ?? .72; const wide = (pot?.radius ?? .2) * .46;
  const cycle = c.t % 17; const stage = c.talking || cycle < 10.6 ? 1 : cycle < 13.1 ? 2 : cycle < 15.3 ? 3 : 4;
  p.beat = Math.floor(c.t / 17) * 4 + stage; p.pace = stage === 2 ? .78 : .85;
  const angle = 2.5 * c.t + .8 * Math.sin(c.t * .71) + .45 * Math.sin(c.t * 1.63 + 1);
  const round = Math.cos(angle); const away = Math.sin(angle);
  // The whole body goes along a little, from the hips.
  p.pitch += .13; p.bend += .17; p.z -= .055; p.y -= .015;
  // Now and then a look up from the pot, at whoever is there; in a talk it is the other way round.
  const up = c.talking ? 1 - bump(cycle % 5.6, 3.6, 5.2) : c.looking ? ramp(cycle % 5.6, 3.3, 3.8) * (1 - ramp(cycle % 5.6, 5.1, 5.6)) : 0;
  p.nod += .24 - .1 * up; p.attend = .12 + .78 * up;
  if (stage === 2) {
    // The ladle comes up to the mouth and the mouth comes down to the ladle.
    const sip = bump(cycle, 11.35, 12.3);
    const limb = takeArm(p, side);
    const long = shorten(c, side, .32);
    elbowTo(reachTo(limb, "head", .048 + .78 * long, 1.58 + .3 * long - .01 * sip, .05 + .55 * long), .3, -1, -.15);
    handTo(limb, -.45, .85, .1, .78, .3 - .12 * sip, .55);
    grasp(limb, 1, .9);
    p.pitch -= .04; p.nod += .02 - .1 * sip; p.jaw = .16 + .3 * bump(cycle, 11.1, 11.9); p.squint = .35 * sip; p.attend = 0;
    p.nod += .07 * (bump(cycle, 12.35, 12.65) + bump(cycle, 12.65, 12.95));
  } else {
    const calm = stage === 1 ? 1 : .55;
    dip(p, c, side, ahead, aside, rim, wide * calm * round, wide * .92 * calm * away);
    p.x += s * .012 * round * calm; p.twist += s * .05 * round * calm; p.yaw += s * .02 * away * calm; p.lean += .014 * away * calm;
  }
  if (!isFree(c, other)) return;
  if (c.talking) gesture(p, c, side);
  else if (stage === 3) { sprinkle(p, c, other, .09 - aside, Math.max(rim + .31, 1), Math.min(ahead - .04, .54)); p.nod += .04; }
  else handOnHip(p, other);
};

/**
 * Lights a brazier: the hand with the lantern, or a free one, goes up and ahead to its bowl, is there after .4 seconds, when the flame
 * may spring up, and back after 1.1. Seconds of the world, like those of "cast".
 */
export const kindle: Performance = (p, c) => {
  const t = realTime(c);
  const side = toolHand(c, "lantern"); const s = side ? -1 : 1;
  const there = ramp(t, 0, .36) * (1 - ramp(t, .66, 1.1));
  p.beat = t < 1.1 ? 1 : 2; p.pace = 1.7;
  // A step ahead with the same foot, shoulder first.
  const foot = p.feet[side]; if (t < .7) { foot.z += .26; p.feet[side ? 0 : 1].z -= .05; }
  p.z += .15 * there; p.y -= .02 * there; p.pitch += .1 * there; p.bend += .13 * there; p.twist -= s * .3 * there; p.yaw -= s * .08 * there;
  p.nod += .26 * there; p.attend = 1 - .9 * there; p.squint = .2 * bump(t, .38, .8);
  const holds = holding(c, side) === "lantern";
  if (!holds && !isFree(c, side)) return;
  const limb = holds ? p.arms[side] : takeArm(p, side);
  const x = holds ? limb.x : .15; const y = holds ? limb.y : .95; const z = holds ? limb.z : .2;
  elbowTo(reachTo(limb, "body", mix(x, .06, there), mix(y, 1.2, there), mix(z, .75 - p.z, there)), .5, -.8, -.4);
  handTo(limb, -.16, mix(-.32, -.02, there), .95, -.9, .3, -.05);
  if (!holds) grasp(limb, .4, .5);
};

/** When the spoon hits the bowl, in seconds since the last round began. */
const taps = [.42, .68, .94, 1.72, 1.98, 2.24, 3.02, 3.2, 3.38, 3.64];
/**
 * The bakso seller behind his cart: ting, ting, ting with the spoon on the bowl, a look around for customers, then two ladles
 * from the pot into the bowl. Unless `style.pot` says otherwise the pot is .46 ahead and .13 toward the ladle, its rim .95 high.
 * `strain` jumps to 1 with every tap.
 */
export const serve: Performance = (p, c) => {
  const side = toolHand(c, "ladle"); const other: Side = side ? 0 : 1; const s = side ? -1 : 1;
  const { pot } = c.style; const ahead = pot?.ahead ?? .46; const aside = pot?.aside ?? .13; const rim = pot?.rim ?? .95;
  const cycle = c.t % 14.5; const round = Math.floor(c.t / 14.5) * 8;
  const busy = c.talking ? 0 : cycle < 4.2 ? 1 : cycle < 5.5 ? 2 : cycle < 6.4 ? 3 : cycle < 7.4 ? 4 : cycle < 8.3 ? 5 : cycle < 10.4 ? 6 : 0;
  p.beat = round + busy; p.pace = busy === 1 || busy === 3 || busy === 5 ? 1.05 : .85;
  p.bend += .03;
  // The bowl waits in the palm of the other hand, in front of the chest.
  const out = busy === 6 ? ramp(cycle, 8.4, 9) * (1 - ramp(cycle, 9.9, 10.4)) : 0;
  if (isFree(c, other) || holding(c, other) === "bowl") {
    const bowl = takeArm(p, other);
    elbowTo(reachTo(bowl, "chest", .09 + .02 * out, 1.09 + .06 * out, .29 + .17 * out), .7, -.75, -.3);
    handTo(bowl, -.5, .05, .86, .8, .2, .45);
    grasp(bowl, .42, .25);
  }
  if (c.talking) {
    // He goes on stirring while he talks, slowly, and what he holds has a part in it.
    if (!isFree(c, side)) dip(p, c, side, ahead, aside, rim, .045 * Math.cos(c.t * 1.8), .04 * Math.sin(c.t * 1.8));
    gesture(p, c, isFree(c, side) ? other : undefined);
  } else if (busy === 1) {
    let hit = 0;
    for (const at of taps) { const gone = cycle - at; if (gone > -.07 && gone < .13) hit = Math.max(hit, gone < 0 ? 1 + gone / .07 : 1 - gone / .13); }
    c.strain = hit;
    // The handle knocks on the rim, a flick of the wrist does the rest.
    const swing = .035 * (1 - hit);
    overBowl(p, c, side, -.03 + swing, 1.165 + swing * .6, .33, shorten(c, side, .3) - .06, .55 + swing * 2, .8, -.22);
    // Chin up, along the street and back again.
    const search = c.looking ? .25 : 1;
    p.turn += search * (.62 * ramp(cycle, .5, 1.4) - 1.2 * ramp(cycle, 1.9, 3) + .58 * ramp(cycle, 3.5, 4.2));
    p.twist += .2 * search * (ramp(cycle, .5, 1.4) - 2 * ramp(cycle, 1.9, 3) + ramp(cycle, 3.5, 4.2));
    p.nod -= .06; p.nod += .03 * hit; p.jaw = .22 * (bump(cycle, 2.3, 2.75) + bump(cycle, 2.7, 3.3));
  } else if (busy === 2 || busy === 4) {
    // Down into the pot and once around for the best pieces.
    const turn = c.t * 4.6;
    dip(p, c, side, ahead, aside, rim, .035 * Math.cos(turn), .03 * Math.sin(turn));
    p.pitch += .07; p.bend += .1; p.nod += .24; p.twist += s * .12; p.attend = .15;
  } else if (busy === 3 || busy === 5) {
    // Over to the bowl; the ladle tips when it gets there.
    const pour = ramp(cycle, busy === 3 ? 5.85 : 7.8, busy === 3 ? 6.2 : 8.15);
    overBowl(p, c, side, -.07, 1.21, .33, shorten(c, side, .34), mix(.3, .8, pour), mix(1, .55, pour), -.25);
    p.nod += .2; p.bend += .04; p.twist -= s * .08; p.attend = .15;
  } else {
    // Here you are. Between two bowls the ladle stays in the pot, with a hand on it.
    p.bend += .09 * out; p.nod += .1 * bump(cycle, 8.9, 9.6);
    dip(p, c, side, ahead, aside, rim, .01, .01);
  }
};

/** Stands with a book, or anything else that opens, on one forearm; the other hand rests on the page, follows a line, turns a leaf. */
export const read: Performance = (p, c) => {
  const side: Side = holding(c, 1) === "book" ? 1 : 0; const other: Side = side ? 0 : 1; const s = side ? -1 : 1;
  const cycle = c.t % 15.5; const turning = cycle > 7.2 && cycle < 8.7; const away = cycle > 11.6 && cycle < 14.2;
  p.beat = Math.floor(c.t / 15.5) * 4 + (turning ? 2 : away ? 3 : cycle > 8 ? 4 : 1); p.pace = .68;
  p.bend += .045; p.twist += s * .05;
  const arm = takeArm(p, side);
  // The forearm comes up from below, across the belly, and carries the weight; from above it would cut through the edge of the book.
  elbowTo(reachTo(arm, "chest", .035, 1.16 + .003 * c.noise(5), .27), .55, -.9, -.12);
  handTo(arm, -.86, .06, .5, .5, .1, .86);
  grasp(arm, .24, .1);
  if (away) {
    // A thought worth a look into the distance.
    p.nod -= .02; p.turn += s * -.3; p.tilt += s * .05;
  } else {
    // Eyes go along the lines, the head only hints at it.
    const line = (cycle % 1.9) / 1.9;
    p.nod += .36; p.turn += s * (.06 - .035 * (line < .85 ? line : (1 - line) * 5.6)); p.attend = c.looking ? .2 : 0; p.tilt += s * -.03;
  }
  if (!isFree(c, other)) return;
  const hand = takeArm(p, other);
  if (turning) {
    // Over the page, from one side to the other.
    const over = ramp(cycle, 7.45, 8.45);
    elbowTo(reachTo(hand, "chest", mix(.1, -.09, over), 1.24 + .06 * Math.sin(Math.PI * over), .295), .85, -.5, -.3);
    handTo(hand, -.7, -.25, .68, -.62, mix(.35, -.3, over), -.5);
    grasp(hand, .4, .7);
  } else {
    elbowTo(reachTo(hand, "chest", .055, 1.227, .28), .8, -.62, -.3);
    handTo(hand, -.72, -.14, .68, -.68, -.02, -.72);
    grasp(hand, .16, .12);
  }
  p.nod += .02 * clamp(c.noise(1)) * Math.sin(TAU * .08 * c.t);
};
