import * as THREE from "three";
import { henFloors } from "@/components/meadow-coop";
import { createFlame } from "@/components/quests/flame";
import type { Seat } from "@/components/residents";
import { createSteam } from "@/components/steam";
import { createWorkbench } from "@/components/workbench";
import { bake, type Obstacle, type Point, type Toolkit } from "@/components/world-kit";

export const campSpot = { x: 18.6, z: 9.2 };
/** Side by side at the far end. Nearer to the camera one would hide the hens and the cook. */
const tents = [{ x: 18.8, z: 6.6, turn: -.9 }, { x: 22, z: 6.3, turn: -.5 }];
export const fireSpot = { x: 16.8, z: 11.4 };
const around = (x: number, z: number): Point => ({ x: fireSpot.x + x, z: fireSpot.z + z });
/** The cook stands behind her pot, with the fire between her and whoever comes to ask what is for dinner. */
export const cookSpot = { ...around(-.48, -.61), facing: .66 };
const table = { ...around(-1.55, -1.45), turn: .62 };
/** Where to stand for a word with her, and where everybody ends up after dark. */
export const guestSpot = around(-1.75, -.35);
export const hearth = around(-1.1, 2.3);
/** Logs to sit on, each turned to the fire. */
const logs = [{ ...around(-1.42, .62), turn: 1.98 }, { ...around(1.02, -1.18), turn: -.71 }];
/** Bare ground around the fire and the table, and where the hens live. */
export const campFloor: Obstacle[] = [{ ...fireSpot, r: 2.7 }, { x: table.x, z: table.z, r: 1.2 }, ...henFloors];
export const seats: Seat[] = logs.flatMap(({ x, z, turn }) => [-.36, .36].map((aside) => {
  const place = { x: x + Math.cos(turn) * aside, z: z - Math.sin(turn) * aside };
  return { ...place, facing: turn, from: { x: place.x + Math.sin(turn) * .48, z: place.z + Math.cos(turn) * .48 } };
}));

/** Where the knights live: striped tents around a fire. */
export function createCamp({ scene, mesh, material }: Toolkit) {
  const ivory = material("#e6dfc9");
  const crimson = material("#9a2f2b");
  const wood = material("#6b4d30");
  const gold = material("#c79a45", .4);
  gold.metalness = .15;
  crimson.side = ivory.side = THREE.DoubleSide;
  // Camp: two striped tents and a fire.
  const camp: THREE.Group[] = [];
  for (const { x, z, turn } of tents) {
    const tent = new THREE.Group();
    tent.position.set(x, 0, z);
    tent.rotation.y = turn;
    scene.add(tent);
    camp.push(tent);
    for (let i = 0; i < 10; i++) {
      const slice = Math.PI * 2 / 10;
      if (i !== 0) mesh(new THREE.CylinderGeometry(1.05, 1.15, 1.2, 1, 1, true, i * slice - slice / 2, slice), i % 2 ? crimson : ivory, 0, .6, 0, tent);
      mesh(new THREE.CylinderGeometry(.02, 1.25, .95, 1, 1, true, i * slice - slice / 2, slice), i % 2 ? ivory : crimson, 0, 1.66, 0, tent);
    }
    mesh(new THREE.CylinderGeometry(.03, .03, .7, 5), wood, 0, 2.35, 0, tent);
    mesh(new THREE.SphereGeometry(.07, 7, 5), gold, 0, 2.72, 0, tent);
  }
  // The flames lick around the pot, some behind it and some in front.
  const flames = [[0, -.12, .95, .8], [.05, .17, .8, .5]].map(([x, z, width, height], index) => {
    const flame = createFlame(width, height, 3.1 + index * 5.3);
    flame.position.set(fireSpot.x + x, .05, fireSpot.z + z);
    scene.add(flame);
    return flame;
  });
  const fireLight = new THREE.PointLight(0xff9440, 12, 9, 1.7);
  // In front of the pot, or it would light the soup from within.
  fireLight.position.set(fireSpot.x + .3, .62, fireSpot.z + .78);
  scene.add(fireLight);

  const kitchen = createKitchen(material);
  scene.add(kitchen.root);
  const steam = createSteam(kitchen.root, { width: .44, height: 1.5, tone: "#fff3dc", strength: .7 });
  steam.mesh.position.set(fireSpot.x, potRim, fireSpot.z);

  camp.forEach((tent) => bake(tent));
  const obstacles: Obstacle[] = [
    ...tents.map(({ x, z }) => ({ x, z, r: 1.35 })),
    { ...fireSpot, r: .72 },
    { x: cookSpot.x, z: cookSpot.z, r: .36 },
    ...[-.4, .4].map((aside) => ({ x: table.x + Math.cos(table.turn) * aside, z: table.z - Math.sin(table.turn) * aside, r: .45, low: true })),
    ...seats.map(({ x, z }) => ({ x, z, r: .32, low: true })),
    // Nor through the log between its two guests.
    ...logs.map(({ x, z }) => ({ x, z, r: .28, low: true })),
  ];
  return {
    obstacles,
    dispose() { steam.dispose(); flames.forEach((flame) => flame.material.dispose()); },
    update(time: number) {
      steam.update(time);
      flames.forEach((flame) => flame.burn(1, time));
      fireLight.intensity = 12 + Math.sin(time * 11) * 1.4 + Math.sin(time * 19) * .8;
    },
  };
}

