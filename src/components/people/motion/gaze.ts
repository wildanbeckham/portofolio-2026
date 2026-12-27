import * as THREE from "three";
import type { Gait } from "./gait";
import { seenFrom, type Level } from "./limbs";
import { clamp, createDecay, createFollower, euler, follow, hold, mix, ramp, setDecay, TAU } from "./math";
import { createSpeech } from "./speech";
import { EYES, HEAD, JAW, LIDS, type Rig } from "./rig";
import type { Track } from "./track";

/** How far the upper lid turns to close the eye. */
const SHUT = .85;
/** Height of the eyes above the head joint of an adult. */
const eyeHeight = .068;

/**
 * Where someone looks: eyes jump first, the head follows, the chest gives in a little. Between glances the
 * eyes wander and blink at uneven moments, which is most of what separates a person from a statue.
 */
export function createGaze(rig: Rig, track: Track, gait: Gait, random: () => number) {
  const fast = createDecay(); const quick = createDecay(); const calm = createDecay(); const slow = createDecay();
  const yaw = createFollower(); const pitch = createFollower();
  const chestTurn = createFollower(); const presence = createFollower(); const ahead = createFollower();
  const eyeYaw = createFollower(); const eyePitch = createFollower();
  /** From the head joint to the point looked at, in the person's space, and the same as angles. */
  const target = new Float64Array(3);
  const angles = new Float64Array(2);
  let wanderYaw = 0; let wanderPitch = 0; let share = .4; let wander = .5 + random();
  let blink = -1; let nextBlink = .6 + random() * 3; let again = false;
  let shoulder = 0; let time = random() * 9; let aimed = false;
  const speech = createSpeech(random);

  const gaze = {
    /** Turns the body adds to the head and the chest. */
    turn: 0, nod: 0, chest: 0,
    /** The place looked at, in adult metres: to the person's left, above the ground, ahead. */
    goal: new Float64Array(3),
    /** 0 silent to 1 in full flow, and a pulse on every word that matters; gestures lean on both. */
    voice: 0, stress: 0,
    /** 0 human, 1 turns further than a neck should. */
    eerie: 0,
    /** 1 lets the eyes roam, 0 keeps them still. */
    restless: 1,
    reset() {
      for (const item of [yaw, pitch, chestTurn, presence, ahead, eyeYaw, eyePitch]) hold(item, 0);
      wanderYaw = wanderPitch = shoulder = 0;
      speech.reset();
      blink = -1;
    },
    /** Before the body is posed: decide where to look, as seen from a level head. `reach` is how much the chest may help. */
    update(dt: number, look: THREE.Vector3 | null | undefined, level: Level, still: boolean, reach: number) {
      setDecay(fast, 34, 1, dt); setDecay(calm, 7.5, .95, dt); setDecay(slow, 4.2, 1, dt);
      let goalYaw = 0; let goalPitch = 0; let there = 0;
      if (!look) aimed = false;
      if (look) {
        track.seen(target, look.x, look.y, look.z);
        // An arm that points there swings over to a new place, it does not jump.
        const soon = still || !aimed ? 1 : 1 - Math.exp(-dt * 7);
        aimed = true;
        for (let k = 0; k < 3; k++) { gaze.goal[k] += (target[k] / rig.unit - gaze.goal[k]) * soon; target[k] -= rig.at[HEAD * 3 + k]; }
        target[1] -= eyeHeight * rig.unit;
        seenFrom(angles, level.rotation, 0, target[0], target[1], target[2]);
        // Someone passing behind is followed over the same shoulder until they show up on the other side.
        let around = angles[0];
        if (Math.abs(around) > 2.2 && shoulder && Math.sign(around) !== shoulder) around += TAU * shoulder;
        else shoulder = Math.sign(around);
        const limit = mix(1.75, 2.9, gaze.eerie);
        there = 1 - ramp(Math.abs(around), limit + .5, limit + 1.1);
        goalYaw = clamp(around, -limit, limit);
        goalPitch = clamp(angles[1], -.75, .8);
      }
      if (still) hold(presence, there);
      const here = clamp(follow(presence, there, slow));
      wander -= dt;
      if (wander <= 0) {
        // A glance: mostly small and near the horizon, rarely far to the side.
        const wide = random() < .25;
        wanderYaw = (random() - .5) * (wide ? 1.5 : .6);
        wanderPitch = (random() - .42) * (wide ? .3 : .2);
        share = wide ? .75 : .3 + random() * .3;
        wander = .7 + random() * (wide ? 1.4 : 2.8);
      }
      const roam = (1 - here) * gaze.restless * mix(1, .45, gait.move);
      const chestGoal = clamp(goalYaw * .24, -.38, .38) * here * reach;
      const yawGoal = goalYaw * here + wanderYaw * share * roam;
      const pitchGoal = goalPitch * .8 * here + (wanderPitch * share + .05 * gait.move) * roam;
      if (still) { hold(chestTurn, chestGoal); hold(yaw, yawGoal); hold(pitch, pitchGoal); }
      const neck = mix(1.2, 2.45, gaze.eerie);
      // Whoever turns looks there first: the head runs ahead of the shoulders, and those ahead of the feet.
      const lead = follow(ahead, clamp(track.spin * .12, -.55, .55), setDecay(quick, 14, 1, dt)) * (1 - here);
      gaze.chest = follow(chestTurn, chestGoal, slow) + lead * .35;
      gaze.turn = clamp(follow(yaw, yawGoal, calm) + lead * .8, -neck, neck);
      gaze.nod = clamp(follow(pitch, pitchGoal, calm), -.6, .65);
      // Nobody keeps their head still while they speak, whatever the rest of them is doing.
      time += dt;
      gaze.nod += .05 * gaze.stress - .02 * gaze.voice * Math.sin(time * 2.3);
      gaze.turn += .05 * gaze.voice * Math.sin(time * 1.7);
    },
    /** After the head is placed: aim the eyes, close the lids, move the jaw. */
    finish(dt: number, looking: boolean, still: boolean, talking: boolean, squint: number, jaw: number) {
      const { local, world } = rig;
      const here = clamp(presence.value);
      const roam = (1 - here) * gaze.restless;
      let goalYaw = clamp(wanderYaw - gaze.turn, -.45, .45) * roam;
      let goalPitch = clamp(wanderPitch - gaze.nod, -.25, .25) * roam;
      if (looking) {
        // Measured again from where the head really is, so the eyes stay on target while the head catches up.
        seenFrom(angles, world, HEAD * 4, target[0], target[1], target[2]);
        goalYaw += angles[0] * here; goalPitch += angles[1] * here;
      }
      goalYaw = clamp(goalYaw, -.55, .55); goalPitch = clamp(goalPitch, -.36, .4);
      if (still) { hold(eyeYaw, goalYaw); hold(eyePitch, goalPitch); }
      const turned = follow(eyeYaw, goalYaw, fast);
      const dropped = follow(eyePitch, goalPitch, fast);
      // A blink takes about a fifth of a second and opens slower than it shuts.
      nextBlink -= dt * (gaze.eerie > .5 ? .12 : 1);
      if (speech.update(dt, talking && !still) && random() < .5) nextBlink = Math.min(nextBlink, .05 + random() * .2);
      if (nextBlink <= 0 && blink < 0) {
        blink = 0;
        again = !again && random() < .18;
        nextBlink = again ? .24 : 1.4 + random() * random() * 7;
      }
      let shut = 0;
      if (blink >= 0) {
        blink += dt;
        shut = blink < .07 ? ramp(blink, 0, .07) : 1 - ramp(blink, .1, .24);
        if (blink > .25) blink = -1;
      }
      if (still) shut = 0;
      const lid = clamp(Math.max(shut, squint) * SHUT + dropped * .55 * (1 - shut), -.15, SHUT);
      for (let i = 0; i < 2; i++) {
        euler(local, EYES[i] * 4, dropped, turned, 0);
        euler(local, LIDS[i] * 4, lid, 0, 0);
      }
      gaze.voice = speech.voice; gaze.stress = speech.stress;
      euler(local, JAW * 4, (talking && still ? .05 : speech.open * .19) + clamp(jaw, 0, 1.2) * .42, 0, 0);
      for (let i = JAW; i < JAW + 5; i++) rig.place(i);
    },
  };
  return gaze;
}
