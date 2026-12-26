import * as THREE from "three";
import type { MapId } from "@/data/maps";
import { questOrder, quests } from "@/data/quests";
import { advance, clearMoment, currentConversation, currentMelody, leaveMelody, onProgress, questState, track, trackedQuest, type QuestState } from "@/components/quest-store";
import { createBubbles } from "@/components/quests/bubbles";
import { createCelebration } from "@/components/quests/celebration";
import { createDelivery } from "@/components/quests/delivery";
import { createFishing } from "@/components/quests/fishing";
import { createGuide } from "@/components/quests/guide";
import { createHens } from "@/components/quests/hens";
import { createHorse } from "@/components/quests/horse";
import { createLanterns } from "@/components/quests/lanterns";
import { createMarkers } from "@/components/quests/markers";
import { createShine } from "@/components/quests/shine";
import { createSignMaker } from "@/components/quests/sign";
import { createSong } from "@/components/quests/song";
import { createSparks, palette } from "@/components/quests/sparks";
import type { Own, QuestStage, StoryStage } from "@/components/quests/stage";
import { createTalk } from "@/components/quests/talk";
import { createWisps } from "@/components/quests/wisps";
import { createWreath } from "@/components/quests/wreath";
import type { Point, Resident } from "@/components/world-kit";

/** Maps seen since the page was loaded. */
const visited = new Set<MapId>();

