import { blend, clamp, euler, fromAxes, hypot, multiply, normalize, ramp, relative, rotate, spin, unrotate } from "./math";
import type { ArmPose, Frame, LegPose, Pose, Side } from "./pose";
import { ARMS, CHEST, FOLDED, HEAD, HIPS, LEGS, NECK, signOf, type Rig } from "./rig";

/** Middle of a closed fist, seen from the wrist of an adult: toward the palm, down the hand, toward the thumb. */
export const palm = { side: .028, down: .066, thumb: .004 };

// Scratch space, shared because only one limb is solved at a time.
const q = new Float64Array(48);
const v = new Float64Array(32);
const FRAME = 0; const FK = 4; const IK = 8; const HAND = 12; const FORE = 16; const TURN = 20; const WHOLE = 24; const NONE = 28;
q[NONE + 3] = 1;
const ORIGIN = 0; const GOAL = 3; const POLE = 6; const SHOULDER = 9; const GRIP = 12; const WAY = 15; const ELBOW = 18; const LINE = 21; const UP = 24; const AHEAD = 27; const LIFT = 30; const PUSH = 31;

/** What a level, calm observer riding along would see: heading without bounce, sway or bend. */
export type Level = { rotation: Float64Array; at: Float64Array; floor: number };

/** Load the rotation and the origin of a frame. Returns the sign of "outward" in it. */
function loadFrame(rig: Rig, side: Side, frame: Frame, level: Level) {
  const { unit } = rig;
  if (frame === "tool") {
    const hand = ARMS[side ? 0 : 1] + 3;
    const s = signOf(side ? 0 : 1);
    // y along the tool, z past the knuckles: the hand's own axes, a quarter turn on, plus the lean of the tool.
    euler(q, TURN, Math.PI / 2 + rig.cant[side ? 0 : 1], 0, 0);
    multiply(q, FRAME, rig.world, hand * 4, q, TURN);
    rotate(v, ORIGIN, rig.world, hand * 4, -s * palm.side * unit, -palm.down * unit, palm.thumb * unit);
    for (let k = 0; k < 3; k++) v[ORIGIN + k] += rig.at[hand * 3 + k];
    return 1;
  }
  const part = frame === "chest" ? CHEST : frame === "head" ? HEAD : HIPS;
  const rides = frame === "chest" || frame === "hips" || frame === "head";
  const from = rides ? rig.world : frame === "ground" ? q : level.rotation;
  const o = rides ? part * 4 : frame === "ground" ? NONE : 0;
  for (let k = 0; k < 4; k++) q[FRAME + k] = from[o + k];
  if (rides || frame === "body") {
    // Places are written for someone standing at the origin, so start from where that joint rests there.
    rotate(v, ORIGIN, q, FRAME, 0, (part === CHEST ? -1.23 : part === HEAD ? -1.565 : -.95) * unit, part === CHEST ? .015 * unit : 0);
    for (let k = 0; k < 3; k++) v[ORIGIN + k] += rides ? rig.at[part * 3 + k] : level.at[k];
  } else if (frame === "ground") {
    v[ORIGIN] = v[ORIGIN + 2] = 0;
    v[ORIGIN + 1] = level.floor;
  } else {
    const knee = LEGS[(frame === "knee") === (side === 0) ? 0 : 1] + 1;
    for (let k = 0; k < 3; k++) v[ORIGIN + k] = rig.at[knee * 3 + k];
  }
  return signOf(side);
}

/** The collarbone gives way as the arm rises or crosses the chest; this is what keeps shoulders from looking bolted on. */
function moveShoulder(limb: ArmPose, s: number, o: number) {
  rotate(v, WAY, q, o, 0, -1, 0);
  const raised = Math.acos(clamp(-v[WAY + 1], -1, 1));
  const forward = v[WAY + 2];
  v[LIFT] = .36 * ramp(raised, .8, 2.7) + limb.shrug;
  v[PUSH] = (forward > 0 ? .24 : .16) * forward * ramp(raised, .1, 1.5) + .2 * clamp(-s * v[WAY]) + limb.push;
}

/**
 * Turn the elbow, square to the line from shoulder to hand, at most as far as an arm can swing in this frame.
 * A hand that passes the spot the elbow is told to point at would flip the arm over otherwise. `sure` is small when
 * the elbow is told to point along the arm, which says little about where to go.
 */
