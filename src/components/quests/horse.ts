import * as THREE from "three";
import { quests } from "@/data/quests";
import { deliverQuest, findItem, isDelivering, notify, questState, track } from "@/components/quest-store";
import { sound } from "@/components/sound";
import { seeded, turnTo } from "@/components/world-kit";
import { createCord } from "@/components/quests/cord";
import { join, loft, softMaterial, tint } from "@/components/quests/shapes";
import { palette } from "@/components/quests/sparks";
import { approach, clamp01, flat, smooth, type Action, type Story, type StoryStage } from "@/components/quests/stage";

/** The rail stands on the open side of the camp, where the visitor arrives. */
const railSpot = { x: 11.4, z: 10.9, turn: .45 };
const across = { x: Math.cos(railSpot.turn), z: -Math.sin(railSpot.turn) };
const outward = { x: Math.sin(railSpot.turn), z: Math.cos(railSpot.turn) };
/** Where Angin stands once he is tied: alongside the rail, nose toward the hay. */
const stall = new THREE.Vector3(railSpot.x + outward.x * 1.15 - across.x * .55, 0, railSpot.z + outward.z * 1.15 - across.z * .55);
/** He comes in from the front, round the end of the rail and never through it. */
const bend = new THREE.Vector3(railSpot.x + outward.x * 3.5 - across.x * 4.5, 0, railSpot.z + outward.z * 3.5 - across.z * 4.5);
const reach = 2.5;
const homeRange = 3.6;
/** How far behind the visitor he walks, measured along the path they took. */
const gap = 2.15;
const crumbs = 48;
const crumbStep = .22;

