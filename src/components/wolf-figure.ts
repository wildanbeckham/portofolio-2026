import * as THREE from "three";
import { ball, groom, joint, loft, strand, tint, wear, type Slice } from "@/components/quests/shapes";

const coat = "#363c3d";
const under = "#5d6562";
const ruff = "#484f4e";
const black = "#0d0f10";
const bone = "#c9c6ae";

/** From the shoulder and the hip down to the joint below. */
const legs = {
  front: { at: [.1, .6, .3], thigh: .24 },
  hind: { at: [.095, .64, -.36], thigh: .26 },
} as const;

export type WolfFigure = ReturnType<typeof createWolfFigure>;

/** A lean black wolf with a heavy ruff. +z is ahead, the paws stand on y = 0, the back is .82 high. `glow` lights up the eyes. */
export function createWolfFigure(parent: THREE.Object3D, fur: THREE.Material, glow: THREE.Material) {
  const pelt = (slices: [y: number, z: number, w: number, h: number, color?: string][], sides = 14) =>
    groom(loft(slices.map(([y, z, w, h, color = coat]): Slice => ({ at: [0, y, z], w, h, color })), sides, 4), under, .05);
  const sides = [-1, 1] as const;

  const root = joint(parent);
  const body = joint(root);
  const trunk = [pelt([[.66, -.53, .03, .04], [.665, -.48, .1, .12], [.66, -.36, .142, .165], [.665, -.16, .128, .145], [.64, .06, .155, .185], [.62, .26, .162, .215], [.645, .42, .125, .175], [.67, .51, .04, .07]], 18)];
  // Longer hair lies along the back, in three overlapping rows, and hangs under the belly.
  for (let i = 0; i < 30; i++) {
    const t = i / 29;
    const [row, z] = [i % 3 - 1, .43 - t * .8];
    const x = row * .034;
    const top = .795 + Math.sin(t * Math.PI) * .014 - Math.abs(row) * .012;
    trunk.push(strand([[x, top - .012, z], [x * 1.2, top + .02, z - .06], [x * 1.45, top + .012, z - .14], [x * 1.5, top - .012, z - .21]], .03, i % 2 ? coat : ruff, .42));
  }
  for (let i = 0; i < 12; i++) {
    const [x, z] = [(i % 3 - 1) * .05, .38 - i * .05];
    const belly = .412 + Math.max(0, .24 - z) * .27 + Math.abs(x) * .3;
    trunk.push(strand([[x, belly + .03, z], [x * 1.05, belly - .008, z - .05], [x * .9, belly - .018, z - .12], [x * .8, belly - .004, z - .17]], .03, i % 2 ? coat : ruff, .4));
  }
  wear(body, trunk, fur);

  const neck = joint(body, 0, .71, .38);
  const collar = [pelt([[-.09, -.18, .02, .03], [-.07, -.13, .09, .12], [-.01, -.04, .138, .178], [.06, .08, .118, .15], [.12, .18, .092, .112], [.14, .235, .045, .055]], 16)];
  // The ruff stands off all round, in two rows.
  for (let i = 0; i < 26; i++) {
    const row = i % 2;
    const angle = i / 26 * Math.PI * 2;
    const [x, y] = [Math.sin(angle), Math.cos(angle)];
    const [wide, high, z] = row ? [.118, .148, .075] : [.093, .112, .165];
    const base = row ? .055 : .115;
    collar.push(strand([[x * wide * .8, base + y * high * .8, z + .02], [x * (wide + .028), base - .012 + y * (high + .026), z - .05], [x * (wide + .034), base - .04 + y * (high + .03), z - .145]], .034, i % 3 ? coat : ruff, .5));
  }
  wear(neck, collar, fur);

  const head = joint(neck, 0, .15, .2);
  const face = [
    pelt([[0, -.08, .045, .05], [.012, -.025, .083, .086], [.014, .045, .09, .088], [0, .115, .066, .066], [-.018, .175, .044, .046, "#1f2324"], [-.026, .265, .034, .036, "#1f2324"], [-.03, .33, .025, .026, "#1f2324"], [-.03, .35, .01, .012, black]], 16),
    ball(.017, black, [0, -.012, .347], [1.15, .8, .8]),
    ...[[.017, .3], [.02, .245]].flatMap(([x, z], i) => sides.map((side) => tint(new THREE.ConeGeometry(.006, .034 - i * .01, 6).rotateX(Math.PI).translate(side * x, -.066 + i * .004, z), bone))),
  ];
  for (const side of sides) {
    face.push(
      // A heavy brow drawn down to the nose, and a cheek full of hair.
      strand([[side * .076, .064, .05], [side * .061, .064, .093], [side * .03, .044, .137]], .017, "#262b2c", .7),
      ...[0, 1, 2, 3].map((i) => strand([[side * .06, .02 - i * .022, .04], [side * (.108 - i * .006), .006 - i * .03, -.01], [side * (.112 - i * .01), -.012 - i * .034, -.075]], .026, i % 2 ? ruff : coat, .5)),
      groom(loft([{ at: [side * .05, .06, -.02], w: .036, h: .02, color: coat }, { at: [side * .062, .12, -.024], w: .03, h: .014, color: coat }, { at: [side * .07, .165, -.022], w: .015, h: .008, color: coat }, { at: [side * .073, .192, -.018], w: .002, h: .002, color: coat }], 10, 3), under),
      tint(new THREE.SphereGeometry(1, 8, 6).scale(.018, .045, .005).translate(side * .063, .118, -.009), "#54484a"),
    );
  }
  wear(head, face, fur);
  wear(head, sides.map((side) => new THREE.SphereGeometry(1, 10, 8).scale(.02, .0115, .011).rotateZ(side * .42).rotateY(side * .72).translate(side * .053, .037, .117)), glow, false);

  const jaw = joint(head, 0, -.032, .06);
  wear(jaw, [
    groom(loft([{ at: [0, -.004, -.03], w: .05, h: .03, color: coat }, { at: [0, -.022, .07], w: .036, h: .02, color: under }, { at: [0, -.03, .17], w: .025, h: .014, color: under }, { at: [0, -.03, .255], w: .014, h: .009, color: coat }], 12, 3), under),
    ball(1, "#6b2a2c", [0, -.012, .13], [.018, .006, .09]),
    ...sides.map((side) => tint(new THREE.ConeGeometry(.0055, .028, 6).translate(side * .014, -.008, .235), bone)),
  ], fur);

  const tail = joint(body, 0, .7, -.5);
  wear(tail, [
    groom(loft(([[.0, .05, .034], [-.02, -.05, .046], [-.1, -.16, .066], [-.24, -.245, .076], [-.39, -.285, .056], [-.5, -.28, .006]] as const).map(([y, z, w]) => ({ at: [0, y, z], w, color: coat }) as Slice), 12, 4), under),
    ...Array.from({ length: 9 }, (_, i) => {
      const [x, z] = [Math.sin(i * 2.3) * .05, Math.cos(i * 2.3) * .045];
      const y = -.1 - i % 3 * .1;
      return strand([[x * .6, y, -.17 + z * .5 - i % 3 * .035], [x * 1.25, y - .09, -.23 + z - i % 3 * .03], [x * .55, y - .22, -.275 + z * .4 - i % 3 * .008]], .034, i % 2 ? coat : ruff, .5);
    }),
  ], fur);

  const limbs = sides.flatMap((side) => (["front", "hind"] as const).map((end) => {
    const front = end === "front";
    const { at: [x, y, z], thigh } = legs[end];
    const hip = joint(root, side * x, y, z);
    const knee = joint(hip, 0, -thigh, 0);
    wear(hip, [front
      ? pelt([[.16, .02, .008, .02], [.09, .012, .05, .098], [-.05, 0, .055, .082], [-.17, -.008, .038, .05], [-.25, -.004, .032, .039], [-.28, -.002, .012, .015]], 12)
      : pelt([[.13, -.01, .008, .02], [.075, .005, .056, .112], [-.05, .035, .07, .122], [-.18, .035, .044, .064], [-.26, .008, .034, .044], [-.29, .004, .012, .015]], 12)], fur);
    const paw = front ? .012 : -.045;
    const sole = -(y - thigh);
    wear(knee, [
      front
        ? pelt([[.035, -.004, .012, .015], [.01, -.003, .032, .039], [-.1, .004, .026, .031], [-.23, .01, .024, .028], [-.3, .012, .029, .034], [-.33, .014, .012, .015]], 11)
        : pelt([[.035, .012, .012, .015], [.01, .006, .034, .045], [-.09, -.062, .026, .036], [-.16, -.084, .026, .031], [-.27, -.066, .023, .027], [-.33, -.05, .029, .033], [-.355, -.046, .012, .014]], 11),
      groom(loft([{ at: [0, sole + .036, paw - .062], w: .01, h: .008, color: coat }, { at: [0, sole + .028, paw - .036], w: .03, h: .023, color: coat }, { at: [0, sole + .026, paw + .015], w: .043, h: .026, color: coat }, { at: [0, sole + .02, paw + .062], w: .034, h: .019, color: coat }], 11, 3), under),
      ...[-1.5, -.5, .5, 1.5].flatMap((toe) => [
        ball(1, coat, [toe * .019, sole + .017, paw + .073 - Math.abs(toe) * .007], [.0115, .0145, .02]),
        tint(new THREE.ConeGeometry(.0045, .022, 5).rotateX(1.9).translate(toe * .019, sole + .011, paw + .098 - Math.abs(toe) * .007), black),
      ]),
    ], fur);
    return { hip, knee, front };
  }));

  return { root, body, neck, head, jaw, tail, limbs, stride: 0, trot: 0, howl: 0, watch: 0 };
}

