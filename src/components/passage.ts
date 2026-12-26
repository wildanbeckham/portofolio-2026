import * as THREE from "three";
import { smooth } from "@/components/quests/stage";

/** Seconds from one hand to the next. */
const seconds = .34;
const here = new THREE.Vector3();
const turn = new THREE.Quaternion();
const size = new THREE.Vector3();

/** For what changes hands: `thing` hangs on `grip`, which goes to whoever holds it next, and glides there instead of jumping. */
export function createPassage(grip: THREE.Object3D, thing: THREE.Object3D) {
  const from = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
  let left = 0;
  return {
    /** Right before somebody else takes hold of the grip. */
    leave() {
      thing.updateWorldMatrix(true, false);
      thing.matrixWorld.decompose(from.at, from.turn, size);
      thing.position.set(0, 0, 0);
      thing.quaternion.identity();
      left = 1;
    },
    /** Every frame, after everybody has moved. True once it has arrived. */
    follow(dt: number) {
      if (!left) return true;
      left = Math.max(0, left - dt / seconds);
      grip.updateWorldMatrix(true, false);
      grip.matrixWorld.decompose(here, turn, size);
      const t = smooth(left);
      thing.position.copy(grip.worldToLocal(here.lerp(from.at, t)));
      thing.quaternion.copy(turn).invert().multiply(turn.slerp(from.turn, t));
      return !left;
    },
  };
}