/** Angin, the white horse who walks off: take the reins near the mill and lead him home. */
export function createHorse({ kit, life, visitor, obstacles, canMove, sparks, own, still, touch }: StoryStage): Story {
  const { scene } = kit;
  const id = "horse";
  const { prompts } = quests[id];
  const steed = life.steed!;
  const horse = steed.root;
  const matte = own(softMaterial(.85));
  const rail = buildRail(matte);
  rail.position.set(railSpot.x, 0, railSpot.z);
  rail.rotation.y = railSpot.turn;
  scene.add(rail);
  // Close enough together that nobody squeezes through under the bar.
  for (const at of [-.85, -.28, .28, .85]) obstacles.push({ x: railSpot.x + across.x * at, z: railSpot.z + across.z * at, r: .42 });
  obstacles.push({ x: railSpot.x + across.x * 1.75 + outward.x * .1, z: railSpot.z + across.z * 1.75 + outward.z * .1, r: .5 });
  const knot = new THREE.Vector3(railSpot.x + across.x * .12, 1.06, railSpot.z + across.z * .12);

  const rope = own(createCord("#b98d55", .021, { segments: 22, sides: 7, twist: .45 }));
  scene.add(rope.mesh);
  const head = new THREE.Vector3();
  const hand = new THREE.Vector3();
  const loose = new THREE.Vector3();
  const dust = palette("#e9dcae", "#d6c78f", "#f7efcf");

  // The visitor's own trail, oldest first in a ring.
  const trail = Array.from({ length: crumbs }, () => new THREE.Vector3());
  let newest = 0;
  let filled = 0;
  let mode: "free" | "led" | "tied" = "free";
  let speed = 0;
  /** While walking into the stall: 0 at the visitor's heels, 1 at the rail. */
  let parking = 1;
  const parkFrom = new THREE.Vector3();
  const wayIn = new THREE.QuadraticBezierCurve3(parkFrom, bend, stall);
  let parkTurn = 0;

  function setMode(next: typeof mode) {
    mode = next;
    speed = 0;
    steed.mode(next);
  }
  function drop(point: THREE.Vector3) {
    newest = (newest + 1) % crumbs;
    trail[newest].copy(point).setY(0);
    filled = Math.min(crumbs, filled + 1);
  }
  /** Lay a fresh trail behind the visitor and put the horse on it: after a teleport, or when a visit begins. */
  function gather() {
    filled = 0;
    let way = visitor.facing + Math.PI;
    // Straight behind if there is room, otherwise wherever there is.
    for (const turn of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
      const [x, z] = [visitor.position.x + Math.sin(way + turn) * gap, visitor.position.z + Math.cos(way + turn) * gap];
      if (canMove(x, z)) { way += turn; break; }
    }
    horse.position.set(visitor.position.x + Math.sin(way) * gap, 0, visitor.position.z + Math.cos(way) * gap);
    horse.rotation.y = way + Math.PI;
    drop(horse.position);
    drop(hand.copy(visitor.position));
    speed = 0;
  }
  function takeReins() {
    visitor.face(horse.position);
    visitor.gesture("reach");
    sound.play("horse");
    findItem(id, 0);
    track(id);
    notify({ kind: "item", text: prompts.lead });
  }
  const reins: Action = { target: `quest:${id}:0`, hint: prompts.near, run: takeReins };

  /** The point `gap` units back along the trail. False while the visitor has not walked that far yet. */
  function trailPoint(out: THREE.Vector3) {
    let left = gap;
    let from: THREE.Vector3 = visitor.position;
    for (let i = 0; i < filled; i++) {
      const crumb = trail[(newest - i + crumbs) % crumbs];
      const step = flat(from, crumb);
      if (step >= left) { out.set(from.x + (crumb.x - from.x) * left / step, 0, from.z + (crumb.z - from.z) * left / step); return true; }
      left -= step;
      from = crumb;
    }
    return false;
  }
  function lead(time: number, dt: number) {
    if (flat(horse.position, visitor.position) > 6) { gather(); touch(); }
    if (!filled || flat(trail[newest], visitor.position) > crumbStep) drop(visitor.position);
    let walked = 0;
    if (trailPoint(hand)) {
      const away = flat(horse.position, hand);
      if (away > .02) {
        // Trots to catch up, ambles once he is close.
        walked = still() ? away : Math.min(away, dt * Math.min(7, 1.2 + away * 5));
        const way = Math.atan2(hand.x - horse.position.x, hand.z - horse.position.z);
        horse.position.x += Math.sin(way) * walked;
        horse.position.z += Math.cos(way) * walked;
        if (away > .06) horse.rotation.y = turnTo(horse.rotation.y, way, still() ? 1 : Math.min(1, dt * 7));
      }
    }
    speed += ((dt ? walked / dt : 0) - speed) * Math.min(1, dt * 9);
    // At rest his head comes up from the grass at once.
    if (still()) steed.stroll(time, 1, 0); else steed.stroll(time, dt, speed);
    if (flat(visitor.position, railSpot) < homeRange) arrive();
  }
  function arrive() {
    sound.play("horse", { pitch: 1.1 });
    notify({ kind: "item", text: prompts.home });
    deliverQuest(id);
    sound.play("progress");
  }
  function park(time: number, dt: number) {
    // Tied he is solid, so the last step waits until nobody stands between him and the rail.
    const end = flat(visitor.position, stall) < 1.4 ? .99 : 1;
    parking = still() ? end : approach(parking, end, dt / 2.6);
    const eased = smooth(parking);
    const before = head.copy(horse.position);
    wayIn.getPoint(eased, horse.position);
    wayIn.getTangent(eased, hand);
    const way = Math.atan2(hand.x, hand.z);
    const rested = railSpot.turn + Math.PI / 2;
    // First walks the way he goes, then turns alongside the rail.
    horse.rotation.y = parking < .7 ? turnTo(parkTurn, way, Math.min(1, parking * 4)) : turnTo(horse.rotation.y, rested, still() || parking === 1 ? 1 : Math.min(1, dt * 6));
    steed.stroll(time, dt, parking === 1 || !dt ? 0 : flat(before, horse.position) / dt);
    if (parking < 1) return;
    horse.rotation.y = rested;
    setMode("tied");
    sparks.burst({ at: head.copy(horse.position).setY(.1), count: 14, colors: dust, speed: .8, lift: .4, gravity: .6, life: .9, size: .1, radius: .4 });
  }

  return {
    id,
    action: () => questState(id).status === "active" && !isDelivering(id) && flat(visitor.position, horse.position) < reach ? reins : null,
    goal(out) {
      if (isDelivering(id)) out.set(railSpot.x, 0, railSpot.z); else out.copy(horse.position).setY(0);
      return true;
    },
    sync(instant) {
      const { status } = questState(id);
      if (status === "ready" || status === "done") {
        if (mode === "tied") return;
        if (instant || mode === "free") {
          horse.position.copy(stall);
          horse.rotation.y = railSpot.turn + Math.PI / 2;
          setMode("tied");
        } else if (parking === 1) {
          parkFrom.copy(horse.position);
          parkTurn = horse.rotation.y;
          parking = 0;
        }
        visitor.carry("reins", false);
      } else if (isDelivering(id)) {
        setMode("led");
        parking = 1;
        visitor.carry("reins", true);
        if (instant) gather(); else { filled = 0; drop(horse.position); }
      } else if (instant || mode !== "free") {
        horse.position.set(steed.home.x, 0, steed.home.z);
        horse.rotation.y = 2;
        setMode("free");
        parking = 1;
        visitor.carry("reins", false);
      }
      touch();
    },
    update(time, dt) {
      if (mode === "led") { if (parking < 1) park(time, dt); else lead(time, dt); }
      rope.mesh.visible = mode !== "free";
      if (mode === "free") return;
      horse.updateMatrixWorld(true);
      steed.halter(head);
      visitor.hand(hand);
      if (mode === "tied" || parking < 1) {
        // Let go, it hangs from his halter on the way in, and ends up on the rail.
        hand.lerp(loose.copy(head).setY(head.y - .8), smooth(clamp01(parking * 8)));
        hand.lerp(knot, smooth(clamp01(parking * 4 - 3)));
      }
      const length = head.distanceTo(hand);
      rope.span(head, hand, Math.max(.05, .62 - length * .17));
    },
  };
}

