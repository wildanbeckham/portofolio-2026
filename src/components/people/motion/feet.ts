import { blend, clamp, euler, hypot, mix, ramp, relative, rotate, softMin, wrap } from "./math";
import type { Gait } from "./gait";
import { hangLeg, plantLeg } from "./limbs";
import type { Pose, Side } from "./pose";
import { HIPS, LEGS, signOf, type Rig } from "./rig";
import type { Track } from "./track";

export type Feet = ReturnType<typeof createFeet>;

// The foot of an adult, seen from the ankle: heel and ball touch the ground, toes bend at the ball.
const ankle = .085; const heel = .055; const ball = .13; const joint = .025; const tip = .065;

/** How high the ankle rides, and how far it moves ahead of its flat spot, while the foot rolls over heel or ball. */
export const rollUp = (pitch: number) => pitch < 0 ? ankle * Math.cos(pitch) - heel * Math.sin(pitch) : joint + (ankle - joint) * Math.cos(pitch) + ball * Math.sin(pitch);
export const rollAhead = (pitch: number) => pitch < 0 ? heel * (Math.cos(pitch) - 1) + ankle * Math.sin(pitch) : ball + (ankle - joint) * Math.sin(pitch) - ball * Math.cos(pitch);
/** Lowest height at which a foot in the air clears the ground, with its toes bent by `toe`. */
function clearance(pitch: number, toe: number, soft: number) {
  const back = ankle * Math.cos(pitch) - heel * Math.sin(pitch);
  const front = joint + (ankle - joint) * Math.cos(pitch) + ball * Math.sin(pitch) + tip * Math.max(Math.sin(pitch + toe), 0);
  return (back + front + Math.sqrt((back - front) * (back - front) + soft * soft)) / 2;
}

/** Room between the ball of a foot and the ground, with the ankle at a height and the foot at a pitch. */
const under = (high: number, pitch: number) => high - joint - (ankle - joint) * Math.cos(pitch) - ball * Math.sin(pitch);

type Foot = {
  side: Side;
  down: boolean;
  /** Where the flat foot stands on the ground, in ground coordinates. */
  x: number; z: number; yaw: number;
  /** Progress of a step from 0 to 1, how long it takes, and where it started. */
  u: number; seconds: number; rested: number;
  fromX: number; fromZ: number; fromYaw: number; fromPitch: number; fromToe: number; fromRise: number;
  toX: number; toZ: number; toYaw: number; toPitch: number;
  /** False until a step has been given somewhere to go. */
  aimed: boolean;
  /** Leftover roll and height that fade after a change of plan, and how far a hanging foot has given way to the ground. */
  slack: number; above: number; given: number;
  /** The result: ankle in the person's space, heading, pitch and toes, and that ankle on the ground, which stays true when the body moves on. */
  ax: number; ay: number; az: number; turn: number; pitch: number; toe: number; knee: number; gx: number; gz: number;
};
const createFoot = (side: Side): Foot => ({ side, down: true, x: 0, z: 0, yaw: 0, u: 0, seconds: .3, rested: 1, fromX: 0, fromZ: 0, fromYaw: 0, fromPitch: 0, fromToe: 0, fromRise: 0, toX: 0, toZ: 0, toYaw: 0, toPitch: 0, aimed: false, slack: 0, above: 0, given: 0, ax: 0, ay: 0, az: 0, turn: 0, pitch: 0, toe: 0, knee: 0, gx: 0, gz: 0 });

/**
 * Feet belong to the ground, not to the body: a planted foot keeps its place in the world until the gait
 * or a change of stance picks it up, and the legs are solved to reach it. That is why nobody can skate.
 */