function swingElbow(rig: Rig, side: Side, sure: number) {
  if (rig.starts()) return;
  const x = v[ELBOW]; const y = v[ELBOW + 1]; const z = v[ELBOW + 2];
  const dx = v[LINE]; const dy = v[LINE + 1]; const dz = v[LINE + 2];
  const o = side * 3;
  rotate(v, WAY, rig.world, CHEST * 4, rig.elbows[o], rig.elbows[o + 1], rig.elbows[o + 2]);
  const along = v[WAY] * dx + v[WAY + 1] * dy + v[WAY + 2] * dz;
  let px = v[WAY] - along * dx; let py = v[WAY + 1] - along * dy; let pz = v[WAY + 2] - along * dz;
  const size = hypot(px, py, pz);
  if (size < .1) return;
  px /= size; py /= size; pz /= size;
  const qx = dy * pz - dz * py; const qy = dz * px - dx * pz; const qz = dx * py - dy * px;
  const turn = Math.atan2(qx * x + qy * y + qz * z, px * x + py * y + pz * z);
  const most = rig.dt() * 13 * clamp(2.5 * sure);
  if (Math.abs(turn) <= most) return;
  const cos = Math.cos(most); const sin = Math.sin(most) * Math.sign(turn);
  v[ELBOW] = px * cos + qx * sin; v[ELBOW + 1] = py * cos + qy * sin; v[ELBOW + 2] = pz * cos + qz * sin;
}

