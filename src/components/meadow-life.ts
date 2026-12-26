import * as THREE from "three";
import { createSwimmer, koiShape } from "@/components/fish-figure";
import { createRod } from "@/components/fishing-rod";
import { anglerSpot } from "@/components/meadow";
import { cookSpot, createCamp, guestSpot, hearth, seats } from "@/components/meadow-camp";
import { createMeadowFauna } from "@/components/meadow-fauna";
import { createMeadowSky } from "@/components/meadow-sky";
import { bobber } from "@/components/quests/catches";
import { createCord } from "@/components/quests/cord";
import { softMaterial } from "@/components/quests/shapes";
import { createSociety, type Errand, type Habits, type Neighbour } from "@/components/residents";
import { bake, type Life, type Point, type Toolkit } from "@/components/world-kit";

export { campSpot, fireSpot } from "@/components/meadow-camp";

const shrine: Point = { x: 0, z: 0 };
/** Only those already near the resting knight stop to pay their respects. */
const vigil: Errand = { act: "kneel", to: () => shrine, within: 2.8, reach: 9, seconds: 8 };
/** Where the bard plays after dark. */
const stage: Point = { x: 15.1, z: 13.3 };
const names = ["knight", "paladin", "ranger", "bard", "squire"];
type Friends = Record<"cook" | "knight" | "ranger" | "bard" | "squire", () => Neighbour>;
/** Who wanders here, from where, how fast, and what fills their day. After dark most of them find their way to the fire. */
function createFolk(friends: Friends): Omit<Habits, "person" | "radius" | "heading">[] {
  const visit = (friend: () => Neighbour, reach: number, at?: Point): Errand => ({ act: "talk", to: () => at ?? friend().root.position, within: at ? .4 : 1.35, reach, with: friend });
  const rest = (seat: number, seconds: number): Errand => ({ act: "sit", to: () => seats[seat], within: .16, reach: 24, seconds, seat: seats[seat] });
  return [
    { id: "knight", home: { x: -4.8, z: 3.2 }, top: 2.05, speed: .95, start: 1, day: ["walk", "train", "look", vigil, "walk", visit(friends.squire, 9), "look"] },
    { id: "paladin", home: { x: -6, z: -9.5 }, top: 1.95, speed: .9, start: 0, greets: "bow", day: ["look", "walk", vigil, "walk", "look", "walk"] },
    {
      id: "ranger", home: { x: 7, z: 3.6 }, top: 1.9, speed: 1.05, start: 1, day: ["aim", "walk", "pick", "walk", visit(friends.cook, 16, guestSpot), "look"],
      evening: { home: hearth, day: [rest(1, 40), visit(friends.cook, 9, guestSpot), "look", "warm"] },
    },
    {
      id: "bard", home: { x: 1.5, z: 9.5 }, top: 2.05, speed: .85, start: 0, day: ["lute", "walk", "look", "walk", visit(friends.ranger, 9)],
      // His word with the cook goes across the fire: nothing in his evening would lead him back to his place.
      evening: { home: stage, heading: 2.4, day: ["lute", "lute", "look", visit(friends.cook, 9, stage)] },
    },
    {
      id: "squire", home: { x: 13.2, z: -5.4 }, top: 1.7, speed: 1, start: 2, day: ["train", "walk", visit(friends.knight, 24), "train", "look", "walk", visit(friends.cook, 20, guestSpot)],
      evening: { home: hearth, day: [rest(2, 46), "warm", visit(friends.bard, 9), "look"] },
    },
  ];
}

