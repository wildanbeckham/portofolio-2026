import * as THREE from "three";
import { boneNames, type BoneName, type PersonSkeleton } from "@/components/people/skeleton";
import { clamp, createDecay, difference, euler, hypot, multiply, normalize, nudge, rotate, setDecay } from "./math";
import type { Side } from "./pose";

const find = (name: BoneName) => boneNames.indexOf(name);
export const HIPS = find("hips");
export const SPINE = find("spine");
export const CHEST = find("chest");
export const NECK = find("neck");
export const HEAD = find("head");
export const JAW = find("jaw");
export const EYES = [find("eyeL"), find("eyeR")] as const;
export const LIDS = [find("lidL"), find("lidR")] as const;
/** First bone of an arm: shoulder, upper arm, forearm, hand, fingers and thumb follow each other. */
export const ARMS = [find("shoulderL"), find("shoulderR")] as const;
/** First bone of a leg: thigh, shin, foot and toes follow each other. */
export const LEGS = [find("upperLegL"), find("upperLegR")] as const;
/** +1 on the person's own left, where x is positive. */
export const signOf = (side: Side) => side ? -1 : 1;

/** Heavy parts are slow to follow a new pose and hands arrive last, so nothing starts or stops at once. */
const tempo = [
  { frequency: 9.5, damping: .88 }, // trunk
  { frequency: 10, damping: .9 }, // neck and head
  { frequency: 11.5, damping: .84 }, // shoulder and upper arm
  { frequency: 11, damping: .78 }, // forearm
  { frequency: 10.5, damping: .7 }, // hand
  { frequency: 15, damping: .9 }, // fingers
  { frequency: 11, damping: .86 }, // legs that hang free
];
const FOREARM = 3;
/** As far as an elbow folds, radians. */
export const FOLDED = 2.6;
const LEG_GROUP = 6;
function groupOf(name: string) {
  if (/^(hips|spine|chest)$/.test(name)) return 0;
  if (/^(neck|head)$/.test(name)) return 1;
  if (/^(shoulder|upperArm)/.test(name)) return 2;
  if (/^lowerArm/.test(name)) return FOREARM;
  if (/^hand/.test(name)) return 4;
  if (/^(fingers|thumb)/.test(name)) return 5;
  return LEG_GROUP;
}

export type Rig = ReturnType<typeof createRig>;

/**
 * The skeleton as flat arrays, plus the one trick behind every transition: when a new pose starts, the
 * gap between what was on screen and the new pose (and its speed) is remembered and springs to zero.
 * So a pose can be interrupted at any moment, and only one pose is ever computed.
 */
