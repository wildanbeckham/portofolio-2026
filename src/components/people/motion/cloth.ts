import type { Offset, PersonSkeleton } from "@/components/people/skeleton";
import { clamp, hypot, mix, multiply, ramp, relative, rotate, unrotate, wrap } from "./math";
import { createMantle } from "./mantle";
import type { Pose } from "./pose";
import { CHEST, HIPS, LEGS, SPINE, type Rig } from "./rig";
import { createRobe } from "./robe";
import { createStrand, isHeld, locks, type Strand } from "./strand";
import type { Track } from "./track";

export type Cloth = ReturnType<typeof createCloth>;

/** Something a cape must stay behind: a stretch of the body seen from the side, with the direction of its back. */
type Wall = { y: number; z: number; dy: number; dz: number; long: number; ny: number; nz: number; r0: number; r1: number; wide: number; firm: number };

const createWall = (r0: number, r1: number): Wall => ({ y: 0, z: 0, dy: -1, dz: 0, long: 0, ny: 0, nz: -1, r0, r1, wide: Math.max(r0, r1), firm: 1 });
const q = new Float64Array(8);
const v = new Float64Array(6);
/** How far each stretch of a lock hangs plumb, instead of standing off the way the head is turned. */
const plumb = [.5, .75, .85];

/**
 * Capes, braids, plumes and hanging things trail behind the body, and the breeze never lets them go quite still.
 * Everything runs in small fixed bites of time, so a slow frame looks like a fast one.
 */
