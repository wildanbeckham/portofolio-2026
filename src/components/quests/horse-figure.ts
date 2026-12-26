import * as THREE from "three";
import { ball, groom, joint, loft, strand, tint, wear, type Slice } from "@/components/quests/shapes";

/** What tells one horse from another. */
export type Coat = {
  body: string;
  /** Belly and the inside of the legs. */
  under: string;
  mane: string;
  muzzle: string;
  /** From the knees down. */
  shins: string;
  hoof: string;
  /** A white mark on the face, and how many white socks he wears. */
  blaze?: boolean;
  socks?: number;
  /** Saddle, blanket and halter: somebody is missing him. */
  saddled?: boolean;
};
export type HorseFigure = ReturnType<typeof createHorseFigure>;

const leather = "#5b3420";
const brass = "#d3a24a";
/** Back to chest: height, place, half width, half height. The blanket is cut from the same pattern. */
const trunk = [
  [1.17, -.93, .05, .07], [1.17, -.885, .19, .2], [1.18, -.74, .3, .31], [1.165, -.5, .335, .345], [1.12, -.22, .325, .325],
  [1.08, .08, .345, .35], [1.1, .36, .33, .365], [1.14, .58, .285, .36], [1.15, .76, .205, .29], [1.13, .87, .09, .15],
] as const;

