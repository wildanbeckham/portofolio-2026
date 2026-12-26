import * as THREE from "three";
import { turnTo, type Obstacle, type Point, type Toolkit } from "@/components/world-kit";
import { createWorkbench } from "@/components/workbench";

/** The middle of the run, before the two tents and open to the camp. */
const coopSpot = { x: 20.95, z: 9.1, turn: -Math.PI / 2 };
const out = { x: Math.sin(coopSpot.turn), z: Math.cos(coopSpot.turn) };
const along = { x: out.z, z: -out.x };
/** From the frame of the run, x along the fence and z toward the gate, to the map. */
const inRun = (x: number, z: number): Point => ({ x: coopSpot.x + along.x * x + out.x * z, z: coopSpot.z + along.z * x + out.z * z });

/** Half the width of the run, and where it ends at the house and at the gate. */
const run = { half: 1.06, back: -.42, front: .98 };
/** Outside the gate, where the visitor stops. */
export const gateSpot = inRun(0, run.front + .5);
/** Where each of the three has got to, one in every direction from the camp. */
export const henSpots: readonly Point[] = [{ x: 8.6, z: 9.8 }, { x: -4.2, z: 8.4 }, { x: 9.5, z: -10 }];
/** Bare ground: nothing green survives a hen for long. */
export const henFloors: readonly Obstacle[] = [{ ...inRun(0, .15), r: 1.95 }, ...henSpots.map((spot) => ({ ...spot, r: 2.3 }))];
/** A free place inside for somebody on two short legs. `turn` picks one, from 0 to 1. */
export const scratch = (turn: number, far: number): Point => inRun(Math.cos(turn * Math.PI * 2) * far * (run.half - .3), .3 + Math.sin(turn * Math.PI * 2) * far * .42);

const wood = "#8a6540";
const oldWood = "#694c31";
const pale = "#a98556";
const straw = "#d3b25c";
const thatch = "#a88a4a";
const rope = "#c9a86b";

