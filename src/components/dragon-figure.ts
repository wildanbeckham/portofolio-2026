import * as THREE from "three";
import { createFlyer, winged } from "@/components/flyer";
import { ball, groom, joint, loft, strand, tint, wear, type Slice } from "@/components/quests/shapes";

type Spot = [number, number, number];

const scales = "#43343b";
const belly = "#8a6650";
const spine = "#2b2128";
const horn = "#c9b48c";
const skin = "#7c332d";
const thin = "#b0603f";
const span = 2.75;

/** Skin between two bones: hollow in the middle, cut out at the free edge, and lighter where the sun comes through. */
function web(from: Spot[], to: Spot[], sag: number, bite: number) {
  const [rows, columns] = [7, 8];
  const [one, other] = [from, to].map((bone) => new THREE.CatmullRomCurve3(bone.map((spot) => new THREE.Vector3(...spot))));
  const [dark, light, tone] = [new THREE.Color(skin), new THREE.Color(thin), new THREE.Color()];
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  for (let column = 0; column <= columns; column++) for (let row = 0; row <= rows; row++) {
    const hollow = Math.sin(column / columns * Math.PI);
    const out = row / rows * (1 - bite * hollow);
    const point = one.getPoint(out).lerp(other.getPoint(out), column / columns);
    position.push(point.x, point.y - hollow * Math.sin(out * 2.4) * sag, point.z);
    tone.lerpColors(dark, light, hollow * (.25 + out * .75)).toArray(color, color.length);
    if (row === rows || column === columns) continue;
    const at = column * (rows + 1) + row;
    index.push(at, at + 1, at + rows + 1, at + 1, at + rows + 2, at + rows + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export type DragonFigure = ReturnType<typeof createDragon>;

/** An old dragon on the wing, 4.6 from horn to tail. +z is ahead. */
export function createDragon(parent: THREE.Object3D, hide: THREE.Material) {
  const body = (slices: [y: number, z: number, w: number, h: number][], sides = 14) => groom(loft(slices.map(([y, z, w, h]): Slice => ({ at: [0, y, z], w, h, color: scales })), sides, 3), belly, .06);
  /** One plate of the crest, leaning back. */
  const plate = (y: number, z: number, high: number) => strand([[0, y - high * .3, z + high * .3], [0, y + high * .55, z - high * .1], [0, y + high, z - high * .85]], high * .16, spine, 3.4);
  const sides = [-1, 1] as const;

  const root = joint(parent);
  /** Everything of him: each stroke of the wings lifts it a little. */
  const hull = joint(root);
  const wing = sides.flatMap((side) => {
    const at = (spots: Spot[]) => spots.map(([x, y, z]): Spot => [side * x, y, z]);
    const wrist: Spot = [1.12, .2, .46];
    const fingers = [
      at([wrist, [1.95, .24, .34], [2.7, .12, -.3]]),
      at([wrist, [1.78, .2, -.22], [2.2, .04, -1]]),
      at([wrist, [1.36, .16, -.42], [1.46, 0, -1.28]]),
    ];
    const flank = at([[.17, .1, .42], [.2, .06, -.2], [.12, .04, -.92]]);
    const bone = (spots: Spot[], thick: number) => loft(spots.map((spot, i): Slice => ({ at: spot, w: thick * (1 - i / spots.length * .85), color: scales })), 6, 5);
    return [
      web(fingers[0], fingers[1], .12, .26), web(fingers[1], fingers[2], .14, .3), web(fingers[2], flank, .16, .34),
      bone(at([[.14, .1, .36], [.62, .24, .04], wrist]), .1),
      ...fingers.map((finger) => bone(finger, .045)),
      strand(at([wrist, [1.16, .27, .56], [1.1, .29, .68]]), .035, horn, 1),
    ];
  });
  const flyer = createFlyer(hull, hide, winged([
    ...wing,
    body([[.05, -.98, .07, .08], [.03, -.75, .14, .15], [0, -.42, .21, .23], [-.02, 0, .26, .3], [0, .36, .25, .3], [.07, .66, .16, .2], [.12, .82, .1, .13]], 18),
    ...[.5, .28, .06, -.16, -.38, -.6, -.8].map((z, i) => plate(.25 - Math.abs(i - 2) * .025, z, .2 - Math.abs(i - 2) * .018)),
    ...sides.flatMap((side) => [
      // Legs drawn up for the flight.
      ball(1, scales, [side * .19, -.08, -.5], [.1, .15, .2]),
      loft([{ at: [side * .2, -.14, -.5], w: .07, color: scales }, { at: [side * .2, -.25, -.72], w: .045, color: scales }, { at: [side * .19, -.21, -.98], w: .035, color: scales }, { at: [side * .19, -.24, -1.08], w: .02, color: horn }], 8, 3),
      loft([{ at: [side * .18, -.12, .38], w: .07, color: scales }, { at: [side * .22, -.29, .2], w: .045, color: scales }, { at: [side * .18, -.3, .42], w: .035, color: scales }, { at: [side * .17, -.33, .5], w: .018, color: horn }], 8, 3),
    ]),
  ]), span);

  const neck = joint(hull, 0, .1, .74);
  wear(neck, [
    body([[-.02, -.14, .12, .14], [.04, .06, .135, .155], [.16, .3, .11, .125], [.3, .52, .09, .1], [.38, .74, .075, .085], [.38, .86, .06, .07]]),
    ...[.02, .17, .32, .47, .62].map((z, i) => plate([.16, .23, .3, .38, .43][i], z, .13 - i * .012)),
  ], hide);
  const head = joint(neck, 0, .38, .8);
  wear(head, [
    body([[.02, -.09, .06, .07], [.035, 0, .1, .09], [.03, .12, .095, .078], [0, .27, .06, .05], [-.005, .41, .052, .042], [-.02, .48, .015, .015]]),
    // The lower jaw hangs open a little.
    groom(loft([{ at: [0, -.03, .02], w: .07, h: .03, color: scales }, { at: [0, -.075, .2], w: .045, h: .022, color: scales }, { at: [0, -.095, .4], w: .025, h: .014, color: scales }], 9, 3), belly),
    ...sides.flatMap((side) => [
      strand([[side * .045, .09, -.01], [side * .085, .17, -.14], [side * .12, .17, -.32], [side * .115, .23, -.48]], .034, horn, 1),
      strand([[side * .08, .02, -.02], [side * .13, .03, -.12], [side * .15, .06, -.24]], .024, horn, 1),
      strand([[side * .085, .075, .02], [side * .08, .085, .1], [side * .045, .055, .2]], .022, spine, .8),
      ball(.02, "#ffc14d", [side * .083, .045, .115]),
      ball(.011, spine, [side * .024, .035, .43]),
      ...[.24, .31, .38].map((z) => tint(new THREE.ConeGeometry(.008, .035, 5).rotateX(Math.PI).translate(side * .042, -.05, z), horn)),
    ]),
  ], hide);

  const tail = joint(hull, 0, .05, -.92);
  wear(tail, [
    body([[0, .12, .08, .09], [0, -.1, .075, .085], [-.03, -.45, .056, .062], [-.05, -.85, .042, .046], [-.05, -.95, .02, .02]], 11),
    ...[-.02, -.2, -.38, -.56, -.74].map((z, i) => plate(.075 - i * .013, z, .12 - i * .013)),
  ], hide);
  const whip = joint(tail, 0, -.05, -.86);
  wear(whip, [
    body([[0, .06, .03, .034], [0, -.1, .038, .042], [.02, -.45, .024, .026], [.06, -.8, .014, .014]], 9),
    ...sides.map((side) => strand([[0, .05, -.72], [side * .1, .07, -.9], [side * .02, .09, -1.14]], .05, skin, .3)),
  ], hide);
  return { root, hull, flyer, neck, head, tail, whip };
}

/** He beats his wings a few times, then lets the wind carry him. Returns how many strokes he has done. */
export function poseDragon({ hull, flyer, neck, head, tail, whip }: DragonFigure, time: number) {
  const stroke = time * 2.1;
  const effort = .22 + .78 * THREE.MathUtils.smoothstep(Math.sin(time * .31), -.35, .45);
  flyer.bend((out) => {
    const free = THREE.MathUtils.smoothstep(out, .05, .16);
    return free * (.16 - out * .12 + Math.sin(stroke - out * 1.7) * (.34 + out * .42) * effort);
  });
  hull.position.y = -Math.sin(stroke - .4) * .08 * effort;
  neck.rotation.set(Math.sin(stroke + .5) * .05 * effort, Math.sin(time * .37) * .2, 0);
  head.rotation.set(.12 - Math.sin(stroke + .5) * .05 * effort, Math.sin(time * .37 + .5) * .3, 0);
  tail.rotation.set(Math.sin(stroke - 1) * .07 * effort, Math.sin(time * .8) * .16, 0);
  whip.rotation.set(Math.sin(stroke - 2) * .12 * effort, Math.sin(time * .8 - .9) * .3, 0);
  return effort > .5 ? Math.floor(stroke / Math.PI / 2 - .3) : 0;
}
