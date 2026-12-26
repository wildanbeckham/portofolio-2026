import { bump, clamp, mix, ramp, TAU } from "./math";
import { elbowTo, grasp, handTo, reachTo, type ArmPose, type Pose, type Side } from "./pose";
import { dice, fidget, foldHands, restHands, restPose } from "./habits";
import { sip } from "./meal";
import { freeHand, handOnKnee, holding, isFree, takeArm, type Performance, type Scene } from "./scene";
import { isPole } from "./style";

/**
 * Being among people: standing about, looking around, greeting, talking. A new `beat` starts a new key pose;
 * the rig eases into it and keeps the momentum, so each pose only has to say where the body wants to be.
 */

export const idle: Performance = (p, c) => {
  // Another way to stand every quarter of a minute or so; hanging arms are the most common.
  const turn = Math.floor(c.t / 14 + .35 * Math.sin(c.style.phase * 9) + .3);
  p.beat = turn % 8;
  p.pace = .7;
  if (turn) restHands(p, c, restPose(c, turn));
  if (!sip(p, c)) fidget(p, c);
};

/** Searching the distance. At first a hand shades the eyes, or lifts the brim of a hat; whoever goes on looking finds other ways to stand, and never the same rhythm. */
export const look: Performance = (p, c) => {
  const own = c.style.phase * 5;
  const clock = c.t + 1.1 * (Math.sin(c.t * .23 + own) - Math.sin(own));
  const round = Math.floor(clock / 7.2); const cycle = clock - round * 7.2;
  const how = round ? dice(round * 7.13 + own) : 0;
  const side = freeHand(c); const out = side ? -1 : 1;
  // Whoever is asked to look at something far over on the other side leaves the hand down.
  const lifts = how < .27 && isFree(c, side) && !(c.looking && out * Math.atan2(c.target[0], c.target[2]) < -.35);
  const s = lifts ? -out : out * (round && dice(round * 3.7 + own) < .5 ? -1 : 1);
  // Out to one side, a long look, across to the other, and back.
  const sweep = ramp(cycle, .25, .95) - 1.95 * ramp(cycle, 2.3, 3.3) + .95 * ramp(cycle, 5.1, 6);
  // With a hand at the brow it goes to that side first. Away from it a glance has to do, or the forearm would cross the face.
  const far = c.looking ? 0 : -s * sweep * (round ? .7 + .5 * dice(round * 5.3 + own) : 1) * (lifts && sweep < 0 ? .3 : 1);
  const still = c.move < .02; const busy = still && cycle > .15 && cycle < 4.7;
  const shade = busy && lifts; const tall = busy && how > .8;
  p.beat = round * 4 + (shade ? 1 : tall ? 2 : 0); p.pace = .9;
  p.turn += far * .62;
  p.twist += far * .3;
  p.yaw += far * .1;
  p.x += far * .014;
  p.bend += .05;
  p.nod += .02 * c.noise(1);
  p.squint = busy ? .12 : 0;
  if (shade) {
    c.habit.which = -1;
    const limb = takeArm(p, side); const rim = c.style.brim;
    limb.shrug = .04;
    if (rim) {
      const ahead = rim * .8 + .012;
      elbowTo(reachTo(limb, "head", rim * .6 + .042, 1.706 + ahead * .3, ahead), 1, -.75, .1);
      handTo(limb, -.78, .12, -.6, .5, -.3, -.8); grasp(limb, .42, .45);
      p.nod -= .04;
      return;
    }
    // The edge of the hand touches the brow, or the rim of a helmet; the elbow stands out to the side.
    elbowTo(reachTo(limb, "head", .078, 1.688, .112 + c.style.brow), 1, -.4, -.15);
    handTo(limb, -.93, .13, .34, .28, -.2, -.94);
    grasp(limb, .1, .05);
    p.nod += .06;
    p.squint = .28;
    return;
  }
  if (tall) {
    // Up on the toes, to see over whatever is in the way.
    for (const foot of p.feet) foot.heel = .4;
    p.y += .05; p.z += .02; p.bend -= .05; p.nod -= .05;
    for (const limb of p.arms) { limb.out += .06; limb.shrug += .02; }
  } else if (round && still) restHands(p, c, restPose(c, round + 3));
  if (!sip(p, c)) fidget(p, c, true);
};

