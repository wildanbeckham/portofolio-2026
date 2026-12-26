import * as THREE from "three";
import type { Cast } from "@/components/people/cast";
import type { Action } from "@/components/people/motion";
import { turnTo, type Carried, type Point, type Visitor } from "@/components/world-kit";

/** What the body does for each gesture, and how many seconds it takes. */
const gestures: Record<Parameters<Visitor["gesture"]>[0], [Action, number]> = { reach: ["pick", 1.1], kindle: ["kindle", 1.1], cast: ["cast", .9], pull: ["reel", 1.15], cheer: ["cheer", 1.4] };

type Options = {
  isKnight: boolean;
  start: Point;
  /** Reduced motion: every movement is over at once. */
  still: () => boolean;
  /** Somebody has his attention: let go of the walking keys. */
  onBusy: () => void;
  /** Something changed that has to be drawn, even when nothing moves. */
  touch: () => void;
};

/** The one the visitor walks around as: the same young man on both maps, dressed for the weather. */
export function createVisitor(cast: Cast, { isKnight, start, still, onBusy, touch }: Options) {
  const person = cast.invite(isKnight ? "traveler-meadow" : "traveler", true);
  const { root } = person;
  root.position.set(start.x, 0, start.z);
  /** The lantern is in his left hand, the sword in his right. The other one is free. */
  const free = isKnight ? "L" : "R";
  const hand = isKnight ? "left" : "right";
  /** What that one is busy with. The latest comes last, and decides how the arm is carried. */
  const held: Carried[] = [];
  /** What is really there to hold. */
  const things: Partial<Record<Carried, THREE.Object3D>> = {};
  const palm = new THREE.Object3D();
  palm.position.set(0, -.07, .03);
  person.onArrival((figure) => {
    figure.person.bone(`hand${free}`).add(palm);
    // Drawn last, so the guide on the ground can show through tall grass and still stay behind his legs.
    figure.root.traverse((part) => { part.renderOrder = 2; });
    // He fishes standing up.
    figure.motion.style.seat = 1.2;
    grasp();
  });
  function grasp() {
    const motion = person.figure?.motion;
    const latest = held.at(-1);
    if (motion) motion.style[hand] = latest ?? null;
    for (const what of held) {
      const thing = things[what];
      if (!thing) continue;
      if (motion && what === latest) { motion.grip(hand, thing); continue; }
      // One hand holds one thing: the other waits on the ground beside him. And with nobody there yet to hold it, it waits where the hand is going to be.
      const aside = what !== latest;
      root.add(thing);
      thing.position.set(isKnight ? .12 : -.12, 1.06, .3);
      thing.rotation.set(0, 0, 0);
      if (!aside) continue;
      thing.position.set(isKnight ? .5 : -.5, 0, -.1);
      root.parent!.attach(thing);
    }
  }
  const pose = { busy: false, turn: null as number | null, action: "idle" as Action, left: 0, height: 0, x: start.x, z: start.z, glides: false, watch: null as THREE.Vector3 | null, glance: null as THREE.Vector3 | null };
  const partner = new THREE.Vector3();
  const passer = new THREE.Vector3();

  /** Everything quests know about this body. */
  const visitor: Visitor = {
    position: root.position,
    get facing() { return root.rotation.y; },
    hand(out) { return palm.parent ? palm.getWorldPosition(out) : out.set(0, .95, .3).applyAxisAngle(THREE.Object3D.DEFAULT_UP, root.rotation.y).add(root.position); },
    face(point, eyes) {
      pose.watch = eyes === undefined ? null : partner.set(point.x, eyes, point.z);
      pose.turn = Math.atan2(point.x - root.position.x, point.z - root.position.z);
      if (still()) root.rotation.y = pose.turn;
    },
    busy(on) { pose.busy = on; if (on) onBusy(); else pose.watch = null; },
    carry(what, on, thing) {
      if (held.includes(what)) held.splice(held.indexOf(what), 1);
      if (on) held.push(what);
      things[what] = on ? thing : undefined;
      grasp();
      touch();
    },
    crown(out) {
      const head = person.figure?.person.bone("head");
      if (!head) return out.copy(root.position).setY(root.position.y + 1.72);
      head.updateWorldMatrix(true, false);
      return head.localToWorld(out.set(0, .205, -.012));
    },
    glide(on) { pose.glides = on; },
    gesture(kind) { [pose.action, pose.left] = gestures[kind]; },
  };
  return {
    visitor, root,
    isBusy: () => pose.busy,
    glides: () => pose.glides,
    /** Look this way at once, and forget what he was turning to. */
    head(angle: number) { root.rotation.y = angle; pose.turn = null; },
    /** Where the flame of his lantern burns. */
    lamp(out: THREE.Vector3) {
      const grip = person.figure?.person.bone("heldL");
      if (!grip) return out.set(.26, .84, .29).applyAxisAngle(THREE.Object3D.DEFAULT_UP, root.rotation.y).add(root.position);
      grip.updateWorldMatrix(true, false);
      return grip.localToWorld(out.set(0, -.19, 0));
    },
    /** Someone near enough to look at while nobody has his attention. */
    glance(point: Point | null, height = 1.6) { pose.glance = point ? passer.set(point.x, height, point.z) : null; },
    animate(dt: number) {
      const { x, y, z } = root.position;
      const speed = dt ? Math.min(Math.hypot(x - pose.x, z - pose.z) / dt, 5) : 0;
      const rising = dt ? (y - pose.height) / dt : 0;
      Object.assign(pose, { x, z, height: y });
      // Whoever walks on looks where he goes.
      if (speed && !pose.busy) pose.watch = null;
      if (pose.turn !== null && !speed) root.rotation.y = turnTo(root.rotation.y, pose.turn, Math.min(1, dt * 9));
      const look = pose.watch ?? pose.glance;
      const calm = held.at(-1) === "rod" ? "fish" : "idle";
      if (still()) { person.settle(calm, look); return; }
      pose.left -= dt;
      const action = pose.left > 0 ? pose.action : pose.busy ? "listen" : calm;
      person.update({ dt, speed, height: y, rising, action, look });
    },
  };
}
