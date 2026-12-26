import type * as THREE from "three";
import type { QuestId } from "@/data/quests";
import type { Life, Obstacle, Resident, Toolkit, Visitor } from "@/components/world-kit";
import type { Hum } from "@/components/quests/hum";
import type { Shine } from "@/components/quests/shine";
import type { Shot } from "@/components/quests/shot";
import type { SignMaker } from "@/components/quests/sign";
import type { Sparks } from "@/components/quests/sparks";

/** Something E can do right here. The same object is handed out every frame, so asking costs nothing. */
export type Action = { target: string; hint: string; run: () => void };

/** What the game lends to the quests of one map. */
export type QuestStage = {
  kit: Toolkit;
  life: Life;
  visitor: Visitor;
  camera: THREE.PerspectiveCamera;
  /** Solid things. Quests add their own here before anybody starts walking. */
  obstacles: Obstacle[];
  canMove: (x: number, z: number) => boolean;
  shot: Shot;
  hum: Hum;
  /** Reduced motion: nothing moves unless the visitor made it move. */
  still: () => boolean;
  /** Ask for one more frame, for changes that happen while everything else stands still. */
  touch: () => void;
  /** Warm the whole map up, from 0 to 1. */
  warm: (amount: number) => void;
};
export type Own = <T extends { dispose: () => void }>(thing: T) => T;
export type StoryStage = QuestStage & {
  sparks: Sparks;
  /** A golden "!" or "?", ready to be placed. */
  sign: SignMaker;
  /** Hand something over that has to be disposed together with the world. */
  own: Own;
  /** Let somebody say a line above their head, whoever else was talking. False when there is no room for it on the screen. */
  say: (who: Resident, text: string) => boolean;
  /** A soft light that belongs to `parent`, or to the scene. */
  shine: (kind: "halo" | "pool" | "shaft", color: string, width: number, height?: number, parent?: THREE.Object3D) => Shine;
};

/** The world half of one side quest. Its other half is the wording in data/quests.ts. */
export type Story = {
  id: QuestId;
  /** What E would do for this quest right now. */
  action: () => Action | null;
  /** Where to go next while the quest is active; false when there is nothing to point at. */
  goal: (out: THREE.Vector3) => boolean;
  /** Runs every frame. With reduced motion too, but then only what the visitor caused may move. */
  update: (time: number, dt: number) => void;
  /** Show saved progress. `instant` is for loading and starting over: no transition, no sound. */
  sync: (instant: boolean) => void;
  /** Start the activity straight after the giver's reminder, if the visitor stands close enough. */
  begin?: () => void;
  /** The visitor was moved elsewhere, or walked off: drop whatever was going on. */
  interrupt?: () => void;
};

export const smooth = (t: number) => t * t * (3 - 2 * t);
export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/** Move a value toward a goal at a steady rate and land exactly on it. */
export const approach = (from: number, to: number, step: number) => from < to ? Math.min(to, from + step) : Math.max(to, from - step);
export const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