/** Two carved posts and a bar worn smooth by reins, with hay and a bucket for whoever waits here. */
function buildRail(material: THREE.Material) {
  const random = seeded(12);
  const wood = "#7a5836";
  const worn = "#94703f";
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    parts.push(
      loft([{ at: [side * .85, -.1, 0], w: .095, color: "#5d4228" }, { at: [side * .85, .35, 0], w: .08, color: wood }, { at: [side * .85, 1.12, 0], w: .072, color: wood }, { at: [side * .85, 1.24, 0], w: .078, color: worn }], 9),
      tint(new THREE.SphereGeometry(.088, 12, 9).scale(1, .82, 1).translate(side * .85, 1.31, 0), "#c79a45"),
      tint(new THREE.TorusGeometry(.084, .014, 6, 16).rotateX(Math.PI / 2).translate(side * .85, 1.2, 0), "#8d2f29"),
      ...[0, 1, 2].map((i) => tint(new THREE.IcosahedronGeometry(.09 + random() * .05, 1).scale(1, .6, 1).translate(side * .85 + Math.cos(i * 2.1) * .13, .03, Math.sin(i * 2.1) * .13), i % 2 ? "#8c8674" : "#a09a86")),
    );
  }
  parts.push(loft([{ at: [-1.06, 1.045, 0], w: .05, color: worn }, { at: [-.5, 1.03, .008], w: .058, color: worn }, { at: [0, 1.02, .012], w: .052, color: "#a98350" }, { at: [.5, 1.03, .008], w: .058, color: worn }, { at: [1.06, 1.045, 0], w: .05, color: worn }], 10));
  // The knot his rope ends in, wound twice around the bar.
  for (const [i, x] of [.08, .125, .17].entries()) parts.push(tint(new THREE.TorusGeometry(.066, .019, 7, 16).rotateY(Math.PI / 2 + (i - 1) * .2).translate(x, 1.022, .012), "#b98d55"));
  // Hay, loosely heaped.
  parts.push(tint(new THREE.SphereGeometry(.44, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .72, .92).translate(1.75, 0, .1), "#d8b557", (_x, y) => .72 + y * .95));
  for (let i = 0; i < 90; i++) {
    const angle = random() * Math.PI * 2;
    const up = random();
    const wide = Math.cos(up * 1.45) * .45;
    const straw = new THREE.CylinderGeometry(.006, .006, .16 + random() * .16, 3).rotateX(Math.PI / 2 - .3 - up * .5 + random() * .8).rotateY(angle + (random() - .5) * 2.2);
    parts.push(tint(straw.translate(1.75 + Math.cos(angle) * wide, Math.sin(up * 1.45) * .32 + .02, .1 + Math.sin(angle) * wide * .92), ["#e7c86c", "#cfa84a", "#f0d98a"][i % 3]));
  }
  // A bucket of water with iron hoops.
  const bucket = new THREE.LatheGeometry([[0, .01], [.13, .01], [.17, .3], [.15, .3], [.14, .235], [0, .235]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  parts.push(
    tint(bucket.translate(-1.35, 0, .16), "#8a6540", (x, y) => y > .234 && y < .236 && Math.hypot(x + 1.35) < .141 ? .5 : .85 + (Math.round(Math.atan2(x + 1.35, 1) * 40) % 2) * .1),
    tint(new THREE.CircleGeometry(.143, 18).rotateX(-Math.PI / 2).translate(-1.35, .25, .16), "#7fb3c4"),
    ...[[.142, .07], [.163, .23]].map(([r, y]) => tint(new THREE.TorusGeometry(r, .01, 6, 20).rotateX(Math.PI / 2).translate(-1.35, y, .16), "#4c5254")),
    tint(new THREE.TorusGeometry(.165, .008, 5, 18, Math.PI).rotateX(.35).translate(-1.35, .3, .16), "#4c5254"),
  );
  const mesh = new THREE.Mesh(join(parts), material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
