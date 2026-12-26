import * as THREE from "three";
import { serveBakso } from "@/components/bakso";
import { createPassage } from "@/components/passage";
import { createShine } from "@/components/quests/shine";
import type { Meal, Seat } from "@/components/residents";
import { createSteam } from "@/components/steam";
import { createWorkbench } from "@/components/workbench";
import type { Obstacle, Point, Toolkit } from "@/components/world-kit";

/** The front of the stall looks down the trail toward the ferryman. */
export const stallSpot = { x: 9.5, z: 2.75, turn: .16 };
const out = { x: Math.sin(stallSpot.turn), z: Math.cos(stallSpot.turn) };
const along = { x: out.z, z: -out.x };
/** From the frame of the stall, x along the counter and z toward the customers, to the map. */
const onMap = (x: number, z: number): Point => ({ x: stallSpot.x + along.x * x + out.x * z, z: stallSpot.z + along.z * x + out.z * z });

/** Where the pot stands on the counter, seen from the middle of the stall. */
const pot = { x: .43, z: -.08, rim: 1.04 };
export const potSpot = onMap(pot.x, pot.z);
/** He stands on a few boards, high enough to look into his pot and to keep his sandals dry. */
const footing = { x: pot.x + .13, z: pot.z - .46, height: .09 };
export const sellerSpot = { ...onMap(footing.x, footing.z), y: footing.height };
/** Two plastic stools for whoever has the time, and which way a guest climbs onto them. */
const stools = [{ x: -.78, z: .98, from: [-1.19, .73], color: "#2f6fa8" }, { x: -.3, z: 1.16, from: [.14, 1.36], color: "#b9352a" }] as const;
const seats: Seat[] = stools.map(({ x, z, from }) => ({ ...onMap(x, z), facing: stallSpot.turn + Math.PI - .55, from: onMap(from[0], from[1]) }));
/** Trodden by many feet, and a few bones. */
export const stallFloor: Obstacle[] = [{ ...onMap(0, .1), r: 2.1 }];
/** On the edge of the counter, for a bowl that waits to be taken away. */
const serving = { x: .27, y: .898, z: .29 };
export const servingSpot = { ...onMap(serving.x, serving.z), y: serving.y };
/** In front of the pot, where whoever is hungry stops. */
export const customerSpot = onMap(pot.x - .1, 1);

const paint = "#2f7377";
const cream = "#e8d9b0";
const wood = "#7a5a3a";
const oldWood = "#5d452f";
const iron = "#3b3f3e";
const tin = "#b9bfbc";

