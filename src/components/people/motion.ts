import * as THREE from "three";
import type { PersonSkeleton } from "@/components/people/skeleton";
import { aim, cheer, lute, lutePlace, restOnLute, train } from "./motion/acts-craft";
import { cast, fish, reel } from "./motion/acts-fishing";
import { crumble, haunt, kneel, leaveSeat, pick, place, sit, warm, worship } from "./motion/acts-ground";
import { laugh, point, stretch } from "./motion/acts-mood";
import { beckon, bow, idle, listen, look, stare, talk, wave } from "./motion/acts-social";
import { kindle, read, serve, stir } from "./motion/acts-work";
import { createAir } from "./motion/air";
import { createCarrying } from "./motion/carry";
import { createCloth } from "./motion/cloth";
import { createFeet } from "./motion/feet";
import { createGait } from "./motion/gait";
import { createGaze } from "./motion/gaze";
import { createGlide } from "./motion/glide";
import { poseArm, poseHead, type Level } from "./motion/limbs";
import { clamp, createRandom, euler, mix } from "./motion/math";
import { gulp } from "./motion/meal";
import { createPose, resetPose, type Side } from "./motion/pose";
import { CHEST, createRig, HIPS, SPINE } from "./motion/rig";
import { canSit, type Performance, type Scene } from "./motion/scene";
import { createStand } from "./motion/stand";
import { resolveStyle, tempoOf, type Action, type MotionStyle } from "./motion/style";
import { createTrack } from "./motion/track";

export { gulped } from "./motion/meal";
export type { Action, Carry, MotionStyle } from "./motion/style";

export type MotionInput = {
  /** Seconds since the last update. Long pauses are fine. */
  dt: number;
  /** Speed over the ground in world units per second. */
  speed: number;
  /** Turning speed in radians per second; measured from the root when left out. */
  turn?: number;
  /** Height above the ground and vertical speed. The caller moves the root, this drives jump, fall and landing. */
  height?: number; rising?: number;
  action?: Action;
  /** A point in the world worth looking at. Nobody strains to see what is right behind them: turn the root for that. */
  look?: THREE.Vector3 | null;
  /** Speaks while doing something else. The action "talk" always speaks. */
  talking?: boolean;
};

const acts: Record<Action, Performance> = {
  idle, look, wave, talk, listen, kneel, bow, sit, fish, reel, train, aim, lute, worship, beckon, stare, haunt, crumble, pick, place, cheer, warm,
  stir, serve, read, laugh, point, stretch, cast, kindle, gulp,
};
const numbers = Object.fromEntries(Object.keys(acts).map((name, index) => [name, index])) as Record<Action, number>;
/** What leaves someone free to shift their weight, and what can be done while walking. Everything else waits until they stand still. */
const leisure: Partial<Record<Action, true>> = { idle: true, look: true, talk: true, listen: true };
const onTheMove: Partial<Record<Action, true>> = { idle: true, look: true, wave: true, talk: true, listen: true, stare: true, beckon: true, cheer: true, lute: true, laugh: true, point: true };
/** What people do on a seat. */
const seats: Partial<Record<Action, true>> = { sit: true, fish: true, reel: true, cast: true };
/** Nobody springs up from the ground. */
const low: Partial<Record<Action, true>> = { kneel: true, worship: true, warm: true, pick: true };
/** The most telling moment of every performance, for a still picture. */
const composed: Record<Action, number> = {
  idle: 3, look: 1.7, wave: 1.02, talk: 1, listen: 1, kneel: 4, bow: .9, sit: 3, fish: 2, reel: .5, train: 1.8, aim: 2.8, lute: 1.24, worship: 1.4,
  beckon: .8, stare: 3, haunt: 3, crumble: 2, pick: 1.4, place: .8, cheer: 1.6, warm: 2,
  stir: 2.4, serve: .68, read: 2.2, laugh: 1.1, point: 1, stretch: 2, cast: .33, kindle: .5, gulp: 1.2,
};

