import * as THREE from "three";
import { limb, v } from "@/components/world-kit";
import { join, loft, tint, type Slice } from "@/components/quests/shapes";

/** Feathers, and everything that is not covered by them. */
export type Plumage = { body: string; under: string; neck: string; tail: string; comb: string; legs: string; beak: string; lobe: string };
export const plumages = {
  /** White as a plate. */
  white: { body: "#f1ebdd", under: "#cfc4b0", neck: "#fbf7ec", tail: "#e3dac6", comb: "#cf2f22", legs: "#dfa53c", beak: "#e2a848", lobe: "#f6efe0" },
  red: { body: "#a5532a", under: "#7a3b20", neck: "#cf7c33", tail: "#2f2523", comb: "#cc2c20", legs: "#d79a3a", beak: "#c98d42", lobe: "#e8d8c0" },
  /** An ayam cemani: black all over, comb and toes included. */
  black: { body: "#15151b", under: "#0d0d11", neck: "#181822", tail: "#101822", comb: "#1b1519", legs: "#1a181d", beak: "#1d1b20", lobe: "#1c1a20" },
} as const satisfies Record<string, Plumage>;

/** Where the hips are, and how far she sinks when she sits. */
const hips = .235;
const sunk = .165;
/** From the feet to where the next one could sit, once she sits herself. */
export const henSeat = .27;

export type Hen = ReturnType<typeof createHen>;

/** A plump little hen, about knee high. +z is ahead, her feet stand on y = 0. */
export function createHen(parent: THREE.Object3D, material: THREE.Material, plumage: Plumage) {
  const root = new THREE.Group();
  root.name = "hen";
  const body = new THREE.Group();
  body.position.y = hips;
  root.add(body);
  parent.add(root);
  const part = (geometry: THREE.BufferGeometry, to: THREE.Object3D) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    to.add(mesh);
    return mesh;
  };
  const { body: coat, under, neck: hackle, tail, comb, legs: scales, beak, lobe } = plumage;
  /** Rows of feathers, and shade where the light does not reach. */
  const feathered = (x: number, y: number, z: number) => (.9 + .1 * Math.sin(z * 118 + Math.sin(x * 62) * 1.7 + y * 40)) * (.8 + .26 * THREE.MathUtils.smoothstep(y, -.1, .12));
  const painted = (geometry: THREE.BufferGeometry) => {
    const { position, color } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const light = feathered(position.getX(i), position.getY(i), position.getZ(i));
      color.setXYZ(i, color.getX(i) * light, color.getY(i) * light, color.getZ(i) * light);
    }
    return geometry;
  };
  const down = (at: Slice["at"], w: number, h: number, color = coat): Slice => ({ at, w, h, color });

  // Seen from the side she is a boat: the tail up, the breast forward.
  const hull = loft([down([0, .135, -.235], .014, .02, tail), down([0, .115, -.19], .052, .066), down([0, .06, -.11], .104, .108), down([0, .03, -.01], .13, .13), down([0, .035, .085], .12, .126), down([0, .07, .155], .076, .094, hackle), down([0, .1, .188], .02, .03, hackle)], 16, 4);
  // Fluff between the legs.
  const fluff = tint(new THREE.SphereGeometry(.098, 14, 10).scale(.95, .8, 1.15).translate(0, -.035, -.035), under);
  const fan = [-3, -2, -1, 0, 1, 2, 3].map((i) => tint(
    new THREE.SphereGeometry(1, 9, 7).scale(.026, .098 - Math.abs(i) * .006, .009).translate(0, .078, 0).rotateZ(i * -.17).rotateX(-.72 - Math.abs(i) * .05).translate(i * .009, .118, -.178),
    tail, (_x, y) => .72 + y * 1.7));
  part(painted(join([hull, fluff, ...fan])), body);

  const throat = new THREE.Group();
  throat.position.set(0, .1, .115);
  body.add(throat);
  // The hackle lies over her shoulders like a small cape.
  const collar = painted(loft([down([0, -.066, -.03], .098, .086, hackle), down([0, -.006, .004], .076, .072, hackle), down([0, .07, .034], .05, .051, hackle), down([0, .125, .044], .038, .041, hackle), down([0, .158, .056], .037, .038, hackle), down([0, .168, .083], .026, .027, hackle), down([0, .164, .1], .008, .008, hackle)], 14, 4));
  const crest = [0, 1, 2, 3, 4].map((i) => tint(new THREE.SphereGeometry([.012, .017, .019, .016, .011][i], 8, 6).scale(.42, 1.5, .95).translate(0, .199 - Math.abs(i - 1.7) * .005, .086 - i * .016), comb));
  const face = [-1, 1].flatMap((side) => [
    tint(new THREE.SphereGeometry(.0125, 8, 6).scale(.5, 1.75, .9).translate(side * .011, .132, .094), comb),
    tint(new THREE.SphereGeometry(.014, 8, 6).scale(.4, 1, 1).translate(side * .034, .163, .073), comb),
    tint(new THREE.SphereGeometry(.009, 7, 5).scale(.45, 1.3, 1).translate(side * .036, .148, .058), lobe),
    tint(new THREE.SphereGeometry(.0078, 8, 6).translate(side * .0345, .17, .077), "#120d0b"),
    tint(new THREE.SphereGeometry(.0024, 5, 4).translate(side * .041, .1735, .0805), "#ffffff"),
  ]);
  const bill = join([
    tint(new THREE.ConeGeometry(.0125, .042, 8).scale(.85, 1, 1.1).rotateX(Math.PI / 2 + .22).translate(0, .16, .118), beak),
    tint(new THREE.ConeGeometry(.009, .027, 7).rotateX(Math.PI / 2 + .1).translate(0, .15, .108), beak, () => .8),
  ]);
  part(join([collar, ...crest, ...face, bill]), throat);

  const wings = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * .104, .088, .075);
    body.add(shoulder);
    // Three layers of feathers, each a little longer than the one above.
    const blade = part(painted(join([
      loft([down([-side * .012, .006, -.262], .002, .008, under), down([0, -.012, -.21], .007, .034, under), down([side * .01, -.022, -.13], .015, .058), down([side * .012, -.012, -.05], .02, .062), down([0, .012, .02], .01, .02)], 12, 4),
      loft([down([side * .004, .002, -.165], .002, .01), down([side * .018, -.008, -.12], .009, .038), down([side * .022, -.002, -.05], .014, .048), down([side * .01, .014, .012], .01, .016, hackle)], 11, 4),
    ])), shoulder);
    return { shoulder, blade, side };
  });
  const legs = [-1, 1].map((side) => {
    const hip = new THREE.Group();
    hip.position.set(side * .048, hips - .035, .004);
    root.add(hip);
    const foot = v(0, -hips + .043, .006);
    const toe = (angle: number, length: number) => limb(foot.clone(), v(Math.sin(angle) * length, foot.y - .005, foot.z + Math.cos(angle) * length), .0088, .0045, 6);
    part(join([
      tint(new THREE.SphereGeometry(.044, 10, 8).scale(.9, 1.35, 1.05).translate(0, -.012, -.002), under),
      ...[limb(v(0, -.05, -.006), foot, .0105, .0095, 7), toe(0, .062), toe(.62, .054), toe(-.62, .054), toe(Math.PI, .032)].map((bone) => tint(bone.toNonIndexed(), scales)),
    ]), hip);
    return hip;
  });
  return { root, body, throat, wings, legs, stride: 0, step: 0 };
}