const potRim = .92;
/** Everything Bu Sari needs: a black pot on its tripod, a table that is always full, and logs for the guests. */
function createKitchen(material: Toolkit["material"]) {
  const painted = material("#ffffff", .86);
  painted.vertexColors = true;
  painted.flatShading = false;
  painted.side = THREE.DoubleSide;
  const { add, board, rod, turned, random, finish } = createWorkbench(41, { height: .9 });
  const wood = "#7b5b3b";
  const oldWood = "#5f4730";
  const iron = "#33373a";
  const { x: fx, z: fz } = fireSpot;

  // A ring of sooty stones, and wood that has been burning since the morning.
  for (let i = 0; i < 9; i++) {
    const a = i * Math.PI * 2 / 9 + random() * .3;
    add(new THREE.DodecahedronGeometry(.1 + random() * .035, 0).scale(1.1, .8, 1), i % 2 ? "#6d6a5c" : "#57554b", { x: fx + Math.cos(a) * .47, y: .05, z: fz + Math.sin(a) * .47, turn: [random() * 3, random() * 3, 0] }, .3);
  }
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + .4;
    add(new THREE.CylinderGeometry(.03, .045, .52, 7), i % 2 ? "#4a3223" : "#2f241c", { x: fx + Math.cos(a) * .17, y: .13, z: fz + Math.sin(a) * .17, turn: [Math.sin(a) * -1.15, 0, Math.cos(a) * 1.15] });
  }

  // Three poles tied together above the fire, and a chain down to the pot.
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + .5;
    const foot = new THREE.Vector3(Math.cos(a) * .72, 0, Math.sin(a) * .72);
    const top = new THREE.Vector3(Math.cos(a) * -.07, 1.98, Math.sin(a) * -.07);
    const pole = new THREE.CylinderGeometry(.022, .034, foot.distanceTo(top), 7);
    pole.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(foot).normalize()));
    add(pole, oldWood, { x: fx + (foot.x + top.x) / 2, y: top.y / 2, z: fz + (foot.z + top.z) / 2 });
  }
  for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(.05, .012, 5, 12), "#b59a68", { x: fx, y: 1.8 + i * .022, z: fz, turn: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 12; i++) add(new THREE.TorusGeometry(.019, .005, 5, 8), iron, { x: fx, y: 1.78 - i * .034, z: fz, turn: [0, i % 2 * Math.PI / 2, 0] });
  // Its wall is double, so the inside can be seen from above.
  turned([[.001, .4], [.15, .41], [.27, .48], [.34, .6], [.345, .72], [.315, .84], [.3, .87], [.325, potRim - .02], [.335, potRim], [.315, potRim + .008], [.29, .87], [.305, .8]], iron, { x: fx, z: fz }, 30);
  for (const side of [-1, 1]) rod(.56, .008, iron, { x: fx + side * .165, y: 1.135, z: fz, turn: [0, 0, side * .64] });
  add(new THREE.CircleGeometry(.297, 28).rotateX(-Math.PI / 2), "#a8602c", { x: fx, y: potRim - .06, z: fz });
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4;
    const reach = .04 + Math.sqrt(i / 15) * .22;
    const at = { x: fx + Math.cos(a) * reach, y: potRim - .058, z: fz + Math.sin(a) * reach, turn: [random(), random() * 3, random()] as [number, number, number] };
    if (i % 3 === 0) add(new THREE.CylinderGeometry(.03, .03, .022, 9), "#e07a2b", at);
    else if (i % 3 === 1) add(new THREE.DodecahedronGeometry(.032, 0), "#e6cf8f", at);
    else add(new THREE.SphereGeometry(.014, 6, 5), "#5f9a3f", at);
  }

  // The table: a board on two trestles, and what is still to go into the pot.
  const right = new THREE.Vector2(Math.cos(table.turn), -Math.sin(table.turn));
  const ahead = new THREE.Vector2(Math.sin(table.turn), Math.cos(table.turn));
  const spot = (x: number, y: number, z: number, turn: [number, number, number] = [0, 0, 0]) =>
    ({ x: table.x + right.x * x + ahead.x * z, y, z: table.z + right.y * x + ahead.y * z, turn: [turn[0], turn[1] + table.turn, turn[2]] as [number, number, number] });
  for (let i = 0; i < 3; i++) board(1.34, .045, .2, wood, spot((i - 1) * .015, .77, (i - 1) * .206), .2);
  for (const x of [-.5, .5]) {
    for (const z of [-.2, .2]) board(.05, .78, .05, oldWood, spot(x, .38, z * 1.15, [z * -.45, 0, 0]));
    board(.045, .05, .42, oldWood, spot(x, .32, 0));
  }
  board(.34, .024, .22, "#b98d5a", spot(.02, .806, .06, [0, .2, 0]));
  board(.17, .004, .042, "#b9bfbc", spot(.09, .822, .1, [0, .9, 0]));
  board(.1, .02, .024, oldWood, spot(.005, .824, .2, [0, .9, 0]));
  for (let i = 0; i < 5; i++) add(new THREE.ConeGeometry(.024, .17, 8), "#df7328", spot(-.12 + i * .04, .834 + i % 2 * .02, .03 + i % 2 * .03, [Math.PI / 2, .3 + random() * .5, 0]));
  for (let i = 0; i < 7; i++) add(new THREE.SphereGeometry(.042 + random() * .012, 9, 7).scale(1, .82, 1), i % 3 ? "#b98a52" : "#8d3f52", spot(.36 + i % 3 * .085, .832 + (i > 5 ? .05 : 0), -.12 + Math.floor(i / 3) * .08));
  // A basket of greens, a jar, and bowls in two piles.
  turned([[.001, 0], [.11, 0], [.15, .12], [.14, .12], [.105, .02], [.001, .02]], "#a98048", spot(-.44, .793, -.06), 16);
  for (let i = 0; i < 16; i++) add(new THREE.ConeGeometry(.04, .17, 5), i % 3 ? "#5c8f3e" : "#8bb85a", spot(-.44 + (random() - .5) * .17, .93 + random() * .03, -.06 + (random() - .5) * .17, [(random() - .5) * 1.5, random() * 6, (random() - .5) * 1.5]));
  turned([[.001, 0], [.055, 0], [.075, .06], [.07, .13], [.045, .16], [.05, .175], [.04, .175], [.001, .165]], "#7d4a34", spot(-.2, .793, -.18), 16);
  const bowl: [number, number][] = [[.001, .004], [.034, 0], [.04, .012], [.068, .034], [.083, .066], [.079, .066], [.062, .036], [.03, .018], [.001, .016]];
  for (const [pile, count] of [[.14, 5], [.32, 3]]) for (let i = 0; i < count; i++) turned(bowl, "#d9c9a3", spot(pile - .02, .793 + i * .026, -.19), 18);
  turned([[.001, 0], [.18, .01], [.2, .05], [.2, .3], [.19, .3], [.185, .06], [.001, .04]], "#6d5236", spot(.95, 0, .15), 14);
  add(new THREE.CircleGeometry(.185, 18).rotateX(-Math.PI / 2), "#7f9aa0", spot(.95, .27, .15));
  for (const y of [.09, .22]) add(new THREE.TorusGeometry(.2, .008, 4, 20), iron, spot(.95, y, .15, [Math.PI / 2, 0, 0]));

  for (const { x, z, turn } of logs) {
    add(new THREE.CylinderGeometry(.18, .19, 1.5, 11), "#6a4f35", { x, y: .175, z, turn: [0, turn, Math.PI / 2] });
    for (const side of [-1, 1]) for (const [r, tone] of [[.165, "#c9a26b"], [.1, "#b58c56"], [.045, "#c9a26b"]] as const) {
      add(new THREE.CylinderGeometry(r, r, .012, 14), tone, { x: x + Math.cos(turn) * side * (.752 + (.17 - r) * .03), y: .175, z: z - Math.sin(turn) * side * (.752 + (.17 - r) * .03), turn: [0, turn, Math.PI / 2] });
    }
    for (const side of [-.5, .5]) add(new THREE.DodecahedronGeometry(.08, 0), "#8f8872", { x: x + Math.cos(turn) * side - Math.sin(turn) * .17, y: .03, z: z - Math.sin(turn) * side - Math.cos(turn) * .17 });
  }
  const root = new THREE.Group();
  finish(root, painted);
  return { root };
}