/** The name on the front, painted by someone with a steady hand and a small brush. */
function createSign() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 320;
  const c = canvas.getContext("2d")!;
  c.fillStyle = cream;
  c.fillRect(0, 0, 1024, 320);
  c.strokeStyle = "#a4392c";
  c.lineWidth = 10;
  c.strokeRect(22, 22, 980, 276);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.font = "900 172px 'Arial Black', Impact, system-ui, sans-serif";
  c.lineWidth = 26;
  c.strokeStyle = "#f0b535";
  c.strokeText("BAKSO", 512, 128, 900);
  c.fillStyle = "#b8301f";
  c.fillText("BAKSO", 512, 128, 900);
  c.font = "italic 700 58px Georgia, 'Times New Roman', serif";
  c.fillStyle = "#24595c";
  c.fillText("Kang Ujang, rasa berani", 512, 250, 860);
  // Years of rain and wiping.
  c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 900; i++) {
    const x = (i * 379.7) % 1024;
    const y = (i * 211.3) % 320;
    c.globalAlpha = .12 + (i * 7 % 10) * .03;
    c.fillRect(x, y, 1 + i % 5 * 2, 1 + i % 3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A wooden bakso cart by the trail: the one warm place in the swamp, and nobody can say how it got here. */
export function createStall({ scene, mesh, material, glow }: Toolkit) {
  const root = new THREE.Group();
  root.position.set(stallSpot.x, 0, stallSpot.z);
  root.rotation.y = stallSpot.turn;
  scene.add(root);
  const painted = material("#ffffff", .82);
  painted.vertexColors = true;
  painted.flatShading = false;
  painted.side = THREE.DoubleSide;
  const { add, board, rod, turned, random, finish } = createWorkbench(77, { height: 1.1 });

  // The box: planks on a frame, painted a long time ago.
  for (const z of [-.33, .33]) for (let i = 0; i < 3; i++) board(1.62, .135, .03, i === 2 ? "#3a8286" : paint, { y: .5 + i * .14, z });
  for (const x of [-.8, .8]) for (let i = 0; i < 3; i++) board(.03, .135, .64, paint, { x, y: .5 + i * .14 });
  for (const x of [-.8, .8]) for (const z of [-.33, .33]) board(.055, .5, .055, wood, { x, y: .62, z });
  board(1.62, .03, .64, oldWood, { y: .43 });
  // The counter is made of three boards that no longer quite meet.
  for (let i = 0; i < 3; i++) board(1.78, .045, .25, wood, { x: (i - 1) * .008, y: .875, z: (i - 1) * .257 }, .22);
  // Legs on the side of the pot, wheels under the glass.
  for (const z of [-.28, .28]) board(.06, .43, .06, oldWood, { x: .72, y: .215, z });
  board(.05, .05, .6, oldWood, { x: .72, y: .16 });
  for (const z of [-.41, .41]) {
    add(new THREE.TorusGeometry(.35, .026, 7, 26), iron, { x: -.42, y: .376, z });
    add(new THREE.TorusGeometry(.32, .017, 5, 26), oldWood, { x: -.42, y: .376, z });
    for (let i = 0; i < 5; i++) board(.64, .03, .018, wood, { x: -.42, y: .376, z, turn: [0, 0, i * Math.PI / 5 + .2] });
    rod(.09, .055, iron, { x: -.42, y: .376, z, turn: [Math.PI / 2, 0, 0] });
  }
  rod(.86, .02, iron, { x: -.42, y: .376, turn: [Math.PI / 2, 0, 0] });
  for (const side of [-.3, .3]) board(.05, .058, .5, oldWood, { x: footing.x + side, y: .03, z: footing.z - .04 });
  for (let i = 0; i < 4; i++) board(.82, .03, .112, wood, { x: footing.x + (random() - .5) * .04, y: footing.height - .015, z: footing.z - .235 + i * .13, turn: [0, (random() - .5) * .05, 0] }, .2);
  // Two shafts to push it home with.
  for (const z of [-.27, .27]) {
    rod(.62, .022, wood, { x: 1.08, y: .79, z, turn: [0, 0, 1.68] });
    rod(.16, .026, "#7d3526", { x: 1.32, y: .765, z, turn: [0, 0, 1.68] });
  }

  // The glass case: noodles below, meatballs and fried tofu on the shelf.
  const left = -.44;
  for (const x of [-.38, .38]) for (const z of [-.24, .24]) board(.032, .56, .032, wood, { x: left + x, y: 1.175, z });
  for (const z of [-.24, .24]) board(.79, .032, .032, wood, { x: left, y: 1.44, z });
  for (const x of [-.38, .38]) board(.032, .032, .5, wood, { x: left + x, y: 1.44 });
  board(.92, .028, .62, "#a4392c", { x: left, y: 1.47 });
  board(.74, .014, .46, tin, { x: left, y: 1.185 });
  board(.74, .012, .46, tin, { x: left, y: .905 });
  for (let i = 0; i < 6; i++) {
    const at = { x: left - .28 + i % 3 * .2, z: i < 3 ? -.1 : .11 };
    const strands = i === 1 || i === 5 ? "#f1ecdc" : "#ebc46d";
    // A nest: one thin strand after the other, never quite on top of the last.
    for (let j = 0; j < 9; j++) {
      const around = j * 2.4 + i;
      const slip = j < 6 ? .009 : .016;
      add(new THREE.TorusGeometry([.07, .062, .068, .054, .06, .045, .05, .034, .024][j], .0062, 4, 20), strands,
        { x: at.x + Math.cos(around) * slip, y: .918 + j * .0062, z: at.z + Math.sin(around) * slip, turn: [Math.PI / 2 + Math.cos(around) * .13, Math.sin(around) * .13, around] });
    }
  }
  for (let i = 0; i < 9; i++) add(new THREE.ConeGeometry(.035, .15, 5), i % 2 ? "#4f8a3a" : "#7fb158", { x: left + .3 + (random() - .5) * .05, y: .97 + random() * .04, z: -.17 + i * .042, turn: [1.3 + random() * .5, random() * 6, 0] });
  for (let i = 0; i < 17; i++) add(new THREE.SphereGeometry(.036 + random() * .008, 9, 7), "#a08a78", { x: left - .28 + i % 6 * .068 + random() * .014, y: 1.225 + (i > 11 ? .05 : 0), z: -.1 + Math.floor(i % 12 / 6) * .072 + (i > 11 ? .036 : 0) });
  for (let i = 0; i < 8; i++) board(.075, .062, .062, "#c98a3d", { x: left + .15 + i % 4 * .07, y: 1.225 + (i > 5 ? .055 : 0), z: -.09 + (i % 2) * .09, turn: [0, random(), 0] }, .3);
  // On top: bowls with a rooster-red ring, and what everybody reaches for first.
  const bowl: [number, number][] = [[.001, .004], [.034, 0], [.04, .012], [.068, .034], [.083, .066], [.079, .066], [.062, .036], [.03, .018], [.001, .016]];
  for (let i = 0; i < 6; i++) {
    turned(bowl, "#efeadc", { x: left - .2, y: 1.485 + i * .026, z: -.03 }, 20);
    add(new THREE.TorusGeometry(.0815, .0045, 4, 20), "#a4392c", { x: left - .2, y: 1.541 + i * .026, z: -.03, turn: [Math.PI / 2, 0, 0] });
  }
  const bottle: [number, number][] = [[.001, 0], [.032, 0], [.034, .02], [.034, .1], [.014, .145], [.012, .18], [.001, .182]];
  for (const [index, sauce] of ["#b3261b", "#2a1712", "#c9571c"].entries()) turned(bottle, sauce, { x: left + .12 + index * .085, y: 1.485, z: .08 - index % 2 * .05 }, 12);
  turned([[.001, 0], [.045, 0], [.05, .05], [.047, .05], [.042, .01], [.001, .01]], "#8f3a28", { x: left + .3, y: 1.485, z: -.14 }, 14);
  // A checked cloth over the shaft, still wet.
  for (let i = 0; i < 11; i++) for (const [side, length] of [[1, .27], [-1, .19]]) board(.0305, length, .006, i % 4 < 2 ? "#a8433b" : "#e8e2d2", { x: .95 + i * .03, y: .805 - length / 2, z: .27 + side * .03 + Math.sin(i * 1.1) * .005, turn: [side * -.05, Math.cos(i * 1.1) * .16, 0] }, .06);
  add(new THREE.CylinderGeometry(.032, .032, .33, 10, 1, true, 0, Math.PI), "#c98f80", { x: 1.1, y: .79, z: .27, turn: [0, Math.PI / 2, Math.PI / 2] });

  // The pot sits in the counter over a small fire. Its wall is double, so the inside can be seen.
  turned([[.001, .62], [.25, .62], [.262, .66], [.262, pot.rim - .02], [.285, pot.rim], [.285, pot.rim + .012], [.262, pot.rim + .012], [.244, pot.rim - .01], [.244, .9]], tin, { x: pot.x, z: pot.z }, 30);
  for (const side of [-1, 1]) add(new THREE.TorusGeometry(.045, .011, 6, 12, Math.PI), iron, { x: pot.x + side * .285, y: pot.rim - .05, z: pot.z, turn: [Math.PI / 2, 0, -side * Math.PI / 2] });
  add(new THREE.CircleGeometry(.245, 28).rotateX(-Math.PI / 2), "#b48849", { x: pot.x, y: pot.rim - .045, z: pot.z });
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4;
    const reach = .035 + Math.sqrt(i / 11) * .18;
    add(new THREE.SphereGeometry(.034 + random() * .006, 10, 7), "#a89180", { x: pot.x + Math.cos(a) * reach, y: pot.rim - .046, z: pot.z + Math.sin(a) * reach });
  }
  for (let i = 0; i < 14; i++) add(new THREE.CylinderGeometry(.007, .007, .004, 6), "#5f9a3f", { x: pot.x + (random() - .5) * .34, y: pot.rim - .041, z: pot.z + (random() - .5) * .34 });
  // Its lid leans against the glass.
  turned([[.001, .05], [.03, .05], [.03, .03], [.18, .018], [.27, 0], [.262, -.006], [.001, .02]], tin, { x: .02, y: 1.17, z: -.05, turn: [0, 0, -1.32] }, 26);

  // A crooked pole holds the lamp beside him, over the open end of the counter.
  rod(1.48, .021, oldWood, { x: .8, y: 1.61, z: -.31, turn: [0, 0, .03] });
  rod(.3, .013, iron, { x: .86, y: 2.3, z: -.18, turn: [1.45, 0, -.35] });
  const lamp = { x: .92, y: 1.98, z: -.05 };
  rod(.13, .004, iron, { x: lamp.x, y: lamp.y + .2, z: lamp.z });
  turned([[.001, .15], [.02, .15], [.03, .12], [.13, .075], [.135, .065], [.03, .1], [.001, .1]], iron, lamp, 20);
  turned([[.001, -.1], [.055, -.1], [.062, -.075], [.05, -.055], [.001, -.055]], "#a8853c", lamp, 18);
  for (let i = 0; i < 4; i++) rod(.15, .004, iron, { x: lamp.x + Math.cos(i * Math.PI / 2 + .7) * .054, y: lamp.y + .02, z: lamp.z + Math.sin(i * Math.PI / 2 + .7) * .054 });

  for (const { x, z, color } of stools) {
    turned([[.001, .33], [.12, .33], [.135, .315], [.135, .29], [.125, .29], [.12, .31], [.001, .315]], color, { x, z }, 18);
    for (let i = 0; i < 4; i++) rod(.31, .016, color, { x: x + Math.cos(i * Math.PI / 2 + .6) * .115, y: .155, z: z + Math.sin(i * Math.PI / 2 + .6) * .115, turn: [Math.sin(i * Math.PI / 2 + .6) * -.13, 0, Math.cos(i * Math.PI / 2 + .6) * .13] }, .011);
  }
  // Someone left an empty bowl, and a spoon in it.
  turned(bowl, "#efeadc", { x: .06, y: .898, z: .24 }, 20);
  rod(.15, .005, tin, { x: .1, y: .963, z: .24, turn: [0, 0, -.9] });
  finish(root, painted);

  const texture = createSign();
  const board3d = material("#ffffff", .8);
  board3d.map = texture;
  board3d.transparent = true;
  board3d.alphaTest = .02;
  mesh(new THREE.PlaneGeometry(.86, .269), board3d, .365, .675, .349, root).castShadow = false;

  const pane = material("#cfe6dd", .08);
  pane.transparent = true;
  pane.opacity = .17;
  pane.depthWrite = false;
  pane.metalness = .1;
  const glass = mesh(new THREE.BoxGeometry(.75, .5, .47), pane, left, 1.17, 0, root);
  glass.castShadow = glass.receiveShadow = false;
  glass.renderOrder = 2;

  const bulb = mesh(new THREE.SphereGeometry(.046, 12, 9).scale(1, 1.35, 1), glow("#ffe2a0"), lamp.x, lamp.y + .01, lamp.z, root);
  const coals = mesh(new THREE.BoxGeometry(.3, .045, .02), glow("#ff7a2e"), pot.x, .475, .347, root);
  bulb.castShadow = coals.castShadow = false;
  const halo = createShine("halo", "#ffb35c", 1.5);
  halo.position.set(lamp.x, lamp.y, lamp.z);
  const pool = createShine("pool", "#ff9a45", 5.4, 4.6);
  pool.position.set(.2, .06, .7);
  halo.setPower(.5);
  pool.setPower(.26);
  root.add(halo, pool);
  const light = new THREE.PointLight(0xffa552, 5, 6.5, 1.4);
  light.position.set(lamp.x + .1, lamp.y - .08, lamp.z + .75);
  root.add(light);
  const steam = createSteam(root, { width: .42, height: 1.3, tone: "#ffe9cc", strength: .65 });
  steam.mesh.position.set(pot.x, pot.rim, pot.z);

  // A bowl for every stool. Kang Ujang hands it over the counter, and takes it back.
  const china = material("#ffffff", .34);
  china.vertexColors = true;
  china.flatShading = false;
  china.side = THREE.DoubleSide;
  const dish = serveBakso();
  const bowls = stools.map(() => {
    const bowl = new THREE.Group();
    bowl.visible = false;
    const passage = createPassage(bowl, mesh(dish, china, 0, 0, 0, bowl));
    let empty = true;
    function home() {
      root.add(bowl);
      bowl.position.set(serving.x, serving.y, serving.z);
      bowl.rotation.set(0, 0, 0);
    }
    const meal: Meal = {
      root: bowl,
      serve() { home(); passage.leave(); empty = false; bowl.visible = true; },
      clear() { passage.leave(); home(); empty = true; },
    };
    home();
    return { meal, follow(dt: number) { if (passage.follow(dt) && empty) bowl.visible = false; } };
  });

  const obstacles: Obstacle[] = [...[-.62, -.2, .22, .62].map((x) => ({ ...onMap(x, 0), r: .5 })), { ...sellerSpot, r: .34 }, ...stools.map(({ x, z }) => ({ ...onMap(x, z), r: .2 }))];
  return {
    obstacles,
    seats: seats.map((seat, index) => ({ ...seat, meal: bowls[index].meal })),
    update(time: number, dt: number) {
      for (const bowl of bowls) bowl.follow(dt);
      const flicker = 1 + Math.sin(time * 9.3) * .03 + Math.sin(time * 23.7) * .025;
      light.intensity = 5 * flicker;
      halo.setPower(.5 * flicker);
      steam.update(time);
    },
    dispose() { texture.dispose(); steam.dispose(); halo.material.dispose(); pool.material.dispose(); },
  };
}
