import * as THREE from "three";

/**
 * One skeleton for everyone. With every rotation at zero a person stands at attention: feet on
 * y = 0, facing +z, arms straight down, palms toward the thighs, thumbs forward.
 *
 * L is the person's own left, which is +x. Limb bones run down their local -y, so for any limb a
 * negative rotation.x swings it forward: elbows bend with negative x, knees with positive x.
 * Feet point along +z (positive x lowers the toes). Fingers curl toward the palm with negative z
 * on the left hand and positive z on the right. The lids close with positive x.
 */
export const boneNames = [
  "hips", "spine", "chest", "neck", "head", "jaw", "eyeL", "eyeR", "lidL", "lidR",
  "shoulderL", "upperArmL", "lowerArmL", "handL", "fingersL", "thumbL",
  "shoulderR", "upperArmR", "lowerArmR", "handR", "fingersR", "thumbR",
  "upperLegL", "lowerLegL", "footL", "toesL",
  "upperLegR", "lowerLegR", "footR", "toesR",
] as const;
export type BoneName = typeof boneNames[number];

export type Offset = readonly [number, number, number];
type Joint = { parent: BoneName | null; at: Offset };

/** Joint offsets of an adult 1.75 units tall, each in its parent's resting frame. */
const spineJoints = {
  hips: { parent: null, at: [0, .95, 0] },
  spine: { parent: "hips", at: [0, .11, -.005] },
  chest: { parent: "spine", at: [0, .17, -.01] },
  neck: { parent: "chest", at: [0, .25, -.005] },
  head: { parent: "neck", at: [0, .085, .02] },
  jaw: { parent: "head", at: [0, .03, .012] },
} satisfies Partial<Record<BoneName, Joint>>;
const leftJoints = {
  eyeL: { parent: "head", at: [.031, .068, .078] },
  lidL: { parent: "head", at: [.031, .068, .078] },
  shoulderL: { parent: "chest", at: [.025, .185, .015] },
  upperArmL: { parent: "shoulderL", at: [.16, -.005, -.012] },
  lowerArmL: { parent: "upperArmL", at: [0, -.285, 0] },
  handL: { parent: "lowerArmL", at: [0, -.255, 0] },
  fingersL: { parent: "handL", at: [0, -.09, .005] },
  thumbL: { parent: "handL", at: [0, -.03, .025] },
  upperLegL: { parent: "hips", at: [.095, -.03, 0] },
  lowerLegL: { parent: "upperLegL", at: [0, -.42, 0] },
  footL: { parent: "lowerLegL", at: [0, -.415, -.01] },
  toesL: { parent: "footL", at: [0, -.06, .13] },
} satisfies Partial<Record<BoneName, Joint>>;

/** The right side is always the left side mirrored, so nobody can end up lopsided by accident. */
const joints = { ...spineJoints, ...leftJoints } as Partial<Record<BoneName, Joint>> as Record<BoneName, Joint>;
for (const [name, { parent, at }] of Object.entries(leftJoints) as [BoneName, Joint][]) {
  joints[name.replace(/L$/, "R") as BoneName] = { parent: parent!.replace(/L$/, "R") as BoneName, at: [-at[0], at[1], at[2]] };
}

/** Limbs stand clear of the body while the skin is bound, then every pose starts from zero again. */
const bindTurns: Partial<Record<BoneName, Offset>> = {
  upperArmL: [0, 0, .7], upperArmR: [0, 0, -.7], lowerArmL: [-.12, 0, 0], lowerArmR: [-.12, 0, 0],
  upperLegL: [0, 0, .08], upperLegR: [0, 0, -.08], footL: [0, 0, -.08], footR: [0, 0, .08],
};

export type Build = {
  /** Standing height in world units. */
  height: number;
  /** Proportions relative to the average adult. */
  shoulders: number;
  hips: number;
  legs: number;
  arms: number;
  head: number;
};
export const averageBuild: Build = { height: 1.75, shoulders: 1, hips: 1, legs: 1, arms: 1, head: 1 };

