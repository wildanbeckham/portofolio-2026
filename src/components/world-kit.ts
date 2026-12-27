import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Cast } from "@/components/people/cast";
import type { Action } from "@/components/people/motion";
import type { Cue, CueOptions } from "@/components/sound";

/** Pieces shared by every map: geometry builders, the see-through tree material, and creature spacing. */
export type Point = { x: number; z: number };
/** `low` marks what reaches to the hip at most: people walk around it, and a camera looks over it. */
export type Obstacle = Point & { r: number; low?: boolean };
export type Toolkit = {
  scene: THREE.Scene;
  mesh: (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D) => THREE.Mesh;
  box: (w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D) => THREE.Mesh;
  material: (color: string, roughness?: number) => THREE.MeshStandardMaterial;
  glow: (color: string) => THREE.MeshBasicMaterial;
  /** Where the people of this map come from. */
  cast: Cast;
  /** Free ground for wanderers: land, trees and buildings, but not other creatures. Whoever stands in something at `from` may walk out of it. */
  isFree: (x: number, z: number, from?: Point) => boolean;
  /** Places residents keep free: where the visitor is put down, the gates, and what quests leave on the ground. */
  landings: (Point & { r?: number })[];
  /** A close-up is on, and this step would lead a wanderer further into the picture. */
  intrudes: (x: number, z: number, from: Point) => boolean;
  /** Where to go for somebody who stands before the people in a close-up. Null when he is in nobody's way. */
  wayOut: (at: Point) => number | null;
  /** Somebody or something makes a sound over there. Further away than `reach` nobody hears it. */
  noise: (cue: Cue, at: Point, reach: number, options?: CueOptions) => void;
};
export type LandOptions = { trails: Point[][]; clearings: Obstacle[] };

/** Someone who lives on a map. Quests and small talk only ever reach people through this. */
export type Resident = {
  /** Matches a key of `people` in data/quests.ts. */
  id: string;
  root: THREE.Object3D;
  /** How high above the ground a marker or a speech bubble floats. */
  top: number;
  /** Which way they look, in radians around y, while somebody at this point talks with them. */
  faces: (point: Point) => number;
  /** Whether his body is still on its way. Until then nobody sees him, and he has nothing to say. */
  awaited: () => boolean;
  /** Stand still and face the player. They talk for so many seconds, and then wait for an answer. False sends them back to their day. */
  converse: (active: boolean, seconds?: number) => void;
  /** Celebrate for a moment. */
  cheer: () => void;
  /** Do this and nothing else until told null, turned to the visitor. */
  perform: (action: Action | null) => void;
  /** Put something that has to stay level into a free hand, like a full bowl. Null takes it away again. False when no hand is free. */
  hold: (thing: THREE.Object3D | null) => boolean;
  /** Somebody is on the way to them: no errands until they are told that it is over. */
  expect: (company: boolean) => void;
};

/** How high above their feet somebody's eyes are, going by where a bubble floats above them. */
export const eyeLevel = ({ top }: Pick<Resident, "top">) => (top - .35) * .92;

/** Two residents who have stopped for a word. The first one came to see the second. */
export type Chat = {
  readonly who: readonly [Resident, Resident];
  /** Which of them is speaking. */
  speaker: 0 | 1;
  /** Seconds until they part. Whoever tells their lines keeps it going. */
  left: number;
  /** They stand face to face. */
  near: boolean;
  /** Somebody puts their words on the screen, and decides who speaks. */
  told: boolean;
};

/** The rod of whoever fishes here. The quest owns the line and the float, so any body can hold it. */
export type Rod = {
  root: THREE.Object3D;
  /** Its owner lets go of it, right before somebody else takes it, or has it back. */
  lend: (on: boolean) => void;
  /** Every frame: let it glide into the hand it was given to. */
  follow: (dt: number) => void;
  /** Where the line leaves the rod, in world space. */
  tip: (out: THREE.Vector3) => THREE.Vector3;
  /** Swing the rod: 0 at rest, 1 pulled back hard, negative when something tugs it toward the water. */
  bend: (amount: number) => void;
  /** Where his float rests while nobody borrows the rod. */
  rest: Point;
};
/** A horse that can be led. Left alone he wanders and grazes like the others. */
export type Steed = {
  root: THREE.Object3D;
  home: Point;
  /** Where a rope ties to his halter, in world space. */
  halter: (out: THREE.Vector3) => THREE.Vector3;
  /** free: his own life. led: the quest moves `root` and calls `stroll`. tied: he grazes on the spot. */
  mode: (mode: "free" | "led" | "tied") => void;
  /** Match his legs and neck to a walking speed in units per second. */
  stroll: (time: number, dt: number, speed: number) => void;
};
export type Lute = {
  /** Where the notes leave the strings, in world space. */
  strings: (out: THREE.Vector3) => THREE.Vector3;
  /** Play for the visitor, whatever else he was doing. */
  play: (on: boolean) => void;
  /** He is trying something out by himself. */
  strums: () => boolean;
};