export function createFeet(rig: Rig, track: Track, gait: Gait) {
  const feet = [createFoot(0), createFoot(1)] as const;
  const hip = new Float64Array(3); const hung = new Float64Array(4);
  const { unit } = rig;
  let walking = false;
  let landed: -1 | 0 | 1 = 0;
  let hanging = false;
  let rate = 0;

  /** Roll of a standing foot over one stance: heel strike, flat, then up on the ball. */
  function rollOf(done: number) {
    const up = clamp((done - mix(.5, .4, gait.run)) / mix(.5, .6, gait.run));
    return gait.strike * (1 - ramp(done, 0, mix(.17, .12, gait.run))) + gait.off * Math.pow(up, mix(2.4, 1.9, gait.run));
  }
  function stand(foot: Foot, pitch: number) {
    const k = unit * track.scale;
    // A leg only twists so far: when the body turns on, the foot pivots on its ball.
    const twist = wrap(foot.yaw - track.yaw - track.facing);
    if (Math.abs(twist) > .75) {
      const yaw = foot.yaw - twist + .75 * Math.sign(twist);
      foot.x += (Math.sin(foot.yaw) - Math.sin(yaw)) * ball * k;
      foot.z += (Math.cos(foot.yaw) - Math.cos(yaw)) * ball * k;
      foot.yaw = yaw;
    }
    const ahead = rollAhead(pitch) * k;
    foot.gx = foot.x + Math.sin(foot.yaw) * ahead;
    foot.gz = foot.z + Math.cos(foot.yaw) * ahead;
    foot.pitch = pitch;
    // A foot that has only just come down still has some room under its toes.
    foot.toe = -clamp(pitch - Math.asin(clamp(foot.above / tip)), 0, 1.45);
    foot.ax = track.toLocalX(foot.gx, foot.gz);
    foot.az = track.toLocalZ(foot.gx, foot.gz);
    foot.ay = track.floor + (rollUp(pitch) + foot.above) * unit;
    foot.turn = wrap(foot.yaw - track.yaw);
  }
  /** Where the knee of a hanging leg points, so that planting it changes nothing but what the ground demands. */
  function kneeOf(foot: Foot) {
    const { at, world } = rig;
    const i = LEGS[foot.side];
    rotate(hip, 0, world, i * 4, 1, 0, 0);
    const tilt = hip[1] / Math.min(foot.ay - at[i * 3 + 1], -.05 * unit);
    return Math.atan2(-hip[2] + (foot.az - at[i * 3 + 2]) * tilt, hip[0] - (foot.ax - at[i * 3]) * tilt);
  }
  /** Pick a foot up from wherever it is right now. */
  function lift(foot: Foot, seconds: number) {
    foot.down = foot.aimed = false;
    foot.u = 0;
    foot.seconds = seconds;
    foot.fromX = foot.gx; foot.fromZ = foot.gz;
    foot.fromYaw = foot.yaw;
    foot.fromPitch = foot.pitch;
    foot.fromToe = foot.toe;
    foot.fromRise = Math.max(0, (foot.ay - track.floor) / unit - clearance(foot.pitch, foot.toe, 0));
    foot.above = 0;
  }
  /** Plans change while a foot is in the air, so it steers toward a new spot instead of jumping there. */
  function steer(foot: Foot, x: number, z: number, yaw: number, pitch: number, dt: number) {
    const soon = foot.aimed ? 1 - Math.exp(-dt * 18) : 1;
    foot.aimed = true;
    foot.toX += (x - foot.toX) * soon;
    foot.toZ += (z - foot.toZ) * soon;
    foot.toYaw += wrap(yaw - foot.toYaw) * soon;
    foot.toPitch += (pitch - foot.toPitch) * soon;
  }
  /** How far to the left a stance wants this foot: for someone who is carried onto a seat, where the seat will be by then. */
  function stanceAside(p: Pose, foot: Foot) {
    const time = p.seated > 0 ? foot.down ? .3 : foot.seconds * (1 - foot.u) : 0;
    return signOf(foot.side) * p.feet[foot.side].x + (track.vx * Math.cos(track.yaw) - track.vz * Math.sin(track.yaw)) * time / (unit * track.scale);
  }
  /** Where a stance wants this foot, in ground coordinates. */
  function stanceX(p: Pose, foot: Foot, yaw: number) {
    const item = p.feet[foot.side];
    return track.x + (stanceAside(p, foot) * Math.cos(yaw) + item.z * Math.sin(yaw)) * unit * track.scale;
  }
  function stanceZ(p: Pose, foot: Foot, yaw: number) {
    const item = p.feet[foot.side];
    return track.z + (item.z * Math.cos(yaw) - stanceAside(p, foot) * Math.sin(yaw)) * unit * track.scale;
  }
  /** How far a foot stands from where it should be, in metres. */
  const behind = (foot: Foot, p: Pose) => hypot(stanceX(p, foot, track.yaw) - foot.x, stanceZ(p, foot, track.yaw) - foot.z) / (unit * track.scale);
  function land(foot: Foot) {
    foot.down = true;
    foot.x = foot.toX; foot.z = foot.toZ; foot.yaw = foot.toYaw;
    foot.u = 0; foot.rested = 0; foot.slack = 0; foot.above = 0;
    landed = signOf(foot.side);
  }
  /** Carry a foot through the air to where it is going. */
  function carry(foot: Foot, kick: number, clear: number, fold: number, wide: number) {
    const k = unit * track.scale;
    const { u, toYaw, toPitch: pitch } = foot;
    // Off the ground a foot comes round with its leg.
    const body = track.yaw + track.facing;
    foot.fromYaw = body + clamp(wrap(foot.fromYaw - body), -.75, .75);
    const heading = foot.fromYaw + wrap(toYaw - foot.fromYaw) * ramp(u, .05, .9);
    const ahead = rollAhead(pitch) * k;
    const toX = foot.toX + Math.sin(toYaw) * ahead;
    const toZ = foot.toZ + Math.cos(toYaw) * ahead;
    // It leaves with the speed of the push-off and arrives almost still.
    const h = u * u * (3 - 2 * u) + mix(.5, .33, gait.run) * u * (1 - u) * (1 - u) + .16 * u * u * (u - 1);
    const side = wide * 16 * u * u * (1 - u) * (1 - u) * signOf(foot.side) * k;
    const gx = mix(foot.fromX, toX, h) + Math.cos(track.yaw) * side;
    const gz = mix(foot.fromZ, toZ, h) - Math.sin(track.yaw) * side;
    foot.pitch = mix(foot.fromPitch, pitch, ramp(u, 0, .92)) + kick * 6.75 * u * (1 - u) * (1 - u);
    // Toes stay flat while the ball leaves, and spread again when it is the ball that arrives.
    const on = pitch > .05 ? ramp(u, .5, 1) : 0;
    foot.toe = foot.fromToe * (1 - ramp(u, 0, .35)) - Math.min(pitch, 1.45) * on - .2 * ramp(u, .5, .95) * (pitch < 0 ? 1 : 0);
    // Low and even for a walk; for a run the shin folds up early, then the foot sinks toward the ground.
    const arch = clear * Math.sin(Math.PI * u) + fold * 19.5 * Math.pow(u, 1.6) * (1 - u) * (1 - u) * (1 - u);
    foot.ay = track.floor + (clearance(foot.pitch, foot.toe, .03 * Math.min(1, 6 * u * (1 - u))) + arch + foot.fromRise * (1 - ramp(u, 0, .6))) * unit;
    foot.gx = gx; foot.gz = gz;
    foot.ax = track.toLocalX(gx, gz);
    foot.az = track.toLocalZ(gx, gz);
    foot.yaw = heading;
    foot.turn = wrap(heading - track.yaw);
  }

  /** One frame of a regular gait. */
  function step(foot: Foot, before: number, dt: number) {
    const own = (gait.phase + (foot.side ? .5 : 0)) % 1;
    const was = (before + (foot.side ? .5 : 0)) % 1;
    const wrapped = own < was;
    const speed = hypot(track.vx, track.vz);
    if (foot.down) {
      const far = hypot(foot.ax - track.lagX, foot.az - track.lagZ);
      const lost = far > (rig.lengths.thigh + rig.lengths.shin) * mix(.72, .62, gait.run) && own > .1;
      if ((own >= gait.duty && !wrapped) || lost) lift(foot, .3);
      else {
        foot.slack *= Math.exp(-dt * 14);
        foot.above *= Math.exp(-dt * 26);
        stand(foot, rollOf(clamp(own / gait.duty)) + foot.slack);
        return;
      }
    }
    const left = wrapped ? 0 : 1 - own;
    const moved = gait.phase >= before ? gait.phase - before : gait.phase + 1 - before;
    foot.u += (1 - foot.u) * clamp(moved / Math.max(left + moved, 1e-6));
    const time = Math.min(left / Math.max(rate, .2), .5);
    // Aim for where the hips will be when the foot comes down.
    const yaw = track.yaw + track.facing * Math.exp(-time * 10) + clamp(track.spin * time * .6, -.35, .35);
    const dirX = speed > .05 ? track.vx / speed : Math.sin(yaw);
    const dirZ = speed > .05 ? track.vz / speed : Math.cos(yaw);
    const k = unit * track.scale;
    const side = signOf(foot.side) * gait.width * k;
    const x = track.x + track.vx * time + dirX * gait.front + Math.cos(yaw) * side;
    const z = track.z + track.vz * time + dirZ * gait.front - Math.sin(yaw) * side;
    steer(foot, x, z, yaw + signOf(foot.side) * mix(.1, .04, gait.run), gait.strike, dt);
    if (wrapped) {
      land(foot);
      stand(foot, rollOf(clamp(own / gait.duty)));
    } else carry(foot, gait.kick, gait.clear, gait.fold, mix(.008, .03, gait.run));
  }
  /** Standing: keep still, or take small steps when the stance or the heading has changed. */
  function shuffle(foot: Foot, other: Foot, p: Pose, dt: number, pace: number) {
    const aim = track.yaw + track.facing * .3;
    const yaw = aim + signOf(foot.side) * p.feet[foot.side].yaw;
    const x = stanceX(p, foot, aim); const z = stanceZ(p, foot, aim);
    const k = unit * track.scale;
    if (foot.down) {
      foot.rested += dt;
      const gap = hypot(x - foot.x, z - foot.z) / k;
      const off = gap + .16 * Math.abs(wrap(yaw - foot.yaw));
      if (off > .065 && other.down && other.rested > .03 && foot.rested > .03) lift(foot, clamp(.24 + .24 * gap, .24, .42) / Math.sqrt(p.seated > 0 ? 1.4 : pace));
      else {
        foot.slack *= Math.exp(-dt * 11);
        foot.above *= Math.exp(-dt * 26);
        stand(foot, p.feet[foot.side].heel + foot.slack);
        return;
      }
    }
    const heelUp = p.feet[foot.side].heel;
    steer(foot, x, z, yaw, heelUp, dt);
    foot.u += dt / foot.seconds;
    if (foot.u >= 1) {
      land(foot);
      foot.slack = foot.toPitch - heelUp;
      stand(foot, foot.toPitch);
    } else {
      // Close to the ground there is no room for a foot under the body, so it takes the way round.
      const low = ramp(.78 - (rig.pelvis[1] - track.floor) / unit, 0, .35);
      const far = hypot(foot.toX - foot.fromX, foot.toZ - foot.fromZ) / k;
      carry(foot, .22, .03, 0, .01 + .13 * low * clamp(far * 2.5));
    }
  }

  return {
    feet,
    /** -1 or 1 when the right or left foot touched down in this frame. */
    landed: () => landed,
    /** Put both feet straight into the stance. */
    settle(p: Pose) {
      for (const foot of feet) {
        const yaw = track.yaw;
        foot.down = true; foot.slack = foot.above = 0; foot.rested = 1;
        foot.yaw = yaw + signOf(foot.side) * p.feet[foot.side].yaw;
        foot.x = stanceX(p, foot, yaw); foot.z = stanceZ(p, foot, yaw);
        stand(foot, p.feet[foot.side].heel);
      }
      walking = hanging = false;
    },
    /** `fresh` says that a new pose begins, so heels ease into it as well. */
    update(p: Pose, dt: number, moving: boolean, pace: number, fresh: boolean) {
      landed = 0;
      const [left, right] = feet;
      if (hanging) {
        // Back on the ground: stand where the feet are, not where a stance would like them.
        hanging = false;
        if (moving) { gait.phase = left.az > right.az ? .05 : .55; gait.skips++; walking = true; }
        for (const foot of feet) {
          const own = (gait.phase + (foot.side ? .5 : 0)) % 1;
          if (moving && own >= gait.duty) {
            // Coming down at a run, the rear leg simply goes on swinging.
            foot.yaw = track.yaw + foot.turn;
            lift(foot, .3);
            continue;
          }
          const pitch = clamp(foot.pitch, -.1, 1.5);
          foot.toX = foot.gx; foot.toZ = foot.gz;
          foot.toYaw = track.yaw + foot.turn;
          const high = (foot.ay - track.floor) / unit;
          land(foot);
          foot.slack = pitch - (moving ? rollOf(own / gait.duty) : p.feet[foot.side].heel);
          foot.above = Math.max(0, high - rollUp(pitch));
        }
      }
      if (moving && !walking) {
        const speed = Math.max(hypot(track.vx, track.vz), 1e-4);
        const ahead = (foot: Foot) => ((foot.x - track.x) * track.vx + (foot.z - track.z) * track.vz) / speed;
        // Whoever is already in the air goes on; otherwise the foot that lags behind goes first.
        const first = !left.down ? left : !right.down ? right : ahead(left) < ahead(right) - .02 ? left : ahead(right) < ahead(left) - .02 ? right : gait.bobX > 0 ? right : left;
        const own = first.down ? gait.duty : gait.duty + first.u * (1 - gait.duty);
        gait.phase = (own + (first.side ? .5 : 0)) % 1;
        gait.skips++;
        for (const foot of feet) if (foot.down) foot.slack = foot.pitch - rollOf(clamp(((gait.phase + (foot.side ? .5 : 0)) % 1) / gait.duty));
      } else if (!moving && walking) {
        for (const foot of feet) if (foot.down) { foot.slack = foot.pitch - p.feet[foot.side].heel; foot.rested = 0; }
          else lift(foot, clamp((1 - foot.u) * .36, .14, .3));
      }
      else if (!moving && fresh) for (const foot of feet) if (foot.down) foot.slack = foot.pitch - p.feet[foot.side].heel;
      walking = moving;
      if (!moving) {
        // A step to the side begins with the leg on that side, or the legs would cross. The other one follows at once.
        let first = p.seated > 0 && track.vx * Math.cos(track.yaw) < track.vz * Math.sin(track.yaw) ? right : left;
        let second = first === left ? right : left;
        // Whichever has farther to go does so first.
        if (behind(second, p) > behind(first, p) + .08) [first, second] = [second, first];
        shuffle(first, second, p, dt, pace);
        shuffle(second, first, p, dt, pace);
        return;
      }
      // Hurry when the standing foot has fallen behind the body, as in the first step from a standstill.
      let late = 0;
      const speed = Math.max(hypot(track.vx, track.vz), 1e-4);
      for (const foot of feet) if (foot.down) {
        const own = (gait.phase + (foot.side ? .5 : 0)) % 1;
        const here = ((foot.x - track.x) * track.vx + (foot.z - track.z) * track.vz) / speed;
        // In a tight turn a foot is left to the side rather than behind, which is no reason to hurry.
        const swung = Math.abs(track.spin) * own / Math.max(gait.rate, .2);
        if (own < gait.duty) late = Math.max(late, (gait.front - own * gait.stride - here) * (1 - ramp(swung, .3, 1.2)));
      }
      rate = clamp(gait.rate * (1 + mix(2.6, 4.2, gait.run) * late / gait.stride) * gait.hurry, 0, mix(2.5, 3.5, gait.run));
      const before = gait.phase;
      gait.phase = (gait.phase + rate * dt) % 1;
      step(left, before, dt);
      step(right, before, dt);
    },
    /** True while both legs hang. */
    hanging: () => hanging,
    /** Both legs hang free: in a jump, or for someone who floats. */
    hang(p: Pose, still: boolean) {
      const { at, world } = rig;
      const most = still ? 9 : rig.dt() * 14;
      if (!hanging || rig.starts()) feet[0].given = feet[1].given = 0;
      hanging = true;
      landed = 0;
      for (const foot of feet) {
        hangLeg(rig, foot.side, p.legs[foot.side]);
        const i = LEGS[foot.side] + 2;
        foot.ax = at[i * 3]; foot.ay = at[i * 3 + 1]; foot.az = at[i * 3 + 2];
        foot.gx = track.toGroundX(foot.ax, foot.az); foot.gz = track.toGroundZ(foot.ax, foot.az);
        // The heading comes from the side of the foot, which stays level even with the toes straight down.
        rotate(hip, 0, world, i * 4, 1, 0, 0);
        foot.turn = Math.atan2(-hip[2], hip[0]);
        rotate(hip, 0, world, i * 4, 0, 0, 1);
        foot.pitch = Math.atan2(-hip[1], hip[0] * Math.sin(foot.turn) + hip[2] * Math.cos(foot.turn));
        foot.down = false;
        // Close to the ground the toes give way first, then the foot, then the knee: nothing may sink in.
        const high = (foot.ay - track.floor) / unit;
        const { pitch } = foot;
        const flatter = under(high, pitch) < 0 ? clamp(pitch, -.2, Math.max(0, Math.atan2(ball, ankle - joint) - Math.acos(clamp((high - joint) / hypot(ankle - joint, ball))))) : pitch;
        foot.given += clamp(pitch - flatter - foot.given, -most, most);
        foot.pitch = pitch - foot.given;
        const o = (i + 1) * 4;
        const loose = 2 * Math.asin(clamp(rig.local[o], -1, 1));
        foot.toe = Math.max(Math.min(loose, Math.asin(clamp(under(high, foot.pitch) / tip)) - foot.pitch), -1.45);
        const need = clearance(foot.pitch, foot.toe, 0);
        if (need > high || Math.abs(foot.given) > .001) {
          foot.knee = kneeOf(foot);
          foot.ay = track.floor + Math.max(high, need) * unit;
          for (let k = 0; k < 4; k++) hung[k] = world[i * 4 + k];
          plantLeg(rig, foot);
          // A foot that barely touches keeps the slant it hung with.
          const flat = clamp(Math.abs(foot.given) / .1);
          if (flat < 1) { blend(hung, 0, hung, 0, world, i * 4, flat); relative(rig.local, i * 4, world, (i - 1) * 4, hung, 0); rig.place(i); rig.place(i + 1); }
        } else if (foot.toe < loose) { euler(rig.local, o, foot.toe, 0, 0); rig.place(i + 1); }
      }
    },
    /**
     * Lower the pelvis until every standing foot can be reached, letting the rear heel rise first. A foot that has
     * just left or is about to land counts in part, so the hips sink into a step and rise out of it, and never jump.
     * Feet that were left far behind have to catch up by themselves: nobody goes down on the ground to wait for them.
     */
    support() {
      const { pelvis, world, rest, lengths } = rig; const least = pelvis[1] * .82;
      const reach = (lengths.thigh + lengths.shin) * .9985;
      for (const foot of feet) {
        const share = foot.down ? 1 : Math.max(1 - ramp(foot.u, 0, .35), ramp(foot.u, .4, 1) * (1 - gait.run));
        const i = LEGS[foot.side] * 3;
        rotate(hip, 0, world, HIPS * 4, rest[i], rest[i + 1], rest[i + 2]);
        for (let tries = 0; ; tries++) {
          const dx = foot.ax - pelvis[0] - hip[0]; const dz = foot.az - pelvis[2] - hip[2];
          const top = foot.ay - hip[1] + Math.sqrt(Math.max(reach * reach - dx * dx - dz * dz, 0));
          const behind = (dx * Math.sin(foot.turn) + dz * Math.cos(foot.turn)) / unit;
          const missing = (pelvis[1] - top) * (foot.down ? ramp(-behind, .02, .14) : 0);
          if (missing > .002 * unit && tries < 3 && foot.pitch < 1.05) {
            stand(foot, Math.min(foot.pitch + missing / (.17 * unit), 1.05));
            continue;
          }
          pelvis[1] = mix(pelvis[1], softMin(pelvis[1], top, .01 * unit), share);
          break;
        }
      }
      pelvis[1] = -softMin(-pelvis[1], -least, .02 * unit);
    },
    /** Solve both legs for the final pelvis. */
    solve() {
      const { at, world, rest, lengths } = rig;
      for (const foot of feet) {
        rig.clearLeg(foot.side);
        if (!foot.down) {
          // A swinging leg never quite straightens; at a run the knee stays clearly bent.
          const i = LEGS[foot.side] * 3;
          rotate(hip, 0, world, HIPS * 4, rest[i], rest[i + 1], rest[i + 2]);
          for (let k = 0; k < 3; k++) hip[k] += at[HIPS * 3 + k];
          const dx = foot.ax - hip[0]; const dy = foot.ay - hip[1]; const dz = foot.az - hip[2];
          const far = Math.max(hypot(dx, dy, dz), 1e-6);
          const most = softMin(far, (lengths.thigh + lengths.shin) * mix(.997, .985, gait.run), .008 * unit);
          const fit = mix(most / far, 1, ramp(foot.u, .8, 1) * (1 - gait.run));
          foot.ax = hip[0] + dx * fit; foot.ay = hip[1] + dy * fit; foot.az = hip[2] + dz * fit;
        }
        foot.knee = track.facing + .6 * clamp(wrap(foot.turn - track.facing), -.9, .9);
        plantLeg(rig, foot);
      }
    },
  };
}
