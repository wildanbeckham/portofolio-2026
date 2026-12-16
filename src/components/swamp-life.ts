import * as THREE from "three";
import { landAt } from "@/components/swamp";

type Point = { x: number; z: number };
type Toolkit = {
  scene: THREE.Scene;
  mesh: (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D) => THREE.Mesh;
  box: (w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D) => THREE.Mesh;
  material: (color: string, roughness?: number) => THREE.MeshStandardMaterial;
  glow: (color: string) => THREE.MeshBasicMaterial;
  /** Free ground for wanderers: land, trees and buildings, but not other creatures. */
  isFree: (x: number, z: number) => boolean;
  /** Where the player can be teleported; residents keep away from these. */
  landings: Point[];
};

export const castleSpot = { x: 7.5, z: -14 };

/** The fisherman sits where the bank of the western pond meets dry land. */
export const fisherSpot = (() => {
  const z = 5;
  let x = -10;
  while (landAt(x, z) < .4 && x < -2) x += .05;
  return { x, z };
})();

const activities = ["walk", "stare", "haunt", "walk", "altar", "beckon", "crumble"] as const;
type Activity = typeof activities[number] | "worship";

export function createLife({ scene, mesh, box, material, glow, isFree, landings }: Toolkit) {
  const shroud = material("#2b302d");
  const moss = material("#46543a");
  const purple = material("#3f3548");
  const rust = material("#5b3f30");
  const fur = material("#1e2323");
  const bone = material("#c9c6ae");
  const wood = material("#4b3c2b");
  const mudStone = material("#4d554a");
  const straw = material("#82704a");
  for (const cloth of [shroud, moss, purple, rust, straw]) cloth.side = THREE.DoubleSide;
  const voidBlack = glow("#050807");
  const eyeGreen = glow("#8dffc9");
  const eyeAmber = glow("#ffb347");
  const eyeRed = glow("#ff5a3c");
  const flame = glow("#ffc06b");

  function robe(radius: number, height: number, cloth: THREE.Material, parent: THREE.Object3D, y = .06) {
    const geometry = new THREE.CylinderGeometry(radius * .42, radius, height, 11, 2, true);
    const position = geometry.attributes.position;
    // Pull alternate hem points up and out for a torn edge.
    for (let i = 0; i < position.count; i++) if (position.getY(i) < -height * .4) {
      const tear = i % 11 % 3;
      position.setY(i, position.getY(i) + tear * .07);
      position.setX(i, position.getX(i) * (1 + tear * .05));
    }
    return mesh(geometry, cloth, 0, y + height / 2, 0, parent);
  }
  function eyes(color: THREE.Material, y: number, z: number, parent: THREE.Object3D, gap = .1, size = .042) {
    for (const side of [-1, 1]) mesh(new THREE.SphereGeometry(size, 6, 4), color, side * gap, y, z, parent).castShadow = false;
  }
  function hood(cloth: THREE.Material, eye: THREE.Material, parent: THREE.Object3D) {
    mesh(new THREE.SphereGeometry(.33, 8, 6), cloth, 0, 0, 0, parent).scale.set(1, 1.12, 1);
    const peak = mesh(new THREE.ConeGeometry(.25, .5, 7), cloth, 0, .29, -.14, parent);
    peak.rotation.x = -.65;
    mesh(new THREE.SphereGeometry(.25, 8, 6), voidBlack, 0, -.02, .13, parent).castShadow = false;
    eyes(eye, .02, .36, parent);
  }
  function skull(parent: THREE.Object3D, eye: THREE.Material) {
    mesh(new THREE.DodecahedronGeometry(.25, 0), bone, 0, .04, 0, parent).scale.set(.95, 1, 1);
    box(.22, .15, .2, bone, 0, -.18, .1, parent);
    for (const side of [-1, 1]) mesh(new THREE.SphereGeometry(.072, 6, 5), voidBlack, side * .1, .04, .2, parent);
    eyes(eye, .04, .262, parent, .1, .026);
    for (let i = -1; i <= 1; i++) box(.014, .09, .01, voidBlack, i * .05, -.19, .203, parent);
  }
  /** Shoulder-pivoted arm so every resident shares the same gestures. */
  function arm(side: number, cloth: THREE.Material, parent: THREE.Object3D, shoulder = .98) {
    const group = new THREE.Group();
    group.position.set(side * .27, shoulder, 0);
    parent.add(group);
    mesh(new THREE.CylinderGeometry(.07, .13, .48, 6, 1, true), cloth, 0, -.22, 0, group);
    for (let i = -1; i <= 1; i++) mesh(new THREE.ConeGeometry(.018, .2, 4), bone, i * .04, -.52, .01, group).rotation.x = Math.PI;
    return group;
  }
  function hangLantern(parent: THREE.Object3D, y: number, z = 0) {
    mesh(new THREE.ConeGeometry(.14, .1, 4), shroud, 0, y + .16, z, parent);
    box(.13, .18, .13, flame, 0, y, z, parent).castShadow = false;
    box(.19, .04, .19, shroud, 0, y - .11, z, parent);
  }
  function branch(x: number, y: number, z: number, angle: number, length: number, mat: THREE.Material, parent: THREE.Object3D) {
    const twig = new THREE.Group();
    twig.position.set(x, y, z);
    twig.rotation.z = angle;
    parent.add(twig);
    mesh(new THREE.CylinderGeometry(.012, .035, length, 4), mat, 0, length / 2, 0, twig);
    for (const [at, turn] of [[.45, .8], [.75, -.7]]) {
      const tine = new THREE.Group();
      tine.position.y = length * at;
      tine.rotation.z = turn;
      twig.add(tine);
      mesh(new THREE.CylinderGeometry(.006, .02, length * .42, 4), mat, 0, length * .21, 0, tine);
    }
  }

  function resident(kind: string, cloth: THREE.Material) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    const head = new THREE.Group();
    root.name = kind;
    root.add(body);
    body.add(head);
    scene.add(root);
    head.position.y = 1.3;
    const arms = [-1, 1].map((side) => arm(side, cloth, body));
    return { root, body, head, arms };
  }

  // The contact guide: a ferryman of the swamp, with a lantern staff and a wide straw hat.
  const guide = resident("ferryman", shroud);
  robe(.58, 1.15, shroud, guide.body);
  mesh(new THREE.CylinderGeometry(.3, .42, .22, 9, 1, true), moss, 0, 1.08, 0, guide.body);
  hood(shroud, eyeGreen, guide.head);
  mesh(new THREE.ConeGeometry(.62, .34, 10, 1, true), straw, 0, .4, -.02, guide.head).rotation.x = .08;
  const staff = new THREE.Group();
  staff.position.set(-.52, 0, .2);
  guide.body.add(staff);
  mesh(new THREE.CylinderGeometry(.03, .045, 2.15, 6), wood, 0, 1.07, 0, staff);
  mesh(new THREE.TorusGeometry(.17, .022, 5, 12, Math.PI * 1.3), wood, 0, 2.2, .14, staff).rotation.y = -Math.PI / 2;
  hangLantern(staff, 1.95, .28);
  guide.arms[0].rotation.set(-.75, 0, -.35);
  guide.arms[1].name = "greeting-arm";
  // Contract scroll at the belt keeps the link to starting a project.
  mesh(new THREE.CylinderGeometry(.055, .055, .36, 7), bone, .16, .78, .36, guide.body).rotation.z = 1.2;

  const placements = [[-4.6, 2], [-7, -11], [5.4, 1.6], [0, 7.4], [13.4, -11.5]];
  const residents = placements.map(([x, z], index) => {
    const cloth = [shroud, purple, rust, mudStone, moss][index];
    const npc = resident(["wraith", "witch", "shaman", "golem", "plague-doctor"][index], cloth);
    const { body, head, arms } = npc;
    if (index === 0) {
      robe(.46, 1.1, cloth, body, .2);
      hood(cloth, eyeGreen, head);
    } else if (index === 1) {
      robe(.52, 1.02, cloth, body);
      head.position.set(0, 1.2, .12);
      mesh(new THREE.DodecahedronGeometry(.25, 0), moss, 0, 0, 0, head);
      const nose = mesh(new THREE.ConeGeometry(.05, .25, 5), moss, 0, -.03, .3, head);
      nose.rotation.x = Math.PI / 2 + .3;
      eyes(eyeAmber, .05, .23, head);
      mesh(new THREE.CylinderGeometry(.5, .53, .04, 9), cloth, 0, .17, -.02, head);
      mesh(new THREE.ConeGeometry(.28, .5, 7), cloth, 0, .42, -.04, head);
      mesh(new THREE.ConeGeometry(.15, .42, 6), cloth, .1, .74, -.08, head).rotation.z = -.6;
      mesh(new THREE.CylinderGeometry(.022, .035, 1.5, 5), wood, 0, -.35, .12, arms[0]).rotation.x = .1;
      mesh(new THREE.OctahedronGeometry(.11), eyeGreen, 0, .45, .2, arms[0]).castShadow = false;
    } else if (index === 2) {
      robe(.55, 1.05, cloth, body);
      for (let i = 0; i < 7; i++) mesh(new THREE.ConeGeometry(.13, .34, 4), fur, Math.cos(i * .9) * .27, 1.05, Math.sin(i * .9) * .24, body).rotation.x = Math.PI;
      skull(head, eyeRed);
      const snout = mesh(new THREE.ConeGeometry(.14, .42, 5), bone, 0, -.12, .28, head);
      snout.rotation.x = Math.PI / 2 + .25;
      for (const side of [-1, 1]) branch(side * .13, .18, -.04, side * -.55, .72, bone, head);
    } else if (index === 3) {
      mesh(new THREE.DodecahedronGeometry(.47, 0), cloth, 0, .72, 0, body).scale.set(1.1, 1.05, .85);
      for (const side of [-1, 1]) {
        mesh(new THREE.DodecahedronGeometry(.22, 0), moss, side * .4, 1.05, 0, body);
        mesh(new THREE.DodecahedronGeometry(.19, 0), cloth, side * .23, .17, .02, body);
        mesh(new THREE.DodecahedronGeometry(.17, 0), cloth, 0, -.5, .02, arms[side < 0 ? 0 : 1]);
        branch(side * .16, .16, -.05, side * -.4, .5, wood, head);
      }
      mesh(new THREE.DodecahedronGeometry(.29, 0), cloth, 0, 0, .05, head);
      mesh(new THREE.SphereGeometry(.28, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), moss, 0, .1, .02, head);
      eyes(eyeAmber, 0, .3, head);
      mesh(new THREE.OctahedronGeometry(.12), eyeGreen, 0, .78, .36, body).castShadow = false;
    } else {
      robe(.48, 1.12, cloth, body);
      mesh(new THREE.SphereGeometry(.26, 8, 6), shroud, 0, 0, 0, head);
      const beak = mesh(new THREE.ConeGeometry(.12, .58, 6), bone, 0, -.1, .4, head);
      beak.rotation.x = Math.PI / 2 + .3;
      eyes(eyeGreen, .06, .23, head, .11, .06);
      mesh(new THREE.CylinderGeometry(.44, .44, .04, 10), shroud, 0, .2, 0, head);
      mesh(new THREE.CylinderGeometry(.22, .25, .27, 8), shroud, 0, .34, 0, head);
      hangLantern(arms[1], -.72);
    }
    npc.root.position.set(x, 0, z);
    npc.root.scale.setScalar([1, .92, 1.02, 1.12, .96][index]);
    const step = [4, 0, 2, 6, 5][index];
    return {
      ...npc, step, floats: index === 0, headHome: head.position.clone(), heading: index * 1.9,
      action: activities[step] as Activity, age: 0, duration: 3 + index * .3,
    };
  });

  // Black wolves patrol in loops, stop, and howl.
  const wolves = [[-9, -7.5], [16.5, 12]].map(([x, z], index) => {
    const root = new THREE.Group();
    root.scale.setScalar(index ? .92 : 1.05);
    scene.add(root);
    const body = new THREE.Group();
    root.add(body);
    box(.34, .4, .62, fur, 0, .66, .12, body);
    box(.27, .3, .5, fur, 0, .62, -.34, body);
    for (let i = 0; i < 5; i++) mesh(new THREE.ConeGeometry(.09, .24, 4), fur, 0, .9 - i * .03, .32 - i * .2, body).rotation.x = -.6;
    const head = new THREE.Group();
    head.position.set(0, .86, .48);
    body.add(head);
    box(.28, .26, .3, fur, 0, 0, .06, head);
    box(.14, .13, .28, fur, 0, -.06, .32, head);
    for (const side of [-1, 1]) {
      mesh(new THREE.ConeGeometry(.07, .22, 4), fur, side * .1, .22, 0, head);
      mesh(new THREE.ConeGeometry(.014, .07, 4), bone, side * .05, -.15, .42, head).rotation.x = Math.PI;
    }
    eyes(eyeRed, .05, .215, head, .08, .03);
    const tail = mesh(new THREE.ConeGeometry(.09, .55, 5), fur, 0, .58, -.78, body);
    tail.rotation.x = -2.2;
    const legs = [-1, 1].flatMap((side) => [.3, -.45].map((at) => {
      const leg = new THREE.Group();
      leg.position.set(side * .13, .55, at);
      root.add(leg);
      box(.09, .52, .11, fur, 0, -.26, 0, leg);
      return leg;
    }));
    return { root, body, head, tail, legs, x, z, angle: index * Math.PI, heading: 0 };
  });

  // Pale moths circle the clearing in place of butterflies.
  const wing = glow("#a9c7a4");
  wing.side = THREE.DoubleSide;
  wing.transparent = true;
  wing.opacity = .75;
  const moths = [[-2.4, 2.8], [3.6, -2], [3.4, 4.4], [8, 5.6], [-5.6, 0], [-2.6, -9.4], [12.4, -6]].map(([x, z]) => {
    const root = new THREE.Group();
    scene.add(root);
    box(.02, .02, .12, shroud, 0, 0, 0, root);
    const wings = [-1, 1].map((side) => {
      const pivot = new THREE.Group();
      root.add(pivot);
      mesh(new THREE.CircleGeometry(.1, 3), wing, side * .08, 0, 0, pivot).rotation.x = -Math.PI / 2;
      return pivot;
    });
    return { root, wings, x, z };
  });

  // A ruined keep: one tower snapped, windows still lit.
  const castle = new THREE.Group();
  castle.position.set(castleSpot.x, 0, castleSpot.z);
  castle.rotation.y = .25;
  scene.add(castle);
  const ruin = material("#59635a");
  const roof = material("#2b3436");
  box(3.5, .16, 3.1, mudStone, 0, .05, 0, castle);
  box(2.5, 1.7, 2, ruin, 0, .95, 0, castle);
  box(1.15, 3, 1.1, ruin, 0, 1.6, -.25, castle);
  mesh(new THREE.ConeGeometry(1, 1.5, 4), roof, 0, 3.85, -.25, castle).rotation.set(.04, Math.PI / 4, -.06);
  [[-1.3, -1, 2.9], [1.3, -1, 2.2], [-1.3, 1, 2.5], [1.3, 1, 1.35]].forEach(([x, z, height], index) => {
    mesh(new THREE.CylinderGeometry(.41, .5, height, 8), ruin, x, height / 2, z, castle);
    if (index !== 3) mesh(new THREE.ConeGeometry(.58, 1.35, 8), roof, x, height + .65, z, castle).rotation.z = (index - 1) * .06;
    else for (let i = 0; i < 5; i++) box(.2, .2 + i % 3 * .18, .18, ruin, x + Math.cos(i * 1.26) * .32, height + .1, z + Math.sin(i * 1.26) * .32, castle);
    if (index !== 3) box(.12, .32, .03, flame, x, height - .5, z + .43, castle).castShadow = false;
  });
  for (let i = 0; i < 7; i++) if (i % 3 !== 1) box(.22, .3, .25, ruin, -1.05 + i * .35, 1.94, 1, castle);
  box(.72, 1.1, .05, voidBlack, 0, .67, 1.02, castle);
  for (const x of [-.24, 0, .24]) box(.035, 1, .025, wood, x, .65, 1.06, castle);
  eyes(eyeRed, .85, 1.06, castle, .12, .035);
  for (const x of [-.25, .25]) box(.15, .34, .03, flame, x, 2.6, .31, castle).castShadow = false;
  for (let i = 0; i < 6; i++) mesh(new THREE.DodecahedronGeometry(.16 + i % 3 * .07, 0), ruin, 1.2 + Math.cos(i * 1.4) * .65, .1, 1.45 + Math.sin(i * 1.4) * .3, castle);
  const flagGeometry = new THREE.PlaneGeometry(.8, .4, 8, 2).translate(.4, 0, 0);
  const flagPosition = flagGeometry.attributes.position;
  for (let i = 0; i < flagPosition.count; i++) if (flagPosition.getX(i) > .55) flagPosition.setX(i, flagPosition.getX(i) - (Math.floor(i / 9) % 2) * .2);
  mesh(new THREE.CylinderGeometry(.02, .025, .9, 5), wood, 0, 4.9, -.25, castle);
  const flag = mesh(flagGeometry, purple, 0, 5.12, -.25, castle);

  // Crows sit on gravestones and scatter when the robot walks up.
  const crows = [[-3.2, 4.6, .4], [3.5, -10.2, 1], [10.4, 1.6, -.5], [-9.6, 1.4, 2]].map(([x, z, turn], index) => {
    const grave = new THREE.Group();
    grave.position.set(x, 0, z);
    grave.rotation.set(0, turn * .4, (index % 2 ? -1 : 1) * .12);
    scene.add(grave);
    box(.55, .75, .14, mudStone, 0, .34, 0, grave);
    mesh(new THREE.CylinderGeometry(.275, .275, .14, 10, 1, false, -Math.PI / 2, Math.PI), mudStone, 0, .715, 0, grave).rotation.x = -Math.PI / 2;
    box(.3, .035, .02, voidBlack, 0, .62, .072, grave);
    box(.035, .34, .02, voidBlack, 0, .58, .072, grave);
    const root = new THREE.Group();
    root.rotation.y = turn;
    scene.add(root);
    mesh(new THREE.SphereGeometry(.1, 7, 5), fur, 0, .1, 0, root).scale.set(.85, .9, 1.6);
    mesh(new THREE.SphereGeometry(.07, 7, 5), fur, 0, .2, .13, root);
    const beak = mesh(new THREE.ConeGeometry(.025, .11, 4), wood, 0, .19, .23, root);
    beak.rotation.x = Math.PI / 2;
    eyes(eyeRed, .22, .18, root, .045, .013);
    const wings = [-1, 1].map((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * .06, .13, 0);
      root.add(pivot);
      box(.28, .015, .17, fur, side * .14, 0, -.02, pivot);
      return pivot;
    });
    return { root, wings, x, z, perch: .98, flight: 0 };
  });

  // A patient skeleton fishes for something under the lily pads.
  const fisherman = new THREE.Group();
  fisherman.name = "fisherman";
  fisherman.position.set(fisherSpot.x, 0, fisherSpot.z);
  fisherman.rotation.y = -Math.PI / 2;
  scene.add(fisherman);
  box(.62, .34, .5, wood, 0, .18, -.1, fisherman);
  for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(.17 - i * .012, .022, 4, 10), bone, 0, .62 + i * .1, 0, fisherman).rotation.x = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(.03, .03, .6, 5), bone, 0, .66, -.08, fisherman);
  const cape = robe(.4, .72, moss, fisherman, .3);
  cape.position.z = -.12;
  cape.scale.z = .6;
  const fisherHead = new THREE.Group();
  fisherHead.position.set(0, 1.22, .05);
  fisherman.add(fisherHead);
  skull(fisherHead, eyeGreen);
  mesh(new THREE.ConeGeometry(.5, .28, 9, 1, true), straw, 0, .3, 0, fisherHead).rotation.x = .12;
  for (const side of [-1, 1]) {
    box(.06, .06, .42, bone, side * .15, .38, .24, fisherman);
    box(.055, .4, .055, bone, side * .15, .18, .44, fisherman);
    mesh(new THREE.CylinderGeometry(.025, .025, .46, 5), bone, side * .22, .82, .22, fisherman).rotation.x = 1.25;
  }
  const rod = new THREE.Group();
  rod.position.set(.2, .78, .42);
  fisherman.add(rod);
  mesh(new THREE.CylinderGeometry(.012, .03, 1.7, 5), wood, 0, .58, .6, rod).rotation.x = .8;
  mesh(new THREE.CylinderGeometry(.005, .005, 1.34, 3), bone, 0, .5, 1.2, rod).castShadow = false;
  const bobber = mesh(new THREE.SphereGeometry(.07, 8, 6), eyeGreen, .2, -.08, 1.62, fisherman);
  bobber.castShadow = false;
  const ripples = [0, 1, 2].map(() => {
    const ring = mesh(new THREE.TorusGeometry(.3, .01, 4, 24), wing, .2, -.11, 1.62, fisherman);
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = false;
    return ring;
  });
  // Bone fish circle the bait just under the surface.
  const fish = Array.from({ length: 4 }, (_, index) => {
    const root = new THREE.Group();
    fisherman.add(root);
    mesh(new THREE.ConeGeometry(.07, .18, 5), bone, 0, 0, .2, root).rotation.x = Math.PI / 2;
    box(.02, .02, .34, bone, 0, 0, 0, root);
    for (let i = 0; i < 3; i++) box(.15 - i * .03, .02, .025, bone, 0, 0, .06 - i * .08, root);
    const tail = mesh(new THREE.ConeGeometry(.08, .12, 3), bone, 0, 0, -.2, root);
    tail.scale.y = .8;
    tail.rotation.x = Math.PI / 2;
    eyes(eyeGreen, .03, .2, root, .05, .016);
    return { root, tail, radius: .42 + index * .13, angle: index * 1.6 };
  });

  const creatures = [
    ...residents.map(({ root }) => ({ root, radius: .5 })),
    ...wolves.map(({ root }) => ({ root, radius: .6 })),
  ];
  /** Creatures block each other, but a step that moves away is always allowed so nobody gets stuck. */
  function isBlocked(x: number, z: number, from: THREE.Vector3, radius: number, self?: THREE.Object3D) {
    return creatures.some(({ root, radius: other }) => {
      if (root === self) return false;
      const next = Math.hypot(x - root.position.x, z - root.position.z);
      return next < radius + other && next < Math.hypot(from.x - root.position.x, from.z - root.position.z);
    });
  }
  function canRoam(x: number, z: number, root: THREE.Object3D, radius: number, player: THREE.Vector3) {
    const apart = Math.hypot(x - player.x, z - player.z);
    if (apart < radius + .6 && apart < Math.hypot(root.position.x - player.x, root.position.z - player.z)) return false;
    return isFree(x, z) && !landings.some((spot) => Math.hypot(x - spot.x, z - spot.z) < radius + .6) && !isBlocked(x, z, root.position, radius, root);
  }
  const turnTo = (from: number, to: number, amount: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;

  function updateResident(npc: typeof residents[number], index: number, time: number, dt: number, player: THREE.Vector3) {
    const { root, body, head, arms } = npc;
    const toPlayer = Math.atan2(player.x - root.position.x, player.z - root.position.z);
    const playerDistance = Math.hypot(player.x - root.position.x, player.z - root.position.z);
    const altarDistance = Math.hypot(root.position.x, root.position.z);
    npc.age += dt;
    if (npc.age >= npc.duration) {
      const leaving = npc.action === "worship";
      npc.step = (npc.step + 1) % activities.length;
      npc.action = leaving ? "walk" : activities[npc.step];
      // Only residents already near the clearing attempt the pilgrimage.
      if (npc.action === "altar" && altarDistance > 8) npc.action = "walk";
      npc.heading = leaving ? Math.atan2(root.position.x, root.position.z) : Math.random() * Math.PI * 2;
      npc.age = 0;
      npc.duration = npc.action === "altar" ? 14 : 3 + Math.random() * 2.5;
    }
    if (npc.action === "altar") {
      npc.heading = Math.atan2(-root.position.x, -root.position.z);
      if (altarDistance <= 2.6) { npc.action = "worship"; npc.age = 0; npc.duration = 6; }
    }
    let walking = false;
    if (npc.action === "walk" || npc.action === "altar") {
      const speed = .5 + index * .05;
      const x = root.position.x + Math.sin(npc.heading) * dt * speed;
      const z = root.position.z + Math.cos(npc.heading) * dt * speed;
      if (canRoam(x, z, root, .5, player)) {
        root.position.x = x;
        root.position.z = z;
        walking = true;
      } else {
        npc.action = "walk";
        npc.heading += Math.PI * (.5 + Math.random() * .5);
      }
    }
    const facing = npc.action === "beckon" && playerDistance < 7 ? toPlayer : npc.heading;
    root.rotation.y = turnTo(root.rotation.y, facing, Math.min(1, dt * 3));

    const ease = THREE.MathUtils.clamp(Math.min(npc.age * 1.4, (npc.duration - npc.age) * 1.4), 0, 1);
    const sway = Math.sin(time * 1.6 + index * 2);
    const limp = walking ? Math.sin(time * (3.6 + index * .3)) : 0;
    root.position.y = npc.floats ? .1 + Math.sin(time * 1.3) * .06 : 0;
    body.position.set(0, npc.floats ? 0 : Math.abs(limp) * .05, 0);
    body.rotation.set(walking ? .12 : .04, 0, npc.floats ? sway * .04 : limp * .07);
    head.position.copy(npc.headHome);
    head.rotation.set(0, 0, sway * .05);
    arms.forEach((limb, side) => limb.rotation.set(-.25 + (side ? limp : -limp) * .22, 0, (side ? 1 : -1) * .16));

    if (npc.action === "stare" || (walking && playerDistance < 3.5)) {
      // The head follows the robot a little further than a neck should.
      const look = Math.atan2(Math.sin(toPlayer - root.rotation.y), Math.cos(toPlayer - root.rotation.y));
      head.rotation.y = THREE.MathUtils.clamp(look, -2.2, 2.2) * (walking ? 1 : ease);
      head.rotation.z = .28 * ease;
    } else if (npc.action === "worship") {
      const chant = Math.sin(npc.age * 2.1);
      body.rotation.x = ease * (.5 + chant * .28);
      arms.forEach((limb, side) => limb.rotation.set(-2.3 * ease - chant * .3, 0, (side ? 1 : -1) * .35));
    } else if (npc.action === "haunt") {
      // Rises off the ground, arms spread, trembling.
      root.position.y += ease * .55;
      body.rotation.x = -.16 * ease;
      body.position.x = Math.sin(npc.age * 34) * .012 * ease;
      head.rotation.x = -.35 * ease;
      arms.forEach((limb, side) => limb.rotation.set(-.3, 0, (side ? 1 : -1) * (.16 + 1.75 * ease + sway * .1)));
    } else if (npc.action === "beckon") {
      arms[1].rotation.set((-1.5 + Math.sin(npc.age * 3.2) * .38) * ease, 0, .1);
      head.rotation.z = .2 * ease;
    } else if (npc.action === "crumble") {
      // Folds into the mud, then pulls itself upright again.
      const fold = ease * ease * (3 - 2 * ease);
      body.rotation.x = fold * 1.15;
      body.position.y = -fold * .22;
      body.rotation.z = Math.sin(npc.age * 17) * .03 * fold;
      head.rotation.x = fold * .5;
      arms.forEach((limb) => limb.rotation.set(-fold * 1.9, 0, 0));
    }
  }

  const animateGuide = (time: number, near: boolean, player: THREE.Vector3, dt: number) => {
    const { root, body, head, arms } = guide;
    root.rotation.y = turnTo(root.rotation.y, near ? Math.atan2(player.x - root.position.x, player.z - root.position.z) : -.3, Math.min(1, dt * 3));
    body.position.y = Math.sin(time * 1.2) * .03;
    head.rotation.z = Math.sin(time * .7) * .06;
    arms[1].rotation.set(near ? -1.5 + Math.sin(time * 3) * .35 : -.25, 0, .16);
  };

  function update(time: number, dt: number, player: THREE.Vector3) {
    residents.forEach((npc, index) => updateResident(npc, index, time, dt, player));
    wolves.forEach((wolf, index) => {
      const cycle = (time + index * 7) % 16;
      let trotting = cycle < 10;
      const next = wolf.angle + (trotting ? dt * .42 : 0);
      const x = wolf.x + Math.cos(next) * 1.9;
      const z = wolf.z + Math.sin(next) * 1.5;
      if (trotting && canRoam(x, z, wolf.root, .6, player)) {
        wolf.heading = Math.atan2(x - wolf.root.position.x, z - wolf.root.position.z);
        wolf.angle = next;
        wolf.root.position.set(x, 0, z);
      } else trotting = false;
      const close = Math.hypot(player.x - wolf.root.position.x, player.z - wolf.root.position.z) < 4.5;
      wolf.root.rotation.y = turnTo(wolf.root.rotation.y, close && !trotting ? Math.atan2(player.x - wolf.root.position.x, player.z - wolf.root.position.z) : wolf.heading, Math.min(1, dt * 4));
      const howl = cycle > 11 && cycle < 15 && !close ? Math.sin((cycle - 11) / 4 * Math.PI) : 0;
      wolf.head.rotation.x = close ? .22 : trotting ? .12 + Math.sin(time * 6) * .04 : -1.05 * howl;
      wolf.body.position.y = trotting ? Math.abs(Math.sin(time * 6)) * .03 : close ? -.06 : 0;
      wolf.tail.rotation.z = Math.sin(time * 2 + index) * .15;
      wolf.legs.forEach((leg, limb) => { leg.rotation.x = trotting ? Math.sin(time * 6 + (limb === 0 || limb === 3 ? 0 : Math.PI)) * .45 : 0; });
    });
    moths.forEach((moth, index) => {
      const t = time * (.6 + index * .04) + index * 1.7;
      moth.root.position.set(moth.x + Math.sin(t) * .8 + Math.sin(t * 3.1) * .12, 1.35 + Math.sin(t * 1.7) * .35, moth.z + Math.cos(t * .8) * .7);
      moth.root.rotation.y = t * 1.3;
      moth.wings.forEach((pivot, side) => { pivot.rotation.z = (side ? 1 : -1) * (.2 + Math.sin(time * 20 + index) * .8); });
    });
    crows.forEach((crow, index) => {
      const near = Math.hypot(player.x - crow.x, player.z - crow.z) < 3.2;
      // Flap up and circle while the robot is near, then settle back on the stone.
      crow.flight = THREE.MathUtils.clamp(crow.flight + (near ? dt * 1.2 : -dt * .5), 0, 1);
      const lift = crow.flight * crow.flight * (3 - 2 * crow.flight);
      const orbit = time * 1.5 + index * 2;
      crow.root.position.set(crow.x + Math.cos(orbit) * 1.5 * lift, crow.perch + lift * 2.1, crow.z + Math.sin(orbit) * 1.5 * lift);
      if (lift > .02) crow.root.rotation.y = -orbit;
      else crow.root.rotation.x = Math.max(0, Math.sin(time * 1.1 + index * 3) - .8) * 1.6;
      crow.wings.forEach((pivot, side) => {
        pivot.rotation.z = lift > .02 ? (side ? 1 : -1) * Math.sin(time * 15 + index) * .8 : (side ? -1 : 1) * 1.35;
      });
    });
    for (let i = 0; i < flagPosition.count; i++) flagPosition.setZ(i, Math.sin(flagPosition.getX(i) * 9 - time * 3) * flagPosition.getX(i) * .2);
    flagPosition.needsUpdate = true;
    flag.geometry.computeVertexNormals();
    // Every so often something below tugs the line.
    const tug = Math.max(0, Math.sin(time * .7) - .9) * 10;
    rod.rotation.x = Math.sin(time * 1.2) * .02 + tug * .07;
    bobber.position.y = -.08 + Math.sin(time * 2.4) * .02 - tug * .07;
    fisherHead.rotation.set(.12 + tug * .12, Math.sin(time * .4) * .25, Math.sin(time * .9) * .04);
    ripples.forEach((ring, index) => ring.scale.setScalar(.3 + (time * .35 + index / 3) % 1 * 1.5));
    fish.forEach((swimmer, index) => {
      const angle = swimmer.angle + time * (.45 + index * .06);
      swimmer.root.position.set(.2 + Math.sin(angle) * swimmer.radius, -.1, 1.75 + Math.cos(angle) * swimmer.radius);
      swimmer.root.rotation.y = angle + Math.PI / 2;
      swimmer.tail.rotation.z = Math.sin(time * 7 + index) * .4;
    });
  }
  // Pose everything once, so reduced motion still shows a composed scene.
  wolves.forEach((wolf) => wolf.root.position.set(wolf.x + Math.cos(wolf.angle) * 1.9, 0, wolf.z + Math.sin(wolf.angle) * 1.5));
  update(0, 0, new THREE.Vector3(0, 0, 2.8));

  return {
    guide: guide.root,
    animateGuide,
    update,
    isBlocked,
    obstacles: [
      { ...castleSpot, r: 2.6 },
      { ...fisherSpot, r: .8 },
      ...crows.map(({ x, z }) => ({ x, z, r: .5 })),
    ],
    snapshot: () => ({
      npcs: residents.map(({ root }) => [Number(root.position.x.toFixed(3)), Number(root.position.z.toFixed(3))]),
      actions: residents.map(({ action }) => action),
      shapes: residents.map(({ root }) => root.name),
      fauna: [...wolves, ...moths, ...crows].map(({ root }) => root.position.toArray().map((value) => Number(value.toFixed(3)))),
    }),
  };
}
