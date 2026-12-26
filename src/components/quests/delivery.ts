import * as THREE from "three";
import { people, quests, type PersonId } from "@/data/quests";
import { serveBakso } from "@/components/bakso";
import { createPassage } from "@/components/passage";
import { gulped } from "@/components/people/motion";
import { currentConversation, findItem, notify, questState, setGauge, track } from "@/components/quest-store";
import { sound } from "@/components/sound";
import { createSteam } from "@/components/steam";
import { servingSpot } from "@/components/swamp-stall";
import { nextItem, reportCount } from "@/components/quests/count";
import { palette } from "@/components/quests/sparks";
import { clamp01, flat, smooth, type Action, type Story, type StoryStage } from "@/components/quests/stage";
import { eyeLevel } from "@/components/world-kit";

/** Who ordered, in the order Kang Ujang cooks for them. */
const orders = ["wraith", "plague-doctor", "golem"] as const satisfies PersonId[];
const pickup = 1.75;
const handover = 1.95;
/** Seconds until the soup is cold. Every bowl that got cold makes the next one more patient. */
const patience = (misses: number) => 24 + misses * 10;
/** From here on he is told to hurry. */
const tepid = .35;
/** How long somebody holds on to the bowl. The last one eats that as well, and cannot say a word before he has swallowed. */
const meals = [13, 13, gulped];
const swallowed = 1.7;
const thanked = 2.6;
/** Whoever goes on this far has seen enough of it. */
const leash = .35;

type Place = "away" | "counter" | "hand" | "served";