/** Loose parts such as capes, skirts, braids, plumes and hanging lanterns bring their own bones. */
export type ExtraBone = {
  name: string;
  parent: BoneName | (string & {});
  /** Offset in the parent's resting frame, for a person 1.75 tall. */
  at: Offset;
  /**
   * A spring bone trails behind the body. Its tip sits `length` below the joint, or above it when negative. What lies
   * on the trunk in the bind pose never sinks deeper into it; `keep` adds air to that, in metres, for armour that bulges.
   * `end` is where something stiff and longer than that ends, seen from the joint: it slides over the ground.
   */
  spring?: { length: number; stiffness?: number; drag?: number; weight?: number; keep?: number; end?: Offset };
  /** For something held, on heldL or heldR: how far it reaches below and above the grip, for a person 1.75 tall. In the bind pose it may float anywhere clear of the body. */
  reach?: { below: number; above: number };
};

/** Bones down the back of a cape: cape1 at the shoulders to capeN near the hem. */
export function capeBones(length = .95, segments = 3): ExtraBone[] {
  const step = length / segments;
  return Array.from({ length: segments }, (_, index) => ({
    name: `cape${index + 1}`,
    parent: index ? `cape${index}` : "chest",
    at: index ? [0, -step, -.02] as const : [0, .185, -.115] as const,
    spring: { length: step },
  }));
}

export type PersonSkeleton = ReturnType<typeof createSkeleton>;

export function createSkeleton(options: Partial<Build> = {}, extras: ExtraBone[] = []) {
  const build: Build = { ...averageBuild, ...options };
  const unit = build.height / averageBuild.height;
  const order: string[] = [...boneNames, ...extras.map(({ name }) => name)];
  const all = new Map<string, THREE.Bone>();
  /** Where each joint sits in its parent before any animation. */
  const rest = new Map<string, THREE.Vector3>();

  function place(name: string, parent: string | null, [x, y, z]: Offset) {
    const bone = new THREE.Bone();
    bone.name = name;
    const at = new THREE.Vector3(x, y, z);
    if (/^shoulder|^upperArm/.test(name)) at.x *= build.shoulders;
    if (/^(lowerArm|hand)/.test(name)) at.y *= build.arms;
    if (/^upperLeg/.test(name)) at.x *= build.hips;
    if (/^(lowerLeg|foot)/.test(name)) at.y *= build.legs;
    if (/^(eye|lid|jaw)/.test(name)) at.multiplyScalar(build.head);
    // Longer legs lift the hips so the soles stay on the ground.
    if (name === "hips") at.y += (build.legs - 1) * .835;
    at.multiplyScalar(unit);
    bone.position.copy(at);
    rest.set(name, at);
    all.set(name, bone);
    if (parent) all.get(parent)!.add(bone);
  }
  for (const name of boneNames) place(name, joints[name].parent, joints[name].at);
  for (const { name, parent, at } of extras) place(name, parent, at);

  function bone(name: BoneName | (string & {})) {
    const found = all.get(name);
    if (!found) throw new Error(`Unknown bone: ${name}`);
    return found;
  }
  for (const [name, value] of all) {
    const turn = bindTurns[name as BoneName];
    if (turn) value.rotation.set(...turn);
  }
  bone("hips").updateMatrixWorld(true);
  // Binding happens here, away from any scene, so bone matrices are in the person's own space.
  const skeleton = new THREE.Skeleton(order.map((name) => all.get(name)!));
  /** Bind-pose joint positions, for sculpting a body around them. */
  const at = Object.fromEntries(order.map((name) => [name, new THREE.Vector3().setFromMatrixPosition(all.get(name)!.matrixWorld)])) as Record<BoneName, THREE.Vector3> & Record<string, THREE.Vector3>;

  return {
    build, unit, extras, order, skeleton, rest, at,
    /** The top bone. Add it to the same group as the skinned meshes. */
    hips: bone("hips"),
    bone,
    has: (name: string) => all.has(name),
    index: (name: BoneName | (string & {})) => order.indexOf(name),
  };
}