/** Point an arm by its angles, or bring its palm to a place and find the elbow for it. */
export function poseArm(rig: Rig, side: Side, limb: ArmPose, level: Level) {
  const { local, world, at, rest, unit, lengths } = rig;
  const s = signOf(side);
  const first = ARMS[side];
  const chest = CHEST * 4;
  euler(q, FK, -limb.fore, -s * limb.turn, s * limb.out);
  let flex = limb.elbow;
  v[LIFT] = limb.shrug;
  v[PUSH] = limb.push;
  const aimed = limb.aim > 0;
  const out = limb.reach > 0 || aimed ? loadFrame(rig, side, limb.frame, level) : s;
  if (aimed) {
    const size = 1 / hypot(limb.fx, limb.fy, limb.fz);
    const yx = -out * limb.fx * size; const yy = -limb.fy * size; const yz = -limb.fz * size;
    let zx = out * limb.tx; let zy = limb.ty; let zz = limb.tz;
    const along = zx * yx + zy * yy + zz * yz;
    zx -= along * yx; zy -= along * yy; zz -= along * yz;
    const width = 1 / Math.max(hypot(zx, zy, zz), 1e-6);
    v[UP] = yx; v[UP + 1] = yy; v[UP + 2] = yz; v[AHEAD] = zx * width; v[AHEAD + 1] = zy * width; v[AHEAD + 2] = zz * width;
    fromAxes(q, HAND, v, UP, AHEAD);
    multiply(q, HAND, q, FRAME, q, HAND);
  }
  if (limb.reach > 0) {
    // Places in front of the trunk are written for an ordinary one.
    const { x, y, z, frame } = limb;
    const bulge = rig.belly && z > 0 && (frame === "chest" || frame === "hips" || frame === "body") ? rig.belly * Math.exp(-(((y - 1.06) / .17) ** 2)) / Math.max(hypot(x, z), .05) : 0;
    v[GOAL] = out * x * (1 + .5 * bulge) * unit; v[GOAL + 1] = y * unit; v[GOAL + 2] = z * (1 + bulge) * unit;
    spin(v, GOAL, q, FRAME);
    for (let k = 0; k < 3; k++) v[GOAL + k] += v[ORIGIN + k];
    let forearm = lengths.forearm;
    if (aimed) {
      v[GRIP] = -s * palm.side * unit; v[GRIP + 1] = -palm.down * unit; v[GRIP + 2] = palm.thumb * unit;
      spin(v, GRIP, q, HAND);
      for (let k = 0; k < 3; k++) v[GOAL + k] -= v[GRIP + k];
    } else forearm += palm.down * unit;
    // The elbow is told where to point as seen from the chest, whatever the hand is after.
    v[POLE] = s * limb.ex; v[POLE + 1] = limb.ey; v[POLE + 2] = limb.ez;
    spin(v, POLE, world, chest);
    const upper = lengths.upperArm;
    const nearest = Math.sqrt(upper * upper + forearm * forearm - 2 * upper * forearm * Math.cos(Math.PI - FOLDED));
    // Once with a resting shoulder, then again with the shoulder where that arm would pull it.
    for (let pass = 0; pass < 2; pass++) {
      euler(q, TURN, 0, -s * v[PUSH], s * v[LIFT]);
      const a = first * 3; const b = a + 3;
      for (let k = 0; k < 3; k++) v[SHOULDER + k] = rest[b + k];
      spin(v, SHOULDER, q, TURN);
      for (let k = 0; k < 3; k++) v[SHOULDER + k] += rest[a + k];
      spin(v, SHOULDER, world, chest);
      let dx = v[GOAL] - at[CHEST * 3] - v[SHOULDER];
      let dy = v[GOAL + 1] - at[CHEST * 3 + 1] - v[SHOULDER + 1];
      let dz = v[GOAL + 2] - at[CHEST * 3 + 2] - v[SHOULDER + 2];
      const short = nearest - hypot(dx, dy, dz);
      if (short > 0) {
        // Nobody brings a hand to their own shoulder. It stops in front of it: so close, the way there would point anywhere.
        rotate(v, WAY, world, chest, -s * .3, .3, .9);
        dx += short * v[WAY]; dy += short * v[WAY + 1]; dz += short * v[WAY + 2];
      }
      const far = Math.max(hypot(dx, dy, dz), 1e-6);
      dx /= far; dy /= far; dz /= far;
      const reach = limb.stretch ? (upper + forearm) * limb.stretch : clamp(far, nearest, (upper + forearm) * .997);
      const open = Math.acos(clamp((upper * upper + reach * reach - forearm * forearm) / (2 * upper * reach), -1, 1));
      const inner = Math.PI - Math.acos(clamp((upper * upper + forearm * forearm - reach * reach) / (2 * upper * forearm), -1, 1));
      const along = v[POLE] * dx + v[POLE + 1] * dy + v[POLE + 2] * dz;
      let ex = v[POLE] - along * dx; let ey = v[POLE + 1] - along * dy; let ez = v[POLE + 2] - along * dz;
      const square = hypot(ex, ey, ez);
      const size = 1 / Math.max(square, 1e-6);
      v[LINE] = dx; v[LINE + 1] = dy; v[LINE + 2] = dz;
      v[ELBOW] = ex * size; v[ELBOW + 1] = ey * size; v[ELBOW + 2] = ez * size;
      swingElbow(rig, side, square / Math.max(hypot(limb.ex, limb.ey, limb.ez), 1e-6));
      ex = v[ELBOW]; ey = v[ELBOW + 1]; ez = v[ELBOW + 2];
      if (pass) unrotate(rig.elbows, side * 3, world, chest, ex, ey, ez);
      const cos = Math.cos(open); const sin = Math.sin(open);
      v[UP] = -cos * dx - sin * ex; v[UP + 1] = -cos * dy - sin * ey; v[UP + 2] = -cos * dz - sin * ez;
      v[AHEAD] = sin * dx - cos * ex; v[AHEAD + 1] = sin * dy - cos * ey; v[AHEAD + 2] = sin * dz - cos * ez;
      fromAxes(q, IK, v, UP, AHEAD);
      relative(q, IK, world, chest, q, IK);
      flex = inner;
      if (!pass) moveShoulder(limb, s, IK);
    }
    if (limb.reach < 1) {
      blend(q, FK, q, FK, q, IK, limb.reach);
      flex = limb.elbow + (flex - limb.elbow) * limb.reach;
      moveShoulder(limb, s, FK);
    } else for (let k = 0; k < 4; k++) q[FK + k] = q[IK + k];
  } else moveShoulder(limb, s, FK);
  euler(local, first * 4, 0, -s * v[PUSH], s * v[LIFT]);
  relative(local, (first + 1) * 4, local, first * 4, q, FK);
  if (aimed) {
    // Share the roll of the hand between forearm and wrist, so neither has to twist like a wrung towel.
    multiply(q, FORE, world, chest, q, FK);
    euler(q, TURN, -flex, 0, 0);
    multiply(q, FORE, q, FORE, q, TURN);
    relative(q, TURN, q, FORE, q, HAND);
    if (q[TURN + 3] < 0) for (let k = 0; k < 4; k++) q[TURN + k] = -q[TURN + k];
    let wrung = Math.atan2(q[TURN + 1], q[TURN + 3]);
    // Half a turn can be made either way round: within one pose, stay on the side it was on.
    if (!rig.starts()) wrung += Math.PI * Math.round((rig.wrung[side] - wrung) / Math.PI);
    rig.wrung[side] = wrung;
    const roll = clamp(1.24 * wrung, -1.7, 1.7);
    euler(local, (first + 2) * 4, -flex, roll, 0);
    // What is left of the twist, then the bend of the wrist itself; each has its own limit.
    const hand = (first + 3) * 4;
    euler(q, FORE, 0, -2 * wrung, 0);
    multiply(q, TURN, q, TURN, q, FORE);
    if (q[TURN + 3] < 0) for (let k = 0; k < 4; k++) q[TURN + k] = -q[TURN + k];
    const bent = 2 * Math.acos(clamp(q[TURN + 3]));
    if (bent > 1.25) blend(q, TURN, q, NONE, q, TURN, 1.25 / bent);
    euler(q, FORE, 0, -roll, 0);
    multiply(q, TURN, q, FORE, q, TURN);
    euler(q, FORE, 0, roll + clamp(2 * wrung - roll, -.75, .75), 0);
    multiply(local, hand, q, TURN, q, FORE);
  } else {
    rig.wrung[side] = 0;
    euler(local, (first + 2) * 4, -flex, -s * limb.roll, 0);
    euler(local, (first + 3) * 4, -limb.side, 0, -s * limb.wrist);
  }
  euler(local, (first + 4) * 4, 0, 0, -s * limb.curl * rig.fold);
  euler(local, (first + 5) * 4, .27 * limb.thumb, -s * .37 * limb.thumb, -s * (.1 + .36 * limb.thumb));
  for (let i = first; i < first + 6; i++) rig.finish(i);
}