export const wave: Performance = (p, c) => {
  const cycle = c.t % 5.8;
  const side = freeHand(c);
  const s = side ? -1 : 1;
  const up = cycle > .1 && cycle < 2.75;
  p.beat = Math.floor(c.t / 5.8) * 3 + (cycle <= .1 ? 0 : up ? 1 : 2);
  if (cycle <= .1) {
    // The arm dips before it flies up.
    p.arms[side].fore -= .16; p.arms[side].out += .12;
    p.lean -= s * .03;
    return;
  }
  if (!up) return;
  const swing = ramp(cycle, .28, .55) * (1 - ramp(cycle, 2.3, 2.7));
  const beat = TAU * 2.3 * (cycle - .3);
  const limb = takeArm(p, side);
  limb.out = 1.22; limb.fore = 1.22; limb.turn = .16;
  limb.elbow = 1.68 + .34 * Math.sin(beat) * swing;
  limb.side = -.24 * Math.sin(beat - .8) * swing;
  limb.wrist = -.08; limb.roll = 0;
  limb.shrug = .02 + .01 * Math.sin(beat) * swing;
  // A held tool is raised in greeting instead, along the line of the forearm; a ladle hangs from the fist and is turned up for it.
  if (isFree(c, side)) grasp(limb, .05, 0); else { grasp(limb, 1); limb.cant = holding(c, side) === "ladle" ? -1.35 : 1.25; }
  p.lean += s * (.05 + .012 * Math.sin(beat) * swing);
  p.x -= s * .012;
  p.twist += s * .06;
  p.tilt -= s * .07;
  p.nod -= .03;
};

/** One hand of a conversation, measured from the chest so it rides along with the speaker. */
type Gesture = (limb: ArmPose, push: number) => void;
const gestures: Gesture[] = [
  // Ready in front of the belt.
  (limb, push) => { elbowTo(reachTo(limb, "chest", .1, 1.04 + push * .02, .21), .7, -.7, -.35); handTo(limb, -.5, -.05, .86, -.15, .98, .1); grasp(limb, .34, .15); },
  // An open palm offers the point.
  (limb, push) => { elbowTo(reachTo(limb, "chest", .23, 1.15 - push * .035, .33 + push * .03), .6, -.8, -.4); handTo(limb, .28, .16, .94, .9, .3, -.3); grasp(limb, .14, .05); },
  // A flat hand sets things in order.
  (limb, push) => { elbowTo(reachTo(limb, "chest", .1, 1.2 - push * .07, .33 + push * .02), .75, -.6, -.4); handTo(limb, -.16, .12, .98, .05, .99, -.1); grasp(limb, .08, .25); },
  // Fingertips on the chest: me.
  (limb, push) => { elbowTo(reachTo(limb, "chest", .0, 1.27, .125 + push * .006), .8, -.6, .1); handTo(limb, -.93, .3, .06, .26, .92, .1); grasp(limb, .16, .1); },
  // Out to the side: over there.
  (limb, push) => { elbowTo(reachTo(limb, "chest", .43 + push * .03, 1.2 + push * .02, .29), .3, -.9, -.5); handTo(limb, .74, .12, .66, .5, .55, -.66); grasp(limb, .2, .05); },
  // Finger and thumb hold a small, exact thing.
  (limb, push) => { elbowTo(reachTo(limb, "chest", .13, 1.27 - push * .045, .29), .75, -.65, -.3); handTo(limb, -.25, .5, .83, -.2, .84, -.5); grasp(limb, .62, .8); },
];

/** What each of those makes of a hand that has something in it: up, outward and ahead, in metres. */
const carried = [[.012, 0, .01], [.085, .03, .07], [.05, -.02, .06], [.1, -.06, -.02], [.075, .11, .03], [.06, -.02, .05]] as const;
/** A full hand has its say without letting go: a basket rises and swings out, a staff is lifted and set down, a ladle comes out of the soup. */
function underline(p: Pose, c: Scene, side: Side, which: number, push: number) {
  const limb = p.arms[side]; const { talk } = c; const kind = holding(c, side); const full = !isFree(c, side ? 0 : 1);
  if (isPole(kind)) {
    // Once or twice for a thought, now and then not at all.
    const own = dice(talk.count * 3.1 + side);
    if (own < .2) return;
    c.tap[side] = (full ? .065 : .042) * bump(talk.since, .1, .46) + (own > .55 ? .03 * bump(talk.since, .5, .8) : 0);
    limb.shrug += .35 * c.tap[side];
  } else if (which >= 0 && kind !== "shield") {
    // The fuller the hands, the more a single one has to say. A shield on the arm would only hide the face.
    const part = carried[which]; const wide = kind === "lantern" && full ? .85 : 1; const up = (part[0] + (which ? .03 : .01) * push) * (kind === "ladle" ? 2.1 : wide);
    // The elbow stays low, or the sleeve pushes through whatever lies over the shoulder.
    if (limb.reach) { limb.y += .8 * up; limb.x += part[1] * wide; limb.z += part[2] * wide; limb.ey -= .4; limb.ex *= .7; } else { limb.fore += 2.6 * up; limb.elbow += 5.2 * up; limb.out += 1.6 * part[1]; }
  }
}

