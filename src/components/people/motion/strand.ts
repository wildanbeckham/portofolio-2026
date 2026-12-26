import type { ExtraBone, Offset, PersonSkeleton } from "@/components/people/skeleton";
import { hypot, mix } from "./math";
import { ARMS, CHEST, HIPS, SPINE, type Rig } from "./rig";

/** One loose bone. Its tip is a small weight on a string that lives on the ground, not on the body. */
export type Strand = {
  bone: number; parent: number;
  /** The strand it hangs from, or none when it hangs from the body. */
  above: Strand | null; cape: boolean; depth: number;
  length: number;
  /** A cape gathers when there is more of it than way to the ground: how long it was sewn, and how much of that shows now. */
  sewn: number; share: number;
  /** Open hair: 1 for a lock that falls over the chest, -1 for one on the back, 0 for everything else. The locks beside it, and how far it is from its rest. */
  lock: number; beside: Strand[]; offX: number; offY: number; offZ: number;
  /** Where the tip rests, seen from the joint: straight below, or at the next joint of something that lies on the body. */
  tx: number; ty: number; tz: number;
  /** Where something stiff and longer than its string ends in the bind pose, seen from the joint. */
  end: Offset | null;
  pull: number; air: number; inner: number; weight: number;
  /** The part of the trunk it lies on in the bind pose, or -1: where its tip rests there, and which way is out. */
  trunk: number; rx: number; ry: number; rz: number; nx: number; ny: number; nz: number;
  /** Tip and joint in the person's space, speed over the ground. */
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  jx: number; jy: number; jz: number; px: number; py: number; pz: number;
  /** The same on the ground, so the body can move away underneath. */
  gx: number; gy: number; gz: number; gvx: number; gvy: number; gvz: number; gjx: number; gjy: number; gjz: number;
};

/** Held things go where the hand goes, see carry.ts. */
export const isHeld = (rig: Rig, bone: number) => ARMS.some((arm) => rig.under(bone, arm + 3) || rig.under(bone, arm + 2));

/** Open hair falls in locks, from the left cheek round the back of the head to the right one. */
export const locks = ["FL", "BL", "BR", "FR"];
const isLock = /[FB][LR]\d$/;

export function createStrand(person: PersonSkeleton, rig: Rig, extra: ExtraBone, above: Strand | null): Strand {
  const spring = extra.spring!;
  const bone = person.index(extra.name);
  const { stiffness = .08, drag = .4, weight = 1, keep = 0 } = spring;
  const cape = /^cape/i.test(extra.name);
  const length = Math.max(Math.abs(spring.length), .01) * person.unit;
  const item: Strand = {
    bone, parent: rig.parents[bone], above, cape, depth: above ? above.depth + 1 : 0,
    length, sewn: length, share: 1, lock: isLock.test(extra.name) ? /F.\d$/.test(extra.name) ? 1 : -1 : 0, beside: [], offX: 0, offY: 0, offZ: 0, tx: 0, ty: spring.length < 0 ? length : -length, tz: 0,
    end: spring.end ? spring.end.map((value) => value * person.unit) as unknown as Offset : null,
    pull: (stiffness * 26) ** 2, air: drag * 4.5, inner: drag * 5.5, weight,
    trunk: -1, rx: 0, ry: 0, rz: 0, nx: 0, ny: 0, nz: 0,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, jx: 0, jy: 0, jz: 0, px: 0, py: 0, pz: 0,
    gx: 0, gy: 0, gz: 0, gvx: 0, gvy: 0, gvz: 0, gjx: 0, gjy: 0, gjz: 0,
  };
  if (cape) return item;
  // Whatever lies on the trunk where it was sculpted has its surface right there, armour and all.
  const { build, unit } = person;
  const next = person.extras.find(({ parent, spring }) => parent === extra.name && spring);
  if (next && spring.length > 0) {
    const [x, y, z] = next.at; const size = Math.max(hypot(x, y, z), 1e-4);
    // Only a chain that follows the curve of the body needs this; one that hangs straight stays as it was.
    if (hypot(x, z) > .1 * size) { item.length = size * unit; item.tx = x * unit; item.ty = y * unit; item.tz = z * unit; }
  }
  const at = person.at[extra.name];
  const x = at.x + item.tx; const y = at.y + item.ty; const z = at.z + item.tz;
  item.trunk = y > person.at.chest.y - .03 * unit ? CHEST : y > person.at.spine.y ? SPINE : HIPS;
  const o = person.at[item.trunk === CHEST ? "chest" : item.trunk === SPINE ? "spine" : "hips"];
  item.rx = x - o.x; item.ry = y - o.y; item.rz = z - o.z;
  const wide = (item.trunk === CHEST ? .165 * mix(1, build.shoulders, .7) : .165 * build.hips) * unit; const deep = .125 * unit;
  const share = hypot(item.rx / wide, item.rz / deep);
  if (isHeld(rig, bone) || !item.lock && (share < .45 || share > 1.9) || item.ry > .3 * unit || y < .74 * unit) { item.trunk = -1; return item; }
  // Open hair lies further out than the bones it hangs on: on the chest or on the back, whichever side of the neck they start from.
  const nx = item.lock ? .35 * Math.sign(item.rx) : item.rx / (wide * wide); const nz = item.lock || item.rz / (deep * deep); const size = 1 / Math.max(hypot(nx, nz), 1e-6);
  item.nx = nx * size; item.nz = nz * size;
  const room = item.lock ? Math.max(keep, .024) : keep;
  item.rx += item.nx * room * unit; item.rz += item.nz * room * unit;
  return item;
}