/** One moment of a wolf: how fast it trots, whether it howls, and whether somebody has come too close. */
export function poseWolf(wolf: WolfFigure, { speed, howls, wary }: { speed: number; howls: boolean; wary: boolean }, time: number, dt: number) {
  const soon = Math.min(1, dt * 3.2);
  wolf.howl += (Number(howls) - wolf.howl) * soon * .7;
  wolf.watch += (Number(wary) - wolf.watch) * soon;
  wolf.trot += (Math.min(1, speed * 2) - wolf.trot) * Math.min(1, dt * 8);
  wolf.stride += dt * speed * 5.6;
  const { body, neck, head, jaw, tail, limbs, stride, trot, howl, watch } = wolf;
  const breath = Math.sin(time * 1.9);
  body.position.y = Math.abs(Math.sin(stride)) * .022 * trot - watch * .045 + breath * .003;
  body.rotation.z = Math.sin(stride) * .02 * trot;
  // To howl the whole front goes up, to threaten it goes down while the eyes stay on you.
  neck.rotation.x = .12 * trot - howl * .85 + watch * .42 + Math.sin(stride * 2) * .03 * trot;
  head.rotation.set(-howl * .62 - watch * .3 - .06 * trot + breath * .012, Math.sin(time * .5) * .22 * (1 - trot) * (1 - howl) * (1 - watch), 0);
  jaw.rotation.x = howl * (.42 + Math.sin(time * 9) * .025) + watch * (.13 + Math.max(0, Math.sin(time * 23)) * .03) + trot * .09;
  tail.rotation.set(.1 - trot * .32 + watch * .3, 0, Math.sin(time * 1.7) * .12 + Math.sin(stride) * .09 * trot);
  limbs.forEach(({ hip, knee, front }, i) => {
    // Paws that lie across from each other move together.
    const phase = stride + (i === 0 || i === 3 ? 0 : Math.PI);
    const lift = Math.max(0, Math.cos(phase)) * trot;
    hip.rotation.x = -Math.sin(phase) * .46 * trot - (front ? lift * .16 : 0) - (front ? 1 : -1) * watch * .1;
    knee.rotation.x = (front ? lift * .95 : -lift * .55) + (front ? watch * .14 : 0);
  });
}
