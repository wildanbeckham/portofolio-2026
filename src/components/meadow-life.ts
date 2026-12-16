import * as THREE from "three";
import { anglerSpot, farCastle } from "@/components/meadow";
import { bake, createSpacing, turnTo, type Toolkit } from "@/components/world-kit";

export const campSpot = { x: 18.6, z: 9.2 };
const tents = [{ x: 18.8, z: 6.6, turn: -.9 }, { x: 19.2, z: 11.6, turn: -2 }];
const fireSpot = { x: 16.8, z: 11.4 };

const activities = ["walk", "look", "train", "walk", "vigil", "wave", "rest"] as const;
type Activity = typeof activities[number] | "kneel";

/** The centerpiece: a weary knight sitting in the flowers, head bowed under a ragged hood. */
export function createRestingKnight({ mesh, box, material }: Pick<Toolkit, "mesh" | "box" | "material">, parent: THREE.Object3D) {
  const steel = material("#66757f", .38);
  const worn = material("#858a7a", .5);
  const brass = material("#cf9f4c", .4);
  const cloak = material("#3f5650");
  const rag = material("#7b8263");
  const black = material("#12171a");
  const earth = material("#5c5a30");
  steel.metalness = worn.metalness = brass.metalness = .15;
  cloak.side = rag.side = THREE.DoubleSide;

  mesh(new THREE.CylinderGeometry(1.2, 1.75, .55, 11), earth, 0, .12, 0, parent);
  const figure = new THREE.Group();
  figure.position.y = .38;
  // Profile toward the left of the screen, like a figure in an old painting.
  figure.rotation.y = -.85;
  figure.scale.setScalar(1.28);
  parent.add(figure);

  // Folded legs.
  for (const side of [-1, 1]) {
    const thigh = mesh(new THREE.CylinderGeometry(.19, .23, .85, 8), steel, side * .3, .3, .36, figure);
    thigh.rotation.set(Math.PI / 2 - .12, 0, side * .18);
    mesh(new THREE.DodecahedronGeometry(.2, 0), worn, side * .37, .36, .8, figure);
    mesh(new THREE.TorusGeometry(.17, .025, 5, 12), brass, side * .36, .35, .7, figure);
    const shin = mesh(new THREE.CylinderGeometry(.13, .17, .75, 8), steel, side * .36, .13, .45, figure);
    shin.rotation.x = Math.PI / 2;
    box(.2, .16, .34, worn, side * .36, .12, .02, figure);
  }
  const torso = new THREE.Group();
  torso.position.set(0, .3, 0);
  torso.rotation.x = .46;
  figure.add(torso);
  mesh(new THREE.CylinderGeometry(.43, .34, .85, 9), steel, 0, .5, 0, torso).scale.z = .78;
  for (let i = 0; i < 3; i++) mesh(new THREE.TorusGeometry(.36 + i * .025, .022, 4, 18), i === 1 ? brass : worn, 0, .2 + i * .16, 0, torso).rotation.x = Math.PI / 2;
  // Helm sunk onto the chest, with the pierced brass visor of the painting.
  const helm = new THREE.Group();
  helm.position.set(0, 1.1, .16);
  helm.rotation.x = .5;
  torso.add(helm);
  mesh(new THREE.SphereGeometry(.28, 12, 8), steel, 0, .08, 0, helm).scale.set(.92, 1.08, 1.05);
  mesh(new THREE.CylinderGeometry(.25, .22, .28, 10), steel, 0, -.1, .02, helm);
  box(.05, .4, .06, brass, 0, .12, .25, helm).rotation.x = -.18;
  box(.36, .045, .05, black, 0, .05, .27, helm);
  box(.28, .2, .05, brass, 0, -.1, .23, helm);
  for (let row = 0; row < 2; row++) for (let i = -2; i <= 2; i++) if (i) box(.022, .06, .02, black, i * .05, -.06 - row * .09, .262, helm);
  mesh(new THREE.TorusGeometry(.265, .02, 5, 16), brass, 0, .02, 0, helm).rotation.x = Math.PI / 2;

  for (const side of [-1, 1]) {
    // Layered pauldrons; arms reach down to the knees.
    for (let i = 0; i < 3; i++) mesh(new THREE.SphereGeometry(.22 - i * .02, 9, 5, 0, Math.PI * 2, 0, Math.PI / 1.8), i % 2 ? brass : steel, side * (.44 + i * .035), .84 - i * .1, .04, torso).rotation.z = side * -.5;
    const upper = mesh(new THREE.CylinderGeometry(.12, .13, .52, 8), worn, side * .52, .5, .2, torso);
    upper.rotation.x = -.62;
    mesh(new THREE.DodecahedronGeometry(.14, 0), steel, side * .53, .27, .4, torso);
    const fore = mesh(new THREE.CylinderGeometry(.14, .09, .55, 8), steel, side * .43, .16, .62, torso);
    fore.rotation.set(1.75, 0, side * -.35);
    mesh(new THREE.DodecahedronGeometry(.12, 0), worn, side * .32, .08, .88, torso);
  }
  // Ragged hood rolled around the neck, then the cloak pooling behind.
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * Math.PI * 2;
    mesh(new THREE.DodecahedronGeometry(.17, 0), i % 3 ? cloak : rag, Math.sin(a) * .34, .95 - Math.cos(a) * .05, -.06 + Math.cos(a) * .24, torso).scale.set(1.1, .75, 1);
  }
  // The hood hangs down the back; the cloak follows the bent spine and spreads in deep folds.
  mesh(new THREE.SphereGeometry(.27, 8, 6), cloak, 0, .93, -.3, torso).scale.set(1.1, .8, .75);
  const columns = 26;
  const rows = 9;
  const drape = new THREE.PlaneGeometry(1, 1, columns, rows);
  const position = drape.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const across = i % (columns + 1) / columns * 2 - 1;
    const drop = Math.floor(i / (columns + 1)) / rows;
    const angle = across * (1.35 + drop * .25);
    const fold = 1 + Math.sin(across * 15) * .13 * drop + Math.sin(across * 37) * .03;
    const radius = (.46 + drop * .34 + drop ** 3 * .38) * fold;
    const tear = drop === 1 ? (i % 3) * .05 : 0;
    position.setXYZ(i, Math.sin(angle) * radius, 1.28 - drop * 1.36 - across * across * .22 * (1 - drop) + tear, .42 - drop * .42 - Math.cos(angle) * radius);
  }
  drape.computeVertexNormals();
  mesh(drape, cloak, 0, 0, 0, figure);
  // His sword waits in the earth beside him.
  const sword = new THREE.Group();
  sword.position.set(-1.05, 0, .55);
  sword.rotation.set(.1, .4, .12);
  figure.add(sword);
  box(.1, 1.25, .025, worn, 0, .55, 0, sword);
  box(.46, .07, .08, brass, 0, 1.18, 0, sword);
  mesh(new THREE.CylinderGeometry(.03, .03, .3, 6), cloak, 0, 1.36, 0, sword);
  mesh(new THREE.OctahedronGeometry(.07), brass, 0, 1.55, 0, sword);
  // A few blossoms have climbed the mound.
  const blooms = ["#ff8a1f", "#e0301e", "#ffd02e", "#e8488f", "#f7f1dd"].map((color) => material(color));
  for (let i = 0; i < 44; i++) {
    const a = i * 2.39;
    const reach = 1.2 + (i % 7) * .075;
    const height = .28 + (i % 4) * .08;
    mesh(new THREE.CylinderGeometry(.008, .012, height, 3), earth, Math.cos(a) * reach, .1 + height / 2, Math.sin(a) * reach, parent).castShadow = false;
    mesh(new THREE.IcosahedronGeometry(.055 + i % 3 * .012, 0), blooms[i % 5], Math.cos(a) * reach, .13 + height, Math.sin(a) * reach, parent).scale.y = .65;
  }
  bake(parent);
}

