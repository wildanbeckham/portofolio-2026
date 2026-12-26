import * as THREE from "three";
import type { Gait } from "./gait";
import { palm, shiftHand, type Level } from "./limbs";
import { blend, clamp, euler, fromAxes, hypot, mix, multiply, ramp, relative, rotate, turnWave } from "./math";
import { elbowTo, grasp, handTo, reachTo, type Pose, type Side } from "./pose";
import { ARMS, signOf, type Rig } from "./rig";
import { createBowstring } from "./bowstring";
import { isFree, takeArm, type Scene } from "./scene";
import { isPole, type Carry, type Style } from "./style";
import { createToss } from "./toss";
import type { Track } from "./track";

type Hold = {
  side: Side;
  /** What props are fastened to: the closed fist, or the forearm for a shield. Along the fist a pole can slide. */
  fist: THREE.Group | null; slide: THREE.Group | null; strap: THREE.Group | null;
  /** The bone the thing is sculpted on, or -1, and what else hangs from that without a spring of its own. */
  held: number; hung: number[];
  /** How far the thing reaches below and above the fist, metres for an adult, and how it leans and turns in there. */
  below: number; above: number; cant: number; spin: number;
  /** Length of a pole below its own grip, 0 for anything else, how firmly it stands (0 in the hand, 1 on its foot), and how far it has come round in front of the body. */
  pole: number; firm: number; front: number; tap: number;
  /** Foot of a pole: on the ground while it stands, in the person's space (adult metres) while it travels. */
  down: boolean; groundX: number; groundZ: number;
  x: number; y: number; z: number; fromX: number; fromY: number; fromZ: number; u: number;
  /** Which way the pole points, from its foot up. */
  dx: number; dy: number; dz: number;
  /** How far a low hand with a blade is through turning over, 0 to 1 and back to 0, and how far a ladle has slid up through the fist. */
  over: number; slid: number;
  /** Swing of something that dangles: how far it is out of plumb, and where the fist was. */
  tiltX: number; tiltZ: number; speedX: number; speedZ: number;
  lastX: number; lastY: number; lastZ: number; lastVX: number; lastVZ: number;
};
const createHold = (side: Side): Hold => ({
  side, fist: null, slide: null, strap: null, held: -1, hung: [], below: 1.12, above: .9, cant: 0, spin: 0, pole: 0, firm: 1, front: 0, tap: 0,
  down: true, groundX: 0, groundZ: 0, x: 0, y: 0, z: .2, fromX: 0, fromY: 0, fromZ: 0, u: 0, dx: 0, dy: 1, dz: 0, over: 0, slid: 0,
  tiltX: 0, tiltZ: 0, speedX: 0, speedZ: 0, lastX: 0, lastY: 0, lastZ: 0, lastVX: 0, lastVZ: 0,
});
const q = new Float64Array(12);
const v = new Float64Array(6);
/** The two axes of a prop that lies across an open palm. */
const across = { left: new Float64Array([-1, 0, 0, 0, 0, 1]), right: new Float64Array([1, 0, 0, 0, 0, 1]) };

