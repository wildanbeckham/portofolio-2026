import * as THREE from "three";
import { butterflyShape, createButterfly } from "@/components/butterfly-figure";
import { createCrow, poseCrow } from "@/components/crow-figure";
import { boneFishShape, createSwimmer } from "@/components/fish-figure";
import { createRod } from "@/components/fishing-rod";
import { createSociety, type Errand, type Habits, type Neighbour, type Seat } from "@/components/residents";
import { softMaterial } from "@/components/quests/shapes";
import { smooth } from "@/components/quests/stage";
import { landAt } from "@/components/swamp";
import { createStall, customerSpot, potSpot, sellerSpot, stallSpot } from "@/components/swamp-stall";
import { createWolfFigure, poseWolf } from "@/components/wolf-figure";
import { bake, turnTo, type Life, type Point, type Toolkit } from "@/components/world-kit";

export const castleSpot = { x: 7.5, z: -14 };

/** The fisherman sits where the bank of the western pond meets dry land. */
export const fisherSpot = (() => {
  const z = 5;
  let x = -10;
  while (landAt(x, z) < .4 && x < -2) x += .05;
  return { x, z };
})();

const altar: Point = { x: 0, z: 0 };
/** Only those who are already near the clearing attempt the pilgrimage. */
const pilgrimage: Errand = { act: "worship", to: () => altar, within: 2.6, reach: 8, seconds: 7 };
const names = ["wraith", "witch", "shaman", "golem", "plague-doctor"];
/** Who wanders here, from where, how fast, and what fills their day. */
function createDwellers(friends: Record<"seller" | "fisherman" | "shaman", () => Neighbour>, seats: readonly Seat[]): Omit<Habits, "person" | "radius" | "heading">[] {
  const order = (reach: number): Errand => ({ act: "talk", to: () => customerSpot, within: .4, reach, with: friends.seller });
  /** The regulars sit down, and stay longer than they meant to. */
  const eat = (stool: number, reach: number): Errand => ({ act: "sit", to: () => seats[stool], within: .16, reach, seconds: 24, seat: seats[stool], with: friends.seller });
  const visit = (friend: () => Neighbour, reach: number, within = 1.35): Errand => ({ act: "talk", to: () => friend().root.position, within, reach, with: friend });
  return [
    { id: "wraith", home: { x: -4.6, z: 2 }, top: 2, speed: .62, start: 3, greets: "stare", day: ["walk", "stare", "haunt", visit(friends.fisherman, 9, 1.6), "walk", pilgrimage, "beckon"] },
    { id: "witch", home: { x: -7, z: -11 }, top: 1.85, speed: .5, start: 0, greets: "beckon", day: ["pick", "walk", "look", "walk", "pick", "beckon"] },
    { id: "shaman", home: { x: 5.4, z: 1.6 }, top: 2.3, speed: .8, start: 1, greets: "beckon", day: ["stare", "walk", eat(0, 12), "walk", pilgrimage, "walk", "look"] },
    { id: "golem", home: { x: 0, z: 7.4 }, top: 2.3, speed: .55, start: 4, day: ["walk", "stare", visit(friends.shaman, 10, 1.6), "walk", "crumble", order(13), "look"] },
    { id: "plague-doctor", home: { x: 13.4, z: -11.5 }, top: 2.05, speed: .85, start: 5, day: ["walk", "look", "walk", "pick", eat(1, 19), "beckon"] },
  ];
}

