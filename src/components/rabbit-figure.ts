import * as THREE from "three";
import { ball, groom, joint, loft, strand, tint, wear, type Slice } from "@/components/quests/shapes";

export type RabbitFigure = ReturnType<typeof createRabbit>;

/** A wild rabbit: the back .3 high, the tips of the ears .56. +z is ahead, the paws stand on y = 0. */
export function createRabbit(parent: THREE.Object3D, fur: THREE.Material, { coat, under }: { coat: string; under: string }) {
  type Row = readonly [x: number, y: number, z: number, w: number, h: number];
  const pelt = (rows: readonly Row[], sides = 12) => groom(loft(rows.map(([x, y, z, w, h]): Slice => ({ at: [x, y, z], w, h, color: coat })), sides, 3), under, .07);
  const sides = [-1, 1] as const;

  const root = joint(parent);
  const body = joint(root);
  wear(body, [
    pelt([[0, .11, -.25, .02, .03], [0, .135, -.215, .072, .085], [0, .172, -.13, .1, .128], [0, .178, -.02, .096, .118], [0, .17, .07, .078, .1], [0, .19, .13, .058, .078], [0, .235, .16, .042, .05]], 16),
    ball(.05, "#f4ecdc", [0, .168, -.262], [.95, 1.1, .8]),
    // A light bib.
    ...[-1, 0, 1].map((x) => strand([[x * .024, .2, .165], [x * .034, .15, .17], [x * .024, .1, .145]], .026, under, .5)),
  ], fur);

  const head = joint(body, 0, .255, .155);
  wear(head, [
    pelt([[0, -.01, -.065, .03, .035], [0, .012, -.03, .051, .056], [0, .02, .02, .056, .06], [0, .01, .07, .046, .05], [0, -.004, .108, .031, .036], [0, -.012, .127, .012, .015]], 14),
    ball(.0075, "#a8716a", [0, -.004, .13], [1.2, .8, .6]),
    ...sides.flatMap((side) => [
      ball(1, under, [side * .021, -.02, .09], [.021, .018, .027]),
      ball(1, under, [side * .047, .03, .047], [.008, .022, .023]),
      ball(1, "#17110d", [side * .05, .03, .048], [.0085, .0155, .0155]),
      ball(.0032, "#ffffff", [side * .0575, .0365, .053]),
    ]),
  ], fur);
  const ears = joint(head, 0, .062, -.022);
  wear(ears, sides.flatMap((side) => [
    groom(loft(([[.021, -.02, 0, .012, .012], [.03, .045, -.006, .023, .011], [.037, .12, -.018, .027, .009], [.043, .185, -.03, .018, .006], [.046, .228, -.038, .003, .003]] as const).map(([x, y, z, w, h]): Slice => ({ at: [side * x, y, z], w, h, color: coat })), 10, 4), under),
    tint(new THREE.SphereGeometry(1, 9, 7).scale(.016, .078, .005).rotateZ(-side * .09).rotateX(-.14).translate(side * .035, .11, -.007), "#c99a8c"),
  ]), fur);

  const front = joint(body, 0, .15, .1);
  wear(front, sides.flatMap((side) => [pelt([[side * .036, .02, -.01, .02, .028], [side * .04, -.05, 0, .021, .025], [side * .038, -.11, .012, .015, .018], [side * .038, -.134, .032, .016, .014], [side * .038, -.138, .052, .006, .007]], 9)]), fur);
  const hind = joint(body, 0, .14, -.13);
  wear(hind, sides.flatMap((side) => [
    groom(ball(1, coat, [side * .076, -.022, .02], [.052, .1, .108]), under, .07),
    pelt([[side * .084, -.108, -.085, .012, .012], [side * .086, -.116, -.055, .023, .02], [side * .09, -.12, .05, .024, .018], [side * .09, -.122, .115, .019, .015], [side * .09, -.124, .135, .007, .007]], 9),
  ]), fur);
  return { root, body, head, ears, front, hind };
}

/** `hop` runs from 0 to 1 through a leap and stays at 1 on the ground. */
export function poseRabbit({ body, head, ears, front, hind }: RabbitFigure, hop: number, time: number) {
  const air = Math.sin(hop * Math.PI);
  // Between two leaps he nibbles, sits up and listens in turns.
  const mood = Math.sin(time * .55);
  const nibbles = (1 - air) * THREE.MathUtils.smoothstep(mood, .1, .5);
  const listens = (1 - air) * THREE.MathUtils.smoothstep(-mood, .25, .6);
  body.rotation.x = -listens * .16;
  head.rotation.x = nibbles * (.75 + Math.sin(time * 13) * .05) - listens * .1 + air * .1;
  head.rotation.y = listens * Math.sin(time * .9) * .5;
  ears.rotation.x = -air * .95 - nibbles * .5 + listens * .12 + Math.max(0, Math.sin(time * 1.3) - .93) * 3;
  front.rotation.x = listens * .3 - air * .95;
  hind.rotation.x = air * (1.25 - hop * .8) + listens * .16;
}
