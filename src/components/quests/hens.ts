import * as THREE from "three";
import { quests } from "@/data/quests";
import { findItem, notify, questState, track } from "@/components/quest-store";
import { sound } from "@/components/sound";
import { createCoop, gateSpot, henSpots, scratch } from "@/components/meadow-coop";
import { turnTo } from "@/components/world-kit";
import { reportCount } from "@/components/quests/count";
import { createHen, henSeat, plumages, poseHen } from "@/components/quests/hen-figure";
import { softMaterial } from "@/components/quests/shapes";
import { palette } from "@/components/quests/sparks";
import { approach, clamp01, flat, smooth, type Action, type Story, type StoryStage } from "@/components/quests/stage";

/** The dark one knows what she is worth: she runs three times before she is out of breath. */
const temper = [{ coat: plumages.red, breath: 1, pitch: 1 }, { coat: plumages.white, breath: 2, pitch: 1.18 }, { coat: plumages.black, breath: 3, pitch: .84 }] as const;

const reach = 1.55;
/** Nearer than this and she is off, but never further from her spot than the second one. */
const alarm = 2.6;
const range = 6.5;
const sprint = 5.3;
const homeRange = 2.5;
/** Seconds: until his hand is down there and she hops into it, until he has lifted her, and from there onto his head. */
const caught = .32;
const lifted = .92;
const upTime = .5;
/** Down into the run, and from one to the next. */
const downTime = .85;
const turns = .42;

type Act = "peck" | "walk" | "look" | "dash" | "tired";
type Place = "out" | "up" | "riding" | "down" | "home";

