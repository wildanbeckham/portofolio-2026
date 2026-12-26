import * as THREE from "three";
import { butterflyShape, createButterfly } from "@/components/butterfly-figure";
import { createHorseFigure, poseHorse, type Coat } from "@/components/quests/horse-figure";
import { createRabbit, poseRabbit } from "@/components/rabbit-figure";
import { turnTo, type Creature, type createSpacing, type Point, type Steed, type Toolkit } from "@/components/world-kit";

/** How far a horse bends his neck to reach the grass. */
const grazing = 1.62;

/** Horses, rabbits and butterflies of the meadow. */
export function createMeadowFauna(kit: Toolkit) {
  const { scene, material, glow } = kit;

  // Horses graze, wander and lift their heads; one is saddled and belongs to somebody.
  const hide = material("#ffffff", .82);
  Object.assign(hide, { vertexColors: true, flatShading: false, side: THREE.DoubleSide });
  const coats: Coat[] = [
    { body: "#7d4a2a", under: "#5a3420", mane: "#241711", muzzle: "#3a241a", shins: "#2c1c15", hoof: "#1e1713", blaze: true, socks: 1 },
    { body: "#efe8da", under: "#c9bfae", mane: "#b9b0a2", muzzle: "#9a8a82", shins: "#d8cfc0", hoof: "#57504a", saddled: true },
    { body: "#3a3331", under: "#272222", mane: "#171415", muzzle: "#1d1919", shins: "#262020", hoof: "#121010", socks: 2 },
  ];
  const horses = [[6.5, -13.5], [-16.4, .6], [-1.5, 13]].map(([x, z], index) => {
    const figure = createHorseFigure(scene, hide, coats[index]);
    figure.root.scale.setScalar([1, 1.06, .94][index]);
    figure.root.position.set(x, 0, z);
    return {
      ...figure, x, z, heading: index * 2, state: "graze" as "graze" | "walk" | "alert", age: 0, duration: 4 + index * 2,
      mode: "free" as "free" | "led" | "tied", stride: 0, pace: 0,
      // The saddled one belongs to someone, so he never goes far.
      range: index === 1 ? 2 : 4,
    };
  });

  const pelts = [{ coat: "#9b7b55", under: "#d8c8a8" }, { coat: "#d9cdb4", under: "#f2eadb" }, { coat: "#7b6a55", under: "#c4b59c" }];
  const rabbits = [[3.4, 6.4], [-9.4, -3.4], [10.2, -11.6], [-3.2, 12.2]].map(([x, z], index) => {
    const figure = createRabbit(scene, hide, pelts[index % 3]);
    figure.root.position.set(x, 0, z);
    return { ...figure, heading: index * 1.7, hop: 1, rest: index * .8 };
  });

  const wings = glow("#ffffff");
  Object.assign(wings, { vertexColors: true, side: THREE.DoubleSide });
  const patterns = [["#ff9d2e", "#2a1a10", "#fff3d6"], ["#f7f0da", "#6d6152", "#e8a13c"], ["#e8589a", "#4a1836", "#ffe3ef"], ["#6ea8e0", "#1b2c4c", "#eaf6ff"], ["#ffd53d", "#4a3210", "#d8542f"]].map(([wing, edge, spot]) => butterflyShape({ wing, edge, spot }));
  const butterflies = [[-2, 2.6], [2.4, 1.6], [4.8, -3.4], [-5.6, -5], [8.4, 6.4], [-8.4, 6], [12.6, -8], [-11, -10.6], [1, -7.4], [-1.4, 6.4]].map(([x, z], index) => (
    { ...createButterfly(scene, wings, patterns[index % 5]), x, z, home: { x, z }, height: .85 }
  ));
  /** Half of the butterflies answer a call, the rest stay with their flowers. */
  let feast: Point | null = null;
  function flutterHome(butterfly: typeof butterflies[number], index: number, amount: number) {
    const goal = feast && index % 2 ? feast : butterfly.home;
    butterfly.x += (goal.x - butterfly.x) * amount;
    butterfly.z += (goal.z - butterfly.z) * amount;
    butterfly.height += ((goal === feast ? 1.35 : .85) - butterfly.height) * amount;
  }

  const herd: Creature[] = horses.map(({ root }) => ({ root, radius: .95 }));

  /** Seconds the visitor has been standing still. Rabbits run from whoever walks, and come to look at whoever does not. */
  let calm = 0;
  const before = new THREE.Vector3();

  let clock = 0;
  function update(time: number, dt: number, player: THREE.Vector3, canRoam: ReturnType<typeof createSpacing>["canRoam"]) {
    clock = time;
    horses.forEach((horse, index) => {
      if (horse.mode === "led") return;
      horse.age += dt;
      const close = Math.hypot(player.x - horse.root.position.x, player.z - horse.root.position.z) < 3.6;
      // Somebody is coming: stand still and look up, so they can be reached.
      if (close && horse.state === "walk") { horse.state = "alert"; horse.age = 0; }
      if (horse.age > horse.duration) {
        horse.state = horse.state === "graze" ? (horse.mode === "tied" ? "alert" : "walk") : horse.state === "walk" ? "alert" : "graze";
        // Drift back toward the home pasture after straying.
        const away = Math.hypot(horse.root.position.x - horse.x, horse.root.position.z - horse.z) > horse.range;
        if (horse.state === "walk") horse.heading = away ? Math.atan2(horse.x - horse.root.position.x, horse.z - horse.root.position.z) : Math.random() * Math.PI * 2;
        horse.age = 0;
        horse.duration = horse.state === "graze" ? 5 + Math.random() * 5 : 2 + Math.random() * 2.5;
      }
      let walked = 0;
      if (horse.state === "walk") {
        // He goes where his head points, and gathers speed as it comes round.
        const ahead = horse.root.rotation.y;
        const pace = .9 * Math.max(0, Math.cos(horse.heading - ahead));
        const x = horse.root.position.x + Math.sin(ahead) * dt * pace;
        const z = horse.root.position.z + Math.cos(ahead) * dt * pace;
        if (canRoam(x, z, horse.root, .95, player)) { horse.root.position.set(x, 0, z); walked = pace; }
        else if (pace > .8) horse.heading += Math.PI * (.5 + Math.random() * .5);
      }
      horse.root.rotation.y = turnTo(horse.root.rotation.y, horse.heading, Math.min(1, dt * 2.2));
      horse.pace += (walked - horse.pace) * Math.min(1, dt * 6);
      const neck = close || horse.state === "alert" ? .04 : walked > .3 ? .34 : grazing + Math.sin(time * 2.6 + index) * .05;
      poseHorse(horse, time + index * 1.7, dt, horse.pace, neck);
    });
    calm = player.distanceTo(before) <= dt * .3 ? calm + dt : 0;
    before.copy(player);
    rabbits.forEach((rabbit, index) => {
      const distance = Math.hypot(player.x - rabbit.root.position.x, player.z - rabbit.root.position.z);
      const toward = Math.atan2(player.x - rabbit.root.position.x, player.z - rabbit.root.position.z);
      const curious = calm > 4 && distance < 11;
      const scared = !curious && distance < 3.5;
      if (rabbit.hop >= 1) {
        rabbit.rest -= dt * (scared ? 8 : 1);
        if (rabbit.rest <= 0) {
          // Near enough to have a good look: each keeps a distance of its own.
          const arrived = curious && distance < 1.7 + index * .3;
          rabbit.hop = arrived ? 1 : 0;
          rabbit.rest = .4 + Math.random() * (curious ? 1.2 : 2.4);
          rabbit.heading = arrived ? toward : scared ? toward + Math.PI : curious ? toward + (Math.random() - .5) * .8 : rabbit.heading + (Math.random() - .5) * 2.4;
        }
      } else {
        rabbit.hop = Math.min(1, rabbit.hop + dt * 3);
        const x = rabbit.root.position.x + Math.sin(rabbit.heading) * dt * 2.2;
        const z = rabbit.root.position.z + Math.cos(rabbit.heading) * dt * 2.2;
        if (kit.isFree(x, z)) { rabbit.root.position.x = x; rabbit.root.position.z = z; }
        else rabbit.heading += 2;
      }
      rabbit.root.position.y = Math.sin(rabbit.hop * Math.PI) * .26;
      rabbit.root.rotation.set(-Math.cos(rabbit.hop * Math.PI) * (rabbit.hop < 1 ? .25 : 0), turnTo(rabbit.root.rotation.y, rabbit.heading, Math.min(1, dt * 9)), 0, "YXZ");
      poseRabbit(rabbit, rabbit.hop, time + index * 3.1);
    });
    butterflies.forEach((butterfly, index) => {
      const t = time * (.55 + index * .03) + index * 1.7;
      flutterHome(butterfly, index, Math.min(1, dt * .6));
      butterfly.root.position.set(butterfly.x + Math.sin(t) * 1.1, butterfly.height + Math.sin(t * 2.1) * .3, butterfly.z + Math.cos(t * .8) * .9);
      butterfly.root.rotation.y = Math.atan2(Math.cos(t), -Math.sin(t * .8));
      butterfly.flap(.35 + Math.sin(time * 15 + index) * .75);
    });
  }
  /** Compose a still picture, for reduced motion. */
  function settle() {
    butterflies.forEach((butterfly, index) => {
      const { x, z, height } = butterfly;
      flutterHome(butterfly, index, 1);
      butterfly.root.position.add(new THREE.Vector3(butterfly.x - x, butterfly.height - height, butterfly.z - z));
    });
  }
  horses.forEach((horse, index) => { horse.neck.rotation.x = grazing; poseHorse(horse, index, 0, 0, grazing); });

  const angin = horses[1];
  const steed: Steed = {
    root: angin.root,
    home: { x: angin.x, z: angin.z },
    halter: angin.ring,
    mode(mode) {
      angin.mode = mode;
      herd[1].yields = mode === "led";
      angin.age = 0;
      angin.state = "graze";
      angin.heading = angin.root.rotation.y;
      angin.pace = 0;
      if (mode === "tied") angin.neck.rotation.x = grazing;
      if (mode !== "led") poseHorse(angin, clock, 0, 0, angin.neck.rotation.x);
    },
    stroll: (time, dt, speed) => poseHorse(angin, time, dt, speed, speed > .2 ? .24 : .06),
  };
  return {
    herd, steed, update, settle,
    /** Call half of the butterflies to a spot, or send them back to their flowers with null. */
    call(spot: Point | null) { feast = spot; },
    roots: [...horses, ...rabbits, ...butterflies].map(({ root }) => root),
  };
}