export function createMeadowLife(kit: Toolkit) {
  const { scene, mesh, box, material, glow } = kit;
  const steel = material("#78848a", .4);
  const darkSteel = material("#5f6d76", .42);
  const ivory = material("#e6dfc9");
  const gold = material("#c79a45", .4);
  steel.metalness = darkSteel.metalness = gold.metalness = .15;
  const crimson = material("#9a2f2b");
  const azure = material("#35608a");
  const forest = material("#50682f");
  const violet = material("#6f4f86");
  const linen = material("#c9b184");
  const leather = material("#5a3d28");
  const skin = material("#c98f68");
  const black = material("#1b2023");
  const wood = material("#6b4d30");
  for (const cloth of [crimson, azure, forest, violet, linen, ivory]) cloth.side = THREE.DoubleSide;
  const flame = glow("#ffb04a");
  const ember = glow("#ff6a2c");

  function arm(side: number, sleeve: THREE.Material, hand: THREE.Material, parent: THREE.Object3D) {
    const group = new THREE.Group();
    group.position.set(side * .34, 1, 0);
    parent.add(group);
    mesh(new THREE.CylinderGeometry(.085, .075, .42, 7), sleeve, 0, -.2, 0, group);
    mesh(new THREE.DodecahedronGeometry(.085, 0), hand, 0, -.45, 0, group);
    return group;
  }
  function leg(side: number, cloth: THREE.Material, parent: THREE.Object3D) {
    const group = new THREE.Group();
    group.position.set(side * .15, .52, 0);
    parent.add(group);
    mesh(new THREE.CylinderGeometry(.1, .085, .42, 7), cloth, 0, -.2, 0, group);
    box(.16, .12, .27, leather, 0, -.45, .04, group);
    return group;
  }
  function cape(cloth: THREE.Material, parent: THREE.Object3D, length = .95) {
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.08, -.16);
    parent.add(pivot);
    const geometry = new THREE.PlaneGeometry(.62, length, 4, 4).translate(0, -length / 2, 0);
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const drop = -position.getY(i) / length;
      position.setX(i, position.getX(i) * (.75 + drop * .6));
      position.setZ(i, -drop * .14 + Math.abs(position.getX(i)) * .35);
    }
    geometry.computeVertexNormals();
    mesh(geometry, cloth, 0, 0, 0, pivot);
    return pivot;
  }
  function helmet(metal: THREE.Material, trim: THREE.Material, parent: THREE.Object3D, plume?: THREE.Material) {
    mesh(new THREE.SphereGeometry(.24, 10, 7), metal, 0, .06, 0, parent).scale.set(.95, 1.05, 1);
    mesh(new THREE.CylinderGeometry(.225, .2, .24, 10), metal, 0, -.08, 0, parent);
    box(.34, .04, .05, black, 0, .04, .215, parent);
    box(.04, .32, .05, trim, 0, .02, .225, parent);
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) box(.018, .05, .02, black, side * (.05 + i * .035), -.09, .2 - i * .012, parent);
    if (plume) for (let i = 0; i < 5; i++) mesh(new THREE.ConeGeometry(.06, .26, 5), plume, 0, .34 - i * .035, .08 - i * .09, parent).rotation.x = -.5 - i * .35;
  }
  function face(parent: THREE.Object3D) {
    mesh(new THREE.SphereGeometry(.2, 9, 7), skin, 0, 0, 0, parent);
    for (const side of [-1, 1]) box(.035, .045, .03, black, side * .075, .02, .185, parent);
  }
  function blade(parent: THREE.Object3D, x: number, y: number, z: number, length = .8) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    box(.06, length, .02, steel, 0, length / 2 + .08, 0, group);
    box(.24, .04, .05, gold, 0, .08, 0, group);
    box(.04, .16, .04, leather, 0, -.02, 0, group);
    return group;
  }
  function kiteShield(cloth: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number) {
    const shape = new THREE.Shape([new THREE.Vector2(-.24, .26), new THREE.Vector2(0, .32), new THREE.Vector2(.24, .26), new THREE.Vector2(.2, -.08), new THREE.Vector2(0, -.4), new THREE.Vector2(-.2, -.08)]);
    const board = mesh(new THREE.ExtrudeGeometry(shape, { depth: .04, bevelEnabled: false }), cloth, x, y, z, parent);
    box(.05, .58, .02, gold, 0, -.03, .05, board);
    box(.36, .05, .02, gold, 0, .08, .05, board);
    return board;
  }
  function human(name: string, coat: THREE.Material, options: { armor?: THREE.Material; sleeve?: THREE.Material } = {}) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    const head = new THREE.Group();
    root.name = name;
    scene.add(root);
    root.add(body);
    body.add(head);
    head.position.y = 1.34;
    const torso = mesh(new THREE.CylinderGeometry(.28, .22, .56, 8), options.armor ?? coat, 0, .83, 0, body);
    torso.scale.z = .75;
    mesh(new THREE.CylinderGeometry(.22, .34, .34, 9, 1, true), coat, 0, .52, 0, body).scale.z = .85;
    mesh(new THREE.TorusGeometry(.225, .03, 5, 14), leather, 0, .64, 0, body).rotation.x = Math.PI / 2;
    const sleeve = options.sleeve ?? options.armor ?? coat;
    const arms = [-1, 1].map((side) => arm(side, sleeve, options.armor ? darkSteel : skin, body));
    const legs = [-1, 1].map((side) => leg(side, options.armor ?? leather, body));
    if (options.armor) for (const side of [-1, 1]) mesh(new THREE.SphereGeometry(.155, 8, 5, 0, Math.PI * 2, 0, Math.PI / 1.7), options.armor, side * .35, 1.03, 0, body).rotation.z = side * -.35;
    return { root, body, head, arms, legs, cape: undefined as THREE.Group | undefined };
  }

  // The contact guide: the captain of the field, with a tall standard and a letter of service.
  const captain = human("captain", azure, { armor: steel });
  helmet(steel, gold, captain.head, crimson);
  captain.cape = cape(azure, captain.body, 1.05);
  box(.2, .2, .03, gold, 0, .86, .215, captain.body).rotation.z = Math.PI / 4;
  const standard = new THREE.Group();
  standard.position.set(-.58, 0, .12);
  captain.body.add(standard);
  mesh(new THREE.CylinderGeometry(.026, .035, 2.6, 6), wood, 0, 1.3, 0, standard);
  mesh(new THREE.ConeGeometry(.06, .22, 6), gold, 0, 2.7, 0, standard);
  const standardCloth = mesh(new THREE.PlaneGeometry(.78, .56, 8, 3).translate(-.4, 0, 0), azure, 0, 2.2, 0, standard);
  box(.22, .22, .02, gold, -.36, 2.2, .03, standard).rotation.z = Math.PI / 4;
  captain.arms[0].rotation.set(-.35, 0, -.5);
  captain.arms[1].name = "greeting-arm";
  mesh(new THREE.CylinderGeometry(.045, .045, .3, 7), ivory, .2, .62, .24, captain.body).rotation.z = 1.2;

  const placements = [[-4.8, 3.2], [-6, -9.5], [7, 3.6], [1.5, 9.5], [13.2, -5.4]];
  const residents = placements.map(([x, z], index) => {
    const npc = index === 0 ? human("knight", crimson, { armor: darkSteel })
      : index === 1 ? human("paladin", ivory, { armor: steel })
        : index === 2 ? human("ranger", forest)
          : index === 3 ? human("bard", violet) : human("squire", linen, { sleeve: azure });
    const { body, head, arms } = npc;
    if (index === 0) {
      helmet(darkSteel, gold, head);
      npc.cape = cape(crimson, body);
      blade(arms[1], 0, -.45, .06, .85).rotation.x = Math.PI / 2 + .25;
    } else if (index === 1) {
      helmet(steel, gold, head, ivory);
      npc.cape = cape(ivory, body, 1);
      kiteShield(azure, arms[0], -.1, -.3, .1).rotation.y = -.5;
      blade(body, .3, .62, -.05, .7).rotation.z = Math.PI - .25;
    } else if (index === 2) {
      face(head);
      mesh(new THREE.SphereGeometry(.245, 9, 6), forest, 0, .04, -.05, head);
      mesh(new THREE.ConeGeometry(.17, .36, 7), forest, 0, .12, -.24, head).rotation.x = -1.2;
      npc.cape = cape(forest, body, .85);
      const bow = mesh(new THREE.TorusGeometry(.42, .02, 5, 16, Math.PI * .9), wood, 0, -.45, .05, arms[0]);
      bow.rotation.set(0, Math.PI / 2, -Math.PI * .45 + Math.PI / 2);
      mesh(new THREE.CylinderGeometry(.08, .07, .5, 7), leather, -.12, .95, -.26, body).rotation.z = .4;
      for (let i = 0; i < 3; i++) box(.02, .16, .02, ivory, -.2 + i * .035, 1.26, -.26, body);
    } else if (index === 3) {
      face(head);
      mesh(new THREE.CylinderGeometry(.33, .33, .035, 12), violet, 0, .13, 0, head).rotation.z = .12;
      mesh(new THREE.CylinderGeometry(.17, .21, .16, 9), violet, 0, .22, 0, head);
      mesh(new THREE.ConeGeometry(.045, .42, 5), crimson, .17, .34, -.1, head).rotation.set(-.6, 0, -.3);
      const lute = mesh(new THREE.SphereGeometry(.19, 9, 6), wood, .06, .74, .27, body);
      lute.scale.set(1.15, .9, .5);
      box(.5, .05, .03, leather, -.28, .83, .3, body).rotation.z = -.3;
      mesh(new THREE.CircleGeometry(.055, 10), black, .06, .74, .368, body);
    } else {
      face(head);
      mesh(new THREE.SphereGeometry(.215, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), leather, 0, .04, -.01, head);
      mesh(new THREE.CylinderGeometry(.018, .022, 1.7, 5), wood, 0, -.1, .08, arms[1]);
      mesh(new THREE.ConeGeometry(.05, .22, 5), steel, 0, .84, .08, arms[1]);
      kiteShield(crimson, body, 0, .85, -.27);
    }
    npc.root.position.set(x, 0, z);
    npc.root.scale.setScalar([1.06, 1.05, .98, .96, .84][index]);
    const step = [4, 0, 1, 5, 2][index];
    return { ...npc, step, heading: index * 1.9, action: activities[step] as Activity, age: 0, duration: 3 + index * .3 };
  });

  // Horses graze, wander and lift their heads; one is saddled for war.
  const coats = [material("#5b3b26"), material("#d8cfba"), material("#2f2a28")];
  const manes = [material("#2a1c14"), material("#f3ecd8"), material("#151314")];
  const horses = [[6.5, -13.5], [-17, 4.5], [10.5, 13.4]].map(([x, z], index) => {
    const coat = coats[index];
    const mane = manes[index];
    const root = new THREE.Group();
    scene.add(root);
    const body = new THREE.Group();
    root.add(body);
    const barrel = mesh(new THREE.CylinderGeometry(.34, .37, 1.15, 10), coat, 0, 1.08, 0, body);
    barrel.rotation.x = Math.PI / 2;
    mesh(new THREE.SphereGeometry(.37, 9, 7), coat, 0, 1.1, -.55, body);
    mesh(new THREE.SphereGeometry(.35, 9, 7), coat, 0, 1.08, .55, body);
    const neck = new THREE.Group();
    neck.position.set(0, 1.25, .68);
    body.add(neck);
    mesh(new THREE.CylinderGeometry(.14, .25, .85, 8), coat, 0, .36, .12, neck).rotation.x = .35;
    for (let i = 0; i < 5; i++) box(.06, .22, .16, mane, 0, .12 + i * .17, -.12 + i * .065, neck).rotation.x = .35;
    const head = new THREE.Group();
    head.position.set(0, .76, .3);
    neck.add(head);
    box(.22, .25, .32, coat, 0, 0, .02, head);
    mesh(new THREE.CylinderGeometry(.09, .12, .36, 7), coat, 0, -.1, .28, head).rotation.x = 1.9;
    for (const side of [-1, 1]) {
      mesh(new THREE.ConeGeometry(.05, .16, 4), coat, side * .08, .19, -.06, head);
      box(.02, .05, .05, black, side * .115, .03, .08, head);
    }
    const tail = new THREE.Group();
    tail.position.set(0, 1.28, -.88);
    body.add(tail);
    mesh(new THREE.ConeGeometry(.1, .85, 6), mane, 0, -.38, -.06, tail).rotation.x = Math.PI + .12;
    const legs = [-1, 1].flatMap((side) => [.52, -.55].map((at) => {
      const limb = new THREE.Group();
      limb.position.set(side * .2, .9, at);
      root.add(limb);
      mesh(new THREE.CylinderGeometry(.1, .06, .82, 7), coat, 0, -.4, 0, limb);
      mesh(new THREE.CylinderGeometry(.07, .085, .12, 7), black, 0, -.84, 0, limb);
      return limb;
    }));
    if (index === 1) {
      // Caparison and saddle.
      const drape = mesh(new THREE.CylinderGeometry(.42, .5, 1.2, 10, 1, true, Math.PI * .5, Math.PI), crimson, 0, 1.02, 0, body);
      drape.rotation.set(Math.PI / 2, 0, 0);
      box(.4, .12, .46, leather, 0, 1.46, .02, body);
      box(.34, .16, .07, leather, 0, 1.55, -.2, body);
      mesh(new THREE.TorusGeometry(.3, .025, 5, 14), gold, 0, 1.08, .78, body);
    }
    root.scale.setScalar(index === 2 ? .92 : 1);
    root.position.set(x, 0, z);
    return { root, body, neck, tail, legs, x, z, heading: index * 2, state: "graze" as "graze" | "walk" | "alert", age: 0, duration: 4 + index * 2 };
  });

  const fur = [material("#9b7b55"), material("#d9cdb4"), material("#7b6a55")];
  const rabbits = [[3.4, 6.4], [-9.4, -3.4], [10.2, -11.6], [-3.2, 12.2]].map(([x, z], index) => {
    const root = new THREE.Group();
    scene.add(root);
    const coat = fur[index % 3];
    mesh(new THREE.SphereGeometry(.16, 8, 6), coat, 0, .17, -.05, root).scale.set(.9, 1, 1.3);
    mesh(new THREE.SphereGeometry(.11, 8, 6), coat, 0, .31, .14, root);
    for (const side of [-1, 1]) {
      const ear = mesh(new THREE.SphereGeometry(.04, 6, 5), coat, side * .05, .48, .1, root);
      ear.scale.set(.7, 2.8, .5);
      mesh(new THREE.SphereGeometry(.016, 5, 4), black, side * .08, .34, .2, root);
    }
    mesh(new THREE.SphereGeometry(.06, 6, 5), ivory, 0, .2, -.26, root);
    root.position.set(x, 0, z);
    return { root, heading: index * 1.7, hop: 1, rest: index * .8 };
  });

  const wingTones = ["#ff9d2e", "#f7f0da", "#e8589a", "#6ea8e0", "#ffd53d"].map((color) => {
    const tone = glow(color);
    tone.side = THREE.DoubleSide;
    return tone;
  });
  const butterflies = [[-2, 2.6], [2.4, 1.6], [4.8, -3.4], [-5.6, -5], [8.4, 6.4], [-8.4, 6], [12.6, -8], [-11, -10.6], [1, -7.4], [-1.4, 6.4]].map(([x, z], index) => {
    const root = new THREE.Group();
    scene.add(root);
    box(.018, .018, .13, black, 0, 0, 0, root);
    const wings = [-1, 1].map((side) => {
      const pivot = new THREE.Group();
      root.add(pivot);
      for (const [size, at] of [[.085, .04], [.06, -.06]]) {
        const lobe = mesh(new THREE.CircleGeometry(size, 7), wingTones[index % 5], side * size * .9, 0, at, pivot);
        lobe.rotation.x = -Math.PI / 2;
        lobe.castShadow = false;
      }
      return pivot;
    });
    return { root, wings, x, z };
  });

  // White doves wheel over the field.
  const doves = Array.from({ length: 6 }, (_, index) => {
    const root = new THREE.Group();
    scene.add(root);
    mesh(new THREE.ConeGeometry(.09, .45, 6), ivory, 0, 0, 0, root).rotation.x = Math.PI / 2;
    const wings = [-1, 1].map((side) => {
      const pivot = new THREE.Group();
      root.add(pivot);
      mesh(new THREE.PlaneGeometry(.5, .2).rotateX(-Math.PI / 2).translate(side * .25, 0, 0), ivory, 0, 0, 0, pivot);
      return pivot;
    });
    return { root, wings, index };
  });

  // The castle on the far hill, and the old dragon that circles it.
  const castle = new THREE.Group();
  castle.position.set(farCastle.x, farCastle.y - .4, farCastle.z);
  castle.rotation.y = .35;
  castle.scale.setScalar(2.1);
  scene.add(castle);
  const wall = material("#a9a288");
  const roof = material("#3f5c74");
  box(5.4, 1.5, .5, wall, 0, .75, 1.9, castle);
  box(5.4, 1.5, .5, wall, 0, .75, -1.9, castle);
  for (const side of [-1, 1]) box(.5, 1.5, 4, wall, side * 2.6, .75, 0, castle);
  for (let i = 0; i < 10; i++) box(.3, .25, .55, wall, -2.5 + i * .55, 1.6, 1.9, castle);
  box(2, 3, 1.8, wall, -.2, 1.5, -.3, castle);
  const keeps: [number, number, number, number][] = [[-2.6, 1.9, 2.6, .5], [2.6, 1.9, 2.6, .5], [-2.6, -1.9, 3, .5], [2.6, -1.9, 3.2, .5], [-.9, -.6, 4.6, .55], [.8, -.1, 3.8, .45]];
  keeps.forEach(([x, z, height, radius]) => {
    mesh(new THREE.CylinderGeometry(radius, radius * 1.1, height, 9), wall, x, height / 2, z, castle);
    mesh(new THREE.ConeGeometry(radius * 1.35, 1.15, 9), roof, x, height + .55, z, castle);
    mesh(new THREE.CylinderGeometry(.02, .02, .6, 4), wood, x, height + 1.3, z, castle);
    mesh(new THREE.PlaneGeometry(.45, .22), crimson, x + .24, height + 1.48, z, castle);
    box(.12, .28, .04, flame, x, height * .72, z + radius, castle);
  });
  box(.8, 1.05, .06, black, 0, .52, 2.17, castle);
  castle.traverse((object) => { object.castShadow = false; });
  const dragon = new THREE.Group();
  dragon.scale.setScalar(1.9);
  scene.add(dragon);
  const scale = material("#3c2f36");
  const membrane = material("#6b2f2c");
  membrane.side = THREE.DoubleSide;
  mesh(new THREE.SphereGeometry(.4, 8, 6), scale, 0, 0, 0, dragon).scale.set(.8, .8, 1.8);
  mesh(new THREE.ConeGeometry(.24, 1.9, 6), scale, 0, 0, -1.4, dragon).rotation.x = -Math.PI / 2;
  mesh(new THREE.CylinderGeometry(.12, .24, .9, 6), scale, 0, .18, .95, dragon).rotation.x = Math.PI / 2 - .4;
  mesh(new THREE.ConeGeometry(.17, .55, 5), scale, 0, .36, 1.55, dragon).rotation.x = Math.PI / 2;
  const dragonWings = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    dragon.add(pivot);
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, .5, side * 1.3, .1, .6, 0, 0, -.5, side * 1.3, .1, .6, side * 2.6, 0, -.1, side * 1.2, 0, -.6, side * 1.3, .1, .6, side * 1.2, 0, -.6, 0, 0, -.5], 3));
    shape.computeVertexNormals();
    mesh(shape, membrane, 0, .1, 0, pivot);
    return pivot;
  });
  dragon.traverse((object) => { object.castShadow = false; });

  // Camp: striped tents, a fire, and a rack of arms near the captain.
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
  const campfire = new THREE.Group();
  campfire.position.set(fireSpot.x, 0, fireSpot.z);
  scene.add(campfire);
  for (let i = 0; i < 8; i++) mesh(new THREE.DodecahedronGeometry(.12, 0), wall, Math.cos(i * .785) * .42, .06, Math.sin(i * .785) * .42, campfire);
  for (let i = 0; i < 4; i++) mesh(new THREE.CylinderGeometry(.045, .055, .62, 5), wood, 0, .14, 0, campfire).rotation.set(1.2, i * .8, 0, "YXZ");
  const flames = [[0, .42, .16, flame], [.09, .32, .1, ember], [-.1, .3, .11, ember]].map(([x, y, r, tone]) => {
    const tongue = mesh(new THREE.ConeGeometry(r as number, (y as number) * 1.5, 6), tone as THREE.Material, x as number, y as number, 0, campfire);
    tongue.castShadow = false;
    return tongue;
  });
  const fireLight = new THREE.PointLight(0xff9440, 12, 9, 1.7);
  fireLight.position.set(fireSpot.x, .9, fireSpot.z);
  scene.add(fireLight);

  // A squire on leave, fishing in an iron helmet.
  const angler = human("angler", linen, { sleeve: forest });
  angler.root.position.set(anglerSpot.x, 0, anglerSpot.z);
  angler.root.rotation.y = -Math.PI / 2;
  angler.body.position.y = -.16;
  face(angler.head);
  mesh(new THREE.SphereGeometry(.225, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), steel, 0, .05, 0, angler.head);
  mesh(new THREE.TorusGeometry(.225, .025, 5, 14), gold, 0, .05, 0, angler.head).rotation.x = Math.PI / 2;
  box(.5, .34, .4, wood, 0, .17, -.08, angler.root);
  angler.legs.forEach((limb) => { limb.rotation.x = -1.25; });
  angler.arms.forEach((limb, side) => limb.rotation.set(-1.15, 0, side ? -.25 : .25));
  const rod = new THREE.Group();
  rod.position.set(0, .72, .42);
  angler.root.add(rod);
  mesh(new THREE.CylinderGeometry(.012, .028, 1.7, 5), wood, 0, .5, .6, rod).rotation.x = .85;
  mesh(new THREE.CylinderGeometry(.004, .004, 1.75, 3), ivory, 0, .2, 1.24, rod).castShadow = false;
  const bobber = mesh(new THREE.SphereGeometry(.07, 8, 6), crimson, 0, -.08, 1.66, angler.root);
  const ripples = [0, 1].map(() => {
    const ring = mesh(new THREE.TorusGeometry(.3, .01, 4, 24), wingTones[1], 0, -.1, 1.66, angler.root);
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = false;
    return ring;
  });
  const koi = Array.from({ length: 4 }, (_, index) => {
    const root = new THREE.Group();
    angler.root.add(root);
    mesh(new THREE.SphereGeometry(.1, 7, 5), index % 2 ? ember : wingTones[1], 0, 0, 0, root).scale.set(.6, .4, 1.8);
    mesh(new THREE.ConeGeometry(.07, .14, 3), index % 2 ? flame : ember, 0, 0, -.2, root).rotation.x = Math.PI / 2;
    return { root, angle: index * 1.6, radius: .55 + index * .22 };
  });

  bake(captain.root, [standardCloth]);
  bake(castle);
  camp.forEach((tent) => bake(tent));
  for (const { root } of [...residents, ...horses, ...rabbits]) bake(root);
  bake(angler.root, [bobber, ...ripples]);

  const { isBlocked, canRoam } = createSpacing([
    ...residents.map(({ root }) => ({ root, radius: .45 })),
    ...horses.map(({ root }) => ({ root, radius: .95 })),
  ], kit);

  function updateResident(npc: typeof residents[number], index: number, time: number, dt: number, player: THREE.Vector3) {
    const { root, body, head, arms, legs } = npc;
    const toPlayer = Math.atan2(player.x - root.position.x, player.z - root.position.z);
    const playerDistance = Math.hypot(player.x - root.position.x, player.z - root.position.z);
    const shrineDistance = Math.hypot(root.position.x, root.position.z);
    npc.age += dt;
    if (npc.age >= npc.duration) {
      const leaving = npc.action === "kneel";
      npc.step = (npc.step + 1) % activities.length;
      npc.action = leaving ? "walk" : activities[npc.step];
      // Only those already near the resting knight stop to pay their respects.
      if (npc.action === "vigil" && shrineDistance > 9) npc.action = "walk";
      npc.heading = leaving ? Math.atan2(root.position.x, root.position.z) : Math.random() * Math.PI * 2;
      npc.age = 0;
      npc.duration = npc.action === "vigil" ? 12 : 3 + Math.random() * 3;
    }
    if (npc.action === "vigil") {
      npc.heading = Math.atan2(-root.position.x, -root.position.z);
      if (shrineDistance <= 2.7) { npc.action = "kneel"; npc.age = 0; npc.duration = 7; }
    }
    let walking = false;
    if (npc.action === "walk" || npc.action === "vigil") {
      const speed = .85 + index * .06;
      const x = root.position.x + Math.sin(npc.heading) * dt * speed;
      const z = root.position.z + Math.cos(npc.heading) * dt * speed;
      if (canRoam(x, z, root, .45, player)) {
        root.position.x = x;
        root.position.z = z;
        walking = true;
      } else {
        npc.action = "walk";
        npc.heading += Math.PI * (.5 + Math.random() * .5);
      }
    }
    root.rotation.y = turnTo(root.rotation.y, npc.action === "wave" && playerDistance < 7 ? toPlayer : npc.heading, Math.min(1, dt * 5));
    const ease = THREE.MathUtils.clamp(Math.min(npc.age * 2, (npc.duration - npc.age) * 2), 0, 1);
    const stride = walking ? Math.sin(time * (6.5 + index * .3) + index) : 0;
    body.position.set(0, Math.abs(stride) * .035, 0);
    body.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    legs.forEach((limb, side) => limb.rotation.set((side ? stride : -stride) * .5, 0, 0));
    arms.forEach((limb, side) => limb.rotation.set((side ? -stride : stride) * .4, 0, (side ? 1 : -1) * .1));
    if (npc.cape) npc.cape.rotation.x = .08 + (walking ? .22 : .05) + Math.sin(time * 2.2 + index) * .05;

    if (npc.action === "look") head.rotation.y = playerDistance < 6 ? THREE.MathUtils.clamp(Math.atan2(Math.sin(toPlayer - root.rotation.y), Math.cos(toPlayer - root.rotation.y)), -1.2, 1.2) * ease : Math.sin(npc.age * 1.2) * .7 * ease;
    else if (npc.action === "kneel") {
      // One knee down, head bowed toward the resting knight.
      body.position.y = -.3 * ease;
      legs[0].rotation.x = -1.45 * ease;
      legs[1].rotation.x = .75 * ease;
      head.rotation.x = .55 * ease;
      body.rotation.x = .12 * ease;
      arms[0].rotation.x = -.9 * ease;
      arms[1].rotation.x = -.7 * ease;
    } else if (npc.action === "train") {
      if (index === 3) {
        // The bard plays instead of fighting.
        arms[1].rotation.set(-.95, 0, -.35 + Math.sin(npc.age * 11) * .16);
        arms[0].rotation.set(-1.05, 0, .15);
        body.rotation.z = Math.sin(npc.age * 3) * .08 * ease;
        head.rotation.z = Math.sin(npc.age * 3) * .12 * ease;
      } else if (index === 2) {
        arms[0].rotation.x = -1.5 * ease;
        arms[1].rotation.set(-1.4 * ease, 0, -.4 * ease + Math.max(0, Math.sin(npc.age * 2.4)) * .4);
        body.rotation.y = -.35 * ease;
      } else {
        const swing = Math.sin(npc.age * 4.2);
        arms[1].rotation.set((-1.5 + swing * 1.05) * ease, 0, .15);
        arms[0].rotation.x = -.8 * ease;
        body.rotation.y = swing * .3 * ease;
        legs[0].rotation.x = -.35 * ease;
        legs[1].rotation.x = .3 * ease;
      }
    } else if (npc.action === "wave") {
      const limb = arms[index === 4 ? 0 : 1];
      limb.rotation.set(0, 0, (index === 4 ? -1 : 1) * (2.5 + Math.sin(npc.age * 8) * .3) * ease);
    } else if (npc.action === "rest") {
      body.position.y = -.4 * ease;
      legs.forEach((leg, side) => leg.rotation.set(-1.4 * ease, 0, (side ? .2 : -.2) * ease));
      arms.forEach((limb) => limb.rotation.set(-.6 * ease, 0, 0));
      head.rotation.x = Math.sin(npc.age * .8) * .12;
    }
  }

  const clothPosition = standardCloth.geometry.attributes.position;
  function animateGuide(time: number, near: boolean, player: THREE.Vector3, dt: number) {
    const { root, body, head, arms } = captain;
    root.rotation.y = turnTo(root.rotation.y, near ? Math.atan2(player.x - root.position.x, player.z - root.position.z) : -.5, Math.min(1, dt * 4));
    body.position.y = Math.sin(time * 1.6) * .012;
    head.rotation.y = near ? 0 : Math.sin(time * .5) * .4;
    arms[1].rotation.set(0, 0, near ? 2.4 + Math.sin(time * 6) * .22 : .12);
    if (captain.cape) captain.cape.rotation.x = .14 + Math.sin(time * 2) * .06;
    for (let i = 0; i < clothPosition.count; i++) clothPosition.setZ(i, Math.sin(clothPosition.getX(i) * 8 + time * 4) * clothPosition.getX(i) * .14);
    clothPosition.needsUpdate = true;
  }

  function update(time: number, dt: number, player: THREE.Vector3) {
    residents.forEach((npc, index) => updateResident(npc, index, time, dt, player));
    horses.forEach((horse, index) => {
      horse.age += dt;
      const close = Math.hypot(player.x - horse.root.position.x, player.z - horse.root.position.z) < 3.2;
      if (horse.age > horse.duration) {
        horse.state = horse.state === "graze" ? "walk" : horse.state === "walk" ? "alert" : "graze";
        // Drift back toward the home pasture after straying.
        const away = Math.hypot(horse.root.position.x - horse.x, horse.root.position.z - horse.z) > 4;
        if (horse.state === "walk") horse.heading = away ? Math.atan2(horse.x - horse.root.position.x, horse.z - horse.root.position.z) : Math.random() * Math.PI * 2;
        horse.age = 0;
        horse.duration = horse.state === "graze" ? 5 + Math.random() * 5 : 2 + Math.random() * 2.5;
      }
      let walking = false;
      if (horse.state === "walk") {
        const x = horse.root.position.x + Math.sin(horse.heading) * dt * .9;
        const z = horse.root.position.z + Math.cos(horse.heading) * dt * .9;
        if (canRoam(x, z, horse.root, .95, player)) { horse.root.position.set(x, 0, z); walking = true; }
        else horse.heading += Math.PI * (.5 + Math.random() * .5);
      }
      horse.root.rotation.y = turnTo(horse.root.rotation.y, horse.heading, Math.min(1, dt * 2.2));
      const neck = close || horse.state === "alert" ? -.12 : walking ? .18 + Math.sin(time * 4) * .05 : 1.5 + Math.sin(time * 2.6 + index) * .05;
      horse.neck.rotation.x += (neck - horse.neck.rotation.x) * Math.min(1, dt * 2.5);
      horse.tail.rotation.set(0, 0, Math.sin(time * 2.4 + index) * .22);
      horse.body.position.y = walking ? Math.abs(Math.sin(time * 4)) * .03 : 0;
      horse.legs.forEach((limb, i) => { limb.rotation.x = walking ? Math.sin(time * 4 + (i === 0 || i === 3 ? 0 : Math.PI)) * .4 : 0; });
    });
    rabbits.forEach((rabbit) => {
      const distance = Math.hypot(player.x - rabbit.root.position.x, player.z - rabbit.root.position.z);
      if (rabbit.hop >= 1) {
        rabbit.rest -= dt * (distance < 3.5 ? 8 : 1);
        if (rabbit.rest <= 0) {
          rabbit.hop = 0;
          rabbit.rest = .4 + Math.random() * 2.4;
          rabbit.heading = distance < 3.5 ? Math.atan2(rabbit.root.position.x - player.x, rabbit.root.position.z - player.z) : rabbit.heading + (Math.random() - .5) * 2.4;
        }
      } else {
        rabbit.hop = Math.min(1, rabbit.hop + dt * 3);
        const x = rabbit.root.position.x + Math.sin(rabbit.heading) * dt * 2.2;
        const z = rabbit.root.position.z + Math.cos(rabbit.heading) * dt * 2.2;
        if (kit.isFree(x, z)) { rabbit.root.position.x = x; rabbit.root.position.z = z; }
        else rabbit.heading += 2;
      }
      rabbit.root.position.y = Math.sin(rabbit.hop * Math.PI) * .26;
      rabbit.root.rotation.set(-Math.cos(rabbit.hop * Math.PI) * (rabbit.hop < 1 ? .25 : 0), turnTo(rabbit.root.rotation.y, rabbit.heading, Math.min(1, dt * 9)), 0, "YXZ");
    });
    butterflies.forEach((butterfly, index) => {
      const t = time * (.55 + index * .03) + index * 1.7;
      butterfly.root.position.set(butterfly.x + Math.sin(t) * 1.1, .85 + Math.sin(t * 2.1) * .3, butterfly.z + Math.cos(t * .8) * .9);
      butterfly.root.rotation.y = Math.atan2(Math.cos(t), -Math.sin(t * .8));
      butterfly.wings.forEach((pivot, side) => { pivot.rotation.z = (side ? 1 : -1) * (.35 + Math.sin(time * 15 + index) * .75); });
    });
    doves.forEach(({ root, wings, index }) => {
      const t = time * .28 + index * .16;
      root.position.set(-5 + Math.cos(t) * (15 + index), 6.2 + Math.sin(t * 2 + index) * .6, -13 + Math.sin(t) * (9 + index * .6));
      root.rotation.y = Math.atan2(-Math.sin(t) * 15, Math.cos(t) * 9);
      wings.forEach((pivot, side) => { pivot.rotation.z = (side ? 1 : -1) * Math.sin(time * 8 + index * 1.3) * .6; });
    });
    const flight = time * .16;
    dragon.position.set(farCastle.x + Math.cos(flight) * 17, farCastle.y + 8 + Math.sin(flight * 2.3), farCastle.z + Math.sin(flight) * 9);
    dragon.rotation.set(0, Math.atan2(-Math.sin(flight) * 17, Math.cos(flight) * 9), .2, "YXZ");
    dragonWings.forEach((pivot, side) => { pivot.rotation.z = (side ? 1 : -1) * (.1 + Math.sin(time * 2.6) * .55); });
    flames.forEach((tongue, index) => { tongue.scale.set(1, .85 + Math.sin(time * (9 + index * 3) + index) * .2, 1); });
    fireLight.intensity = 12 + Math.sin(time * 11) * 1.4 + Math.sin(time * 19) * .8;
    rod.rotation.x = Math.sin(time * 1.3) * .025;
    bobber.position.y = -.07 + Math.sin(time * 2.4) * .025;
    angler.head.rotation.set(.12, Math.sin(time * .5) * .3, 0);
    ripples.forEach((ring, index) => ring.scale.setScalar(.3 + (time * .35 + index / 2) % 1 * 1.6));
    koi.forEach(({ root, angle, radius }, index) => {
      const t = angle + time * (.35 + index * .05);
      root.position.set(Math.sin(t) * radius, -.1, 2.3 + Math.cos(t) * radius * .8);
      root.rotation.y = t + Math.PI / 2;
    });
  }
  // Pose everything once, so reduced motion still shows a composed scene.
  update(0, 0, new THREE.Vector3(0, 0, 3));
  horses.forEach((horse) => { horse.neck.rotation.x = horse.state === "graze" ? 1.5 : 0; });

  return {
    guide: captain.root,
    animateGuide,
    update,
    isBlocked,
    obstacles: [
      ...tents.map(({ x, z }) => ({ x, z, r: 1.35 })),
      { ...fireSpot, r: .65 },
      { ...anglerSpot, r: .7 },
    ],
    snapshot: () => ({
      npcs: residents.map(({ root }) => [Number(root.position.x.toFixed(3)), Number(root.position.z.toFixed(3))]),
      actions: residents.map(({ action }) => action),
      shapes: residents.map(({ root }) => root.name),
      fauna: [...horses, ...rabbits, ...butterflies, ...doves].map(({ root }) => root.position.toArray().map((value) => Number(value.toFixed(3)))),
    }),
  };
}
