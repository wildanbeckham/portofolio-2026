import type { PersonSkeleton } from "@/components/people/skeleton";
import { clamp, createDecay, setDecay, wrap } from "./math";

export type Track = ReturnType<typeof createTrack>;

/**
 * Follows how the person is really carried through the world, whatever the caller claims. Feet and cloth
 * live in "ground" coordinates: world x and z, plus the distance covered by someone who walks on the spot.
 */
export function createTrack(person: PersonSkeleton) {
  const lagDecay = createDecay();
  let seen = false;
  let worldX = 0; let worldZ = 0; let worldYaw = 0;
  let treadX = 0; let treadZ = 0;
  let rawX = 0; let rawZ = 0;
  let lagX = 0; let lagZ = 0; let lagVX = 0; let lagVZ = 0;
  let cos = 1; let sin = 0;

  const track = {
    /** Where the person stands on the ground, which way they face, and how large they are. */
    x: 0, z: 0, yaw: 0, scale: 1,
    /** Height of the ground, seen from the person. */
    floor: 0,
    vx: 0, vz: 0, turn: 0,
    /** The turn of this very moment, for whatever smooths it in its own way. */
    spin: 0,
    /** The body turns a moment after its root does: how far it still has to go. */
    facing: 0,
    /** Weight: the body hangs back when it starts and runs on when it stops. Metres, in the person's space. */
    lagX: 0, lagZ: 0,
    /** True for the one update in which the person appeared somewhere else. */
    moved: true,
    /** The same place in plain world coordinates, for looking at things in the world. */
    worldX: 0, worldY: 0, worldZ: 0,
    toLocalX: (x: number, z: number) => ((x - track.x) * cos - (z - track.z) * sin) / track.scale,
    toLocalZ: (x: number, z: number) => ((x - track.x) * sin + (z - track.z) * cos) / track.scale,
    toGroundX: (x: number, z: number) => track.x + (x * cos + z * sin) * track.scale,
    toGroundZ: (x: number, z: number) => track.z + (z * cos - x * sin) * track.scale,
    /** Start over at the next update, as after a teleport. */
    forget() { seen = false; },
    /** Bring a point of the world into the person's space. */
    seen(out: Float64Array, px: number, py: number, pz: number) {
      const dx = px - track.worldX; const dz = pz - track.worldZ;
      out[0] = (dx * cos - dz * sin) / track.scale;
      out[1] = (py - track.worldY) / track.scale;
      out[2] = (dx * sin + dz * cos) / track.scale;
    },
    update(dt: number, speed: number, turn: number | undefined, height: number) {
      const space = person.hips.parent;
      let x = 0; let y = 0; let z = 0; let yaw = 0; let scale = 1;
      if (space) {
        space.updateWorldMatrix(true, false);
        const e = space.matrixWorld.elements;
        x = e[12]; y = e[13]; z = e[14];
        yaw = Math.atan2(e[8], e[10]);
        scale = Math.max(Math.sqrt(e[4] * e[4] + e[5] * e[5] + e[6] * e[6]), 1e-4);
      }
      cos = Math.cos(yaw); sin = Math.sin(yaw);
      let dx = x - worldX; let dz = z - worldZ;
      track.moved = !seen || dx * dx + dz * dz > 1;
      track.scale = scale;
      track.floor = -height / scale;
      if (track.moved) {
        track.x = x; track.z = z; track.yaw = yaw;
        treadX = treadZ = rawX = rawZ = lagX = lagZ = lagVX = lagVZ = 0;
        track.vx = track.vz = track.turn = track.spin = track.facing = track.lagX = track.lagZ = 0;
      } else {
        const expected = speed * dt;
        // Told to walk but not carried anywhere: the ground passes underneath instead.
        if (expected > 1e-5 && dx * dx + dz * dz < expected * expected * .06) {
          treadX += sin * expected - dx; treadZ += cos * expected - dz;
          dx = sin * expected; dz = cos * expected;
        }
        track.x = x + treadX; track.z = z + treadZ; track.yaw = yaw;
        const turned = wrap(yaw - worldYaw);
        // In a quick turn the body may hang back only so far, or the feet would run off sideways under it.
        track.facing = wrap(track.facing - turned);
        track.facing *= Math.exp(-dt * (10 + 60 * Math.max(0, Math.abs(track.facing) - .4)));
        if (dt > 1e-5) {
          const limit = 8 * scale;
          const nextX = clamp(dx / dt, -limit, limit); const nextZ = clamp(dz / dt, -limit, limit);
          lagVX -= nextX - rawX; lagVZ -= nextZ - rawZ;
          rawX = nextX; rawZ = nextZ;
          const soon = 1 - Math.exp(-dt / .05);
          track.vx += (rawX - track.vx) * soon; track.vz += (rawZ - track.vz) * soon;
          track.spin = turn ?? turned / dt;
          track.turn += (track.spin - track.turn) * (1 - Math.exp(-dt / .12));
          setDecay(lagDecay, 12, .92, dt);
          const x0 = lagX; const z0 = lagZ;
          lagX = lagDecay.a * x0 + lagDecay.b * lagVX; lagVX = lagDecay.c * x0 + lagDecay.d * lagVX;
          lagZ = lagDecay.a * z0 + lagDecay.b * lagVZ; lagVZ = lagDecay.c * z0 + lagDecay.d * lagVZ;
          track.lagX = clamp((lagX * cos - lagZ * sin) / scale, -.14, .14);
          track.lagZ = clamp((lagX * sin + lagZ * cos) / scale, -.14, .14);
        }
      }
      track.worldX = x; track.worldY = y; track.worldZ = z;
      worldX = x; worldZ = z; worldYaw = yaw;
      seen = true;
    },
  };
  return track;
}
