import type { PersonSkeleton } from "@/components/people/skeleton";
import { clamp, createDecay, hypot, mix, multiply, ramp, relative, rotate, setDecay, unrotate } from "./math";
import type { Pose } from "./pose";
import { HIPS, LEGS, type Rig } from "./rig";
import type { Track } from "./track";

/** A stretch of cloth between two bends: how it hangs by itself, and which way it points right now. */
type Piece = {
  bone: number; length: number;
  /** Its length together with everything that hangs below it, and how much of its own length it takes up right now. */
  hangs: number; share: number;
  /** Direction at rest, seen from the hips. */
  rx: number; ry: number; rz: number;
  dx: number; dy: number; dz: number; vx: number; vy: number; vz: number;
  /** How far it is from rest, and where it ends, for the cloth beside it. */
  offX: number; offZ: number; endX: number; endY: number; endZ: number;
};
/** One line down the garment: in front of a leg, beside it, behind it, or between the two. */
type Column = {
  pieces: Piece[];
  /** Where it leaves the waist, and which way legs push it, seen from the hips. */
  x: number; y: number; z: number; outX: number; outZ: number;
  /** Where it was, how fast it went and which way inertia pulls it, in the person's space. */
  lastX: number; lastZ: number; paceX: number; paceZ: number; pullX: number; pullZ: number;
  /** The leg it belongs to, or -1 between both. */
  side: number;
  /** 1 for cloth one sits on, 0 for cloth that lies on the lap. */
  under: number;
  /** Its neighbours, and whether it hangs between two legs, which then share it. */
  before: number; after: number; between: boolean;
};

/** Eight round places on each leg and two on the seat that cloth has to stay clear of: x, y, z, radius. */
const LEG = 8;
const balls = new Float64Array((LEG * 2 + 2) * 4);
const v = new Float64Array(12);
const q = new Float64Array(12);
const names = ["F", "FL", "L", "BL", "B", "BR", "R", "FR"];
/** Legs swing to the front and to the back, so that is where they push the cloth before and behind them. */
const pushed = [[0, 1], [.26, .966], [1, 0], [.3, -.954], [0, -1], [-.3, -.954], [-1, 0], [-.26, .966]];
/** How far cloth beside a lifted thigh stands off, radians: from the waist to the seat, to the knee, to the hem. */
const sideways = [.65, .24, 0];
/** The lines between two legs come last: they follow the others. */
const turns = [1, 7, 3, 5, 2, 6, 0, 4];

/**
 * Coats, robes, gowns and long skirts. Eight lines of cloth fall from the waist, each in up to three pieces: to the
 * seat, to the knee, to the hem. Gravity wants every piece plumb, the wind of walking blows it back, legs push it
 * out of their way, and the ground or a seat catches it. Because legs can only ever push outward, no knee and no
 * boot comes through, whatever the pose.
 */