/** Three bowls of bakso for three neighbours, one at a time and while the soup is still hot. */
export function createDelivery({ kit, life, visitor, sparks, own, shine, say, shot, still, touch }: StoryStage): Story {
  const { scene } = kit;
  const id = "delivery";
  const { prompts } = quests[id];
  const china = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, side: THREE.DoubleSide }));
  const dish = serveBakso();
  const shards = palette("#efeadc", "#f7f3e6", "#c4574a");
  const broth = palette("#e2b878", "#f0cf97", "#c99553");
  const thanks = [prompts.thanks1, prompts.thanks2, prompts.thanks3];
  const point = new THREE.Vector3();
  const stood = new THREE.Vector3();
  const beacon = shine("halo", "#ffc163", 1.5);
  beacon.position.set(servingSpot.x, servingSpot.y + .16, servingSpot.z);

  const bowls = orders.map((who, index) => {
    const mesh = new THREE.Mesh(dish, china);
    mesh.castShadow = true;
    const root = new THREE.Group();
    root.add(mesh);
    root.visible = false;
    scene.add(root);
    const steam = own(createSteam(scene, { width: .15, height: .62, tone: "#fff0d8", strength: .8 }));
    const { name } = people[who];
    const action = (kind: string, hint: string, run: () => void): Action => ({ target: `quest:${id}:${kind}:${index}`, hint: `${hint} ${name}.`, run });
    return {
      index, name, root, mesh, steam, passage: createPassage(root, mesh), resident: life.residents.find((resident) => resident.id === who)!,
      /** `age` tells how long he has had the bowl, or what he is doing. */
      place: "away" as Place, age: 0, doing: null as "eating" | "talking" | null,
      take: action("take", prompts.take, take), swap: { target: `quest:${id}:swap`, hint: prompts.swap, run: take }, give: action("give", prompts.give, give),
    };
  });
  type Bowl = typeof bowls[number];
  let carried: Bowl | null = null;
  /** 1 fresh from the pot, 0 cold. */
  let heat = 0;
  let misses = 0;
  let hurried = false;
  let height = 0;
  let glow = 0;

  function put(bowl: Bowl, place: Place) {
    if (bowl.place !== "away") bowl.passage.leave();
    bowl.place = place;
    bowl.age = 0;
    bowl.mesh.scale.setScalar(1);
    bowl.root.visible = place !== "away";
    if (place === "hand" || place === "served") return;
    scene.add(bowl.root);
    bowl.root.position.set(servingSpot.x, servingSpot.y, servingSpot.z);
    bowl.root.rotation.set(0, bowl.index * 1.4, 0);
  }
  /** The next order stands on the counter as soon as his hands are free. */
  function serve() {
    const active = questState(id).status === "active";
    const next = active && !carried ? nextItem(id) : -1;
    for (const bowl of bowls) {
      if (bowl.place === "counter" && bowl.index !== next) put(bowl, "away");
      else if (bowl.place === "away" && bowl.index === next) put(bowl, "counter");
    }
  }
  function take() {
    const bowl = bowls[nextItem(id)];
    visitor.face(servingSpot);
    put(bowl, "hand");
    carried = bowl;
    track(id);
    heat = 1;
    hurried = false;
    visitor.carry("bowl", true, bowl.root);
    sound.play("ting");
    sound.play("place", { volume: .6 });
    notify({ kind: "item", text: `${prompts.carry} ${bowl.name}.` });
    serve();
    touch();
  }
  function give() {
    const bowl = carried!;
    const { resident, index } = bowl;
    visitor.face(resident.root.position);
    drop();
    put(bowl, "served");
    if (!resident.hold(bowl.root)) put(bowl, "away");
    resident.expect(false);
    let unheard = "";
    if (index === orders.length - 1 && !still()) {
      bowl.doing = "eating";
      resident.perform("gulp");
      shot.open(id, stood.copy(visitor.position), resident.root.position, { height: resident.top, facing: resident.faces(stood), eyes: eyeLevel(resident) });
    } else unheard = thank(bowl);
    findItem(id, index);
    reportCount(id, unheard);
  }
  /** Whoever got the bowl says so above his head. Returns the words when there is no room for them there. */
  function thank(bowl: Bowl) {
    const { resident, index, name } = bowl;
    bowl.doing = "talking";
    bowl.age = 0;
    resident.perform(null);
    resident.converse(true);
    pose();
    return say(resident, thanks[index]) ? "" : `${name}: "${thanks[index]}"`;
  }
  function drop() {
    carried = null;
    visitor.carry("bowl", false);
    setGauge(null);
  }
  function cool(bowl: Bowl, dt: number) {
    // Nobody has to hurry while somebody talks to him, or if the world is asked to keep still.
    if (heat > 0 && !still() && !currentConversation()) heat = Math.max(0, heat - dt / patience(misses));
    const landed = height > .02 && visitor.position.y <= .02;
    height = visitor.position.y;
    if (landed && heat > 0) {
      heat = Math.max(.01, heat - .06);
      bowl.root.getWorldPosition(point);
      sparks.burst({ at: point, count: 9, colors: broth, shape: "drop", speed: .7, lift: 1.3, gravity: 7, life: .7, size: .05, radius: .06 });
    }
    if (heat < tepid && heat > 0 && !hurried) { hurried = true; notify({ kind: "item", text: prompts.hurry }); }
    setGauge({ quest: id, text: heat > tepid ? prompts.hot : heat > 0 ? prompts.tepid : prompts.cold, left: Math.ceil(heat * 24) / 24, low: heat <= tepid });
    if (heat > 0 || !hurried) return;
    hurried = false;
    misses++;
    sound.play("miss");
    notify({ kind: "item", text: prompts.late });
    touch();
  }
  function digest(bowl: Bowl, dt: number) {
    const { resident, index } = bowl;
    bowl.age += dt;
    if (bowl.doing === "talking" && bowl.age > thanked) {
      bowl.doing = null;
      if (currentConversation()?.who !== resident.id) resident.converse(false);
      shot.close(id);
      pose();
    }
    if (bowl.place !== "served") {
      if (bowl.doing !== "eating" || bowl.age < swallowed) return;
      // Talked to with his mouth full: no second voice above his head.
      if (currentConversation()?.who === resident.id) { bowl.doing = null; resident.perform(null); return; }
      const unheard = thank(bowl);
      if (unheard) notify({ kind: "item", text: unheard });
      return;
    }
    const left = meals[index] - bowl.age;
    if (left > 0) { if (bowl.doing !== "eating") bowl.mesh.scale.setScalar(smooth(clamp01(left / .25)) || .001); return; }
    if (bowl.doing === "eating") {
      // Bowl and all.
      bowl.root.getWorldPosition(point);
      sparks.burst({ at: point, count: 24, colors: shards, shape: "petal", speed: 1.4, lift: 1.2, gravity: 2.4, life: 1.1, size: .06, radius: .07 });
      kit.noise("pick", resident.root.position, 12, { volume: .8 });
    }
    resident.hold(null);
    put(bowl, "away");
    pose();
  }
  /** Somebody does something else now, and nothing moves by itself. */
  function pose() {
    if (still()) life.settle(visitor.position);
    touch();
  }

  return {
    id,
    action() {
      if (questState(id).status !== "active") return null;
      if (carried && heat > 0) return flat(visitor.position, carried.resident.root.position) < handover ? carried.give : null;
      if (flat(visitor.position, servingSpot) >= pickup) return null;
      return carried ? carried.swap : bowls[nextItem(id)].take;
    },
    goal(out) {
      if (carried && heat > 0) out.copy(carried.resident.root.position).setY(0); else out.set(servingSpot.x, 0, servingSpot.z);
      return true;
    },
    sync(instant) {
      const { status, found } = questState(id);
      for (const { index, resident } of bowls) resident.expect(status === "active" && !found.includes(index));
      if (instant) {
        if (carried) drop();
        misses = 0;
        for (const bowl of bowls) {
          if (bowl.place === "served") { bowl.resident.hold(null); pose(); }
          if (bowl.doing === "eating") { bowl.doing = null; bowl.resident.perform(null); shot.close(id); }
          put(bowl, "away");
        }
      }
      serve();
    },
    update(time, dt) {
      if (carried) cool(carried, dt);
      if (flat(visitor.position, stood) > leash) shot.close(id);
      const waiting = bowls.some(({ place }) => place === "counter");
      glow += (Number(waiting) - glow) * (still() ? 1 : Math.min(1, dt * 4));
      beacon.setPower(glow * (still() ? .4 : .36 + Math.sin(time * 3.1) * .1));
      for (const bowl of bowls) {
        // Even without the bowl in his hand he still says what he has to say.
        if (bowl.place === "served" || bowl.doing) digest(bowl, dt);
        const { mesh, steam, place, age } = bowl;
        bowl.passage.follow(still() ? Infinity : dt);
        const warm = place === "counter" ? 1 : place === "hand" ? heat && .25 + heat * .75 : place === "served" ? clamp01(1 - age / 9) : 0;
        steam.setHeat(warm);
        if (!warm) continue;
        steam.update(still() ? 2 : time + bowl.index);
        const { x, y, z } = steam.mesh.position;
        mesh.getWorldPosition(steam.mesh.position).setY(steam.mesh.position.y + .085);
        if (place !== "hand" || still() || !dt || Math.abs(y - steam.mesh.position.y) > 1) { steam.drift.set(0, 0); continue; }
        // What he runs away from stays behind.
        const soon = Math.min(1, dt * 7);
        steam.drift.x += (THREE.MathUtils.clamp((x - steam.mesh.position.x) / dt, -4, 4) * .17 - steam.drift.x) * soon;
        steam.drift.y += (THREE.MathUtils.clamp((z - steam.mesh.position.z) / dt, -4, 4) * .17 - steam.drift.y) * soon;
      }
    },
  };
}