/** The ground of a map as the game uses it. What only one map has is optional. */
export type Land = {
  obstacles: Obstacle[];
  canWalk: (x: number, z: number) => boolean;
  /** Distance to the nearest water; negative in it. */
  shore: (x: number, z: number) => number;
  /** Thin things in the way of a close camera, which should look past them: tall reeds. */
  screens?: readonly Point[];
  /** Dark ones it should not look past, but around: the posts of banners and lanterns, and the lamps beside them. */
  posts?: readonly Point[];
  /** Where no close camera should stand, though nobody bumps into anything there: cloth on a pole, the skirt of a fir. */
  curtains?: readonly Obstacle[];
  setView: (distance: number, pixelHeight: number, fov: number) => void;
  setNight: (night: boolean) => void;
  setWarmth?: (amount: number) => void;
  /** `other` is whoever a close-up shows beside the player, or the player himself. `dt` is 0 for a single picture. */
  update: (time: number, player: THREE.Vector3, camera: THREE.Camera, other: THREE.Vector3, dt: number) => void;
  dispose: () => void;
};

/** Everything that lives on a map. The optional handles are what single quests borrow. */
export type Life = {
  guide: THREE.Object3D;
  animateGuide: (near: boolean, player: THREE.Vector3, dt: number) => void;
  /** `wish` is where the visitor is trying to go, one unit long, or zero when he stands. */
  update: (time: number, dt: number, player: THREE.Vector3, wish: Point) => void;
  /** Take on the current state at once. Reduced motion never runs update(), but people still turn to talk. */
  settle: (player: THREE.Vector3) => void;
  isBlocked: (x: number, z: number, from: THREE.Vector3, radius: number, self?: THREE.Object3D) => boolean;
  obstacles: Obstacle[];
  /** Everyone with a name, including whoever is sitting down. */
  residents: Resident[];
  /** Who is talking to whom right now. */
  chats: readonly Chat[];
  /** After dark people keep other hours. With `instant` everybody is where he belongs at once. */
  setNight: (night: boolean, instant?: boolean) => void;
  /** All the larger ones who walk around, animals included. */
  crowd: readonly Creature[];
  snapshot: () => { npcs: number[][]; actions: string[]; shapes: string[]; fauna: number[][] };
  rod?: Rod;
  steed?: Steed;
  lute?: Lute;
  /** Call butterflies to a spot, or send them back to their own flowers with null. */
  butterflies?: (spot: Point | null) => void;
  /** Whatever the world itself does not know about. */
  dispose?: () => void;
};

export type Carried = "bouquet" | "reins" | "bowl" | "rod";
/** The visitor's own figure, as far as quests need to know it. A new body only has to keep these promises. */
export type Visitor = {
  /** Feet on the ground, in world space. Quests read it and never move him. */
  position: THREE.Vector3;
  /** Which way he looks, in radians around y; 0 is +z. */
  readonly facing: number;
  /** Which way he wants to look. He comes round to it little by little. */
  readonly aim: number;
  /** Where something in his free hand sits, in world space. */
  hand: (out: THREE.Vector3) => THREE.Vector3;
  /** Turn on the spot to look at something. `eyes` is its height when it looks back. */
  face: (point: Point, eyes?: number) => void;
  /** Stand still and ignore the walking keys while this is on. */
  busy: (on: boolean) => void;
  /** Whether the free hand holds this. A `thing` is put into it; whoever hands over nothing places it himself. */
  carry: (what: Carried, on: boolean, thing?: THREE.Object3D) => void;
  /** The top of his head, in world space. */
  crown: (out: THREE.Vector3) => THREE.Vector3;
  /** Something with wings holds on to him: he comes down slowly. */
  glide: (on: boolean) => void;
  /** One short movement of the free arm. */
  gesture: (kind: "reach" | "kindle" | "cast" | "pull" | "cheer") => void;
};

export const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Where people stand and sit all day hardly anything grows. 1 in the middle, 0 from the edge on. */
export const trodden = (floors: readonly Obstacle[], x: number, z: number) =>
  floors.reduce((most, floor) => Math.max(most, 1 - THREE.MathUtils.smoothstep(Math.hypot(x - floor.x, z - floor.z) / floor.r, .55, 1)), 0);
/** Makes room afterwards, so that everything else on the map stays where it grew. */
export function tread<T extends Point & { scale: number }>(plants: T[], floors: readonly Obstacle[]) {
  for (const plant of plants) plant.scale *= Math.max(.001, 1 - trodden(floors, plant.x, plant.z));
  return plants;
}

export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function limb(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, sides = 5) {
  const direction = to.clone().sub(from);
  const geometry = new THREE.CylinderGeometry(r1, r0, direction.length(), sides, 1, true);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), direction.normalize()));
  const middle = from.clone().add(to).multiplyScalar(.5);
  return geometry.translate(middle.x, middle.y, middle.z);
}