export function createRobe(person: PersonSkeleton, rig: Rig, track: Track, seed: number) {
  if (!person.has("robeF1")) return null;
  const { unit, world, at, driven, nodes } = rig;
  const { rest } = person;
  const columns = names.map((name, c): Column => {
    const joints = [1, 2, 3].map((k) => `robe${name}${k}`).filter((joint) => person.has(joint));
    const places = joints.map((joint) => rest.get(joint)!);
    const last = places[places.length - 1];
    // The last bone only knows how long its cloth is; it goes on the way the one above it came.
    const reach = person.extras.find((extra) => extra.name === joints[joints.length - 1])?.reach?.below ?? .3;
    const before = places[places.length - 2] ?? last.clone().setY(last.y + 1);
    // Short clothes flare over the hips and then fall almost straight.
    const tip = last.clone().sub(before); if (places.length === 2) { tip.x *= .3; tip.z *= .3; }
    tip.normalize().multiplyScalar(reach * unit).add(last);
    const [outX, outZ] = pushed[c];
    return {
      x: places[0].x, y: places[0].y, z: places[0].z, outX, outZ, lastX: 0, lastZ: 0, paceX: 0, paceZ: 0, pullX: 0, pullZ: 0,
      side: name.endsWith("L") ? 0 : name.endsWith("R") ? 1 : -1, under: outZ < .5 ? 1 : 0, before: (c + 7) % 8, after: (c + 1) % 8, between: outX === 0,
      pieces: joints.map((joint, i) => {
        const bone = person.index(joint);
        driven[bone] = 0; // set by this file alone, place and all
        const way = (places[i + 1] ?? tip).clone().sub(places[i]);
        const length = way.length(); way.divideScalar(length);
        const hangs = [...places, tip].slice(i).reduce((sum, place, n, all) => sum + (n ? place.distanceTo(all[n - 1]) : 0), 0);
        return { bone, length, hangs, share: 1, rx: way.x, ry: way.y, rz: way.z, dx: way.x, dy: way.y, dz: way.z, vx: 0, vy: 0, vz: 0, offX: 0, offZ: 0, endX: 0, endY: 0, endZ: 0 };
      }),
    };
  });
  const decays = [createDecay(), createDecay(), createDecay()];
  /** Kilts, tunics and tabards end near the knee: on a seat they stay on the thighs instead of falling in front of the shins. */
  const short = !person.has("robeF3");
  // Plate and heavy boots are thicker than legs; the person says by how much. Short clothes have no weight to spare, they lie looser.
  const above = person.extras.find((extra) => /^robe/.test(extra.name) && extra.reach)?.reach?.above ?? 0;
  const air = above + (short ? .014 : 0);
  /** Who wears no plate under short clothes may wear loose trousers, and those need room at every stride. */
  const baggy = short ? ramp(above, .014, 0) : 0;
  /** Room round the upper and the lower half of a shin: a coat has boots under it. */
  const calf = short ? .08 : .12; const ankle = short ? .08 : .1;
  let time = seed * 5.1;
  let ready = false;
  /** The pace the cloth believes in, seen from the person; it takes a moment to catch up with a sudden start. */
  let windX = 0; let windZ = 0;
  /** What is left of `air` at the moment. */
  let spare = air;
  /** How far each thigh is lifted, while the person does not sit. */
  const lifted = [0, 0];

  function ball(i: number, x: number, y: number, z: number, r: number) { balls[i * 4] = x; balls[i * 4 + 1] = y; balls[i * 4 + 2] = z; balls[i * 4 + 3] = (r + spare) * unit; }
  function setBalls(sat: number) {
    const seated = ramp(sat);
    // On a lap cloth lies still and close, under the hands. What is short has loose trousers beneath it, widest at the hip, and they come up first.
    const lap = short ? ramp(sat, 0, .35) : 0; spare = air * (1 - (short ? 1 : .9) * seated);
    // On the way down to one knee the heel behind stands up, and cloth that is drawn over it cuts the corner.
    const low = ramp((at[HIPS * 3 + 1] - track.floor) / person.at.hips.y, .92, .84) * (1 - seated);
    // In a bow the pelvis tips forward and takes the top of the trousers with it, while the cloth in front hangs plumb.
    rotate(v, 0, world, HIPS * 4, 0, 1, 0); const bowed = 1.6 * ramp(hypot(v[0], v[2]), .2, .5);
    for (let side = 0; side < 2; side++) {
      const h = LEGS[side] * 3; const k = h + 3; const a = h + 6; const o = side * LEG;
      // Cloth goes straight from the top of a lifted thigh down its side: it needs more room there, or the thigh shows at the corner.
      lifted[side] = ramp((at[h + 1] - at[k + 1]) / unit, .28, .12) * (1 - seated); const corner = .02 * lifted[side];
      // Over a plated knee short cloth lies by its own weight, so that a hand rests on it and not in it.
      if (short) spare = air * (1 - Math.max(seated, .75 * (1 - baggy) * lifted[side]));
      // Trousers stand out most in front of a thigh: on a lap, on one knee, in a bow and at a stride.
      const wide = short ? Math.max(lap, bowed, baggy * Math.max(lifted[side], ramp((at[k + 2] - at[h + 2]) / unit, .06, .2))) : 0;
      const between = (i: number, from: number, to: number, t: number, r: number) => ball(o + i, mix(at[from], at[to], t), mix(at[from + 1], at[to + 1], t), mix(at[from + 2], at[to + 2], t), r);
      between(0, h, k, .22, .095 + corner * .4 + .03 * wide); between(1, h, k, .5, .088 + corner + .025 * wide); between(2, h, k, .78, .08 + corner + .01 * wide); between(3, h, k, 1, .075 + spare + .013 * wide);
      between(4, k, a, .35, calf); between(5, k, a, .75, ankle);
      rotate(v, 0, world, (LEGS[side] + 2) * 4, 0, -.035 * unit, -.04 * unit);
      ball(o + 6, at[a] + v[0], at[a + 1] + v[1], at[a + 2] + v[2], .07 + .03 * low * ramp((at[a + 1] - track.floor) / unit, .1, .15));
      rotate(v, 0, world, (LEGS[side] + 2) * 4, 0, -.055 * unit, .13 * unit);
      ball(o + 7, at[a] + v[0], at[a + 1] + v[1], at[a + 2] + v[2], .06);
      rotate(v, 0, world, HIPS * 4, (side ? -.055 : .055) * unit, -.05 * unit, -.012 * unit);
      ball(LEG * 2 + side, at[HIPS * 3] + v[0], at[HIPS * 3 + 1] + v[1], at[HIPS * 3 + 2] + v[2], .115);
    }
  }
  /**
   * The least angle, from plumb towards the outside, at which a piece that starts at (x, y, z) clears both legs.
   * Cloth is no string: it also feels what passes a hand's width beside its line.
   */
  function clearance(x: number, y: number, z: number, length: number, ox: number, oz: number) {
    let least = -9;
    for (let i = 0; i < balls.length; i += 4) {
      const px = balls[i] - x; const pz = balls[i + 2] - z; const r = balls[i + 3];
      const aside = (px * oz - pz * ox) / (r + .045 * unit);
      if (aside > 1 || aside < -1) continue;
      const out = px * ox + pz * oz; const down = y - balls[i + 1];
      // Where a piece begins inside a leg, at a sharply bent hip, only what lies beyond can be helped.
      const far = hypot(out, down); const round = Math.min(r * Math.sqrt(1 - aside * aside), far * .9);
      if (far > length + round || far < 1e-4) continue;
      const lean = Math.atan2(out, down);
      for (let s = 1; s <= 3; s++) {
        const t = length * (s === 1 ? .42 : s === 2 ? .72 : 1);
        if (Math.abs(far - t) >= round) continue;
        const angle = lean + Math.acos(clamp((far * far + t * t - round * round) / (2 * far * t), -1, 1));
        if (angle > least) least = angle;
      }
    }
    return Math.min(least, 1.9);
  }

  return {
    forget() { ready = false; },
    /** After the body is posed. `seat` is the height of what someone sits on, in the person's space. */
    update(p: Pose, dt: number, still: boolean, seat: number) {
      time += dt;
      const fresh = !ready || still || dt <= 0;
      ready = true;
      setBalls(p.seated);
      // The pelvis may bow and sway, but cloth hangs from it plumb: only its heading counts.
      rotate(v, 0, world, HIPS * 4, 1, 0, 0);
      const size = 1 / Math.max(hypot(v[0], v[2]), 1e-4);
      const leftX = v[0] * size; const leftZ = v[2] * size; const frontX = -leftZ; const frontZ = leftX;
      const half = Math.atan2(-leftZ, leftX) / 2;
      q[0] = 0; q[1] = Math.sin(half); q[2] = 0; q[3] = Math.cos(half);

      const cos = Math.cos(track.yaw); const sin = Math.sin(track.yaw);
      const goX = (track.vx * cos - track.vz * sin) / track.scale; const goZ = (track.vx * sin + track.vz * cos) / track.scale;
      if (fresh) { windX = windZ = 0; } else { const soon = 1 - Math.exp(-dt * 7); windX += (goX - windX) * soon; windZ += (goZ - windZ) * soon; }
      const pace = Math.min(hypot(windX, windZ), 5);
      const seated = ramp(p.seated); const floor = track.floor + .014 * unit; const spin = clamp(track.turn, -6, 6);
      for (let k = 0; k < 3; k++) setDecay(decays[k], 13 - 2.6 * k, .55, dt);
      const soon = 1 - Math.exp(-dt * 14);

      for (let n = 0; n < 8; n++) {
        const c = turns[n]; const column = columns[c]; const { pieces, side, under } = column;
        const beside = columns[column.before].pieces; const beyond = columns[column.after].pieces;
        // At the hip no leg pushes to the front: what hangs there is pulled along by the cloth before and behind it.
        const bond = Math.abs(column.outX) === 1 ? 1.5 : .3;
        let ox = leftX * column.outX + frontX * column.outZ; let oz = leftZ * column.outX + frontZ * column.outZ;
        rotate(v, 0, world, HIPS * 4, column.x, column.y, column.z);
        let x = at[HIPS * 3] + v[0]; let y = at[HIPS * 3 + 1] + v[1]; let z = at[HIPS * 3 + 2] + v[2];
        if (side >= 0 && !under) {
          // Cloth over a lifted thigh goes where the knee goes, also when that points outward. A leg that trails behind lifts nothing.
          const knee = (LEGS[side] + 1) * 3; const beyond = (side ? -1 : 1) * (short ? mix(.105, .05, seated) : .065) * unit;
          const toX = at[knee] + leftX * beyond - x; const toZ = at[knee + 2] + leftZ * beyond - z; const far = Math.max(hypot(toX, toZ), 1e-4);
          const ahead = ramp(far / unit, .16, .32) * ramp((toX * ox + toZ * oz) / far, 0, .5); ox = mix(ox, toX / far, ahead); oz = mix(oz, toZ / far, ahead);
          const even = 1 / Math.max(hypot(ox, oz), 1e-4); ox *= even; oz *= even;
        }
        // Hips sway and stop short; the hem finds out later.
        if (fresh) { column.paceX = column.paceZ = column.pullX = column.pullZ = 0; } else {
          const ax = (x - column.lastX) / dt - column.paceX; const az = (z - column.lastZ) / dt - column.paceZ;
          column.paceX += ax * soon; column.paceZ += az * soon;
          column.pullX = clamp(ax * 14 / (9.8 * unit), -.3, .3); column.pullZ = clamp(az * 14 / (9.8 * unit), -.3, .3);
        }
        column.lastX = x; column.lastZ = z;
        for (let k = 0; k < pieces.length; k++) {
          const piece = pieces[k]; const last = k === pieces.length - 1;
          // Short cloth makes a soft fold where belly and lap meet, and starts from the top of it.
          if (k === 1 && short && !under) y += .03 * unit * Math.max(seated, baggy * (side < 0 ? (lifted[0] + lifted[1]) / 2 : lifted[side]));
          // Between two legs cloth is as long as on both sides of it.
          let length = piece.length * (column.between ? (beside[k].share + beyond[k].share) / 2 : 1);
          const loose = k ? .55 + .45 * k : .35;
          const restX = leftX * piece.rx + frontX * piece.rz; const restZ = leftZ * piece.rx + frontZ * piece.rz;
          if (fresh) { piece.dx = restX; piece.dy = piece.ry; piece.dz = restZ; piece.vx = piece.vy = piece.vz = 0; } else {
            // How it hangs by itself, then what the air does to it, and what the cloth on both sides of it does.
            const beat = time * (4.2 + pace * 1.3) - k * 1.1 + c * 2.3;
            const drag = .082 * loose; const flutter = loose * (.006 * Math.sin(time * .9 + c * 1.7) + .011 * pace * Math.sin(beat));
            let gx = restX - windX * drag + ox * flutter - oz * spin * .045 * loose - column.pullX * loose * .8 + bond * ((beside[k].offX + beyond[k].offX) / 2 - piece.offX);
            let gz = restZ - windZ * drag + oz * flutter + ox * spin * .045 * loose - column.pullZ * loose * .8 + bond * ((beside[k].offZ + beyond[k].offZ) / 2 - piece.offZ);
            const inward = (gx - restX) * ox + (gz - restZ) * oz;
            if (inward < -.1) { gx -= ox * (inward + .1); gz -= oz * (inward + .1); }
            const { a, b, c: e, d } = decays[k];
            const sx = piece.dx - gx; const sy = piece.dy - piece.ry; const sz = piece.dz - gz;
            piece.dx = gx + a * sx + b * piece.vx; piece.vx = e * sx + d * piece.vx;
            piece.dy = piece.ry + a * sy + b * piece.vy; piece.vy = e * sy + d * piece.vy;
            piece.dz = gz + a * sz + b * piece.vz; piece.vz = e * sz + d * piece.vz;
          }
          const long = 1 / Math.max(hypot(piece.dx, piece.dy, piece.dz), 1e-4);
          let dx = piece.dx * long; let dy = piece.dy * long; let dz = piece.dz * long;
          const wasX = dx; const wasY = dy; const wasZ = dz;

          // Legs push it outward, in the upright plane this line of cloth swings in.
          const sat = under * seated * (k ? 1 : 0);
          let least = clearance(x, y, z, length, ox, oz);
          // Beside a lifted thigh it stands off a little, so that what is stretched to it from the lap passes outside the thigh.
          if (bond > 1) least = Math.max(least, sideways[k] * lifted[column.outX > 0 ? 0 : 1]);
          // What does not fit above the ground gathers in small folds, or the hem would run out over it like a tent.
          const over = side >= 0 && !under ? ramp(least, .5, 1.1) : 0; const fits = (y - floor + .05 * unit) / piece.hangs;
          if (k && fits < 1 && over < 1 && sat < 1) {
            length = Math.min(length, piece.length * mix(Math.max(fits, .45), 1.3, over)); least = clearance(x, y, z, length, ox, oz);
          }
          if (k === 1 && over) {
            // Over a lifted knee the bend sits just past the knee, wherever along the cloth that is. Clothes that end there end on it.
            const knee = (LEGS[side] + 1) * 3; const out = (at[knee] - x) * ox + (at[knee + 2] - z) * oz + .1 * unit;
            const need = out * Math.sin(least) - (at[knee + 1] - y) * Math.cos(least);
            length = mix(length, clamp(need, piece.length * (last ? .6 : .75), piece.length * (last ? 1 : 1.3)), over); least = clearance(x, y, z, length, ox, oz);
          }
          if (column.between) {
            // Between two legs cloth is stretched from one to the other, and nearer to the one that is further out.
            const one = beside[k].endX * ox + beside[k].endZ * oz; const other = beyond[k].endX * ox + beyond[k].endZ * oz;
            const lack = (.21 * (one + other) + .58 * Math.max(one, other) - x * ox - z * oz) / length;
            least = Math.max(least, Math.asin(clamp(lack, -1, .98)));
            // On a lap it is taut, a finger lower than on the thighs, or one would look into a hollow.
            const high = .15 * (beside[k].endY + beyond[k].endY) + .7 * Math.max(beside[k].endY, beyond[k].endY);
            if (k && short && !under) least = mix(least, Math.atan2(lack * length, y - high + .01 * unit), seated);
          }
          let angle = Math.atan2(dx * ox + dz * oz, -dy);
          if (least > angle && sat < .99) {
            angle = mix(least, angle, sat);
            // What lies far beside a thigh that has swung away slides after it. Plumb alone does not turn it, and it would stand out there like a flag.
            let aside = dx * oz - dz * ox; aside *= 1 - soon * ramp(least, .5, 1) * ramp(Math.abs(aside), .1, .5); const plane = Math.sqrt(Math.max(1 - aside * aside, 0));
            dx = ox * Math.sin(angle) * plane + oz * aside; dz = oz * Math.sin(angle) * plane - ox * aside; dy = -Math.cos(angle) * plane;
          }
          // Cloth over a lifted thigh gathers in the lap instead of standing out beyond the knee.
          if (k === 0 && !column.between) length *= 1 - .74 * (1 - under) * ramp(angle, .55, 1.4);
          // The seat only borrows the cloth: what it remembers is how it would hang without, or it would jump there on the way down.
          let hungX = dx; let hungY = dy; let hungZ = dz;
          if (sat > 0) {
            // What one sits on runs along the seat to the hollow of the knee, and falls down behind the calves there.
            const l = (LEGS[0] + k) * 3; const r = (LEGS[1] + k) * 3; const behind = (k === 1 ? .06 : .1) * unit;
            const own = side < 0 ? .5 : side; const wide = side < 0 ? 0 : (side ? -1 : 1) * (column.outZ < -.5 ? .02 : short ? .1 : .085) * unit;
            // A short hem beside the thigh stays high enough to cover it.
            const lower = k !== 1 ? 0 : short && side >= 0 ? .015 : .066;
            const ex = mix(at[l], at[r], own) + leftX * wide - frontX * behind - x; const ez = mix(at[l + 2], at[r + 2], own) + leftZ * wide - frontZ * behind - z;
            const ey = Math.max(mix(at[l + 1], at[r + 1], own) - lower * unit, floor) - y;
            const far = Math.max(hypot(ex, ey, ez), 1e-4);
            dx = mix(dx, ex / far, sat); dy = mix(dy, ey / far, sat); dz = mix(dz, ez / far, sat);
            const even = 1 / Math.max(hypot(dx, dy, dz), 1e-4); dx *= even; dy *= even; dz *= even;
            if (!last && k === 1) length = mix(length, clamp(far, length * .6, length * 1.45), sat);
          }
          // The ground, or the seat, catches what is too long.
          const room = (y - (k === 0 && under && seated > .5 ? Math.max(floor, seat + .004 * unit) : floor)) / length;
          if (-dy > room) {
            dy = -Math.max(room, 0);
            const hx = dx + ox * .25; const hz = dz + oz * .25;
            const flat = Math.sqrt(1 - dy * dy) / Math.max(hypot(hx, hz), 1e-4);
            dx = hx * flat; dz = hz * flat;
          }
          if (!sat) { hungX = dx; hungY = dy; hungZ = dz; }
          if (hungX !== wasX || hungY !== wasY || hungZ !== wasZ) {
            // Being pushed aside sets cloth moving, and it falls back from there. What a thigh carries hardly bounces.
            const lying = ramp(least, .5, 1); const kick = fresh ? 0 : mix(.45, .12, lying) / dt; const most = mix(5, 1.5, lying);
            piece.vx = clamp(piece.vx + (hungX - wasX) * kick, -most, most); piece.vy = clamp(piece.vy + (hungY - wasY) * kick, -most, most); piece.vz = clamp(piece.vz + (hungZ - wasZ) * kick, -most, most);
            piece.dx = hungX; piece.dy = hungY; piece.dz = hungZ;
          }
          piece.offX = dx - restX; piece.offZ = dz - restZ;

          // The short way from how it hung on the stand to how it hangs now.
          const { ry } = piece; const w = 1 + restX * dx + ry * dy + restZ * dz;
          if (w < 1e-3) { q[4] = 1; q[5] = q[6] = q[7] = 0; } else {
            q[4] = ry * dz - restZ * dy; q[5] = restZ * dx - restX * dz; q[6] = restX * dy - ry * dx; q[7] = w;
            const one = 1 / Math.sqrt(q[4] * q[4] + q[5] * q[5] + q[6] * q[6] + w * w);
            for (let i = 4; i < 8; i++) q[i] *= one;
          }
          const o = piece.bone;
          multiply(world, o * 4, q, 4, q, 0);
          at[o * 3] = x; at[o * 3 + 1] = y; at[o * 3 + 2] = z;
          relative(q, 8, world, HIPS * 4, world, o * 4);
          const node = nodes[o];
          node.quaternion.set(q[8], q[9], q[10], q[11]);
          unrotate(v, 3, world, HIPS * 4, x - at[HIPS * 3], y - at[HIPS * 3 + 1], z - at[HIPS * 3 + 2]);
          node.position.set(v[3], v[4], v[5]);
          piece.share = length / piece.length; node.scale.y = piece.share;
          x += dx * length; y += dy * length; z += dz * length;
          piece.endX = x; piece.endY = y; piece.endZ = z;
        }
      }
    },
  };
}