export type HenPose = {
  /** Units per second over the ground. */
  speed: number;
  /** 0 upright, 1 with the beak on the ground. */
  peck: number;
  /** 0 on her feet, 1 sitting. */
  sit: number;
  /** 0 wings folded, 1 beating wildly. */
  flap: number;
  /** Where the head turns, in radians. */
  look: number;
  /** 0 calm, 1 out of breath. */
  pant: number;
};
/** Put her into a pose. The legs keep time with the ground, and like every hen she holds her head still between two steps. */
export function poseHen(hen: Hen, { speed, peck, sit, flap, look, pant }: HenPose, time: number, dt: number) {
  hen.stride += dt * (speed > 2 ? 9 + speed * 3.4 : speed * 15);
  hen.step += (Math.min(1, speed * 2.4) - hen.step) * Math.min(1, dt * 12);
  const { body, throat, wings, legs, stride, step } = hen;
  const runs = THREE.MathUtils.smoothstep(speed, 1.2, 3);
  const swing = Math.sin(stride) * step;
  body.position.y = hips - sunk * sit + Math.abs(Math.cos(stride)) * .012 * step * (1 + runs) + pant * Math.sin(time * 13) * .003;
  body.rotation.set(peck * .62 - runs * .16 + pant * .06, 0, Math.sin(stride) * .05 * step * (1 - runs * .5));
  // Forward in one jerk, then still while the body catches up.
  const beat = ((stride / Math.PI) % 1 + 1) % 1;
  const jerk = (beat < .3 ? beat / .3 : 1 - (beat - .3) / .7) * step * (1 - runs);
  throat.position.set(0, .1 - peck * .02, .115 + jerk * .034 - .014 * step);
  throat.rotation.set(peck * 1.62 + jerk * .1 + runs * .42 - pant * .28 + (1 - peck) * sit * -.06, look * (1 - peck * .8), 0, "YXZ");
  const open = Math.min(1, flap * 1.6);
  const stroke = Math.sin(time * 31) * flap;
  for (const { shoulder, blade, side } of wings) {
    blade.rotation.z = side * open * 1.35;
    shoulder.rotation.set(0, -side * open * 1.3, side * (stroke * .95 + open * .12), "ZYX");
  }
  legs.forEach((leg, index) => {
    leg.visible = sit < .9;
    leg.position.y = hips - .035 - sit * .1;
    leg.scale.y = 1 - sit * .55;
    // In the air they simply dangle.
    leg.rotation.x = (index ? 1 : -1) * swing * (.55 + runs * .35) + (flap > .5 && speed < .1 ? .5 + (index ? 1 : -1) * Math.sin(time * 17) * .3 : 0);
  });
}