/** Three runaway hens: chase each until she is out of breath, carry them home on the head, all at once if you like. */
export function createHens({ kit, visitor, obstacles, sparks, own, shine, still, touch }: StoryStage): Story {
  const { scene } = kit;
  const id = "hens";
  const { goal: total, prompts } = quests[id];
  const coop = createCoop(kit);
  obstacles.push(...coop.obstacles);
  const feathers = own(softMaterial(.82));
  const down = temper.map(({ coat }) => palette(coat.body, coat.neck, coat.under));
  const point = new THREE.Vector3();
  const seat = new THREE.Vector3();
  const upright = new THREE.Vector3(0, 1, 0);
  const lean = new THREE.Vector3();
  const tilt = new THREE.Quaternion();
  const yaw = new THREE.Quaternion();
  /** Whoever sits on his head, the lowest one first. */
  const tower: number[] = [];
  let shut = false;
  let leaving = 0;

  const hens = henSpots.map((spot, index) => {
    const figure = createHen(scene, feathers, temper[index].coat);
    figure.root.scale.setScalar(1.25);
    const shaft = shine("shaft", "#ffdc8f", .8, 3.8);
    const action: Action = { target: `quest:${id}:${index}`, hint: prompts.near, run: () => grab(index) };
    return {
      ...figure, shaft, index, spot, action, place: "out" as Place, act: "peck" as Act, left: 1 + index, age: 0, heading: index * 2.2, speed: 0,
      breath: temper[index].breath as number, calm: 0, stirred: 0, shone: 0, whim: 1, sense: 0, cluck: 2 + index * 1.7, goal: { x: spot.x, z: spot.z }, from: new THREE.Vector3(), to: new THREE.Vector3(),
      pose: { speed: 0, peck: 0, sit: 0, flap: 0, look: 0, pant: 0 },
    };
  });
  type Hen = typeof hens[number];
  /** Where she stands once she is home. */
  const roost = (hen: Hen) => scratch(.12 + hen.index * .31, .7);

  function shed(hen: Hen, count: number) {
    sparks.burst({ at: point.copy(hen.root.position).setY(hen.root.position.y + .25), count, colors: down[hen.index], shape: "petal", speed: 1, lift: 1.1, gravity: .55, life: 2.2, size: .075, radius: .14 });
  }
  function call(hen: Hen, cue: "cluck" | "squawk", volume = 1) {
    kit.noise(cue, hen.root.position, 14, { pitch: temper[hen.index].pitch, volume });
  }

  function grab(index: number) {
    const hen = hens[index];
    visitor.face(hen.root.position);
    visitor.gesture("reach");
    tower.push(index);
    hen.place = "up";
    hen.age = 0;
    hen.from.copy(hen.root.position);
    sound.play("squawk", { pitch: temper[index].pitch });
    shed(hen, 9);
    notify({ kind: "item", text: [prompts.catch1, prompts.catch2, prompts.catch3][tower.length - 1] });
    visitor.glide(true);
    leaving = turns;
    track(id);
    touch();
  }

  /** Away from him, around whatever stands there, and not too far from where she likes it. */
  function escape(hen: Hen) {
    const { x, z } = hen.root.position;
    const away = Math.atan2(x - visitor.position.x, z - visitor.position.z);
    const back = Math.atan2(hen.spot.x - x, hen.spot.z - z);
    const strayed = Math.max(0, flat(hen.root.position, hen.spot) / range - .55) * 3.2;
    let best = hen.heading;
    let most = -Infinity;
    for (let i = 0; i < 14; i++) {
      const way = away + i * Math.PI / 7;
      let room = 0;
      while (room < 3 && kit.isFree(x + Math.sin(way) * (.45 + room * .65), z + Math.cos(way) * (.45 + room * .65))) room++;
      if (!room) continue;
      const score = Math.cos(way - away) * 1.2 + Math.cos(way - back) * strayed + Math.cos(way - hen.heading) * .4 + Math.sin(way - away) * hen.whim * .55 + room * .45;
      if (score > most) { most = score; best = way; }
    }
    return best;
  }
  function begin(hen: Hen, act: Act, seconds: number) { hen.act = act; hen.left = seconds; }
  function startle(hen: Hen) {
    hen.calm = 0;
    if (hen.breath <= 0) { begin(hen, "tired", 4.6); call(hen, "cluck"); return; }
    hen.breath--;
    hen.whim = Math.random() < .5 ? -1 : 1;
    hen.sense = 0;
    begin(hen, "dash", .75 + Math.random() * .3);
    call(hen, "squawk", .8);
    shed(hen, 3);
  }
  /** What a hen does all day: a few steps, a look around, and whatever the ground has to offer. */
  function potter(hen: Hen) {
    const next = Math.random();
    if (hen.act === "peck" || next < .3) {
      const turn = Math.random();
      const far = Math.random();
      Object.assign(hen.goal, hen.place === "home" ? scratch(turn, Math.sqrt(far)) : { x: hen.spot.x + Math.cos(turn * 6.28) * far * 1.7, z: hen.spot.z + Math.sin(turn * 6.28) * far * 1.7 });
      begin(hen, "walk", 3.5);
    } else if (next < .5) begin(hen, "look", .8 + Math.random() * 1.2);
    else begin(hen, "peck", 1.6 + Math.random() * 2.6);
  }

  function forage(hen: Hen, time: number, dt: number) {
    const { root, pose } = hen;
    const { position } = root;
    const outside = hen.place === "out";
    const away = flat(position, visitor.position);
    hen.left -= dt;
    hen.calm += dt;
    if (hen.calm > 7) hen.breath = temper[hen.index].breath;
    if (outside && away < alarm && hen.act !== "dash" && hen.act !== "tired") startle(hen);
    else if (hen.left <= 0) {
      if (hen.act === "tired") hen.breath = 1;
      // A look back first: is he still coming?
      if (hen.act === "dash") begin(hen, "look", .5); else potter(hen);
    }
    let wanted = 0;
    if (hen.act === "dash") {
      wanted = sprint;
      hen.sense -= dt;
      if (hen.sense <= 0) { hen.sense = .11; hen.heading = turnTo(hen.heading, escape(hen), .85); }
    } else if (hen.act === "walk") {
      hen.heading = turnTo(hen.heading, Math.atan2(hen.goal.x - position.x, hen.goal.z - position.z), Math.min(1, dt * 5));
      if (flat(position, hen.goal) < .14) begin(hen, "peck", 1.4 + Math.random() * 2.4); else wanted = .5;
    } else if (hen.act === "look" && outside && away < 5) hen.heading = turnTo(hen.heading, Math.atan2(visitor.position.x - position.x, visitor.position.z - position.z) + .9 * hen.whim, Math.min(1, dt * 3));
    hen.speed = approach(hen.speed, wanted, dt * (wanted > hen.speed ? 34 : 13));
    if (hen.speed > .01) {
      const x = position.x + Math.sin(hen.heading) * hen.speed * dt;
      const z = position.z + Math.cos(hen.heading) * hen.speed * dt;
      // Inside the run every place she picks is free; outside the world decides.
      if (!outside || kit.isFree(x, z) || !kit.isFree(position.x, position.z)) { position.x = x; position.z = z; }
      else { hen.sense = 0; hen.speed *= .4; if (hen.act === "walk") begin(hen, "look", .6); }
    }
    root.rotation.set(0, turnTo(root.rotation.y, hen.heading, Math.min(1, dt * 16)), 0);
    // Half running, half flying: over the grass, where he can see her.
    hen.stirred += dt * 11;
    if (hen.act !== "dash" && position.y < .02) hen.stirred = 0;
    position.y = Math.abs(Math.sin(hen.stirred)) * .42 * clamp01(hen.speed / 3);

    // Two or three quick pecks, then the head comes up again.
    const beat = Math.sin(time * 2.1 + hen.index * 2);
    const pecks = hen.act === "peck" && hen.speed < .1 ? clamp01(beat * 2.4 + 1.1) * (.8 + .2 * Math.sin(time * 15 + hen.index)) : 0;
    const soon = Math.min(1, dt * 11);
    pose.speed = hen.speed;
    pose.peck += (pecks - pose.peck) * soon;
    pose.sit += (Number(hen.act === "tired") * .62 - pose.sit) * soon * .5;
    pose.pant += (Number(hen.act === "tired") - pose.pant) * soon * .5;
    pose.flap += ((hen.act === "dash" ? .3 + position.y * 1.5 : 0) - pose.flap) * soon;
    // One eye at a time: first the left one, then the right one.
    pose.look = hen.act === "look" ? Math.sign(Math.sin(time * 2.6 + hen.index)) * .75 : Math.sin(time * .9 + hen.index) * .2;
    hen.cluck -= dt;
    if (hen.cluck < 0) { hen.cluck = 2.5 + Math.random() * 5; if (hen.act !== "dash") call(hen, "cluck", .8); }
  }

  /** On his head, or on whoever sits there already. The tower lags behind and bends when he runs. `seat` moves up to the next one. */
  function ride(hen: Hen, floor: number, time: number, dt: number) {
    const { root, pose } = hen;
    const t = hen.place === "up" && !still() ? clamp01((hen.age - lifted) / upTime) : 1;
    if (t < 1) {
      // Out of breath she waits for the hand, is lifted, and takes the rest of the way herself.
      const held = smooth(clamp01((hen.age - caught) / .26));
      visitor.hand(point).y -= .2;
      root.position.lerpVectors(hen.from, point, held).lerp(seat, smooth(t));
      root.position.y += Math.sin(t * Math.PI) * .3 + Math.sin(held * Math.PI) * .12;
      Object.assign(pose, { speed: 0, peck: 0, flap: t || held % 1 ? 1 : .15, sit: Math.max(.9 - held * 3, smooth(t) * .6), pant: 0, look: 0 });
    } else {
      if (hen.place === "up") { hen.place = "riding"; hen.age = 0; root.position.copy(seat); }
      const soon = still() ? 1 : 1 - Math.exp(-dt * 21);
      lean.set((root.position.x - seat.x) * (1 - soon), 0, (root.position.z - seat.z) * (1 - soon));
      // Being put somewhere else is no reason to fall off.
      if (lean.lengthSq() > 4) lean.set(0, 0, 0);
      lean.clampLength(0, .13);
      // She lands with a wobble.
      root.position.set(seat.x + lean.x, seat.y - (still() ? 0 : Math.sin(Math.min(hen.age * 11, Math.PI * 2)) * .03), seat.z + lean.z);
      const airborne = visitor.position.y > .12;
      const fuss = airborne ? 1 : clamp01(Math.sin(time * .7 + hen.index * 2.3) * 9 - 8) * .8;
      pose.speed = pose.peck = pose.pant = 0;
      pose.sit = 1;
      pose.flap += (fuss - pose.flap) * Math.min(1, dt * 14);
      pose.look = Math.sin(time * 1.1 + hen.index * 1.9) * .6;
    }
    seat.set(root.position.x, root.position.y + henSeat * root.scale.y, root.position.z);
    const facing = visitor.facing + [0, .7, -.5][floor];
    hen.heading = still() ? facing : turnTo(hen.heading, facing, Math.min(1, dt * 7));
    tilt.setFromUnitVectors(upright, lean.multiplyScalar(1.7).setY(1).normalize());
    root.quaternion.copy(tilt).multiply(yaw.setFromAxisAngle(upright, hen.heading));
    lean.set(0, 0, 0);
  }
  function hopDown(hen: Hen) {
    hen.place = "down";
    hen.age = 0;
    hen.from.copy(hen.root.position);
    // Upright again: read back from a tilt, her heading would be folded.
    hen.root.rotation.set(0, hen.heading, 0);
    const { x, z } = roost(hen);
    hen.to.set(x, 0, z);
    call(hen, "squawk", .7);
    shed(hen, 5);
  }
  function descend(hen: Hen, dt: number) {
    const { root, pose, from, to } = hen;
    const t = still() ? 1 : clamp01(hen.age / downTime);
    root.position.lerpVectors(from, to, t);
    root.position.y = THREE.MathUtils.lerp(from.y, 0, t * t) + Math.sin(t * Math.PI) * .32;
    hen.heading = Math.atan2(to.x - from.x, to.z - from.z);
    root.rotation.set(0, turnTo(root.rotation.y, hen.heading, Math.min(1, dt * 10)), 0);
    Object.assign(pose, { speed: 0, peck: 0, sit: 0, flap: 1, look: 0, pant: 0 });
    if (t < 1) return;
    settle(hen);
    call(hen, "cluck");
    findItem(id, hen.index);
    reportCount(id);
    shed(hen, 4);
  }
  /** At home for good. */
  function settle(hen: Hen) {
    hen.place = "home";
    hen.speed = 0;
    begin(hen, "look", .7 + hen.index * .3);
  }

  return {
    id,
    action() {
      if (questState(id).status !== "active") return null;
      let best: Action | null = null;
      let nearest = reach;
      for (const { place, root, action } of hens) {
        const distance = flat(root.position, visitor.position);
        if (place === "out" && distance < nearest) { nearest = distance; best = action; }
      }
      return best;
    },
    goal(out) {
      let nearest = tower.length ? flat(gateSpot, visitor.position) : Infinity;
      if (tower.length) out.set(gateSpot.x, 0, gateSpot.z);
      for (const { place, root } of hens) {
        const distance = flat(root.position, visitor.position);
        if (place === "out" && distance < nearest) { nearest = distance; out.copy(root.position).setY(0); }
      }
      return nearest < Infinity;
    },
    sync(instant) {
      const { found } = questState(id);
      shut = found.length >= total;
      if (!instant) return;
      tower.length = 0;
      visitor.glide(false);
      coop.close(shut, 0, true);
      for (const hen of hens) {
        const { x, z } = found.includes(hen.index) ? roost(hen) : hen.spot;
        hen.root.position.set(x, 0, z);
        hen.root.rotation.set(0, hen.heading = hen.index * 2.2, 0);
        hen.breath = temper[hen.index].breath;
        if (found.includes(hen.index)) settle(hen); else { hen.place = "out"; hen.speed = 0; begin(hen, "peck", 1 + hen.index); }
      }
    },
    update(time, dt) {
      const active = questState(id).status === "active";
      for (const hen of hens) hen.age += dt;
      if (tower.length) {
        visitor.crown(seat);
        tower.forEach((index, floor) => ride(hens[index], floor, time, dt));
        leaving -= dt;
        // The one on top leaves first.
        if (leaving < 0 && flat(visitor.position, gateSpot) < homeRange && tower.every((index) => hens[index].place === "riding")) {
          leaving = turns;
          hopDown(hens[tower.pop()!]);
          if (!tower.length) visitor.glide(false);
          touch();
        }
      }
      for (const hen of hens) {
        if (hen.place === "down") descend(hen, dt);
        else if (hen.place === "out" || hen.place === "home") {
          if (still()) {
            hen.root.position.y = 0;
            Object.assign(hen.pose, { speed: 0, peck: hen.index === 1 ? 1 : 0, sit: 0, flap: 0, look: hen.index * .3, pant: 0 });
          } else forage(hen, time, dt);
        }
        poseHen(hen, hen.pose, time, dt);
        const sought = active && hen.place === "out" ? .62 : 0;
        hen.shone = still() ? sought : approach(hen.shone, sought, dt * 1.6);
        hen.shaft.setPower(hen.shone);
        hen.shaft.tick(still() ? 0 : time);
        hen.shaft.position.set(hen.root.position.x, .1, hen.root.position.z);
      }
      if (!coop.close(shut, dt, still())) touch();
    },
  };
}