export function createCloth(person: PersonSkeleton, rig: Rig, track: Track, seed: number) {
  const { unit, world, at, local, rest, driven, nodes } = rig;
  const { shoulders, hips } = person.build;
  const strands: Strand[] = [];
  for (const extra of person.extras) {
    if (!extra.spring) continue;
    const strand = createStrand(person, rig, extra, strands.find(({ bone }) => bone === person.index(extra.parent)) ?? null);
    driven[strand.bone] = 1;
    strands.push(strand);
  }
  // Locks side by side hang together.
  for (const item of strands) if (item.lock) {
    const name = person.order[item.bone]; const i = locks.indexOf(name.slice(-3, -1));
    const others = [locks[i - 1], locks[i + 1]].map((place) => name.slice(0, -3) + place + name.slice(-1));
    item.beside = strands.filter(({ bone }) => others.includes(person.order[bone]));
  }
  /** The wind here and now, metres per second, as the person sees it. */
  const wind = new Float64Array(2);
  const robe = createRobe(person, rig, track, seed);
  const mantle = createMantle(person, rig);
  /** Bones that never move by themselves but carry something that does, such as a hat with a feather. */
  const links = person.extras.map(({ name }) => person.index(name)).filter((bone) => !driven[bone] && !isHeld(rig, bone) && strands.some(({ parent }) => rig.under(parent, bone)));
  const capes = strands.filter(({ cape }) => cape);
  const hasCape = capes.length > 0;
  /** Which part of each stretch of a cape may go into folds: little at the shoulders, nothing at the hem, where no joint follows. */
  const pleats = capes.map((_, i) => i === capes.length - 1 ? 0 : i ? 1 : .5);
  const sewn = capes.reduce((sum, item) => sum + item.sewn, 0); const spareLength = Math.max(capes.reduce((sum, item, i) => sum + item.sewn * pleats[i], 0), 1e-4);
  /** Flutter grows toward the hem, whatever the number of joints. */
  const joints = Math.max(capes.length, 1);
  /** How far one stretch of a cape may bend forward against the one above, and sideways against the back. */
  const curl = .75 / joints; const slip = .55 / joints; const fold = Math.max(1.05, 3 / joints);
  /** From the hips to where it falls over the far side of a seat. Long cloaks sit on stools and logs, the anglers' short ones on a deep bench. */
  const edge = mix(.275, .2, ramp(sewn / unit, .82, .9)) * unit;
  const deepChest = mix(1, shoulders, .6); const deepHips = mix(1, hips, .7);
  const more = robe ? .035 : 0;
  /** Neck to chest, chest to waist, waist to seat, then both thighs and both shins. */
  const trunk = [createWall(.1 * deepChest * unit, .124 * deepChest * unit), createWall(.124 * deepChest * unit, .13 * deepHips * unit), createWall(.135 * deepHips * unit, .155 * deepHips * unit)] as const;
  const thighs = [0, 1].map(() => createWall((.125 * deepHips + more) * unit, (.085 + more) * unit));
  const shins = [0, 1].map(() => createWall(.095 * unit, .08 * unit));
  const walls: Wall[] = [trunk[0], trunk[1], ...thighs, ...shins, trunk[2]];
  /** Upper end of the chest and lower end of the hips, which are not joints. */
  const ends = new Float64Array(6);
  const heels = new Float64Array(4);
  let backX = 0; let backZ = 1;
  /** The pace a cloak believes in: a game sets off in one frame, cloth needs a moment to be dragged along. */
  let easeX = 0; let easeZ = 0; let spotX = 0; let spotZ = 0; let spotYaw = 0;
  let time = seed * 3.7;
  let ready = false;
  /** 0 to 1 for those who float: their hair and cloth hardly weigh anything and wave about as if under water. */
  let drift = 0;

  /** Seen from the side: a wall from one point (at i) to another (at j), with its back along the bone's own -z. */
  function setWall(wall: Wall, bone: number, from: Float64Array, i: number, to: Float64Array, j: number) {
    wall.y = from[i + 1]; wall.z = from[i] * backX + from[i + 2] * backZ;
    const dy = to[j + 1] - wall.y; const dz = to[j] * backX + to[j + 2] * backZ - wall.z;
    wall.long = Math.max(hypot(dy, dz), 1e-4);
    wall.dy = dy / wall.long; wall.dz = dz / wall.long;
    // Of the two directions square to the wall, take the one on the side of the back.
    rotate(v, 0, world, bone * 4, 0, 0, -1);
    const side = v[1] * -wall.dz + (v[0] * backX + v[2] * backZ) * wall.dy;
    const sign = side >= 0 ? 1 : -1;
    wall.ny = -wall.dz * sign; wall.nz = wall.dy * sign;
  }
  function setWalls() {
    // Which way the trunk faces, taken from its side: that stays level however far someone bends.
    rotate(v, 0, world, CHEST * 4, 1, 0, 0);
    rotate(v, 3, world, HIPS * 4, 1, 0, 0);
    const size = 1 / Math.max(hypot(v[0] + v[3], v[2] + v[5]), 1e-4);
    backX = -(v[2] + v[5]) * size; backZ = (v[0] + v[3]) * size;
    const c = CHEST * 3; const m = SPINE * 3; const h = HIPS * 3;
    rotate(ends, 0, world, CHEST * 4, 0, .2 * unit, 0);
    rotate(ends, 3, world, HIPS * 4, 0, -.12 * unit, 0);
    for (let k = 0; k < 3; k++) { ends[k] += at[c + k]; ends[3 + k] += at[h + k]; }
    setWall(trunk[0], CHEST, ends, 0, at, c);
    setWall(trunk[1], SPINE, at, c, at, m);
    setWall(trunk[2], HIPS, at, m, ends, 3);
    for (let side = 0; side < 2; side++) {
      const i = LEGS[side] * 3;
      const thigh = thighs[side];
      setWall(thigh, LEGS[side], at, i, at, i + 3);
      // A thigh folded up against the belly has the whole trunk between itself and the cape.
      thigh.firm = ramp(thigh.ny * trunk[2].ny + thigh.nz * trunk[2].nz, 0, .4);
      setWall(shins[side], LEGS[side] + 1, at, i + 3, at, i + 6);
      rotate(v, 3, world, (LEGS[side] + 2) * 4, 0, -.035 * unit, -.05 * unit);
      heels[side * 2] = at[i + 7] + v[4];
      heels[side * 2 + 1] = (at[i + 6] + v[3]) * backX + (at[i + 8] + v[5]) * backZ;
    }
  }
  /**
   * Whoever sits or kneels has more cape than there is way down the back and to the ground. Only a hand's breadth of it lies there,
   * the rest gathers in folds: the joints move closer together, and the cloth between them follows.
   */
  function gather() {
    const p = joint(capes[0]); const h = HIPS * 3;
    const way = hypot(at[p] + v[0] - at[h], at[p + 1] + v[1] - at[h + 1], at[p + 2] + v[2] - at[h + 2]) + at[h + 1] - track.floor + .05 * unit;
    const less = clamp((sewn - way) / spareLength, 0, .5);
    for (let i = 0; i < capes.length; i++) {
      const item = capes[i]; const share = 1 - less * pleats[i]; const o = item.bone * 3; const near = item.above?.share ?? 1;
      if (item.above) nodes[item.bone].position.set(rest[o] * near, rest[o + 1] * near, rest[o + 2] * near);
      item.share = share; item.length = item.sewn * share; item.ty = Math.sign(item.ty) * item.length;
    }
  }
  /** Push the tip of a cape segment until the whole segment lies behind the body. Returns how far. */
  function clear(item: Strand, seat: number) {
    let pushY = 0; let pushZ = 0;
    const parts = item.length > .24 * unit ? 3 : 2;
    for (let part = 1; part <= parts; part++) {
      const t = part / parts;
      const y = item.jy + (item.y - item.jy) * t;
      const z = (item.jx + (item.x - item.jx) * t) * backX + (item.jz + (item.z - item.jz) * t) * backZ;
      let py = 0; let pz = 0;
      for (const wall of walls) {
        const ay = y + py - wall.y; const az = z + pz - wall.z;
        const off = ay * wall.ny + az * wall.nz;
        if (off >= wall.wide) continue;
        const along = (ay * wall.dy + az * wall.dz) / wall.long;
        const soft = .09 * unit / wall.long;
        if (along < -soft || along > 1 + soft) continue;
        const inside = wall.firm * (along < 0 ? 1 + along / soft : along > 1 ? 1 - (along - 1) / soft : 1);
        const deep = mix(wall.r0, wall.r1, clamp(along)) - off;
        // Cloth that lands on something, a folded calf for one, slides off it to the back.
        if (deep > 0) { py += wall.ny * deep * inside; pz += (wall.nz - Math.max(wall.ny, 0)) * deep * inside; }
      }
      for (let side = 0; side < 2; side++) {
        const ay = y + py - heels[side * 2]; const az = z + pz - heels[side * 2 + 1];
        const far = hypot(ay, az); const deep = .085 * unit - far;
        // Always out of the back of the heel, never down through the sole.
        if (deep > 0) { py += Math.max(ay / Math.max(far, 1e-5), 0) * deep; pz -= deep; }
      }
      if (seat > 0 && y + py < track.floor + seat) {
        // Someone on a crate: the cape falls over its far edge.
        const far = at[HIPS * 3] * backX + at[HIPS * 3 + 2] * backZ - edge;
        if (z + pz > far) pz = Math.max(far - z, -.1 * unit);
      }
      pushY += py / t; pushZ += pz / t;
    }
    const size = hypot(pushY, pushZ);
    if (size) {
      const limit = Math.min(1, .7 * item.length / size);
      item.y += pushY * limit;
      item.x += pushZ * backX * limit; item.z += pushZ * backZ * limit;
    }
    // No wind down here turns a cape over someone's head.
    item.y = Math.min(item.y, item.jy + .12 * item.length);
    return size;
  }
  /**
   * Heavy cloth bends back as far as it likes, over a heel or along the floor. The other way it folds down over the hips of someone who
   * bows, but no further than a little past plumb: it never rolls up under itself.
   */
  function unroll(item: Strand) {
    const { above } = item;
    if (!above) return;
    const ahead = (above.x - above.jx) * backX + (above.z - above.jz) * backZ;
    const own = (item.x - item.jx) * backX + (item.z - item.jz) * backZ; const drop = item.y - item.jy;
    const lead = Math.atan2(-ahead, above.jy - above.y);
    const bend = wrap(Math.atan2(-own, -drop) - lead);
    const right = clamp(bend, -Math.min(curl + Math.max(lead, 0), fold), 1.8);
    if (right === bend) return;
    const size = hypot(own, drop); const angle = lead + right;
    const move = -size * Math.sin(angle) - own;
    item.x += move * backX; item.z += move * backZ; item.y = item.jy - size * Math.cos(angle);
  }
  /** What lies on the trunk slides over it and lifts off, but never sinks into it. Returns how deep it was. */
  function clearTrunk(item: Strand) {
    const o = item.trunk;
    if (o < 0) return 0;
    unrotate(v, 0, world, o * 4, item.x - at[o * 3], item.y - at[o * 3 + 1], item.z - at[o * 3 + 2]);
    const dx = v[0] - item.rx; const dz = v[2] - item.rz;
    const out = dx * item.nx + dz * item.nz; const along = dz * item.nx - dx * item.nz;
    // The surface falls away to both sides. Hair does not slide far over it: it sticks, and creeps back to where it was laid.
    const deep = -.5 * along * along / (.16 * unit) - out;
    const loose = clamp(1 - out / (.05 * unit)) * (1 - drift);
    if (deep <= 0 && !loose) return 0;
    const push = Math.max(deep, 0); const back = -(along * .12 + (along - clamp(along, -.03 * unit, .03 * unit)) * .4) * loose;
    rotate(v, 3, world, o * 4, item.nx * push - item.nz * back, 0, item.nz * push + item.nx * back);
    item.x += v[3]; item.y += v[4]; item.z += v[5];
    return push;
  }
  function fit(item: Strand) {
    const dx = item.x - item.jx; const dy = item.y - item.jy; const dz = item.z - item.jz;
    const scale = item.length / Math.max(hypot(dx, dy, dz), 1e-6);
    item.x = item.jx + dx * scale; item.y = item.jy + dy * scale; item.z = item.jz + dz * scale;
  }
  /** Where the joint of a strand is, given the bone it hangs from. */
  function joint(item: Strand) {
    const o = item.bone * 3; const p = item.parent; const near = item.above?.share ?? 1;
    rotate(v, 0, world, p * 4, rest[o] * near, rest[o + 1] * near, rest[o + 2] * near);
    return p * 3;
  }
  /** Turn the bone from its rest the short way until it points at the tip. */
  function turn(item: Strand) {
    const o = item.bone * 4;
    const scale = 1 / item.length;
    rotate(v, 0, world, item.parent * 4, item.tx * scale, item.ty * scale, item.tz * scale);
    const dx = (item.x - item.jx) * scale; const dy = (item.y - item.jy) * scale; const dz = (item.z - item.jz) * scale;
    const w = 1 + v[0] * dx + v[1] * dy + v[2] * dz;
    if (w < 1e-3) { q[0] = 1; q[1] = q[2] = q[3] = 0; } else {
      q[0] = v[1] * dz - v[2] * dy; q[1] = v[2] * dx - v[0] * dz; q[2] = v[0] * dy - v[1] * dx; q[3] = w;
      const size = 1 / Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]);
      q[0] *= size; q[1] *= size; q[2] *= size; q[3] *= size;
    }
    multiply(world, o, q, 0, world, item.parent * 4);
    at[item.bone * 3] = item.jx; at[item.bone * 3 + 1] = item.jy; at[item.bone * 3 + 2] = item.jz;
  }
  /** A scabbard is stiff and longer than the string it swings on: its end slides over the ground and never goes in. */
  function lift(item: Strand, [x, y, z]: Offset) {
    turn(item);
    rotate(v, 0, world, item.bone * 4, x, y, z);
    const long = hypot(x, y, z); const flat = Math.max(hypot(v[0], v[2]), 1e-4); const high = item.jy - track.floor - .015 * unit;
    const angle = Math.asin(clamp(-v[1] / long, -1, 1)) - Math.asin(clamp(high / long, -1, 1));
    if (angle <= 0) return;
    // Up about the level axis square to it, and the string with it.
    const ax = -v[2] / flat; const az = v[0] / flat; const cos = Math.cos(angle); const sin = Math.sin(angle);
    const dx = item.x - item.jx; const dy = item.y - item.jy; const dz = item.z - item.jz; const along = (dx * ax + dz * az) * (1 - cos);
    item.x = item.jx + dx * cos - az * dy * sin + ax * along;
    item.y = item.jy + dy * cos + (az * dx - ax * dz) * sin;
    item.z = item.jz + dz * cos + ax * dy * sin + az * along;
  }
  /** Whoever spins round takes the cloth with him, and most of its swing goes with that, or it would fold up and wrap itself around him. */
  function spin(dt: number) {
    const turned = wrap(track.yaw + track.facing - spotYaw);
    const along = (turned - clamp(turned, -2 * dt, 2 * dt)) * .9;
    if (!along) return;
    const cos = Math.cos(along); const sin = Math.sin(along); const calm = Math.exp(-1.5 * Math.abs(along));
    const x = easeX; easeX = x * cos + easeZ * sin; easeZ = easeZ * cos - x * sin;
    for (const item of strands) {
      const dx = item.gx - spotX; const dz = item.gz - spotZ; const jx = item.gjx - spotX; const jz = item.gjz - spotZ;
      item.gx = spotX + dx * cos + dz * sin; item.gz = spotZ + dz * cos - dx * sin;
      item.gjx = spotX + jx * cos + jz * sin; item.gjz = spotZ + jz * cos - jx * sin;
      const { gvx, gvz } = item;
      item.gvx = mix(track.vx, gvx * cos + gvz * sin, calm); item.gvz = mix(track.vz, gvz * cos - gvx * sin, calm); item.gvy *= calm;
    }
  }
  /** Bring everything that was left on the ground back into the person's space. */
  function arrive(dt: number) {
    const cos = Math.cos(track.yaw); const sin = Math.sin(track.yaw); const size = 1 / track.scale;
    if (dt > 1e-4) {
      spin(dt);
      // Whatever a person could not do from one frame to the next, the cloth is simply taken along with.
      const vx = (track.x - spotX) / dt; const vz = (track.z - spotZ) / dt;
      const change = hypot(vx - easeX, vz - easeZ);
      const share = Math.min(1, 5.5 * track.scale * dt / Math.max(change, 1e-6));
      easeX += (vx - easeX) * share; easeZ += (vz - easeZ) * share;
      const alongX = (vx - easeX) * dt; const alongZ = (vz - easeZ) * dt;
      for (const item of strands) { item.gx += alongX; item.gz += alongZ; item.gjx += alongX; item.gjz += alongZ; }
    }
    for (const item of strands) {
      if (!track.moved) {
        item.x = track.toLocalX(item.gx, item.gz); item.z = track.toLocalZ(item.gx, item.gz); item.y = (item.gy - track.worldY) * size;
        item.px = track.toLocalX(item.gjx, item.gjz); item.pz = track.toLocalZ(item.gjx, item.gjz); item.py = (item.gjy - track.worldY) * size;
        item.vx = (item.gvx * cos - item.gvz * sin) * size; item.vz = (item.gvx * sin + item.gvz * cos) * size; item.vy = item.gvy * size;
      } else {
        item.px = item.jx; item.py = item.jy; item.pz = item.jz;
        item.vx = item.vy = item.vz = 0;
      }
    }
  }
  function leave() {
    const cos = Math.cos(track.yaw); const sin = Math.sin(track.yaw); const size = track.scale;
    for (const item of strands) {
      item.gx = track.toGroundX(item.x, item.z); item.gz = track.toGroundZ(item.x, item.z); item.gy = track.worldY + item.y * size;
      item.gjx = track.toGroundX(item.jx, item.jz); item.gjz = track.toGroundZ(item.jx, item.jz); item.gjy = track.worldY + item.jy * size;
      item.gvx = (item.vx * cos + item.vz * sin) * size; item.gvz = (item.vz * cos - item.vx * sin) * size; item.gvy = item.vy * size;
    }
  }
  /** Hang everything straight, as a starting point. */
  function hang() {
    for (const item of strands) {
      const p = joint(item);
      item.jx = at[p] + v[0]; item.jy = at[p + 1] + v[1]; item.jz = at[p + 2] + v[2];
      rotate(v, 3, world, item.parent * 4, item.tx, item.ty, item.tz);
      item.x = item.jx + v[3]; item.y = item.jy + v[4]; item.z = item.jz + v[5];
      turn(item);
      item.vx = item.vy = item.vz = 0;
    }
  }
  function simulate(dt: number, steps: number, seat: number, damp: number) {
    const h = dt / steps;
    for (let n = 1; n <= steps; n++) {
      const share = n / steps;
      for (const item of strands) {
        const p = joint(item);
        const jx = at[p] + v[0]; const jy = at[p + 1] + v[1]; const jz = at[p + 2] + v[2];
        // The body moved during this frame, so its joints are taken along the way; loose joints already move in small bites.
        const { above } = item;
        const speedX = above ? above.vx : (jx - item.px) / dt; const speedY = above ? above.vy : (jy - item.py) / dt; const speedZ = above ? above.vz : (jz - item.pz) / dt;
        item.jx = above ? jx : mix(item.px, jx, share); item.jy = above ? jy : mix(item.py, jy, share); item.jz = above ? jz : mix(item.pz, jz, share);
        const { air, pull } = item;
        // A short stretch of cloth has more of its neighbour in it than a long one.
        const inner = item.inner * (item.cape ? .32 * unit / item.length : 1) + damp + (item.lock ? 5 * drift : 0);
        const low = item.cape ? item.depth * 3 / joints : item.depth;
        const blow = Math.min(hypot(speedX, speedZ), 5) * (.35 + .3 * low);
        const beat = time * 9.4 - low * 1.5 + item.bone;
        // The breeze runs down a strand in waves; flutter grows with speed.
        const wave = .75 + .5 * Math.sin(time * 2.3 - low * 1.1 + item.bone * .7);
        let windX = wind[0] * wave + .16 * blow * Math.sin(beat * .77);
        let windY = .3 * blow * Math.sin(beat);
        let windZ = wind[1] * wave + .2 * blow * Math.sin(beat * 1.13 + 1);
        if (drift) {
          const slowly = time * .8 - low * .9 + item.bone * 1.7;
          const much = drift * (item.lock ? .2 : .34);
          windX += much * Math.sin(slowly); windZ += much * Math.sin(slowly * .83 + 2); windY += drift * (.12 + .3 * Math.sin(slowly * .61 + 1)) * (item.lock ? .4 : 1);
        }
        const weight = item.weight * (1 - (item.lock ? .6 : .78) * drift);
        rotate(v, 0, world, item.parent * 4, item.tx, item.ty, item.tz);
        if (item.lock) {
          // Hair is soft: near the head it goes where it was combed, further down it only knows plumb, and the locks beside it.
          const down = plumb[Math.min(item.depth, 2)];
          v[0] *= 1 - down; v[1] = mix(v[1], -item.length, down); v[2] *= 1 - down;
          const even = item.length / Math.max(hypot(v[0], v[1], v[2]), 1e-6); const bond = .6 / Math.max(item.beside.length, 1);
          for (let k = 0; k < 3; k++) { v[k] *= even; v[3 + k] = v[k]; }
          for (const other of item.beside) { v[0] += (other.offX - item.offX) * bond; v[1] += (other.offY - item.offY) * bond; v[2] += (other.offZ - item.offZ) * bond; }
        }
        const slow = 1 / (1 + h * (air + inner + pull * h));
        const oldX = item.x; const oldY = item.y; const oldZ = item.z;
        item.x += h * (item.vx + h * (air * windX + inner * speedX + pull * (item.jx + v[0] - oldX))) * slow;
        item.y += h * (item.vy + h * (air * windY + inner * speedY + pull * (item.jy + v[1] - oldY) - 9.8 * weight * unit)) * slow;
        item.z += h * (item.vz + h * (air * windZ + inner * speedZ + pull * (item.jz + v[2] - oldZ))) * slow;
        if (item.cape) {
          // A wide sheet hardly bends sideways.
          const astray = (item.x - item.jx - v[0]) * backZ - (item.z - item.jz - v[2]) * backX;
          const back = astray - clamp(astray * Math.exp(-11 * h), -slip * item.length, slip * item.length);
          item.x -= back * backZ; item.z += back * backX;
        }
        fit(item);
        const softX = v[3]; const softY = v[4]; const softZ = v[5];
        const freeX = item.x; const freeY = item.y; const freeZ = item.z;
        const rounds = n === steps ? 3 : 1;
        for (let k = 0; k < rounds; k++) {
          if (item.cape) unroll(item);
          const pushed = item.cape ? clear(item, seat) : clearTrunk(item);
          const sunk = track.floor + .015 * unit - item.y;
          if (sunk > 0) {
            // What does not fit above the ground spreads out behind.
            item.y += sunk;
            if (item.cape) { item.x -= backX * sunk; item.z -= backZ * sunk; }
          }
          fit(item);
          if (item.end) lift(item, item.end);
          if (pushed < .0005 * unit && sunk <= 0) break;
        }
        item.vx = clamp((freeX - oldX) / h, -9, 9); item.vy = clamp((freeY - oldY) / h, -9, 9); item.vz = clamp((freeZ - oldZ) / h, -9, 9);
        // Being pushed aside takes the speed out of cloth, it never throws it.
        let nx = item.x - freeX; let ny = item.y - freeY; let nz = item.z - freeZ;
        const pushed = hypot(nx, ny, nz);
        if (pushed > 1e-6) {
          nx /= pushed; ny /= pushed; nz /= pushed;
          const missing = Math.max(0, (speedX - item.vx) * nx + (speedY - item.vy) * ny + (speedZ - item.vz) * nz);
          item.vx += missing * nx; item.vy += missing * ny; item.vz += missing * nz;
        }
        if (item.lock) { item.offX = item.x - item.jx - softX; item.offY = item.y - item.jy - softY; item.offZ = item.z - item.jz - softZ; }
        turn(item);
      }
    }
  }

  /** A light breeze that comes and goes, from the same side for everybody. It is never quite still. */
  function blowWind() {
    const gust = .26 + .15 * Math.sin(time * .53 + seed) + .11 * Math.sin(time * 1.27 + seed * 2.1);
    const angle = .9 + .5 * Math.sin(time * .19 + seed * .7) - track.yaw;
    wind[0] = Math.sin(angle) * gust; wind[1] = Math.cos(angle) * gust;
  }

  return {
    /** Forget all momentum, as after a jump to another place. */
    forget() { ready = false; robe?.forget(); mantle?.forget(); },
    /** After the body is posed. `still` lets everything come to rest at once, for a portrait. */
    update(p: Pose, dt: number, still: boolean, seat: number, floats: number) {
      time += dt; drift = floats;
      blowWind();
      robe?.update(p, dt, still, seat * unit);
      mantle?.update(dt, still);
      if (!strands.length) return;
      for (const bone of links) rig.follow(bone);
      if (hasCape) { setWalls(); gather(); }
      const ledge = p.seated > .5 ? seat * unit : 0;
      if (!ready || still) {
        hang();
        for (const item of strands) { item.px = item.jx; item.py = item.jy; item.pz = item.jz; }
        simulate(1, 70, ledge, 6);
        for (const item of strands) item.vx = item.vy = item.vz = 0;
        easeX = easeZ = 0;
        ready = true;
      } else {
        arrive(dt);
        if (dt > 1e-4) simulate(dt, clamp(Math.ceil(dt / .0112), 1, 5), ledge, 0);
        else for (const item of strands) { const o = joint(item); item.jx = at[o] + v[0]; item.jy = at[o + 1] + v[1]; item.jz = at[o + 2] + v[2]; fit(item); turn(item); }
      }
      leave();
      spotX = track.x; spotZ = track.z; spotYaw = track.yaw + track.facing;
      for (const item of strands) relative(local, item.bone * 4, world, item.parent * 4, world, item.bone * 4);
    },
  };
}