export function createRig(person: PersonSkeleton) {
  const names = person.order;
  const count = names.length;
  const nodes = names.map((name) => person.bone(name));
  const parents = new Int16Array(nodes.map((node) => nodes.indexOf(node.parent as THREE.Bone)));
  const rest = new Float64Array(names.flatMap((name) => person.rest.get(name)!.toArray()));
  /** Rotation against the parent, then rotation and joint position in the person's own space. */
  const local = new Float64Array(count * 4);
  const world = new Float64Array(count * 4);
  const at = new Float64Array(count * 3);
  /** Bones this module moves. Extras nobody asked us to move keep whatever they are given. */
  const driven = new Uint8Array(count).fill(1, 0, boneNames.length);
  for (let i = 0; i < count; i++) local[i * 4 + 3] = world[i * 4 + 3] = 1;

  const body = boneNames.length;
  const core = local.subarray(0, body * 4);
  const group = new Uint8Array(boneNames.map(groupOf));
  const shown = new Float64Array(body * 4);
  const before = new Float64Array(body * 4);
  /** The poses asked for in the last two frames, to tell a new pose from a movement that simply goes on. */
  const goal = new Float64Array(body * 4);
  const goalBefore = new Float64Array(body * 4);
  const jump = new Float64Array(6);
  const gap = new Float64Array(body * 3);
  const drift = new Float64Array(body * 3);
  const decays = tempo.map(createDecay);
  /** The pelvis moves as well as turns, so its place eases in the same way. */
  const pelvis = new Float64Array(3);
  const pelvisGoal = new Float64Array(3);
  const pelvisLast = new Float64Array(3);
  const pelvisShown = new Float64Array(3);
  const pelvisBefore = new Float64Array(3);
  const pelvisGap = new Float64Array(3);
  const pelvisDrift = new Float64Array(3);
  /** The hips without the turn toward a new heading: turning is not a pose, so no transition may touch it. */
  const bare = new Float64Array(4);
  let fresh = false;
  let sudden = true;
  /** Set for a frame that starts from nothing: whatever was on screen before says nothing about speed. */
  let halted = false;
  let span = 0;
  let legsFresh = false;
  let pace = 1;
  let lastDt = 1 / 60;

  // Everything starts where a person at attention has it.
  pelvis.set(person.rest.get("hips")!.toArray());
  for (let i = 0; i < count; i++) place(i);
  const size = (name: BoneName) => person.rest.get(name)!.length();
  const lengths = { upperArm: size("lowerArmL"), forearm: size("handL"), thigh: size("lowerLegL"), shin: size("footL") };

  /** Joint position and rotation in the person's space, from the parent's and the bone's own rotation. */
  function place(i: number) {
    const p = parents[i];
    if (p < 0) {
      for (let k = 0; k < 4; k++) world[i * 4 + k] = local[i * 4 + k];
      for (let k = 0; k < 3; k++) at[i * 3 + k] = pelvis[k];
      return;
    }
    multiply(world, i * 4, world, p * 4, local, i * 4);
    rotate(at, i * 3, world, p * 4, rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]);
    for (let k = 0; k < 3; k++) at[i * 3 + k] += at[p * 3 + k];
  }
  /** Did the pose asked for leave the path it was on, or does it simply move on? */
  function leaps(i: number) {
    difference(jump, 0, local, i * 4, goal, i * 4);
    difference(jump, 3, goal, i * 4, goalBefore, i * 4);
    return Math.abs(jump[0] - jump[3]) + Math.abs(jump[1] - jump[4]) + Math.abs(jump[2] - jump[5]) > .025;
  }
  /** An elbow bends one way and rolls, nothing else: these two angles. */
  function hinge(o: number, q: Float64Array, i: number) {
    const sign = q[i + 3] < 0 ? -1 : 1;
    const y = q[i + 1] * sign; const w = q[i + 3] * sign;
    const cos = Math.max(hypot(y, w), 1e-6);
    jump[o] = 2 * Math.atan2(-sign * (q[i] * w + q[i + 2] * y) / cos, cos); jump[o + 1] = 2 * Math.atan2(y, w);
  }
  /** Ease from the last pose into the one just set for this bone, then place it. */
  function finish(i: number) {
    const o = i * 3;
    const decay = decays[group[i]];
    const elbow = group[i] === FOREARM;
    if ((legsFresh && group[i] === LEG_GROUP) || (fresh && leaps(i))) {
      if (elbow) {
        // Eased as a free rotation, an elbow would have to be forced back onto its hinge, and flips over on the way.
        hinge(0, shown, i * 4); hinge(2, local, i * 4); hinge(4, before, i * 4);
        for (let k = 0; k < 2; k++) { gap[o + k] = jump[k] - jump[2 + k]; drift[o + k] = jump[k] - jump[4 + k]; }
      } else {
        difference(gap, o, shown, i * 4, local, i * 4);
        difference(drift, o, shown, i * 4, before, i * 4);
      }
      for (let k = o; k < o + 3; k++) drift[k] = clamp(drift[k] / lastDt, -14, 14);
    }
    for (let k = i * 4; k < i * 4 + 4; k++) { goalBefore[k] = halted ? local[k] : goal[k]; goal[k] = local[k]; }
    for (let k = o; k < o + 3; k++) {
      const x = gap[k];
      const v = drift[k];
      gap[k] = decay.a * x + decay.b * v;
      drift[k] = decay.c * x + decay.d * v;
    }
    if (elbow) {
      hinge(0, local, i * 4);
      euler(local, i * 4, -clamp(jump[0] + gap[o], 0, FOLDED), jump[1] + gap[o + 1], 0);
    } else nudge(local, i * 4, gap[o], gap[o + 1], gap[o + 2]);
    if (i !== HIPS) place(i);
  }
  /** The hips are finished on their own terms and then turned toward where the body is heading. */
  function finishHips(heading: Float64Array) {
    finish(HIPS);
    for (let k = 0; k < 4; k++) bare[k] = local[HIPS * 4 + k];
    multiply(local, HIPS * 4, heading, 0, local, HIPS * 4);
    place(HIPS);
  }
  function finishPelvis(x: number, y: number, z: number) {
    const decay = decays[0];
    pelvisGoal[0] = x; pelvisGoal[1] = y; pelvisGoal[2] = z;
    for (let k = 0; k < 3; k++) {
      if (fresh && Math.abs(pelvisGoal[k] - pelvisLast[k]) > .004) {
        pelvisGap[k] = pelvisShown[k] - pelvisGoal[k];
        pelvisDrift[k] = clamp((pelvisShown[k] - pelvisBefore[k]) / lastDt, -3, 3);
      }
      pelvisLast[k] = pelvisGoal[k];
      const x0 = pelvisGap[k];
      const v0 = pelvisDrift[k];
      pelvisGap[k] = decay.a * x0 + decay.b * v0;
      pelvisDrift[k] = decay.c * x0 + decay.d * v0;
      pelvis[k] = pelvisGoal[k] + pelvisGap[k];
    }
  }

  return {
    person, count, nodes, parents, rest, local, world, at, driven, pelvis, lengths, unit: person.unit,
    /** How far the fingers turn for a full curl; with a second joint of their own each of the two turns less. */
    fold: person.has("fingersL.again") ? 1.3 : 1.75,
    /** How far the front of the trunk stands out beyond an ordinary one, adult metres. */
    belly: 0,
    /** How far a held tool leans in each fist right now, see ArmPose.cant. */
    cant: new Float64Array(2),
    /** Half the twist between upper arm and hand in the last frame, and where each elbow pointed, seen from the chest. */
    wrung: new Float64Array(2), elbows: new Float64Array(6),
    /** True in a frame in which a new pose begins, so nothing has to go on from where it was. */
    starts: () => sudden,
    dt: () => span,
    place, finish, finishHips, finishPelvis,
    /** Whether a bone is another one, or hangs from it. */
    under(bone: number, other: number) {
      for (let i = bone; i >= 0; i = parents[i]) if (i === other) return true;
      return false;
    },
    /** Place a bone that somebody else moves, just as its node stands now. */
    follow(i: number) {
      const p = parents[i]; const { quaternion: turn, position } = nodes[i];
      local[i * 4] = turn.x; local[i * 4 + 1] = turn.y; local[i * 4 + 2] = turn.z; local[i * 4 + 3] = turn.w;
      multiply(world, i * 4, world, p * 4, local, i * 4);
      rotate(at, i * 3, world, p * 4, position.x, position.y, position.z);
      for (let k = 0; k < 3; k++) at[i * 3 + k] += at[p * 3 + k];
    },
    /** Start a frame. `ease` begins a transition for the whole body, `legs` only for the legs. */
    begin(dt: number, ease: boolean, nextPace: number, legs: boolean) {
      fresh = sudden = ease;
      span = dt;
      legsFresh = legs;
      if (ease) pace = nextPace;
      for (let i = 0; i < tempo.length; i++) setDecay(decays[i], tempo[i].frequency * pace, tempo[i].damping, dt);
    },
    /** Remember what this frame showed. The pelvis is passed without its bounce, which is not a pose. */
    end(dt: number, calm: Float64Array) {
      before.set(shown);
      shown.set(core);
      shown.set(bare, HIPS * 4);
      pelvisBefore.set(pelvisShown);
      pelvisShown.set(calm);
      if (halted) { before.set(shown); pelvisBefore.set(pelvisShown); halted = false; }
      if (dt > 1e-5) lastDt = dt;
      fresh = legsFresh = false;
    },
    /** Forget every transition: the next pose is taken at once. */
    still() {
      gap.fill(0); drift.fill(0);
      pelvisGap.fill(0); pelvisDrift.fill(0);
      fresh = legsFresh = false;
      sudden = halted = true;
    },
    /** A foot that stands on the ground is placed by the ground, not by a transition. */
    clearLeg(side: Side) {
      for (let i = LEGS[side] * 3; i < (LEGS[side] + 4) * 3; i++) gap[i] = drift[i] = 0;
    },
    write() {
      for (let i = 0; i < count; i++) if (driven[i]) {
        normalize(local, i * 4);
        nodes[i].quaternion.fromArray(local, i * 4);
      }
      nodes[HIPS].position.fromArray(pelvis);
    },
  };
}