/** Bu Sari's hen house: on stilts, under a roof of straw, with a run in front and a gate somebody forgot to close. */
export function createCoop({ scene, material }: Pick<Toolkit, "scene" | "material">) {
  const root = new THREE.Group();
  root.position.set(coopSpot.x, 0, coopSpot.z);
  root.rotation.y = coopSpot.turn;
  scene.add(root);
  const painted = material("#ffffff", .9);
  painted.vertexColors = true;
  painted.flatShading = false;
  painted.side = THREE.DoubleSide;
  const bench = createWorkbench(29, { height: 1.2 });
  const { add, board, rod, turned, random } = bench;
  const jitter = (amount: number) => (random() - .5) * amount;

  // The house: planks on a floor that no fox can reach.
  const house = { z: -.86, floor: .46, half: .56, deep: .36, wall: .52 };
  for (const x of [-.48, .48]) for (const z of [-.29, .29]) rod(house.floor + .06, .032, oldWood, { x, y: house.floor / 2, z: house.z + z, turn: [jitter(.05), 0, jitter(.05)] }, .028);
  for (const x of [-.48, .48]) add(new THREE.DodecahedronGeometry(.075, 0).scale(1.2, .6, 1), "#8b8468", { x, y: .02, z: house.z + .3, turn: [0, random() * 3, 0] });
  board(house.half * 2 + .06, .045, house.deep * 2 + .1, oldWood, { y: house.floor, z: house.z });
  const middle = house.floor + .02 + house.wall / 2;
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) board(.03, house.wall + jitter(.012), .138, i % 2 ? wood : pale, { x: side * house.half, y: middle, z: house.z - .288 + i * .144 }, .24);
  for (let i = 0; i < 8; i++) {
    const x = -.49 + i * .14;
    board(.134, house.wall + jitter(.012), .03, i % 2 ? wood : pale, { x, y: middle, z: house.z - house.deep }, .24);
    // The doorway takes the place of the two planks in the middle.
    const open = i === 3 || i === 4;
    board(.134, open ? .17 : house.wall + jitter(.012), .03, i % 2 ? pale : wood, { x, y: open ? house.floor + .02 + house.wall - .085 : middle, z: house.z + house.deep }, .24);
  }
  // Dark inside, with straw up to the sill.
  board(house.half * 2 - .05, house.wall - .04, .02, "#1d1610", { y: middle, z: house.z + house.deep - .12 }, .05);
  board(.3, .05, .16, straw, { y: house.floor + .045, z: house.z + house.deep - .05 }, .3);
  for (const side of [-1, 1]) board(.036, .39, .05, oldWood, { x: side * .158, y: house.floor + .2, z: house.z + house.deep + .012 });
  board(.38, .04, .056, oldWood, { y: house.floor + .385, z: house.z + house.deep + .012 });
  // A beam from gable to gable, and the straw over it in four thick courses.
  const eaves = house.floor + house.wall + .02;
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) board(.03, .1, .5 - i * .17, i % 2 ? wood : pale, { x: side * house.half, y: eaves + .04 + i * .1, z: house.z }, .24);
  for (const side of [-1, 1]) for (let row = 0; row < 4; row++) for (let i = 0; i < 15; i++) {
    const down = row / 4;
    const x = -.7 + i * .1 + jitter(.03);
    add(new THREE.CylinderGeometry(.052, .062, .26, 6).scale(1, 1, .62), i % 4 === 1 ? straw : thatch, { x, y: eaves + .37 - down * .37 + jitter(.02), z: house.z + side * (.09 + down * .43 + jitter(.015)), turn: [side * -.86 + jitter(.08), 0, jitter(.1)] }, .34);
  }
  for (let i = 0; i < 9; i++) add(new THREE.SphereGeometry(.072, 8, 6).scale(1.15, .72, 1.1), i % 2 ? thatch : straw, { x: -.66 + i * .165, y: eaves + .47 + jitter(.012), z: house.z }, .3);
  for (const x of [-.52, 0, .52]) add(new THREE.TorusGeometry(.105, .011, 5, 14, Math.PI), rope, { x, y: eaves + .4, z: house.z, turn: [0, Math.PI / 2, 0] });

  // A nest on the outside, for whoever wants to be alone with an egg.
  const nest = { x: house.half + .15, y: house.floor + .1, z: house.z - .02 };
  board(.27, .03, .42, oldWood, { x: nest.x, y: nest.y - .06, z: nest.z });
  for (const z of [-.2, .2]) board(.27, .13, .026, wood, { x: nest.x, y: nest.y, z: nest.z + z });
  board(.026, .1, .42, pale, { x: nest.x + .125, y: nest.y - .015, z: nest.z });
  for (let i = 0; i < 34; i++) rod(.13 + random() * .07, .0045, i % 3 ? straw : pale, { x: nest.x + jitter(.17), y: nest.y - .012 + random() * .035, z: nest.z + jitter(.3), turn: [Math.PI / 2 + jitter(.5), 0, random() * 3] });
  for (const [x, z, tone] of [[-.03, .05, "#ead7bd"], [.035, .02, "#dcb48e"], [0, -.05, "#f0e4d2"]] as const) add(new THREE.SphereGeometry(.03, 12, 9).scale(.8, .8, 1.05), tone, { x: nest.x + x, y: nest.y + .036, z: nest.z + z, turn: [.2, x * 20, 0] }, .04);

  // A plank with rungs leads up to the door.
  const ramp = { from: house.z + house.deep + .02, long: .74, lean: .72 };
  const slope: [number, number, number] = [ramp.lean, 0, 0];
  const foot = (t: number) => ({ y: house.floor - Math.sin(ramp.lean) * ramp.long * t + .015, z: ramp.from + Math.cos(ramp.lean) * ramp.long * t });
  board(.23, .026, ramp.long, wood, { ...foot(.5), turn: slope }, .2);
  for (let i = 0; i < 6; i++) { const at = foot(.1 + i * .16); board(.21, .016, .02, pale, { y: at.y + .016, z: at.z + .008, turn: slope }); }

  // The run: posts with two rails, and split bamboo in between, no two the same length.
  const corners: [number, number][] = [[-.3, run.front], [-run.half, run.front], [-run.half, run.back], [run.half, run.back], [run.half, run.front], [.3, run.front]];
  corners.forEach(([x, z], index) => {
    const tall = index === 0 || index === 5 ? .74 : .6;
    rod(tall + .1, .034, oldWood, { x, y: tall / 2 - .05, z, turn: [jitter(.06), 0, jitter(.06)] }, .03);
    add(new THREE.SphereGeometry(.036, 9, 7).scale(1, .6, 1), pale, { x, y: tall, z });
    const next = corners[index + 1];
    // The house closes the back.
    if (!next || index === 2) return;
    const [dx, dz] = [next[0] - x, next[1] - z];
    const long = Math.hypot(dx, dz);
    const turn = Math.atan2(dx, dz);
    for (const y of [.17, .42]) rod(long, .017, wood, { x: x + dx / 2, y: y + jitter(.02), z: z + dz / 2, turn: [Math.PI / 2, 0, -turn] }, .015);
    for (let i = 1, count = Math.round(long / .105); i < count; i++) {
      const t = i / count;
      board(.052, .5 + jitter(.07), .013, i % 3 ? pale : wood, { x: x + dx * t, y: .25, z: z + dz * t, turn: [jitter(.05), turn + Math.PI / 2, jitter(.07)] }, .26);
    }
  });
  for (const x of [-run.half + .08, run.half - .08]) for (let i = 0; i < 5; i++) board(.052, .5 + jitter(.07), .013, i % 2 ? pale : wood, { x: x - Math.sign(x) * i * .1, y: .25, z: run.back - .02, turn: [jitter(.05), 0, jitter(.07)] }, .26);

  // Inside: straw, grain, and a bowl of water that needs changing.
  for (let i = 0; i < 90; i++) {
    const a = random() * Math.PI * 2;
    const far = Math.sqrt(random());
    rod(.09 + random() * .13, .004, i % 4 ? straw : "#b99a55", { x: Math.cos(a) * far * .96, y: .035 + random() * .012, z: .28 + Math.sin(a) * far * .64, turn: [Math.PI / 2 + jitter(.16), 0, random() * 3.1] });
  }
  for (let i = 0; i < 42; i++) add(new THREE.SphereGeometry(.0085, 5, 4), i % 3 ? "#e3bf57" : "#c98f3a", { x: .32 + jitter(.6), y: .042, z: .52 + jitter(.44) });
  const water = { x: -.68, z: .62 };
  turned([[.001, .035], [.1, .035], [.13, .1], [.142, .1], [.112, .02], [.001, .02]], "#a5583a", { x: water.x, z: water.z }, 20);
  add(new THREE.CircleGeometry(.122, 20).rotateX(-Math.PI / 2), "#7fa5ac", { x: water.x, y: .084, z: water.z }, .02);
  // Feathers tell what happened here.
  for (let i = 0; i < 9; i++) add(new THREE.SphereGeometry(1, 7, 5).scale(.011, .003, .042), ["#f1ebdd", "#a5532a", "#23232b"][i % 3], { x: jitter(1.5), y: .043, z: .75 + jitter(1.5), turn: [0, random() * 6, jitter(.3)] });
  bench.finish(root, painted);

  const gate = new THREE.Group();
  gate.position.set(-.27, 0, run.front);
  root.add(gate);
  const door = createWorkbench(31, { height: .7 });
  for (const y of [.16, .43]) door.rod(.53, .016, wood, { x: .27, y, turn: [0, 0, Math.PI / 2] });
  for (let i = 0; i < 5; i++) door.board(.056, .52 + (i % 2) * .04, .014, i % 2 ? pale : wood, { x: .05 + i * .11, y: .29, z: .016 }, .26);
  door.board(.56, .034, .014, oldWood, { x: .27, y: .3, z: -.014, turn: [0, 0, .49] });
  // The loop that should have been over the post.
  door.add(new THREE.TorusGeometry(.045, .008, 6, 16), rope, { x: .52, y: .5, z: .02, turn: [.3, .3, 0] });
  door.finish(gate, painted);
  const ajar = -2.15;
  gate.rotation.y = ajar;

  const obstacles: Obstacle[] = [
    { ...inRun(-.34, -.86), r: .55 }, { ...inRun(.34, -.86), r: .6 }, { ...inRun(.8, -.88), r: .34 },
    ...[-.62, 0, .62].flatMap((x) => [{ ...inRun(x, .5), r: .62, low: true }, { ...inRun(x, 0), r: .62, low: true }]),
  ];
  return {
    obstacles,
    /** Swing the gate. `now` skips the way there. True once it has come to rest. */
    close(shut: boolean, dt: number, now: boolean) {
      const wanted = shut ? 0 : ajar;
      if (gate.rotation.y === wanted) return true;
      gate.rotation.y = now || Math.abs(gate.rotation.y - wanted) < .01 ? wanted : turnTo(gate.rotation.y, wanted, Math.min(1, dt * 4));
      return gate.rotation.y === wanted;
    },
  };
}