export function paint(source: THREE.BufferGeometry, color: string, random: () => number) {
  const geometry = source.index ? source.toNonIndexed() : source;
  if (geometry !== source) source.dispose();
  geometry.deleteAttribute("uv");
  const base = new THREE.Color(color);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 3) {
    const shade = .82 + random() * .36;
    for (let j = 0; j < 3; j++) colors.set([base.r * shade, base.g * shade, base.b * shade], (i + j) * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function merge(parts: THREE.BufferGeometry[]) {
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return geometry;
}

/** For what thins out by covering fewer samples of a pixel, which needs no sorting. The blending keeps the picture itself opaque. */
export const thinning = {
  alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
} as const;

/** The short way round from one direction to another, in radians. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const turnTo = (from: number, to: number, amount: number) => from + angleTo(from, to) * amount;

/** `yields` marks someone who makes room for the visitor, like a horse on a rope. */
export type Creature = { root: THREE.Object3D; radius: number; yields?: boolean };
/** Someone who spends the day with one activity after another. Each pose fades in when it starts and out before it ends. */
type Wanderer = { root: THREE.Object3D; talking: boolean; action: string; age: number; duration: number; heading: number };

export function createSpacing(creatures: Creature[], { isFree, landings, intrudes, wayOut }: Pick<Toolkit, "isFree" | "landings" | "intrudes" | "wayOut">) {
  /** Creatures block each other, but a step that moves away is always allowed so nobody gets stuck. */
  function isBlocked(x: number, z: number, from: THREE.Vector3, radius: number, self?: THREE.Object3D) {
    return creatures.some(({ root, radius: other, yields }) => {
      if (root === self || (yields && !self)) return false;
      const next = Math.hypot(x - root.position.x, z - root.position.z);
      return next < radius + other && next < Math.hypot(from.x - root.position.x, from.z - root.position.z);
    });
  }
  function canRoam(x: number, z: number, root: THREE.Object3D, radius: number, player: THREE.Vector3) {
    const apart = Math.hypot(x - player.x, z - player.z);
    if (apart < radius + .6 && apart < Math.hypot(root.position.x - player.x, root.position.z - player.z)) return false;
    if (!isFree(x, z, root.position) || intrudes(x, z, root.position) || isBlocked(x, z, root.position, radius, root)) return false;
    return !landings.some((spot) => {
      const gap = Math.hypot(x - spot.x, z - spot.z);
      return gap < radius + (spot.r ?? .6) && gap < Math.hypot(root.position.x - spot.x, root.position.z - spot.z);
    });
  }
  /** Whoever covers the people in a close-up finishes what he is doing and steps aside, around whatever stands there. True while he walks. */
  function giveWay(npc: Wanderer, radius: number, player: THREE.Vector3, dt: number) {
    const { position } = npc.root;
    const out = npc.talking ? null : wayOut(position);
    if (out === null) return false;
    if (npc.action !== "walk" && npc.action !== "errand") {
      npc.duration = Math.min(npc.duration, npc.age + Math.min(npc.age, .6));
      if (npc.age < npc.duration) return false;
      npc.action = "walk";
      npc.age = 0;
      npc.duration = 3;
    }
    for (const turn of detours) {
      const x = position.x + Math.sin(out + turn) * dt * 1.2;
      const z = position.z + Math.cos(out + turn) * dt * 1.2;
      if (!canRoam(x, z, npc.root, radius, player)) continue;
      position.x = x;
      position.z = z;
      npc.heading = out + turn;
      return true;
    }
    return false;
  }
  return { isBlocked, canRoam, giveWay };
}

const detours = [0, .8, -.8, 1.4, -1.4];
/** Someone this close to the visitor stops and turns, so nobody walks off while he is still reading the hint. */
export const courtesy = 2.3;

/**
 * Merge the rigid meshes inside each group into one mesh per material. Groups stay separate,
 * so joints still animate, while a figure made of dozens of parts needs only a few draw calls.
 */
export function bake(group: THREE.Object3D, moving: THREE.Object3D[] = []) {
  const batches = new Map<string, { material: THREE.Material; castShadow: boolean; parts: THREE.BufferGeometry[] }>();
  const spent: THREE.Mesh[] = [];
  function collect(node: THREE.Object3D, parentMatrix: THREE.Matrix4) {
    for (const child of [...node.children]) {
      if (moving.includes(child)) continue;
      if (!(child instanceof THREE.Mesh)) { bake(child, moving); continue; }
      child.updateMatrix();
      const matrix = parentMatrix.clone().multiply(child.matrix);
      const material = child.material as THREE.Material;
      const key = `${material.uuid}${child.castShadow}`;
      const part = (child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone()) as THREE.BufferGeometry;
      for (const name of Object.keys(part.attributes)) if (name !== "position" && name !== "normal") part.deleteAttribute(name);
      const batch = batches.get(key) ?? { material, castShadow: child.castShadow, parts: [] };
      batch.parts.push(part.applyMatrix4(matrix));
      batches.set(key, batch);
      spent.push(child);
      collect(child, matrix);
    }
  }
  collect(group, new THREE.Matrix4());
  for (const part of spent) { part.removeFromParent(); part.geometry.dispose(); }
  for (const { material, castShadow, parts } of batches.values()) {
    const merged = new THREE.Mesh(merge(parts), material);
    merged.castShadow = castShadow;
    merged.receiveShadow = true;
    group.add(merged);
  }
}