/**
 * Hands follow the voice: they rise for a thought, beat with the words that matter, and go back to rest, for as long as the
 * temper of the speaker allows. `busy` is a hand with other work.
 */
export function gesture(p: Pose, c: Scene, busy?: Side) {
  const { talk } = c;
  talk.since += c.dt;
  if (talk.since >= talk.until) {
    talk.since = 0;
    talk.count++;
    const lively = clamp(c.style.energy, .5, 1.5) - .5;
    // Small movements of two full hands need more of them, or the speaker looks like a doll.
    const full = !isFree(c, 0) && !isFree(c, 1);
    if ((talk.left >= 0 || talk.right >= 0) && c.random() < mix(.95, .5, lively) * (full ? .6 : 1)) {
      talk.left = talk.right = -1;
      talk.until = (1.2 + c.random() * mix(5, 2.2, lively)) * (full ? .55 : 1);
    } else {
      talk.until = 1.05 + c.random() * 1.5;
      const next = 1 + Math.floor(c.random() * (gestures.length - 1));
      const both = c.random() < .3;
      const other = c.random() < .3 ? 0 : -1;
      // Two full hands take turns; as long as one of them is free that one does the talking.
      const right = busy !== 1 && (full || isFree(c, 1)) && (c.random() < (full ? .32 : .72) || !full && !isFree(c, 0) || busy === 0);
      // One hand leads; the other joins in, waits near the belt, or hangs.
      talk.right = right || both ? next : other;
      talk.left = !right || both ? next : other;
      // Two hands on one chest or two arms pointing apart would be too much.
      if (both && (next === 3 || next === 4)) talk.left = -1;
      if (c.strapped) { talk.left = -1; if (!talk.right) talk.right = -1; }
    }
  }
  p.beat += talk.count;
  // Whoever sits has a lap to rest them on.
  if (busy === undefined && (!p.seated || c.strapped) && talk.left < 0 && (talk.right < 0 || c.strapped)) restHands(p, c, restPose(c, talk.count >> 3));
  // The hand lands on the words that matter.
  const push = Math.max(.35 * bump(talk.since, .2, .55), c.stress);
  for (let i = 0; i < 2; i++) {
    const which = i ? talk.right : talk.left;
    if (i === busy) continue;
    if (!isFree(c, i as Side)) { underline(p, c, i as Side, which, push * (.4 + .6 * c.voice)); continue; }
    if (which < 0) continue;
    // In front of the belt there is a lap in the way as soon as somebody sits.
    if (!which && p.seated) { handOnKnee(p, c, i as Side); continue; }
    const limb = takeArm(p, i as Side);
    gestures[which](limb, push * (.4 + .6 * c.voice));
    if (p.seated) limb.y += .09;
    p.twist += (i ? .035 : -.035) * (which ? 1 : 0);
  }
  p.nod += .045 * push * (.3 + .7 * c.voice);
  p.bend += .02 * push;
  if (busy === undefined && !isFree(c, 0) && !isFree(c, 1)) {
    // With both hands full the body says the rest.
    p.twist += .08 * Math.sin(talk.count * 2.1); p.bend += .035 * Math.sin(talk.count * 1.3 + 1); p.x += .02 * Math.sin(talk.count * 2.9); p.lean -= .05 * Math.sin(talk.count * 2.9);
  }
  p.tilt += .05 * Math.sin(talk.count * 2.4);
  p.turn += .06 * Math.sin(talk.count * 1.7 + 1);
}
export const talk: Performance = (p, c) => { p.beat = 0; p.pace = 1.05; p.bend += .015; gesture(p, c); };

/** Full hands cannot be folded. Their owner hitches up the load now and then, leans on the stick for a while and off it again. */
function bearLoad(p: Pose, c: Scene) {
  const long = 4.4; const spell = c.t / long; const round = Math.floor(spell); const t = c.t - round * long;
  const lean = (which: number) => 2 * dice(which * 5.3 + c.style.phase) - 1;
  const over = mix(lean(round), lean(round + 1), ramp(t, long - 1.3, long)); const own = dice(round * 7.9 + c.style.phase);
  p.x += .026 * over; p.lean -= .05 * over; p.twist += .07 * over; p.bend += .03 * (over + 1);
  for (const side of [0, 1] as const) {
    const limb = p.arms[side];
    if (isPole(holding(c, side))) { if (own > .62) c.tap[side] = .05 * bump(t, 1.7, 2.2); continue; }
    const up = own < .75 ? bump(t, .3, 1.5) : 0;
    limb.shrug += .07 * up; if (limb.reach) { limb.y += .07 * up; limb.x -= .03 * up; } else limb.elbow += .35 * up;
  }
}