/** Makes a person on the shared skeleton move like someone who is alive. See MotionInput for what it wants to know. */
export function createMotion(person: PersonSkeleton, options: Partial<MotionStyle> = {}) {
  const style = resolveStyle(options);
  const random = createRandom(style.phase);
  const rig = createRig(person);
  const track = createTrack(person);
  const gait = createGait(person, style);
  const stand = createStand(style, track, gait, random);
  const gaze = createGaze(rig, track, gait, random);
  const feet = createFeet(rig, track, gait);
  const carrying = createCarrying(rig, track, gait, style);
  const air = createAir(style, gait);
  const glide = createGlide();
  const cloth = createCloth(person, rig, track, style.phase);
  const p = createPose();
  const level: Level = { rotation: new Float64Array(4), at: new Float64Array(3), floor: 0 };
  const home = person.rest.get("hips")!;
  const { unit, local, pelvis } = rig;
  /** A bag at the hip keeps the arm on that side a hand's breadth away. */
  const bag = person.rest.get("bag"); const laden: Side = bag && bag.x > 0 ? 0 : 1;
  const c: Scene = {
    style, t: 0, time: random() * 40, dt: 0, move: 0, run: 0, still: true, stepping: false, looking: false, talking: false, weight: 0, voice: 0,
    seat: .36, sat: 0, slide: 0, legs: person.build.legs, noise: (channel) => stand.noise(c.time, channel), random, strain: 0, nocked: false,
    target: gaze.goal, ends: [.3, .3], choke: [0, 0], tip: 0, toss: 0, strapped: person.has("lute"), stress: 0,
    talk: { left: 0, right: 1, until: 0, since: 0, count: 0 },
    rest: { pose: 0, side: 1, lean: 0 }, tap: [0, 0],
    habit: { seen: 0, which: -1, since: 0, wait: 3 + random() * 9, side: 1, count: 0, last: -1 },
  };
  let playing: Action = "idle";
  let key = -1;
  /** Slows down the way out of a pose that somebody has to get up from. */
  let stiff = 1;
  /** The pelvis without bounce and heading, which is what the next transition starts from. */
  const calm = new Float64Array(3);

  /** The gesture of a moment ago is over: whoever has something to say from here on starts with a new one. */
  function hush() { c.talk.left = c.talk.right = -1; c.talk.until = 0; }
  function frame(dt: number, input: MotionInput, still: boolean) {
    const goes = Math.abs(input.speed) || 0; const wanted = input.action ?? "idle";
    // Down to a seat and up from it the root is carried while the feet stay where they are. That is no walk, whatever the speed.
    const speed = still || goes < 1 && (c.sat > 0 || seats[wanted] && canSit(c)) ? 0 : goes;
    const height = Math.max(input.height ?? 0, 0) || 0;
    track.update(dt, speed, input.turn, height);
    const fromNothing = track.moved || still;
    if (fromNothing) { gait.reset(); stand.reset(); gaze.reset(); air.reset(); }
    const adult = unit * track.scale;
    const moving = speed > .05;
    gait.update(dt, speed, track.scale);
    const rising = input.rising === undefined ? undefined : input.rising / adult;
    air.update(dt, height / adult, rising, moving);

    let action = wanted;
    if ((moving || air.up) && !onTheMove[action]) action = "idle";
    if (input.talking && action === "idle") action = "talk";
    if (still) { playing = action; c.t = composed[action]; Object.assign(c.talk, { left: 0, right: 1, until: 9, since: .37 }); }
    else if (action !== playing) { if (low[playing]) stiff = .68; playing = action; c.t = 0; hush(); }
    else c.t += dt * tempoOf(style);
    c.time += dt; c.dt = dt;
    c.move = gait.move; c.run = gait.run; c.still = gait.move < .02; c.stepping = moving && !air.up;
    c.slide = (track.vx * Math.cos(track.yaw) - track.vz * Math.sin(track.yaw)) / adult;
    c.looking = !!input.look; c.talking = !!input.talking || action === "talk"; c.voice = gaze.voice; c.stress = gaze.stress; c.seat = style.seat / adult; c.strain = 0; c.nocked = false; c.choke[0] = c.choke[1] = c.tip = c.toss = 0;

    euler(level.rotation, 0, 0, track.facing, 0);
    level.floor = track.floor;
    rig.belly = style.belly;
    gaze.eerie = clamp(style.floats);
    gaze.restless = playing === "stare" ? 0 : 1;
    gaze.update(dt, input.look, level, fromNothing, 1);
    stand.update(dt, !leisure[playing] || c.habit.which >= 0 && c.time - c.habit.seen < .1);
    c.weight = stand.weight;

    // Everyone stands, then walks, then carries, then performs: each layer changes what the last one left.
    resetPose(p);
    stand.pose(p, c.time);
    gait.pose(p);
    if (bag) { p.arms[laden].out += .1 + .03 * c.move; p.arms[laden].roll += .12; }
    air.float(p, c);
    carrying.pose(p, c);
    c.rest.lean = c.tap[0] = c.tap[1] = 0;
    if (c.strapped && !style.right) restOnLute(p);
    if (still) c.sat = seats[action] && canSit(c) ? 1 : 0;
    acts[action](p, c);
    if (c.sat && !p.seated) leaveSeat(p, c, moving || air.up, !onTheMove[action]);
    air.jump(p, c);
    glide(p, c, air.up, height / adult, rising);
    p.turn += gaze.turn * p.attend; p.nod += gaze.nod * p.attend; p.twist += gaze.chest * p.attend;

    // Anything that makes the pose leap instead of flow starts a transition.
    const next = (((numbers[action] * 1024 + p.beat % 1024) * 64 + gait.skips % 64) * 2 + (c.still ? 1 : 0)) * 2 + (air.up ? 1 : 0);
    const fresh = next !== key && !fromNothing;
    key = next;
    // Legs keep dangling until the body has really come down.
    const free = air.up || p.lift > .004 || (feet.hanging() && !fromNothing && pelvis[1] - home.y - p.y * unit > .012 * unit);
    rig.begin(dt, fresh, p.pace * stiff, free && (fresh || !feet.hanging()) && !fromNothing);
    if (fresh) stiff = 1;
    if (fromNothing) { rig.still(); if (!free) feet.settle(p); }
    body(dt, free, moving, fresh, fromNothing);
    limbs(dt, fromNothing, still);
    motion.footfall = feet.landed();
  }

  function body(dt: number, free: boolean, moving: boolean, fresh: boolean, still: boolean) {
    rig.finishPelvis(home.x + p.x * unit, home.y + (p.y + p.lift) * unit, home.z + p.z * unit);
    calm.set(pelvis);
    const cos = Math.cos(track.facing); const sin = Math.sin(track.facing);
    level.at[0] = calm[0] * cos + calm[2] * sin; level.at[1] = calm[1]; level.at[2] = calm[2] * cos - calm[0] * sin;
    const bobX = air.up ? 0 : gait.bobX * unit; const bobZ = air.up ? 0 : gait.bobZ * unit;
    pelvis[0] = level.at[0] + bobX * cos + bobZ * sin + track.lagX;
    pelvis[1] = calm[1] + (air.up ? 0 : gait.bobY * unit);
    pelvis[2] = level.at[2] + bobZ * cos - bobX * sin + track.lagZ;
    // Setting off the body leans into it, stopping it leans back.
    const lean = clamp(-track.lagZ * 1.7, -.2, .2);
    euler(local, HIPS * 4, p.pitch + lean * .5, p.yaw, p.roll);
    rig.finishHips(level.rotation);
    if (!free) {
      feet.update(p, dt, moving, p.pace, fresh);
      feet.support();
      rig.place(HIPS);
    }
    euler(local, SPINE * 4, p.bend * .45 + p.round * .2 + lean * .3, p.twist * .4, p.lean * .5);
    rig.finish(SPINE);
    euler(local, CHEST * 4, p.bend * .55 + p.round * .8 + lean * .3, p.twist * .6, p.lean * .5);
    rig.finish(CHEST);
    if (free) feet.hang(p, still); else feet.solve();
  }
  function limbs(dt: number, fromNothing: boolean, still: boolean) {
    carrying.lean(p, dt, fromNothing);
    // A hand that reaches for the tool in the other hand has to wait for it.
    const first = p.arms[0].frame === "tool" && p.arms[0].reach > 0 ? 1 : 0;
    poseArm(rig, first, p.arms[first], level);
    poseArm(rig, first ? 0 : 1, p.arms[first ? 0 : 1], level);
    carrying.steady(p, dt, fromNothing);
    poseHead(rig, level, p, mix(1.25, 2.3, gaze.eerie));
    gaze.finish(dt, c.looking && p.attend > .5, fromNothing, c.talking, p.squint, p.jaw);
    carrying.finish(level, c, dt, fromNothing);
    cloth.update(p, dt, still, c.seat, gaze.eerie);
    rig.end(dt, calm);
    rig.write();
  }

  const motion = {
    /** Live: change what someone carries, or their mood, at any moment. */
    style,
    /** -1 or 1 when the right or left foot touched down during this update. */
    footfall: 0 as -1 | 0 | 1,
    /** 0 to 1: how far the bowstring is drawn, or how hard the fish pulls at the rod. */
    get strain() { return c.strain; },
    /** Once per frame, after the root has been moved. */
    update(input: MotionInput) { frame(clamp(input.dt || 0, 0, .05), input, false); },
    /** Jump straight into a composed pose without any transition, for portraits and reduced motion. */
    settle(action: Action, look: THREE.Vector3 | null = null) {
      track.forget();
      frame(0, { dt: 0, speed: 0, action, look, talking: action === "talk" }, true);
      hush();
    },
    /** Put a thing into a hand, see carry.ts for how it has to be built. */
    grip(side: "left" | "right", out: THREE.Object3D) { c.ends[side === "left" ? 0 : 1] = carrying.grip(side, out); },
  };
  return motion;
}
export type Motion = ReturnType<typeof createMotion>;

/**
 * Hang a lute in front of the chest where the hands of the "lute" performance expect it. Its origin is the
 * sound hole, the neck runs along +y and the strings face +z.
 */
export function strapLute(person: PersonSkeleton, lute: THREE.Object3D) {
  lute.position.set(lutePlace.x, lutePlace.y - 1.23, lutePlace.z + .015).multiplyScalar(person.unit);
  lute.rotation.set(0, 0, -lutePlace.slant);
  person.bone("chest").add(lute);
}