/** Move the hand of a finished arm a little without turning it. The arm swings and folds to match, its elbow stays on its side. */
export function shiftHand(rig: Rig, side: Side, x: number, y: number, z: number) {
  const { local, world, at, lengths } = rig;
  const upper = ARMS[side] + 1; const fore = upper + 1; const hand = upper + 2;
  const { upperArm: a, forearm: b } = lengths;
  let gx = at[hand * 3] + x - at[upper * 3]; let gy = at[hand * 3 + 1] + y - at[upper * 3 + 1]; let gz = at[hand * 3 + 2] + z - at[upper * 3 + 2];
  const far = Math.max(hypot(gx, gy, gz), 1e-6);
  gx /= far; gy /= far; gz /= far;
  const reach = clamp(far, Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(Math.PI - FOLDED)), (a + b) * .997);
  const flex = Math.PI - Math.acos(clamp((a * a + b * b - reach * reach) / (2 * a * b), -1, 1));
  for (let k = 0; k < 4; k++) q[WHOLE + k] = world[hand * 4 + k];
  // Where the hand is once the elbow has that bend, and the shortest swing from there to where it should be.
  rotate(v, LINE, world, upper * 4, 0, -(a + b * Math.cos(flex)) / reach, b * Math.sin(flex) / reach);
  const hx = v[LINE]; const hy = v[LINE + 1]; const hz = v[LINE + 2];
  q[TURN] = hy * gz - hz * gy; q[TURN + 1] = hz * gx - hx * gz; q[TURN + 2] = hx * gy - hy * gx; q[TURN + 3] = 1 + hx * gx + hy * gy + hz * gz;
  normalize(q, TURN);
  multiply(q, TURN, q, TURN, world, upper * 4);
  relative(local, upper * 4, world, (upper - 1) * 4, q, TURN);
  euler(local, fore * 4, -flex, 2 * Math.atan2(local[fore * 4 + 1], local[fore * 4 + 3]), 0);
  rig.place(upper);
  rig.place(fore);
  relative(local, hand * 4, world, fore * 4, q, WHOLE);
  for (let i = hand; i < hand + 3; i++) rig.place(i);
}