export const listen: Performance = (p, c) => {
  p.beat = 1;
  p.pace = .8;
  p.bend += .035;
  // The head leans one way for a while, then another.
  const since = c.t / 4.7 + 1; const leaning = (which: number) => Math.sin(which * 1.9 + c.style.phase);
  p.tilt += .075 * mix(leaning(Math.floor(since)), leaning(Math.floor(since) + 1), ramp(since % 1, .82, 1));
  // Two or three nods, then quiet again.
  const cycle = (c.t + 1.4) % 4.3;
  p.nod += .1 * (bump(cycle, 1.6, 1.98) + .75 * bump(cycle, 2, 2.36) + (Math.floor(c.t / 4.3) % 2 ? .5 * bump(cycle, 2.4, 2.74) : 0));
  const turn = Math.floor(c.t / 11 + .4 * Math.sin(c.style.phase * 5));
  p.beat += turn % 7 + 1;
  // Many fold their hands as soon as somebody speaks to them.
  const rest = turn < 1 && c.style.phase % 1 < .6 ? 2 : restPose(c, turn);
  if (c.move < .02 && !isFree(c, 0) && !isFree(c, 1)) bearLoad(p, c);
  if (rest === 2 && !c.strapped) { if (c.move < .02 && isFree(c, 0) && isFree(c, 1)) foldHands(p); } else restHands(p, c, rest);
  if (!sip(p, c)) fidget(p, c, true);
};

export const beckon: Performance = (p, c) => {
  const cycle = c.t % 4.4;
  const side = freeHand(c);
  const s = side ? -1 : 1;
  p.beat = Math.floor(c.t / 4.4) * 2 + (cycle > .12 && cycle < 3.5 ? 1 : 0);
  if (cycle <= .12 || cycle >= 3.5) return;
  // Three slow curls of the hand, each pulling the forearm along a little.
  const pull = bump(cycle, .55, 1.35) + bump(cycle, 1.4, 2.2) + bump(cycle, 2.25, 3.1);
  if (isFree(c, side)) {
    const limb = takeArm(p, side);
    elbowTo(reachTo(limb, "body", .15 + .02 * pull, 1.19 + .06 * pull, .5 - .1 * pull), .35, -1, -.1);
    handTo(limb, -.05, .1 + .5 * pull, .95, .98, .1, .05);
    grasp(limb, .1 + .8 * pull, .05);
  } else {
    // With both hands full, a toss of the head says it too.
    p.nod -= .26 * pull; p.turn += s * .2 * pull;
  }
  p.bend += .07 - .03 * pull;
  p.twist -= s * .14;
  p.tilt += s * .13;
  p.z += .015;
};

export const stare: Performance = (p, c) => {
  p.beat = 1;
  p.pace = .45;
  p.bend += .07;
  p.tilt += .27 * ramp(c.t, .4, 1.6);
  p.nod += .05;
  for (let i = 0; i < 2; i++) if (isFree(c, i as Side)) {
    const limb = takeArm(p, i as Side);
    limb.fore = .06; limb.out = .1; limb.elbow = .16; limb.curl = .4;
  }
};

export const bow: Performance = (p, c) => {
  const down = c.t > .16 && c.t < 1.35;
  p.beat = c.t <= .16 ? 0 : down ? 1 : 2;
  p.pace = down ? .82 : .72;
  if (c.t <= .16) { p.bend -= .05; p.nod -= .04; return; }
  if (!down) return;
  const side = freeHand(c);
  const other: Side = side ? 0 : 1;
  p.pitch += .4; p.bend += .34; p.nod += .16; p.follow = .92;
  p.z -= .085; p.y -= .035;
  p.feet[side].z -= .14; p.feet[side].heel = .16;
  if (isFree(c, side) && !c.strapped) {
    const limb = takeArm(p, side);
    elbowTo(reachTo(limb, "chest", -.025, 1.28, .128), .9, -.3, .1);
    handTo(limb, -.95, .28, .05, .26, .93, .1);
    grasp(limb, .1, .1);
  }
  if (isFree(c, other)) { const limb = takeArm(p, other); limb.fore = -.55; limb.out = .32; limb.elbow = .35; limb.roll = .7; }
  p.nod += .02 * clamp(c.noise(0));
  p.lean *= mix(1, .3, ramp(c.t, .1, .5));
};