export function createLife(kit: Toolkit): Life {
  const { scene, mesh, box, material, glow, cast } = kit;
  const shroud = material("#2b302d");
  const purple = material("#3f3548");
  const wood = material("#4b3c2b");
  const mudStone = material("#4d554a");
  shroud.side = purple.side = THREE.DoubleSide;
  const voidBlack = glow("#050807");
  const eyeGreen = glow("#8dffc9");
  const eyeRed = glow("#ff5a3c");
  const flame = glow("#ffc06b");
  function eyes(color: THREE.Material, y: number, z: number, parent: THREE.Object3D, gap = .1, size = .042) {
    for (const side of [-1, 1]) mesh(new THREE.SphereGeometry(size, 6, 4), color, side * gap, y, z, parent).castShadow = false;
  }

  // Black wolves patrol in loops, stop, and howl.
  const pelt = softMaterial(.88);
  const wolves = [[-9, -7.5], [16.5, 12]].map(([x, z], index) => {
    const figure = createWolfFigure(scene, pelt, eyeRed);
    figure.root.scale.setScalar(index ? .92 : 1.05);
    return { figure, root: figure.root, x, z, angle: index * Math.PI, heading: 0 };
  });

  // Pale moths circle the clearing in place of butterflies.
  const wings = glow("#ffffff");
  // Flat things look the same from both sides at once. Otherwise three draws each of them twice, and looks up its shader anew every time.
  Object.assign(wings, { vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: .82, forceSinglePass: true });
  const pattern = butterflyShape({ wing: "#a9c7a4", edge: "#5d7a66", spot: "#2f4038" });
  const moths = [[-2.4, 2.8], [3.6, -2], [3.4, 4.4], [8, 5.6], [-5.6, 0], [-2.6, -9.4], [12.4, -6]].map(([x, z]) => ({ ...createButterfly(scene, wings, pattern), x, z }));

  // A ruined keep: one tower snapped, windows still lit.
  const castle = new THREE.Group();
  castle.position.set(castleSpot.x, 0, castleSpot.z);
  castle.rotation.y = .25;
  scene.add(castle);
  const ruin = material("#59635a");
  const roof = material("#2b3436");
  box(3.5, .16, 3.1, mudStone, 0, .05, 0, castle);
  box(2.5, 1.7, 2, ruin, 0, .95, 0, castle);
  box(1.15, 3, 1.1, ruin, 0, 1.6, -.25, castle);
  mesh(new THREE.ConeGeometry(1, 1.5, 4), roof, 0, 3.85, -.25, castle).rotation.set(.04, Math.PI / 4, -.06);
  [[-1.3, -1, 2.9], [1.3, -1, 2.2], [-1.3, 1, 2.5], [1.3, 1, 1.35]].forEach(([x, z, height], index) => {
    mesh(new THREE.CylinderGeometry(.41, .5, height, 8), ruin, x, height / 2, z, castle);
    if (index !== 3) mesh(new THREE.ConeGeometry(.58, 1.35, 8), roof, x, height + .65, z, castle).rotation.z = (index - 1) * .06;
    else for (let i = 0; i < 5; i++) box(.2, .2 + i % 3 * .18, .18, ruin, x + Math.cos(i * 1.26) * .32, height + .1, z + Math.sin(i * 1.26) * .32, castle);
    if (index !== 3) box(.12, .32, .03, flame, x, height - .5, z + .43, castle).castShadow = false;
  });
  for (let i = 0; i < 7; i++) if (i % 3 !== 1) box(.22, .3, .25, ruin, -1.05 + i * .35, 1.94, 1, castle);
  box(.72, 1.1, .05, voidBlack, 0, .67, 1.02, castle);
  for (const x of [-.24, 0, .24]) box(.035, 1, .025, wood, x, .65, 1.06, castle);
  eyes(eyeRed, .85, 1.06, castle, .12, .035);
  for (const x of [-.25, .25]) box(.15, .34, .03, flame, x, 2.6, .31, castle).castShadow = false;
  for (let i = 0; i < 6; i++) mesh(new THREE.DodecahedronGeometry(.16 + i % 3 * .07, 0), ruin, 1.2 + Math.cos(i * 1.4) * .65, .1, 1.45 + Math.sin(i * 1.4) * .3, castle);
  const flagGeometry = new THREE.PlaneGeometry(.8, .4, 8, 2).translate(.4, 0, 0);
  const flagPosition = flagGeometry.attributes.position;
  for (let i = 0; i < flagPosition.count; i++) if (flagPosition.getX(i) > .55) flagPosition.setX(i, flagPosition.getX(i) - (Math.floor(i / 9) % 2) * .2);
  mesh(new THREE.CylinderGeometry(.02, .025, .9, 5), wood, 0, 4.9, -.25, castle);
  const flag = mesh(flagGeometry, purple, 0, 5.12, -.25, castle);

  // Crows sit on gravestones and scatter when the visitor walks up.
  const crows = [[-3.2, 4.6, .4], [3.5, -10.2, 1], [10.4, 1.6, -.5], [-9.6, 1.4, 2]].map(([x, z, turn], index) => {
    const grave = new THREE.Group();
    grave.position.set(x, 0, z);
    grave.rotation.set(0, turn * .4, (index % 2 ? -1 : 1) * .12);
    scene.add(grave);
    box(.55, .75, .14, mudStone, 0, .34, 0, grave);
    mesh(new THREE.CylinderGeometry(.275, .275, .14, 10, 1, false, -Math.PI / 2, Math.PI), mudStone, 0, .715, 0, grave).rotation.x = -Math.PI / 2;
    box(.3, .035, .02, voidBlack, 0, .62, .072, grave);
    box(.035, .34, .02, voidBlack, 0, .58, .072, grave);
    bake(grave);
    const figure = createCrow(scene, pelt, eyeRed);
    figure.root.rotation.y = turn;
    return { figure, root: figure.root, x, z, perch: .98, flight: 0 };
  });

  const bodies = names.map((id) => cast.invite(id));
  const crowd = [...bodies.map(({ root }) => ({ root, radius: .5 })), ...wolves.map(({ root }) => ({ root, radius: .6 }))];
  const society = createSociety(crowd, kit);
  const { canRoam } = society;

  // A patient skeleton fishes for something under the lily pads, turned to where the pond is deep.
  const bank = new THREE.Group();
  bank.position.set(fisherSpot.x, 0, fisherSpot.z);
  bank.rotation.y = -.46;
  scene.add(bank);
  box(.5, .05, .42, wood, 0, .33, -.06, bank);
  for (const side of [-1, 1]) box(.06, .32, .4, wood, side * .19, .16, -.06, bank);
  bank.updateMatrixWorld(true);
  const floatRest = bank.localToWorld(new THREE.Vector3(0, 0, 2.5));
  // Bone fish circle the bait just under the surface.
  const skeleton = boneFishShape();
  const fish = Array.from({ length: 4 }, (_, index) => {
    const swimmer = createSwimmer(bank, pelt, skeleton);
    eyes(eyeGreen, .012, .175, swimmer.root, .036, .014);
    return { ...swimmer, radius: .42 + index * .13, angle: index * 1.6 };
  });
  const angler = cast.invite("fisherman");
  /** Somebody else is trying his luck with the rod. */
  let lent = false;
  const fisherman = society.createKeeper({
    id: "fisherman", person: angler, top: 1.62, at: fisherSpot, facing: bank.rotation.y,
    does: () => lent ? "sit" : "fish",
  });
  const rod = createRod(kit, wood);
  rod.give(angler);
  angler.onArrival(() => { if (!lent) rod.give(angler); });

  // The only one who came here by mistake, and the only one who does not seem to mind.
  const stall = createStall(kit);
  const vendor = cast.invite("bakso-seller");
  let tapping = 0;
  const seller = society.createKeeper({ id: "bakso-seller", person: vendor, top: 1.95, at: sellerSpot, facing: stallSpot.turn, turns: .7, does: () => "serve" });

  bake(castle, [flag]);
  bake(bank, fish.map(({ root }) => root));

  // The contact guide: a ferryman of the swamp. Whoever comes near is waved over.
  const ferryman = cast.invite("ferryman", true);
  const guide = society.createKeeper({ id: "ferryman", person: ferryman, top: 2.2, at: altar, facing: -.3, turns: Math.PI, does: () => "look" });

  const dwellers = createDwellers({ seller: () => seller, fisherman: () => fisherman, shaman: () => residents[2] }, stall.seats);
  const residents: Neighbour[] = dwellers.map((habits, index) => society.createWanderer({ ...habits, person: bodies[index], heading: index * 1.9, radius: .5 }));

  const nowhere: Point = { x: 0, z: 0 };
  function update(time: number, dt: number, player: THREE.Vector3, wish: Point) {
    for (const resident of residents) resident.update(dt, player, wish);
    fisherman.update(dt, player, wish);
    seller.update(dt, player, wish);
    // Ting, ting, ting: the sound every hungry person in this country turns around for.
    const strain = vendor.figure?.motion.strain ?? 0;
    if (strain > .8 && strain > tapping) kit.noise("ting", potSpot, 13);
    tapping = strain > .8 ? 1 : 0;
    stall.update(time, dt);
    wolves.forEach((wolf, index) => {
      const cycle = (time + index * 7) % 16;
      let trotting = cycle < 10;
      const next = wolf.angle + (trotting ? dt * .42 : 0);
      const x = wolf.x + Math.cos(next) * 1.9;
      const z = wolf.z + Math.sin(next) * 1.5;
      if (trotting && canRoam(x, z, wolf.root, .6, player)) {
        wolf.heading = Math.atan2(x - wolf.root.position.x, z - wolf.root.position.z);
        wolf.angle = next;
        wolf.root.position.set(x, 0, z);
      } else trotting = false;
      const close = Math.hypot(player.x - wolf.root.position.x, player.z - wolf.root.position.z) < 4.5;
      wolf.root.rotation.y = turnTo(wolf.root.rotation.y, close && !trotting ? Math.atan2(player.x - wolf.root.position.x, player.z - wolf.root.position.z) : wolf.heading, Math.min(1, dt * 4));
      const before = wolf.figure.howl;
      poseWolf(wolf.figure, { speed: trotting ? .72 : 0, howls: cycle > 11 && cycle < 15 && !close, wary: close }, time + index * 3, dt);
      // Heard as soon as the head is up.
      if (before < .6 && wolf.figure.howl >= .6) kit.noise("howl", wolf.root.position, 26, { pitch: index ? 1.12 : 1 });
    });
    moths.forEach((moth, index) => {
      const t = time * (.6 + index * .04) + index * 1.7;
      moth.root.position.set(moth.x + Math.sin(t) * .8 + Math.sin(t * 3.1) * .12, 1.35 + Math.sin(t * 1.7) * .35, moth.z + Math.cos(t * .8) * .7);
      moth.root.rotation.y = t * 1.3;
      moth.flap(.2 + Math.sin(time * 20 + index) * .8);
    });
    crows.forEach((crow, index) => {
      const near = Math.hypot(player.x - crow.x, player.z - crow.z) < 3.2;
      if (near && !crow.flight && dt) kit.noise("caw", crow.root.position, 12, { pitch: .94 + index * .05 });
      // Flap up and circle while he is near, then settle back on the stone.
      crow.flight = THREE.MathUtils.clamp(crow.flight + (near ? dt * 1.2 : -dt * .5), 0, 1);
      const lift = smooth(crow.flight);
      const orbit = time * 1.5 + index * 2;
      crow.root.position.set(crow.x + Math.cos(orbit) * 1.5 * lift, crow.perch + lift * 2.1, crow.z + Math.sin(orbit) * 1.5 * lift);
      if (lift > .02) crow.root.rotation.y = -orbit;
      poseCrow(crow.figure, { lift, bow: Math.max(0, Math.sin(time * 1.1 + index * 3) - .8) * 3.2 * (1 - lift) }, time + index);
    });
    for (let i = 0; i < flagPosition.count; i++) flagPosition.setZ(i, Math.sin(flagPosition.getX(i) * 9 - time * 3) * flagPosition.getX(i) * .2);
    flagPosition.needsUpdate = true;
    flag.geometry.computeVertexNormals();
    fish.forEach((swimmer, index) => {
      const angle = swimmer.angle + time * (.45 + index * .06);
      swimmer.root.position.set(Math.sin(angle) * swimmer.radius, -.1, 3.3 + Math.cos(angle) * swimmer.radius);
      swimmer.root.rotation.y = angle + Math.PI / 2;
      swimmer.swim(time * 7 + index);
    });
  }
  // Pose everything once, so reduced motion still shows a composed scene.
  wolves.forEach((wolf) => wolf.root.position.set(wolf.x + Math.cos(wolf.angle) * 1.9, 0, wolf.z + Math.sin(wolf.angle) * 1.5));
  const nobody = new THREE.Vector3(0, 0, 99);
  update(0, 0, nobody, nowhere);
  function settle(player: THREE.Vector3) {
    society.settle(player);
  }
  settle(nobody);

  return {
    guide: ferryman.root,
    animateGuide(near, player, dt) {
      guide.perform(near ? "beckon" : null);
      guide.update(dt, player, nowhere);
    },
    update,
    settle,
    isBlocked: society.isBlocked,
    residents: [...residents, fisherman, seller],
    chats: society.chats,
    setNight: society.setNight,
    crowd,
    rod: {
      ...rod,
      lend(on) {
        lent = on;
        rod.leave();
        if (!on) rod.give(angler); else if (angler.figure) angler.figure.motion.style.right = null;
      },
      rest: { x: floatRest.x, z: floatRest.z },
    },
    obstacles: [
      { ...castleSpot, r: 2.6 },
      { ...fisherSpot, r: .8 },
      ...stall.obstacles,
      ...crows.map(({ x, z }) => ({ x, z, r: .5, low: true })),
    ],
    dispose: stall.dispose,
    snapshot: () => ({
      npcs: residents.map(({ root }) => [Number(root.position.x.toFixed(3)), Number(root.position.z.toFixed(3))]),
      actions: residents.map(({ doing }) => doing()),
      shapes: residents.map(({ id }) => id),
      fauna: [...wolves, ...moths, ...crows].map(({ root }) => root.position.toArray().map((value) => Number(value.toFixed(3)))),
    }),
  };
}