/** A foot in the person's space: ankle, heading, pitch, bent toes, and which way its knee points. */
export type Planted = { side: Side; ax: number; ay: number; az: number; turn: number; pitch: number; toe: number; knee: number };
/** Put a foot exactly where the ground wants it and bend the knee to match. Never bends backward. */
export function plantLeg(rig: Rig, foot: Planted) {
  const { local, world, at, rest, lengths } = rig;
  const first = LEGS[foot.side];
  const hip = HIPS * 4;
  const o = first * 3;
  rotate(at, o, world, hip, rest[o], rest[o + 1], rest[o + 2]);
  for (let k = 0; k < 3; k++) at[o + k] += at[HIPS * 3 + k];
  let dx = foot.ax - at[o]; let dy = foot.ay - at[o + 1]; let dz = foot.az - at[o + 2];
  const far = Math.max(hypot(dx, dy, dz), 1e-6);
  dx /= far; dy /= far; dz /= far;
  const { thigh, shin } = lengths;
  const reach = clamp(far, thigh * .32, (thigh + shin) * .9995);
  const open = Math.acos(clamp((thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach), -1, 1));
  const bend = Math.PI - Math.acos(clamp((thigh * thigh + shin * shin - reach * reach) / (2 * thigh * shin), -1, 1));
  // The hinge of the knee lies sideways to where the knee should point.
  let hx = Math.cos(foot.knee); let hy = 0; let hz = -Math.sin(foot.knee);
  const along = hx * dx + hz * dz;
  hx -= along * dx; hy -= along * dy; hz -= along * dz;
  const size = 1 / Math.max(hypot(hx, hy, hz), 1e-6);
  hx *= size; hy *= size; hz *= size;
  const kx = dy * hz - dz * hy; const ky = dz * hx - dx * hz; const kz = dx * hy - dy * hx;
  const cos = Math.cos(open); const sin = Math.sin(open);
  v[UP] = -cos * dx - sin * kx; v[UP + 1] = -cos * dy - sin * ky; v[UP + 2] = -cos * dz - sin * kz;
  v[AHEAD] = cos * kx - sin * dx; v[AHEAD + 1] = cos * ky - sin * dy; v[AHEAD + 2] = cos * kz - sin * dz;
  fromAxes(q, IK, v, UP, AHEAD);
  relative(local, first * 4, world, hip, q, IK);
  // The ankle sits a little behind the line of the shin, which the knee has to make up for.
  const ankle = (first + 2) * 3;
  euler(local, (first + 1) * 4, bend - Math.atan2(-rest[ankle + 2], -rest[ankle + 1]), 0, 0);
  rig.place(first);
  rig.place(first + 1);
  const cy = Math.cos(foot.turn / 2); const sy = Math.sin(foot.turn / 2);
  const cp = Math.cos(foot.pitch / 2); const sp = Math.sin(foot.pitch / 2);
  q[WHOLE] = cy * sp; q[WHOLE + 1] = sy * cp; q[WHOLE + 2] = -sy * sp; q[WHOLE + 3] = cy * cp;
  relative(local, (first + 2) * 4, world, (first + 1) * 4, q, WHOLE);
  rig.place(first + 2);
  euler(local, (first + 3) * 4, foot.toe, 0, 0);
  rig.place(first + 3);
}
/** Let a leg hang from the hip, for jumps and for those who float. */
export function hangLeg(rig: Rig, side: Side, limb: LegPose) {
  const { local } = rig;
  const s = signOf(side);
  const first = LEGS[side];
  euler(local, first * 4, -limb.fore, 0, s * limb.out);
  euler(local, (first + 1) * 4, Math.max(limb.knee, .03), 0, 0);
  euler(local, (first + 2) * 4, limb.point, 0, 0);
  euler(local, (first + 3) * 4, limb.point * .3, 0, 0);
  for (let i = first; i < first + 4; i++) rig.finish(i);
}

/** Keep the head level while the body works underneath, then nod, turn and tilt it as asked, up to a limit in radians. */
export function poseHead(rig: Rig, level: Level, p: Pose, limit: number) {
  const { local, world } = rig;
  const chest = CHEST * 4;
  blend(q, WHOLE, level.rotation, 0, world, chest, clamp(p.follow));
  euler(q, TURN, p.nod, p.turn, p.tilt);
  multiply(q, WHOLE, q, WHOLE, q, TURN);
  relative(q, WHOLE, world, chest, q, WHOLE);
  if (q[WHOLE + 3] < 0) for (let k = 0; k < 4; k++) q[WHOLE + k] = -q[WHOLE + k];
  const angle = 2 * Math.acos(clamp(q[WHOLE + 3]));
  if (angle > limit) blend(q, WHOLE, q, NONE, q, WHOLE, limit / angle);
  blend(local, NECK * 4, q, NONE, q, WHOLE, .45);
  relative(local, HEAD * 4, local, NECK * 4, q, WHOLE);
  normalize(local, HEAD * 4);
  rig.finish(NECK);
  rig.finish(HEAD);
}
/** Direction from the eyes to a point, as yaw and pitch seen from a rotation. */
export function seenFrom(out: Float64Array, rotation: Float64Array, o: number, x: number, y: number, z: number) {
  unrotate(v, WAY, rotation, o, x, y, z);
  out[0] = Math.atan2(v[WAY], v[WAY + 2]);
  out[1] = Math.atan2(-v[WAY + 1], hypot(v[WAY], v[WAY + 2]));
}