export function createMeadowLife(kit: Toolkit): Life {
  const { scene, mesh, box, material, glow, cast } = kit;
  const wood = material("#6b4d30");
  const ivory = material("#e6dfc9");
  const crimson = material("#9a2f2b");
  const black = material("#1b2023");
  crimson.side = ivory.side = THREE.DoubleSide;
  const flame = glow("#ffb04a");
  const sky = createMeadowSky(kit, { wood, crimson, black, flame, wall: material("#a9a288") });
  const fauna = createMeadowFauna(kit);
  const camp = createCamp(kit);
  const bodies = names.map((id) => cast.invite(id));
  const crowd = [...bodies.map(({ root }) => ({ root, radius: .45 })), ...fauna.herd];
  const society = createSociety(crowd, kit);

  // A soldier in retirement, fishing in an iron helmet.
  const pier = new THREE.Group();
  pier.position.set(anglerSpot.x, 0, anglerSpot.z);
  pier.rotation.y = -Math.PI / 2;
  scene.add(pier);
  box(.5, .05, .4, wood, 0, .33, -.06, pier);
  for (const side of [-1, 1]) box(.06, .32, .38, wood, side * .19, .16, -.06, pier);
  const painted = softMaterial(.45);
  const cork = mesh(bobber(), painted, 0, 0, 1.9, pier);
  const foam = glow("#f7f0da");
  const ripples = [0, 1].map(() => {
    const ring = mesh(new THREE.TorusGeometry(.3, .005, 4, 48), foam, 0, -.1, 1.9, pier);
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = false;
    return ring;
  });
  const koi = [["#f6eddc", "#e4572a"], ["#f0a03a", "#f7e3c0"], ["#f6eddc", "#d8402c"], ["#efe6d6", "#2d2a2c"]].map(([skin, patch], index) => (
    { ...createSwimmer(pier, painted, koiShape(skin, patch, index)), angle: index * 1.6, radius: .55 + index * .22 }
  ));
  bake(pier, [cork, ...ripples, ...koi.map(({ root }) => root)]);
  const veteran = cast.invite("angler");
  const angler = society.createKeeper({ id: "angler", person: veteran, top: 1.6, at: anglerSpot, facing: -Math.PI / 2, does: () => "fish" });
  const rod = createRod(kit, wood);
  rod.give(veteran);
  veteran.onArrival(() => rod.give(veteran));
  const line = createCord("#e6dfc9", .003, { segments: 10, sides: 3 });
  scene.add(line.mesh);

  // Bu Sari turns every campfire into a kitchen.
  const cook = society.createKeeper({ id: "cook", person: cast.invite("cook"), top: 1.85, at: cookSpot, facing: cookSpot.facing, turns: .8, does: () => "stir" });

  // The contact guide: the captain of the field, with a tall standard and a letter of service.
  const chief = cast.invite("captain", true);
  const captain = society.createKeeper({ id: "captain", person: chief, top: 2.1, at: shrine, facing: -.5, turns: Math.PI, does: () => "look" });

  const folk = createFolk({ cook: () => cook, knight: () => residents[0], ranger: () => residents[2], bard: () => residents[3], squire: () => residents[4] });
  const residents: Neighbour[] = folk.map((habits, index) => society.createWanderer({ ...habits, person: bodies[index], heading: index * 1.9, radius: .45 }));
  const bard = residents[3];

  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const nowhere: Point = { x: 0, z: 0 };
  /** The rod moves with whoever holds it. */
  function hangLine() { line.span(rod.tip(from), cork.localToWorld(to.set(0, .12, 0)), .12); }
  function update(time: number, dt: number, player: THREE.Vector3, wish: Point) {
    for (const resident of residents) resident.update(dt, player, wish);
    angler.update(dt, player, wish);
    cook.update(dt, player, wish);
    fauna.update(time, dt, player, society.canRoam);
    sky.update(time, dt, player);
    camp.update(time);
    rod.bend(veteran.figure ? veteran.figure.motion.strain * .5 : 0);
    cork.position.y = -.1 + Math.sin(time * 2.4) * .02;
    hangLine();
    ripples.forEach((ring, index) => ring.scale.setScalar(.3 + (time * .35 + index / 2) % 1 * 1.6));
    koi.forEach(({ root, swim, angle, radius }, index) => {
      swim(time * (5 + index * .4) + index);
      const t = angle + time * (.35 + index * .05);
      root.position.set(Math.sin(t) * radius, -.1, 2.3 + Math.cos(t) * radius * .8);
      root.rotation.y = t + Math.PI / 2;
    });
  }
  function settle(player: THREE.Vector3) {
    society.settle(player);
    fauna.settle();
    hangLine();
  }
  // Pose everything once, so reduced motion still shows a composed scene.
  const nobody = new THREE.Vector3(0, 0, 99);
  update(0, 0, nobody, nowhere);
  settle(nobody);

  return {
    guide: chief.root,
    animateGuide(near, player, dt) {
      captain.perform(near ? "wave" : null);
      captain.update(dt, player, nowhere);
    },
    update,
    settle,
    isBlocked: society.isBlocked,
    residents: [...residents, angler, cook],
    chats: society.chats,
    setNight: society.setNight,
    crowd,
    steed: fauna.steed,
    lute: {
      strings: (out) => bodies[3].figure?.person.has("lute") ? bodies[3].figure.person.bone("lute").getWorldPosition(out) : bodies[3].root.localToWorld(out.set(.06, 1.1, .4)),
      play(on) { bard.perform(on ? "lute" : null); },
      strums: () => bard.doing() === "lute",
    },
    butterflies: fauna.call,
    dispose() { line.dispose(); camp.dispose(); },
    obstacles: [
      ...camp.obstacles,
      { ...anglerSpot, r: .7 },
    ],
    snapshot: () => ({
      npcs: residents.map(({ root }) => [Number(root.position.x.toFixed(3)), Number(root.position.z.toFixed(3))]),
      actions: residents.map(({ doing }) => doing()),
      shapes: residents.map(({ id }) => id),
      fauna: [...fauna.roots, ...sky.doves.map(({ root }) => root)].map((root) => root.position.toArray().map((value) => Number(value.toFixed(3)))),
    }),
  };
}