/** Side quests, small talk and everything that points to them, for one map. */
export function createQuests(map: MapId, stage: QuestStage, host: HTMLElement, bubbleLayer: HTMLElement) {
  const { kit, life, visitor, camera, shot, still, touch } = stage;
  const { scene } = kit;
  const owned = new Set<{ dispose: () => void }>();
  const own: Own = (thing) => { owned.add(thing); return thing; };
  const sparks = own(createSparks(scene, still));
  const story: StoryStage = {
    ...stage, sparks, own, sign: createSignMaker(own),
    say: (who, text) => bubbles.speak(who, text, visitor.position),
    shine(kind, color, width, height, parent = scene) {
      const light = createShine(kind, color, width, height);
      own(light.material);
      parent.add(light);
      return light;
    },
  };
  const fishing = map === "swamp" ? createFishing(story) : undefined;
  const song = map === "meadow" ? createSong(story) : undefined;
  const stories = map === "swamp" ? [createLanterns(story), createWisps(story), fishing!, createDelivery(story)] : [createWreath(story), createHorse(story), song!, createHens(story)];
  const givers = stories.map(({ id }) => ({ quest: id, resident: life.residents.find((who) => who.id === quests[id].giver)! }));
  const markers = createMarkers(story, givers);
  const guide = createGuide(story, map === "meadow" ? 1.5 : .6);
  const bubbles = createBubbles(bubbleLayer, life, kit, camera, markers.above);
  const celebration = createCelebration(map, story);
  const joy = palette("#ffd873", "#fff3c9", "#ffb63a");
  const spot = new THREE.Vector3();
  const talk = createTalk(story, stories, {
    onMet: bubbles.met,
    onThanked(who) {
      sparks.burst({ at: spot.copy(who.root.position).setY(who.top + .2), count: 34, colors: joy, shape: "star", speed: 1.7, lift: 1.1, gravity: 1.2, life: 1.5, size: .17, radius: .25 });
    },
  });

  const told = () => stories.every(({ id }) => questState(id).status === "done");
  let known = new Map<string, QuestState>(stories.map(({ id }) => [id, questState(id)]));
  let complete = told();
  function report() { host.dataset.quests = JSON.stringify(Object.fromEntries(questOrder.map((id) => [id, { status: questState(id).status, found: questState(id).found.length }]))); }
  for (const { sync } of stories) sync(true);
  report();
  const followed = trackedQuest();
  if (followed ? !stories.some(({ id }) => id === followed) : !visited.has(map)) {
    // The story being followed belongs to the other map, or none was remembered: one underway here takes the lead.
    const underway = (test: (state: QuestState) => boolean) => stories.find(({ id }) => test(questState(id)))?.id;
    const next = underway(({ status, found }) => status === "active" && found.length > 0) ?? underway(({ status }) => status === "ready") ?? underway(({ status }) => status === "active");
    if (next) track(next);
  }
  visited.add(map);

  const forget = onProgress(() => {
    // Progress only ever moves forward, except when everything starts over.
    const restarted = stories.some(({ id }) => questState(id).status === "new" && known.get(id)!.status !== "new");
    if (restarted) { talk.close(); celebration.stop(); }
    const before = known;
    known = new Map(stories.map(({ id }) => [id, questState(id)]));
    for (const { id, sync } of stories) if (before.get(id) !== known.get(id)) sync(restarted);
    if (told() !== complete) { complete = !complete; if (complete) celebration.start(); }
    report();
    touch();
  });

  const goal = new THREE.Vector3();
  function findGoal() {
    const id = trackedQuest();
    const current = stories.find((other) => other.id === id);
    if (!current) return null;
    const { status } = questState(current.id);
    if (status === "done") return null;
    if (status === "active") return current.goal(goal) ? goal : null;
    return goal.copy(givers.find(({ quest }) => quest === id)!.resident.root.position).setY(0);
  }
  let guiding = false;
  const engaged = () => currentConversation() !== null || currentMelody() !== null;
  const bard = song && givers.find(({ quest }) => quest === song.id)!.resident;
  /** The panel's tail points at whoever talks, so tell the HUD where on the screen that is. */
  function point({ root }: Resident) {
    const place = (spot.copy(root.position).project(camera).x * .5 + .5) * 100;
    if (Math.abs(place - pointed) < .5) return;
    pointed = place;
    host.parentElement?.style.setProperty("--speaker", place.toFixed(1));
  }
  let bobber = "";
  let heading = "";
  let speaker = "-";
  let pointed = -1;
  let census = 0;

  return {
    /** Somebody has the visitor's attention: walking keys rest and E means "go on". */
    engaged,
    advance,
    /** The nearest thing a story wants done here, givers included. `station` is the one the visitor stands at, if any. */
    action(station?: Point) {
      for (const { action } of stories) { const found = action(); if (found) return found; }
      return talk.giver(station);
    },
    person: talk.person,
    /** The golden arrow knows the way to something. */
    guiding: () => guiding,
    update(time: number, dt: number) {
      const busy = engaged();
      for (const { update } of stories) update(time, dt);
      talk.update(dt);
      markers.update(time, dt, busy);
      const next = findGoal();
      guiding = next !== null;
      const target = busy ? null : next;
      // The way there can wait until the camera is back.
      guide.update(shot.taken() ? null : target, time, dt);
      bubbles.update(dt, visitor.position, busy, still());
      celebration.update(time, dt);
      sparks.update(dt);

      const talking = talk.partner() ?? (song?.playing() ? bard : null);
      if (talking) point(talking);
      const who = talking?.id ?? "";
      if (who !== speaker) host.dataset.talking = speaker = who;
      const where = target ? `${target.x.toFixed(2)},${target.z.toFixed(2)}` : "";
      if (where !== heading) host.dataset.goal = heading = where;
      const now = fishing?.bobber() ?? "idle";
      if (now !== bobber) host.dataset.bobber = bobber = now;
      census -= dt;
      if (census > 0) return;
      census = .15;
      host.dataset.people = JSON.stringify(Object.fromEntries(life.residents.map(({ id, root }) => [id, [Number(root.position.x.toFixed(2)), Number(root.position.z.toFixed(2))]])));
    },
    /** The visitor was put somewhere else: end whatever needs them where they were. */
    interrupt() {
      talk.close();
      if (currentMelody()) leaveMelody();
      for (const { interrupt } of stories) interrupt?.();
    },
    /** A dialog is about to cover the world, or the game stops. */
    hush: () => bubbles.hushAll(),
    dispose() {
      forget();
      talk.close();
      clearMoment();
      bubbles.hushAll();
      for (const thing of owned) thing.dispose();
    },
  };
}