/** Half width and half height of the trunk at any point along it. */
function girth(z: number) {
  const at = Math.max(1, trunk.findIndex((slice) => slice[1] >= z));
  const [a, b] = [trunk[at - 1], trunk[at]];
  const t = THREE.MathUtils.smoothstep(z, a[1], b[1]);
  return { y: THREE.MathUtils.lerp(a[0], b[0], t), w: THREE.MathUtils.lerp(a[2], b[2], t), h: THREE.MathUtils.lerp(a[3], b[3], t) };
}
/** Something that lies on the horse's back and hangs down both sides. */
function blanket(from: number, to: number, hem: number, lift: number, color: string, border: string) {
  const [columns, rows] = [44, 14];
  const geometry = new THREE.PlaneGeometry(1, 1, columns, rows);
  const { position } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  const [cloth, edge] = [new THREE.Color(color), new THREE.Color(border)];
  for (let i = 0; i < position.count; i++) {
    const u = i % (columns + 1) / columns * 2 - 1;
    const v = Math.floor(i / (columns + 1)) / rows;
    const z = from + (to - from) * v;
    const { y, w, h } = girth(z);
    const along = Math.abs(u) / .55;
    let [x, top] = [0, 0];
    if (along < 1) { const angle = along * 1.5; x = Math.sin(angle) * (w + lift); top = y + Math.cos(angle) * (h + lift); }
    else {
      // Past the widest point the cloth lets go and falls in soft folds.
      const drop = (along - 1) / (1 / .55 - 1);
      const start = y + Math.cos(1.5) * (h + lift);
      x = Math.sin(1.5) * (w + lift) + drop * .035 + Math.sin(z * 26) * .018 * drop;
      top = start + (hem - start) * drop;
    }
    position.setXYZ(i, Math.sign(u) * x, top, z);
    const rim = Math.abs(u) > .93 || v < .07 || v > .93;
    const tone = rim ? edge : cloth;
    const light = rim ? 1 : .92 + Math.sin(z * 26) * .07 * Math.min(1, along);
    colors.set([tone.r * light, tone.g * light, tone.b * light], i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
/** A band that follows the trunk all the way round. */
function strap(z: number, lift: number, width: number, color: string) {
  const { y, w, h } = girth(z);
  const path = new THREE.CatmullRomCurve3(Array.from({ length: 20 }, (_, i) => {
    const angle = i / 20 * Math.PI * 2;
    return new THREE.Vector3(Math.sin(angle) * (w + lift), y + Math.cos(angle) * (h + lift), z);
  }), true);
  return tint(new THREE.TubeGeometry(path, 48, width, 6, true), color);
}

/** A horse grown from soft slices, with joints where a horse bends: neck, poll, tail, shoulders and knees. */
export function createHorseFigure(parent: THREE.Object3D, skin: THREE.Material, coat: Coat) {
  const dapple = coat.saddled ? .05 : .03;
  const flesh = (geometry: THREE.BufferGeometry) => groom(geometry, coat.under, dapple);
  const root = joint(parent);
  const body = joint(root);

  const trunkParts = [flesh(loft(trunk.map(([y, z, w, h]) => ({ at: [0, y, z], w, h, color: coat.body })), 20, 4))];
  for (const side of [-1, 1]) trunkParts.push(
    // Haunch and shoulder.
    flesh(ball(1, coat.body, [side * .155, 1.08, -.6], [.17, .31, .27])),
    flesh(ball(1, coat.body, [side * .135, 1.03, .5], [.15, .3, .2])),
  );
  if (coat.saddled) {
    const seat = loft([{ at: [0, 1.53, -.3], w: .15, h: .03, color: leather }, { at: [0, 1.5, -.2], w: .19, h: .045, color: "#6d4229" }, { at: [0, 1.475, -.02], w: .155, h: .05, color: "#7a4c30" }, { at: [0, 1.5, .13], w: .11, h: .05, color: "#6d4229" }, { at: [0, 1.56, .2], w: .055, h: .05, color: leather }], 14, 4);
    trunkParts.push(blanket(-.62, .4, .8, .022, "#a02c28", "#d9ae52"), blanket(-.36, .22, 1.08, .05, leather, "#4a2917"), seat, strap(.1, .03, .018, "#4a2917"));
    trunkParts.push(tint(new THREE.TorusGeometry(.17, .026, 8, 18, Math.PI).scale(1, .75, 1).rotateX(-.35).translate(0, 1.47, -.3), leather));
    for (const side of [-1, 1]) trunkParts.push(
      strand([[side * .37, 1.2, -.02], [side * .42, 1.02, 0], [side * .425, .86, .01]], .012, "#4a2917", 1),
      tint(new THREE.TorusGeometry(.052, .011, 6, 16).scale(.9, 1, 1).rotateY(Math.PI / 2).translate(side * .43, .81, .01), brass),
    );
  }
  wear(body, trunkParts, skin);

  const neck = joint(body, 0, 1.25, .68);
  const neckParts = [flesh(loft([
    // Ends in a small round cap close to the joint, so nothing sticks out when he bends down.
    { at: [0, -.15, -.17], w: .08, h: .12 }, { at: [0, -.11, -.13], w: .155, h: .235 }, { at: [0, -.01, -.05], w: .182, h: .315 }, { at: [0, .21, .11], w: .14, h: .25 }, { at: [0, .42, .235], w: .107, h: .186 }, { at: [0, .6, .33], w: .09, h: .146 }, { at: [0, .69, .372], w: .052, h: .086 },
  ].map((slice) => ({ ...slice, color: coat.body }) as Slice), 18, 4))];
  // The mane falls to both sides from the crest, longest where the neck is widest.
  const [darker, lighter] = [new THREE.Color(coat.mane).multiplyScalar(.82).getStyle(), new THREE.Color(coat.mane).lerp(new THREE.Color("#ffffff"), .12).getStyle()];
  const maneTones = [coat.mane, darker, lighter];
  neckParts.push(loft([{ at: [0, .09, -.37], w: .02, h: .03 }, { at: [0, .2, -.27], w: .034, h: .05 }, { at: [0, .37, -.1], w: .036, h: .052 }, { at: [0, .54, .07], w: .034, h: .05 }, { at: [0, .69, .2], w: .03, h: .045 }, { at: [0, .75, .27], w: .014, h: .02 }].map((slice) => ({ ...slice, color: coat.mane }) as Slice), 9, 4));
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const side = i % 5 < 3 ? 1 : -1;
    const [y, z] = [.13 + t * .57, -.335 + t * .55];
    const long = (side > 0 ? .33 : .25) - t * .1 + (i % 4) * .025;
    const wide = .165 - t * .072;
    neckParts.push(strand([[0, y + .02, z + .012], [side * .042, y + .028, z + .004], [side * wide * .8, y - .06, z + .035], [side * (wide + .025), y - long * .55, z + .075 + (i % 2) * .02], [side * (wide + .012), y - long, z + .125 + (i % 3) * .018]], .036, maneTones[i % 3], .5));
  }
  wear(neck, neckParts, skin);

  const head = joint(neck, 0, .64, .335);
  const face = flesh(loft([
    { at: [0, .045, -.075], w: .06, h: .085 }, { at: [0, .055, -.01], w: .088, h: .125 }, { at: [0, .035, .09], w: .1, h: .142 }, { at: [0, -.02, .2], w: .088, h: .12 },
    { at: [0, -.09, .32], w: .066, h: .09 }, { at: [0, -.15, .42], w: .058, h: .074, color: coat.muzzle }, { at: [0, -.195, .495], w: .06, h: .07, color: coat.muzzle }, { at: [0, -.225, .545], w: .034, h: .042, color: coat.muzzle },
  ].map((slice) => ({ color: coat.body, ...slice }) as Slice), 16, 4));
  const headParts = [face];
  for (const side of [-1, 1]) {
    headParts.push(
      flesh(ball(1, coat.body, [side * .042, -.035, .085], [.058, .1, .1])),
      ball(.029, "#17110d", [side * .083, .05, .15], [.7, 1, 1.12]),
      ball(.007, "#ffffff", [side * .102, .061, .163]),
      // A heavy lid makes the eye gentle.
      tint(new THREE.SphereGeometry(.034, 12, 6, 0, Math.PI * 2, 0, Math.PI * .4).rotateZ(side * -.5).translate(side * .082, .055, .15), coat.under),
      ball(.013, new THREE.Color(coat.muzzle).multiplyScalar(.35).getStyle(), [side * .046, -.168, .515], [.6, 1, 1.2]),
      loft([{ at: [side * .05, .13, -.01], w: .034, h: .024, color: coat.body }, { at: [side * .062, .195, .002], w: .036, h: .02, color: coat.body }, { at: [side * .06, .255, .02], w: .022, h: .012, color: coat.body }, { at: [side * .052, .295, .034], w: .004, h: .004, color: coat.muzzle }], 9, 3),
      tint(new THREE.SphereGeometry(1, 8, 6).scale(.019, .05, .007).translate(side * .062, .2, .022), "#a98176"),
    );
  }
  for (let i = 0; i < 4; i++) headParts.push(strand([[(i - 1.5) * .02, .16, -.04], [(i - 1.5) * .024, .185, .02], [(i - 1.5) * .022, .14, .11], [(i - 1.5) * .017, .06 - (i % 2) * .03, .185]], .023, maneTones[i % 3], .5));
  if (coat.blaze) headParts.push(loft([{ at: [0, .175, .08], w: .012, h: .004 }, { at: [0, .106, .2], w: .026, h: .006 }, { at: [0, .003, .32], w: .02, h: .006 }, { at: [0, -.078, .415], w: .016, h: .005 }].map((slice) => ({ ...slice, color: "#efe7d8" }) as Slice), 8, 3));
  if (coat.saddled) headParts.push(
    tint(new THREE.TorusGeometry(.1, .0085, 6, 26).scale(.8, 1.06, 1).rotateX(.55).translate(0, -.075, .3), leather),
    tint(new THREE.TorusGeometry(.142, .0085, 6, 26).scale(.76, 1.02, 1).rotateX(-.28).translate(0, .035, .012), leather),
    ...[-1, 1].flatMap((side) => [strand([[side * .103, .02, .02], [side * .108, -.03, .15], [side * .078, -.075, .3]], .0085, leather, 1), ball(.015, brass, [side * .08, -.075, .3])]),
    tint(new THREE.TorusGeometry(.026, .007, 6, 16).rotateY(Math.PI / 2).translate(0, -.196, .26), brass),
  );
  wear(head, headParts, skin);

  const tail = joint(body, 0, 1.3, -.88);
  wear(tail, [
    loft([{ at: [0, -.02, .05], w: .05 }, { at: [0, .01, -.05], w: .052 }, { at: [0, -.12, -.17], w: .068 }, { at: [0, -.4, -.23], w: .088, h: .07 }, { at: [0, -.7, -.21], w: .07, h: .055 }, { at: [0, -.9, -.15], w: .012 }].map((slice) => ({ ...slice, color: coat.mane }) as Slice), 12, 4),
    ...Array.from({ length: 7 }, (_, i) => {
      const angle = i * 2.4;
      const [x, z] = [Math.cos(angle) * .055, Math.sin(angle) * .045];
      return strand([[x * .5, -.04, -.1], [x, -.25, -.2 + z], [x * 1.35, -.52, -.235 + z], [x * 1.1, -.78 - (i % 3) * .05, -.2 + z], [x * .7, -.95 - (i % 3) * .05, -.13 + z]], .034, maneTones[i % 3], .7);
    }),
  ], skin);

  const legs = [-1, 1].flatMap((side) => [true, false].map((front, back) => {
    const white = (coat.socks ?? 0) > (side + 1) + back;
    const [shin, low] = [white ? "#ece5d6" : coat.shins, coat.hoof];
    const hip = joint(root, side * .165, .9, front ? .5 : -.6);
    const knee = joint(hip, 0, front ? -.4 : -.42, front ? 0 : -.1);
    wear(hip, [flesh(loft((front
      ? [{ at: [0, .1, 0], w: .1, h: .15 }, { at: [0, -.08, .005], w: .084, h: .112 }, { at: [0, -.24, .008], w: .06, h: .072 }, { at: [0, -.36, .006], w: .055, h: .06, color: shin }, { at: [0, -.42, 0], w: .046, h: .05, color: shin }]
      : [{ at: [0, .14, .01], w: .11, h: .2 }, { at: [0, -.06, .035], w: .098, h: .152 }, { at: [0, -.23, -.02], w: .064, h: .088 }, { at: [0, -.36, -.085], w: .046, h: .056, color: shin }, { at: [0, -.43, -.1], w: .042, h: .05, color: shin }]
    ).map((slice) => ({ color: coat.body, ...slice }) as Slice), 12, 4))], skin);
    const forward = front ? 0 : .04;
    wear(knee, [
      loft(([
        { at: [0, .03, front ? .004 : -.012], w: .05, h: .055 }, { at: [0, -.05, 0], w: .042, h: .048 }, { at: [0, -.16, forward * .5], w: .033, h: .04 }, { at: [0, -.28, forward], w: .034, h: .042 },
        { at: [0, -.34, forward + .002], w: .043, h: .05 }, { at: [0, -.39, forward + .026], w: .037, h: .042 }, { at: [0, -.42, forward + .045], w: .043, h: .05 },
      ] as Slice[]).map((slice) => ({ ...slice, color: shin })), 11, 3),
      loft([{ at: [0, -.4, forward + .034], w: .048, h: .054, color: low }, { at: [0, front ? -.497 : -.477, forward + .066], w: .062, h: .072, color: low }], 12, 2),
    ], skin);
    return { hip, knee, front };
  }));

  return {
    root, body, neck, head, tail, legs,
    /** The ring under his chin, where a rope ties on. */
    ring: (out: THREE.Vector3) => head.localToWorld(out.set(0, -.21, .26)),
  };
}

/**
 * Bend a horse for a moment of his day. `stride` counts along with the ground he covers, so his
 * feet stay put while they carry him; the gait turns from an amble into a trot with his speed.
 */
export function poseHorse(horse: HorseFigure & { stride: number }, sway: number, dt: number, speed: number, neck: number) {
  const moving = THREE.MathUtils.clamp(speed * 3, 0, 1);
  const trot = THREE.MathUtils.smoothstep(speed, 1.4, 3);
  const swing = (.34 + trot * .24) * moving;
  horse.stride += dt * 1.745 * speed / Math.sin(.34 + trot * .24);
  horse.neck.rotation.x += (neck - horse.neck.rotation.x) * Math.min(1, dt * 2.5);
  const nod = Math.sin(horse.stride * 2) * .035 * moving;
  // The head hangs a little freer than the neck that carries it.
  horse.head.rotation.x = -horse.neck.rotation.x * .22 + nod;
  horse.head.rotation.y = Math.sin(sway * .43) * .12 * (1 - moving);
  horse.tail.rotation.set(-Math.min(.6, speed * .13) - .04, 0, Math.sin(sway * 2.4) * (.12 + .1 * Math.max(0, Math.sin(sway * .7))));
  horse.body.position.y = Math.abs(Math.sin(horse.stride)) * (.012 + trot * .045) * moving;
  horse.body.rotation.z = Math.sin(horse.stride) * .018 * moving;
  horse.legs.forEach(({ hip, knee, front }, i) => {
    // Hind foot first, the front one a quarter later; in a trot they pair up across.
    const phase = horse.stride + (i > 1 ? Math.PI : 0) + (front ? Math.PI * (.5 + trot * .5) : 0);
    const lift = Math.max(0, Math.cos(phase)) * moving;
    hip.rotation.x = -Math.sin(phase) * swing - (front ? lift * .12 : 0);
    knee.rotation.x = front ? lift * (.7 + trot * .5) : -lift * (.3 + trot * .25) + Math.max(0, -Math.cos(phase)) * .05 * moving;
  });
}
