import * as THREE from "three";
import { ball, joint, loft, strand, tint, wear, type Slice } from "@/components/quests/shapes";
import { limb, v } from "@/components/world-kit";

const black = "#22262c";
const sheen = "#33434f";
const horn = "#2d2e30";

export type CrowFigure = ReturnType<typeof createCrow>;

/** A crow on its feet, .3 high. +z is ahead, the claws stand on y = 0. `glow` lights up the eyes. */
export function createCrow(parent: THREE.Object3D, feathers: THREE.Material, glow: THREE.Material) {
  const down = (y: number, z: number, w: number, h: number, color = black): Slice => ({ at: [0, y, z], w, h, color });
  const root = joint(parent);
  // Everything turns about the hips, so he can bend down to look at something.
  const body = joint(root, 0, .1, -.01);
  wear(body, [
    loft([down(.012, -.19, .012, .01), down(.02, -.14, .044, .032), down(.034, -.06, .072, .068), down(.058, .02, .08, .08), down(.092, .078, .064, .07, sheen), down(.135, .108, .045, .049, sheen), down(.172, .118, .041, .042), down(.194, .138, .041, .038), down(.194, .172, .029, .026), down(.19, .19, .012, .012)], 14, 4),
    // The beak is as long as the head, and bends a little at the tip.
    loft([{ at: [0, .194, .165], w: .017, h: .02, color: horn }, { at: [0, .192, .2], w: .0125, h: .0155, color: horn }, { at: [0, .184, .238], w: .007, h: .009, color: horn }, { at: [0, .172, .262], w: .0015, h: .002, color: horn }], 9, 4),
    ...[-2, -1, 0, 1, 2].map((i) => tint(new THREE.SphereGeometry(1, 9, 6).scale(.019, .0035, .098).translate(0, 0, -.085).rotateY(i * .13).translate(i * .006, .018 - Math.abs(i) * .003, -.135), i % 2 ? sheen : black)),
    // A shaggy throat.
    ...[-1, 0, 1].flatMap((side) => [0, 1].map((row) => strand([[side * .02, .15 - row * .026, .135 - row * .008], [side * .026, .128 - row * .026, .14 - row * .01], [side * .024, .1 - row * .026, .126 - row * .012]], .014, row ? black : sheen, .5))),
  ], feathers);
  wear(body, [-1, 1].map((side) => ball(.0082, "#ffffff", [side * .0345, .201, .152])), glow, false);

  const wings = [-1, 1].map((side) => {
    const shoulder = joint(body, side * .058, .086, .05);
    // Folded it lies flat against him: three layers of feathers, each longer than the one above.
    const blade = wear(shoulder, [
      loft(([[-.03, -.245, .002, .006], [-.034, -.19, .005, .024], [-.026, -.1, .009, .046], [-.01, -.02, .012, .042], [.004, .03, .006, .014]] as const).map(([y, z, w, h]): Slice => ({ at: [side * .002, y, z], w, h, color: black })), 10, 4),
      loft(([[-.012, -.15, .002, .008], [-.014, -.1, .007, .03], [-.004, -.03, .011, .036], [.008, .024, .006, .012]] as const).map(([y, z, w, h]): Slice => ({ at: [side * .01, y, z], w, h, color: sheen })), 10, 4),
    ], feathers);
    return { shoulder, blade, side };
  });
  const legs = joint(root, 0, .1, 0);
  wear(legs, [-1, 1].flatMap((side) => {
    const [hip, claw] = [v(side * .026, 0, -.012), v(side * .03, -.094, .006)];
    const toe = (angle: number, length: number) => limb(claw.clone(), v(claw.x + Math.sin(angle) * length, -.098, claw.z + Math.cos(angle) * length), .0052, .0025, 5);
    return [
      tint(new THREE.SphereGeometry(.024, 9, 7).scale(.9, 1.4, 1).translate(hip.x, -.006, -.012), black),
      ...[limb(hip, claw, .0062, .0052, 6), toe(0, .04), toe(.55, .034), toe(-.55, .034), toe(Math.PI, .024)].map((bone) => tint(bone.toNonIndexed(), horn)),
    ];
  }), feathers);
  return { root, body, wings, legs };
}

/** `lift` is 0 on his perch and 1 in the air, `bow` how far he leans down to look at something. */
export function poseCrow({ body, wings, legs }: CrowFigure, { lift, bow }: { lift: number; bow: number }, time: number) {
  const open = Math.min(1, lift * 4);
  const stroke = Math.sin(time * 15);
  body.rotation.x = bow + open * .42;
  body.position.y = .1 - open * stroke * .018;
  for (const { shoulder, blade, side } of wings) {
    blade.rotation.z = side * open * 1.45;
    blade.scale.set(1, 1 + open * .5, 1 + open * .55);
    shoulder.rotation.set(0, -side * open * 1.4, side * open * (stroke * .75 + .1), "ZYX");
  }
  legs.rotation.x = open * 1.5;
}
