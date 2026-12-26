import * as THREE from "three";
import { strapLute, type Motion } from "../motion";
import type { PersonSkeleton } from "../skeleton";

/**
 * Bones that nobody has to move: one named after a joint with ".half" makes half of its turn, one with ".lift" half of
 * its swing but not the twist about the limb, and one with ".again" hangs on the joint and makes the same turn once more,
 * like the outer half of a finger.
 */
export function followJoints({ order, bone }: PersonSkeleton) {
  const still = new THREE.Quaternion();
  for (const name of order) {
    const [leader, way] = name.split(".");
    if (way !== "half" && way !== "lift" && way !== "again") continue;
    const follower = bone(name), joint = bone(leader), unbind = joint.quaternion.clone().invert(), aim = new THREE.Vector3();
    const limb = way === "lift" && joint.children.find((child) => child.position.lengthSq() > 1e-6)!.position.clone().applyQuaternion(joint.quaternion).normalize();
    follower.updateMatrix = () => {
      follower.quaternion.multiplyQuaternions(joint.quaternion, unbind);
      if (limb) follower.quaternion.setFromUnitVectors(limb, aim.copy(limb).applyQuaternion(follower.quaternion));
      if (way !== "again") follower.quaternion.slerp(still, .5);
      THREE.Object3D.prototype.updateMatrix.call(follower);
    };
  }
}

/**
 * What somebody holds is part of the sculpt and hangs on a bone of its own: heldL, heldR, or lute. What stands beside
 * him in the grass hangs on `ground`, which stays where it is when he sits down.
 */
export function giveHands(person: PersonSkeleton, motion: Motion, root: THREE.Object3D) {
  for (const side of ["left", "right"] as const) {
    const name = side === "left" ? "heldL" : "heldR";
    if (!person.has(name)) continue;
    const held = person.bone(name);
    held.position.set(0, 0, 0);
    held.userData.reach = person.extras.find((extra) => extra.name === name)!.reach;
    motion.grip(side, held);
  }
  if (person.has("lute")) strapLute(person, person.bone("lute"));
  if (person.has("ground")) { const ground = person.bone("ground"); ground.position.copy(person.at.ground); root.add(ground); }
}