/** Shapes the arms around what they hold, and keeps the thing itself sitting properly in the hand. */
export function createCarrying(rig: Rig, track: Track, gait: Gait, style: Style) {
  const holds = [createHold(0), createHold(1)] as const;
  const kindOf = (side: Side) => side ? style.right : style.left;
  const { unit } = rig;
  const upper = (ARMS[0] + 1) * 3;
  /** Broad shoulders carry things further out, low ones take a pole further down, a stoop and long arms hold everything further ahead. */
  const long = rig.person.build.arms - 1;
  const broad = Math.max(0, rig.at[upper] / unit - .185);
  const ahead = .28 * style.hunch + .4 * long;
  const highest = Math.min(1.3, rig.at[upper + 1] / unit - .27 - .2 * style.hunch - .3 * long);
  const aside = .29 + broad; const front = .2 + ahead;
  for (const item of holds) item.below = Math.min(item.below, highest);
  const bowstring = createBowstring(rig);
  const toss = createToss(rig);

  /** Staff, spear, banner: the foot of the pole stands on the ground and the fist rides on top of it. */
  function pole(p: Pose, c: Scene, item: Hold, steps: boolean) {
    const s = signOf(item.side);
    // A staff keeps time with the opposite foot, as anyone finds out who walks with one.
    const own = (gait.phase + (item.side ? 0 : .5)) % 1;
    const contact = .58;
    const swing = own < contact ? Math.cos(Math.PI * own / contact) : -Math.cos(Math.PI * (own - contact) / (1 - contact));
    const reach = (steps ? .15 : .03) * c.move;
    // Everything goes by where the body faces, which is a moment behind the root in a turn.
    const cos = Math.cos(track.facing); const sin = Math.sin(track.facing);
    // For both hands it stands before the chest, a little to its own side, so that it does not cut the face in two.
    item.front += (c.rest.lean * (1 - c.move) - item.front) * (1 - Math.exp(-c.dt * 5));
    const to = mix(aside, .11 + .3 * broad, item.front); const before = front + (.17 + .7 * style.belly) * item.front;
    const outX = to * s * cos; const outZ = -to * s * sin;
    const way = before + reach * swing; const rest = before + (steps ? .19 : -.07) * c.move;
    const handX = outX + way * sin; const handZ = outZ + way * cos;
    const restX = outX * 1.07 + rest * sin; const restZ = outZ * 1.07 + rest * cos;
    // Off the ground a pole simply comes along.
    const high = -track.floor / unit;
    const carried = high > .01 || (!steps && c.stepping);
    if (track.moved) { item.down = true; item.groundX = track.toGroundX(restX * unit, restZ * unit); item.groundZ = track.toGroundZ(restX * unit, restZ * unit); }
    if (item.down) {
      item.x = track.toLocalX(item.groundX, item.groundZ) / unit;
      item.z = track.toLocalZ(item.groundX, item.groundZ) / unit;
      // Lifted for a word or in a cheer, it comes down as things fall when somebody stops in the middle of it.
      item.tap += clamp(c.tap[item.side] - item.tap, -1.9 * c.dt, 3 * c.dt);
      item.y = item.tap - high;
      const off = hypot(item.x - outX - before * sin, item.z - outZ - before * cos);
      const leave = carried || off > .7 || (c.stepping ? own >= contact && own < .97 : off > .14);
      if (leave) { item.down = false; item.u = item.tap = 0; item.fromX = item.x; item.fromY = item.y; item.fromZ = item.z; }
    }
    if (carried) {
      // Marching: lifted clear of the ground, leaning a little into the walk.
      const soon = 1 - Math.exp(-c.dt * 9);
      item.x += (restX - item.x) * soon; item.y += (.13 - item.y) * soon; item.z += (restZ - item.z) * soon;
      item.u = 0; item.fromX = item.x; item.fromY = item.y; item.fromZ = item.z;
    } else if (!item.down) {
      const moved = gait.rate * c.dt;
      item.u += c.stepping && own >= contact ? (1 - item.u) * clamp(moved / (1 - own + moved + 1e-6)) : c.dt / (c.stepping ? .18 : .34);
      const k = ramp(item.u);
      item.x = mix(item.fromX, restX, k); item.z = mix(item.fromZ, restZ, k);
      item.y = item.fromY * (1 - k) + .1 * Math.sin(Math.PI * clamp(item.u));
      if (item.u >= .999) {
        item.down = true; item.y = 0;
        item.groundX = track.toGroundX(item.x * unit, item.z * unit);
        item.groundZ = track.toGroundZ(item.x * unit, item.z * unit);
      }
    }
    const { below } = item;
    let dx = handX - item.x; let dy = below; let dz = handZ - item.z;
    const size = 1 / hypot(dx, dy, dz);
    item.dx = dx *= size; item.dy = dy *= size; item.dz = dz *= size;
    const limb = takeArm(p, item.side);
    elbowTo(reachTo(limb, "ground", s * (item.x + dx * below), high + item.y + dy * below, item.z + dz * below), .55, -.75, -.4);
    // The hand stays square to the pole, its knuckles ahead and a little inward.
    const inward = (.3 + .4 * item.front) * s;
    const fx = sin - inward * cos; const fz = cos + inward * sin;
    const along = fx * dx + fz * dz;
    handTo(limb, s * (fx - along * dx), -along * dy, fz - along * dz, s * dx, dy, dz);
    grasp(limb, 1, .9);
    limb.planted = true;
  }
  /** Whatever the hand does, a standing pole goes from its foot through the fist: it turns in there, and slides. Expects its free lean in q at 4. */
  function stand(item: Hold) {
    const firm = ramp(item.firm);
    let below = item.below;
    if (firm) {
      const hand = ARMS[item.side] + 3;
      fistAt(item);
      const ux = v[0] - item.x * unit; const uy = v[1] - item.y * unit; const uz = v[2] - item.z * unit;
      const far = Math.max(hypot(ux, uy, uz), 1e-4);
      rotate(v, 3, rig.world, hand * 4, 0, -1, 0);
      square(ux / far, uy / far, uz / far);
      relative(q, 0, rig.world, hand * 4, q, 0);
      blend(q, 4, q, 4, q, 0, firm);
      below = mix(below, far / unit, firm);
    }
    item.slide!.position.y = (item.pole - below) * unit;
  }
  /** A low hand that turns over lifts the blade and lets the tip drop meanwhile, or it would cut through the legs. */
  function turnOver(item: Hold, dt: number, still: boolean) {
    const hand = ARMS[item.side] + 3;
    rotate(v, 0, rig.world, hand * 4, 0, 0, 1);
    rotate(v, 3, rig.world, hand * 4, 0, -1, 0);
    const sideways = Math.abs(v[0] * Math.cos(track.facing) - v[2] * Math.sin(track.facing));
    const want = still ? 0 : ramp(sideways, .2, .65) * ramp(-v[4], .4, .8);
    item.over += (want - item.over) * (1 - Math.exp(-dt * 30));
    if (item.over < .004) return;
    fistAt(item);
    const short = item.above + .04 - (v[1] - track.floor) / unit;
    shiftHand(rig, item.side, signOf(item.side) * .05 * item.over * unit, Math.max(short, 0) * item.over * unit, 0);
  }
  /** The middle of a fist, in the person's space, in v at 0. */
  function fistAt(item: Hold) {
    const hand = ARMS[item.side] + 3;
    rotate(v, 0, rig.world, hand * 4, -signOf(item.side) * palm.side * unit, -palm.down * unit, palm.thumb * unit);
    for (let k = 0; k < 3; k++) v[k] += rig.at[hand * 3 + k];
  }
  /** The turn, in q at 0, that points +y along u and +z as far as possible along the direction in v at 3. */
  function square(ux: number, uy: number, uz: number) {
    const along = v[3] * ux + v[4] * uy + v[5] * uz;
    const x = v[3] - along * ux; const y = v[4] - along * uy; const z = v[5] - along * uz;
    const wide = 1 / Math.max(hypot(x, y, z), 1e-6);
    v[0] = ux; v[1] = uy; v[2] = uz; v[3] = x * wide; v[4] = y * wide; v[5] = z * wide;
    fromAxes(q, 0, v, 0, 3);
  }

  function shape(p: Pose, c: Scene, item: Hold, kind: Carry) {
    const { side } = item;
    if (!kind) return;
    if (isPole(kind)) { pole(p, c, item, kind === "staff"); return; }
    const swing = turnWave(gait.phase - (side ? 0 : .5) - .04) * c.move;
    const limb = takeArm(p, side);
    const { move, run } = c;
    grasp(limb, 1, .9);
    if (kind === "lantern") {
      // Held out so the light falls ahead; the elbow takes up the bounce and the lantern stays calm.
      elbowTo(reachTo(limb, "body", .26 + broad + .03 * run, 1.03 + .04 * run + .006 * c.noise(5), .29 + ahead + .03 * move + .025 * swing), .36, -.8, -.45);
      handTo(limb, -.16, -.32, .93, -.9, .3, -.05);
    } else if (kind === "sword") {
      elbowTo(reachTo(limb, "body", mix(.3, .36, run) + broad, mix(.79, .87, run), mix(.02, -.1, move) - .1 * run + .05 * swing), .95, .1, -.4);
      // The blade trails straight behind, and a little outward at a run, clear of legs and cape.
      handTo(limb, .12, -.95, mix(-.1, -.2, move), mix(-.18, .02, run), .06, -.97);
      limb.cant = mix(mix(.8, .72, move), .5, run);
    } else if (kind === "shield") {
      // Higher and farther ahead at a run, so that the knee stays behind it.
      limb.fore = .3 + .07 * swing + .22 * run; limb.out = .3 + .05 * run; limb.turn = .8;
      limb.elbow = 1.3 + .22 * run; limb.roll = .15; limb.wrist = 0;
    } else if (kind === "bow") {
      limb.fore = .04 + .13 * swing + .25 * run; limb.out = .2; limb.elbow = .34 + .7 * run + .04 * swing;
      limb.roll = mix(.05, .25, run); limb.cant = .42; limb.spin = .5 * (1 - run);
    } else if (kind === "reins") {
      limb.fore = .1 + .06 * swing; limb.out = .2; limb.elbow = .75 + .03 * swing; limb.roll = .5;
    } else if (kind === "bouquet") {
      // Upright before the heart, blossoms a little ahead of the chin; at a run they are held closer.
      elbowTo(reachTo(limb, "chest", .055, 1.14 + .004 * c.noise(5), .235 - .03 * run), .72, -.72, -.25);
      handTo(limb, -.8, .06, .6, .02, .97, .24);
      limb.shrug += .01;
    } else if (kind === "bowl") {
      elbowTo(reachTo(limb, "chest", .1, 1.06, .27), .6, -.8, -.35);
      handTo(limb, -.35, .06, .93, .9, .16, .36);
      grasp(limb, .4, .2);
    } else if (kind === "ladle") {
      // Forearm level, the ladle hanging from the fist.
      limb.fore = .14 + .08 * swing; limb.out = .17; limb.turn = .3; limb.elbow = 1.05 + .3 * run + .03 * swing; limb.roll = -.05; limb.cant = .12;
    } else if (kind === "rod") {
      limb.fore = .12 + .06 * swing; limb.out = .16; limb.turn = .12; limb.elbow = 1.35; limb.roll = -.1; limb.cant = .3;
    } else {
      elbowTo(reachTo(limb, "chest", .02, 1.165, .285), .55, -.9, -.12);
      handTo(limb, -.9, .02, .42, .42, .05, .9);
      grasp(limb, .22, .1);
      p.nod += c.looking ? 0 : .2;
      const other: Side = side ? 0 : 1;
      if (isFree(c, other) && c.still) {
        const page = takeArm(p, other);
        elbowTo(reachTo(page, "chest", .09, 1.22, .295), .7, -.7, -.3);
        handTo(page, -.62, -.12, .78, -.78, -.05, -.62);
        grasp(page, .16, .1);
      }
    }
  }

  /** Tell the rig where the held bone has gone, so that a flag or a swinging lantern hangs from the right place. */
  function settleHeld(item: Hold, group: THREE.Group, bone: number, slide: number) {
    const { held } = item; const { world, at } = rig;
    if (held < 0) return;
    group.quaternion.toArray(q, 8);
    multiply(world, held * 4, world, bone * 4, q, 8);
    const { x, y, z } = group.position;
    rotate(v, 0, world, bone * 4, x, y, z);
    rotate(v, 3, world, held * 4, 0, slide, 0);
    for (let k = 0; k < 3; k++) at[held * 3 + k] = at[bone * 3 + k] + v[k] + v[3 + k];
    for (const i of item.hung) rig.follow(i);
  }

  /** Hang a dangling thing plumb, a moment late whenever the fist moves. */
  function dangle(item: Hold, group: THREE.Group, level: Level, dt: number, still: boolean) {
    fistAt(item);
    const x = track.toGroundX(v[0], v[2]) / track.scale;
    const z = track.toGroundZ(v[0], v[2]) / track.scale;
    if (track.moved || still) item.tiltX = item.tiltZ = item.speedX = item.speedZ = item.lastVX = item.lastVZ = 0;
    else if (dt > 1e-4) {
      // A pendulum of 22 cm; every change of the fist's speed kicks it the other way.
      const long = .22 * unit;
      const vx = clamp((x - item.lastX) / dt, -8, 8); const vz = clamp((z - item.lastZ) / dt, -8, 8);
      const kickX = clamp((vx - item.lastVX) / long, -6, 6); const kickZ = clamp((vz - item.lastVZ) / long, -6, 6);
      item.lastVX = vx; item.lastVZ = vz;
      const pull = 9.8 / long * dt; const fade = Math.exp(-dt * 3.2);
      item.speedX = (item.speedX - kickX * .55 - item.tiltX * pull) * fade;
      item.speedZ = (item.speedZ - kickZ * .55 - item.tiltZ * pull) * fade;
      item.tiltX = clamp(item.tiltX + item.speedX * dt, -.7, .7);
      item.tiltZ = clamp(item.tiltZ + item.speedZ * dt, -.7, .7);
    }
    item.lastX = x; item.lastZ = z;
    const cos = Math.cos(track.yaw); const sin = Math.sin(track.yaw);
    let ux = -(item.tiltX * cos - item.tiltZ * sin); let uy = 1; let uz = -(item.tiltX * sin + item.tiltZ * cos);
    const size = 1 / hypot(ux, uy, uz);
    ux *= size; uy *= size; uz *= size;
    // Keep facing the way the body faces: forward, made square to the plumb line.
    rotate(v, 3, level.rotation, 0, 0, 0, 1);
    square(ux, uy, uz);
    relative(q, 0, rig.world, (ARMS[item.side] + 3) * 4, q, 0);
    group.quaternion.fromArray(q);
  }

  /** Tilt a tool in the fist as asked, but never so far that its tip digs into the ground. The turn ends up in q at 4. */
  function tilt(item: Hold, kind: Carry) {
    let turn = item.cant;
    if (kind === "sword" || kind === "bow" || kind === "spear") {
      const hand = ARMS[item.side] + 3;
      fistAt(item);
      const room = (v[1] - track.floor) / unit - .04;
      rotate(v, 0, rig.world, hand * 4, 0, 0, 1);
      rotate(v, 3, rig.world, hand * 4, 0, -1, 0);
      if (kind === "sword") turn = mix(turn, 1.5, item.over);
      const size = hypot(v[1], v[4]);
      const middle = Math.atan2(v[4], v[1]);
      const lowest = -Math.max(room, 0) / item.above;
      if (size * Math.cos(turn - middle) < lowest) {
        const open = Math.acos(clamp(lowest / Math.max(size, 1e-6), -1, 1));
        turn = middle + (turn > middle ? open : -open);
      }
    }
    euler(q, 4, Math.PI / 2 + turn, -signOf(item.side) * item.spin, 0);
  }

  return {
    /** Let both arms know what they hold, before any performance has its say. */
    pose(p: Pose, c: Scene) {
      for (const item of holds) shape(p, c, item, kindOf(item.side));
    },
    /** The other hand reaches for where the tool will be; in the fist it leans over gradually, never in one frame. */
    lean(p: Pose, dt: number, still: boolean) {
      const soon = still ? 1 : 1 - Math.exp(-dt * 12);
      for (const side of [0, 1] as const) {
        rig.cant[side] = p.arms[side].cant;
        holds[side].cant += (rig.cant[side] - holds[side].cant) * soon;
        holds[side].spin += (p.arms[side].spin - holds[side].spin) * soon;
      }
    },
    /** A hand on its way into a new pose slides along the pole it leans on; the pole itself stays where it stands. */
    steady(p: Pose, dt: number, still: boolean) {
      for (const item of holds) {
        if (item.fist && kindOf(item.side) === "sword") turnOver(item, dt, still);
        if (!item.pole) continue;
        const { planted } = p.arms[item.side];
        item.firm = still ? planted ? 1 : 0 : clamp(item.firm + (planted ? dt : -dt) * 4.5);
        if (!planted || !item.firm) continue;
        fistAt(item);
        const x = v[0] - item.x * unit; const y = v[1] - item.y * unit; const z = v[2] - item.z * unit;
        const along = x * item.dx + y * item.dy + z * item.dz;
        const firm = ramp(item.firm);
        shiftHand(rig, item.side, (along * item.dx - x) * firm, (along * item.dy - y) * firm, (along * item.dz - z) * firm);
      }
    },
    /** Turn the props once the hands are where they belong. */
    finish(level: Level, c: Scene, dt: number, still: boolean) {
      for (const item of holds) {
        const group = item.fist;
        if (item.strap && item.strap.children.length) settleHeld(item, item.strap, ARMS[item.side] + 2, 0);
        if (!group || !item.slide?.children.length) continue;
        const kind = kindOf(item.side);
        if (kind === "lantern") dangle(item, group, level, dt, still);
        else if (kind === "book") {
          // Lying open on palm and forearm, its top edge away from the reader.
          item.slide.position.y = .009 * unit;
          fromAxes(q, 0, item.side ? across.right : across.left, 0, 3);
          group.quaternion.fromArray(q);
        } else if (kind === "bowl") {
          // Whatever the arm does, nothing is spilled.
          rotate(v, 3, level.rotation, 0, 0, 0, 1);
          const lean = Math.sin(c.tip);
          square(-v[3] * lean, Math.cos(c.tip), -v[5] * lean);
          fistAt(item);
          toss(item.slide.position, v, q, style.palm, c.toss);
          relative(q, 0, rig.world, (ARMS[item.side] + 3) * 4, q, 0);
          group.quaternion.fromArray(q);
        } else {
          tilt(item, kind);
          if (kind === "ladle") {
            item.slid += (c.choke[item.side] - item.slid) * (still ? 1 : 1 - Math.exp(-dt * 8));
            item.slide.position.y = item.slid * unit;
          }
          if (item.pole) stand(item);
          group.quaternion.fromArray(q, 4);
        }
        settleHeld(item, group, ARMS[item.side] + 3, item.slide.position.y);
      }
      bowstring?.update(c.strain, c.nocked);
    },
    /**
     * Put a prop into a hand. Its origin is the grip, +y leaves the fist on the thumb's side and +z points past
     * the knuckles (edge of a blade, front of a bow). A lantern hangs along -y and stays plumb, a shield is
     * strapped to the forearm with +y up and +z outward, a book lies on the palm with +y up, and so does a bowl,
     * which stays level. A ladle hangs from the fist: its bowl is at the -y end. Returns how far it reaches below the grip.
     */
    grip(side: "left" | "right", out: THREE.Object3D) {
      const item = holds[side === "left" ? 0 : 1];
      const s = signOf(item.side);
      const kind = kindOf(item.side);
      out.removeFromParent();
      // Wherever it lay or floated before.
      out.position.set(0, 0, 0);
      out.rotation.set(0, 0, 0);
      item.held = rig.nodes.indexOf(out as THREE.Bone);
      item.hung = item.held < 0 ? [] : rig.person.extras.map(({ name }) => rig.person.index(name)).filter((i) => i !== item.held && !rig.driven[i] && rig.under(i, item.held));
      const box = new THREE.Box3().setFromObject(out);
      const reach: { below: number; above: number } = out.userData.reach ?? (box.isEmpty() ? { below: 1.12, above: .9 } : { below: -box.min.y / unit, above: box.max.y / unit });
      const { below } = reach;
      // A pole is held so that its real lower end meets the ground, at a height that suits the arm.
      item.below = clamp(below > .5 ? below : 1.12, .8, highest);
      item.pole = isPole(kind) && below > .5 ? below : 0;
      const slid = item.pole ? below - item.below : 0;
      item.above = Math.max(reach.above + slid, .1);
      const end = item.side ? "R" : "L";
      if (kind === "shield") {
        if (!item.strap) {
          item.strap = new THREE.Group();
          item.strap.position.set(s * .058, -.15 * rig.person.build.arms, 0).multiplyScalar(unit);
          fromAxes(q, 0, new Float64Array([0, 0, 1, s, 0, 0]), 0, 3);
          item.strap.quaternion.fromArray(q);
          rig.person.bone(`lowerArm${end}`).add(item.strap);
        }
        item.strap.add(out);
        return below;
      }
      if (!item.fist) {
        item.fist = new THREE.Group();
        item.fist.position.set(-s * palm.side, -palm.down, palm.thumb).multiplyScalar(unit);
        item.fist.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
        rig.person.bone(`hand${end}`).add(item.fist);
        item.slide = new THREE.Group();
        item.fist.add(item.slide);
      }
      item.slide!.position.set(0, slid * unit, 0);
      item.slide!.add(out);
      return below;
    },
  };
}
