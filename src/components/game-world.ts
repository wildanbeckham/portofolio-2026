import * as THREE from "three";
import { navLinks } from "@/data/content";
import { mapInfo, type MapId } from "@/data/maps";
import { questCopy } from "@/data/quests";
import { maps } from "@/components/maps";
import { createMound, outlook } from "@/components/mound";
import { createCast } from "@/components/people/cast";
import { breathe } from "@/components/people/sculpt";
import { createPlinth } from "@/components/plinth";
import { createPortals } from "@/components/portals";
import { createPortraits, type Pose } from "@/components/portrait";
import { createQuests } from "@/components/quests";
import { createHum } from "@/components/quests/hum";
import { createShot } from "@/components/quests/shot";
import { flat, type Action } from "@/components/quests/stage";
import { sound } from "@/components/sound";
import { createStationLabels } from "@/components/station-labels";
import { nameKey } from "@/components/touch";
import { createVisitor } from "@/components/visitor";
import { bake, eyeLevel, type Creature, type Land, type Point, type Resident, type Toolkit } from "@/components/world-kit";

const keys = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " "]);
const ember = new THREE.Color("#ffb066");
/** On a slow line the world opens after this many milliseconds, and whoever is still on the way comes later. */
const patience = 8000;

export type GameWorld = ReturnType<typeof createGameWorld>;

export type WorldElements = {
  host: HTMLDivElement;
  hint: HTMLParagraphElement;
  /** One button per station. */
  labels: HTMLDivElement;
  /** A few empty paragraphs that become speech bubbles. */
  bubbles: HTMLDivElement;
};

export function createGameWorld(mapId: MapId, { host, hint, labels, bubbles }: WorldElements, onPortal: (index: number) => void, onError: () => void) {
  const map = maps[mapId];
  const info = mapInfo[mapId];
  const { stations, spawn, mill, palette, camera: shot } = map;
  const isMeadow = mapId === "meadow";
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  // Reading back what the driver says about every shader takes time the visitor would notice.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(shot.fov, 1, .1, shot.far);
  const target = new THREE.Vector3(0, 0.5, 0);
  const cameraGoal = new THREE.Vector3();
  const materials: THREE.Material[] = [];
  const material = (color: string, roughness = 0.8) => {
    const value = new THREE.MeshStandardMaterial({ color, roughness, flatShading: true });
    materials.push(value);
    return value;
  };
  const glow = (color: string) => {
    const value = new THREE.MeshBasicMaterial({ color });
    materials.push(value);
    return value;
  };
  const stone = material(palette.stone);
  const dark = material(palette.dark);
  const pale = material(palette.pale);
  const accent = material(palette.accent);
  const light = new THREE.HemisphereLight(0xc3d3c4, 0x2c3126, 2);
  scene.add(light);
  const sun = new THREE.DirectionalLight(0xe6dfbf, 1.8);
  const sunOffset = new THREE.Vector3(...map.sunOffset);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, far: 60 });
  sun.shadow.normalBias = 0.035;
  // Shadows refresh every other frame; the creatures move slowly enough to hide it.
  sun.shadow.autoUpdate = false;
  let shadowTick = 0;
  let reports = 0;
  scene.add(sun, sun.target);
  let disposed = false;
  /** The visitor can see the world. Until then nothing is drawn: the first picture would ask for one shader after the other, and the page would stand still. */
  let open = false;
  // People take longest, so they come first: while the page builds the land, their shaders are built and the visitor and the hero are downloaded.
  const cast = createCast({
    renderer, scene, camera, still: () => reduced.matches, hidden: () => !open,
    onArrival() {
      dirty = true;
      // At rest nobody poses the newcomer, nor what he holds.
      if (reduced.matches) life.settle(player.position);
      if (paused) render();
    },
  });
  cast.rehearse(map.lamps);
  const { visitor, root: player, ...figure } = createVisitor(cast, {
    isKnight: isMeadow, start: spawn, still: () => reduced.matches, onBusy: clearInput, touch() { dirty = true; },
  });
  /** Who this place is about. */
  const hero: Pose = isMeadow
    ? { name: "resting-knight", act: "sit", at: [0, .38, 0], turn: outlook, scale: 1.28 }
    : { name: "statue", act: "idle", at: [0, .99, 0], turn: 0, scale: 1.2 };
  const monument = cast.invite(hero.name, true);
  monument.root.position.set(...hero.at);
  monument.root.rotation.y = hero.turn;
  monument.root.scale.setScalar(hero.scale);
  monument.settle(hero.act);
  const land: Land = map.createLand(scene, {
    trails: map.trails.map((trail) => [...trail]),
    clearings: [...stations.map(({ x, z }) => ({ x, z, r: 3 })), { ...spawn, r: 2.6 }, { x: mill.x, z: mill.z, r: 3.2 }, ...map.clearings],
  });

  function mesh(geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) {
    const object = new THREE.Mesh(geometry, mat);
    object.position.set(x, y, z);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) {
    return mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
  }

  const obstacles = [...land.obstacles];
  // A windmill turns at the end of the western trail: abandoned in the swamp, in full sail in the meadow.
  const windmill = new THREE.Group();
  windmill.position.set(mill.x, 0, mill.z);
  windmill.rotation.y = mill.turn;
  windmill.scale.setScalar(mill.scale);
  scene.add(windmill);
  mesh(new THREE.CylinderGeometry(.85, .95, .16, 8), stone, 0, .05, 0, windmill);
  obstacles.push({ x: windmill.position.x, z: windmill.position.z, r: 1.15 * mill.scale });
  mesh(new THREE.CylinderGeometry(.25, .5, 2.7, 8), pale, 0, 1.35, 0, windmill);
  mesh(new THREE.ConeGeometry(.55, .65, 8), material(palette.millRoof), 0, 3, 0, windmill);
  const rotor = new THREE.Group();
  rotor.position.set(0, 2.35, .48);
  windmill.add(rotor);
  mesh(new THREE.SphereGeometry(.17, 10, 8), dark, 0, 0, .05, rotor);
  for (let i = 0; i < 4; i++) {
    const blade = mesh(new THREE.BoxGeometry(.09, 1.2, .07).translate(0, .7, 0), dark, 0, 0, 0, rotor);
    blade.rotation.z = i * Math.PI / 2 + (mill.ruined && i === 2 ? .16 : 0);
    // Torn sails: each blade has lost a different strip.
    for (let strip = 0; strip < 4; strip++) if (!mill.ruined || strip !== i) box(mill.ruined ? .3 - (strip + i) % 3 * .06 : .34, .15, .045, pale, .13, .6 + strip * .19, .04, blade);
  }
  bake(windmill);
  const portals = createPortals({ scene, mesh, box, glow }, stations, map.portal, { dark, pale, accent });
  obstacles.push(...portals.obstacles);
  materials.push(...portals.materials);
  const stationLabels = createStationLabels(labels, stations);
  const orbit = portals.gates[1]?.orbit;
  host.dataset.windmill = `${windmill.position.x},${windmill.position.z}`;

  // The lantern he carries through the swamp. On the meadow the sky is enough.
  const lantern = map.day.lantern ? new THREE.PointLight(0xffcf94, map.day.lantern, 10, 1.7) : null;
  if (lantern) scene.add(lantern);

  const altar = new THREE.Group();
  scene.add(altar);
  const plinth = isMeadow ? null : createPlinth({ mesh, material }, altar, { stone, pale });
  if (plinth) bake(altar, [plinth.name]); else createMound(altar, (value) => materials.push(value));
  obstacles.push({ x: 0, z: 0, r: 1.8 });

  const crowd: Creature[] = [];
  const people: Resident[] = [];
  const sails = { x: mill.x + Math.sin(mill.turn) * .5 * mill.scale, z: mill.z + Math.cos(mill.turn) * .5 * mill.scale, top: 3.7 * mill.scale, wide: 1.2 * mill.scale };
  const closeUp = createShot(camera, shot, { scene, visitor: player, obstacles, crowd, people, screens: land.screens, posts: land.posts, curtains: [...land.curtains ?? [], ...portals.curtains], blinds: [sails, ...map.fires.map(({ x, z }) => ({ x, z, top: 2.2, wide: .45 }))] });
  const kit: Toolkit = {
    scene, mesh, box, material, glow, cast,
    isFree: (x, z, from) => land.canWalk(x, z) && !obstacles.some((o) => {
      const next = (x - o.x) ** 2 + (z - o.z) ** 2;
      return next < (o.r + .15) ** 2 && !(from && next > (from.x - o.x) ** 2 + (from.z - o.z) ** 2);
    }),
    // Nobody loiters at a portal: E should mean the portal there, and one step too many leads through it.
    landings: [spawn, ...stations.map((station) => ({ x: station.x, z: station.z + station.approach })), ...[stations[1], stations[2]].map(({ x, z }) => ({ x, z, r: 2.6 }))],
    intrudes: closeUp.intrudes,
    wayOut: closeUp.wayOut,
    noise(cue, at, reach, options) {
      const away = flat(player.position, at);
      const volume = (options?.volume ?? 1) * Math.max(0, 1 - away / reach) ** 2;
      if (volume < .015) return;
      // The first column of the camera's matrix points to the right of the picture.
      const { elements } = camera.matrixWorld;
      const aside = (at.x - player.position.x) * elements[0] + (at.z - player.position.z) * elements[2];
      sound.play(cue, { ...options, volume, pan: aside / (away + 2.5) * .8 });
    },
  };
  const life = map.createLife(kit);
  obstacles.push(...life.obstacles);
  crowd.push(...life.crowd);
  people.push(...life.residents);
  const service = life.guide;
  service.position.set(stations[3].x, 0, stations[3].z);
  const serviceMarker = mesh(new THREE.OctahedronGeometry(.12), accent, stations[3].x, 2.7, stations[3].z);
  obstacles.push({ x: stations[3].x, z: stations[3].z, r: .85 });
  const isOpen = (x: number, z: number) => land.canWalk(x, z) && !obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.r);
  /** People and animals are solid too, but how close they let him come is negotiable. */
  const canMove = (x: number, z: number, berth = .4) => isOpen(x, z) && !life.isBlocked(x, z, player.position, berth);
  /** Where a step leads: round things turn him aside, so he brushes past a tree instead of sticking to it. */
  function past(x: number, z: number): Point {
    const thing = obstacles.find((o) => Math.hypot(x - o.x, z - o.z) < o.r);
    if (!thing) return { x, z };
    // A hair beyond the rim, or rounding could leave him just inside.
    const out = (thing.r + .001) / (Math.hypot(x - thing.x, z - thing.z) || 1);
    return { x: thing.x + (x - thing.x) * out, z: thing.z + (z - thing.z) * out };
  }
  /** How much of a step there is room for. With all or nothing he would stop and go behind whoever walks more slowly, and be thrown about by it. */
  function room(dx: number, dz: number, berth?: number) {
    const { x, z } = player.position;
    let part = 1;
    while (part > .05 && !canMove(x + dx * part, z + dz * part, berth)) part /= 2;
    return part > .05 ? part : 0;
  }
  // The shade under him, dark between his feet and gone at arm's length.
  const shade = new THREE.RingGeometry(0, .56, 28, 5).rotateX(-Math.PI / 2);
  shade.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: shade.attributes.position.count }, (_, i) => {
    const reach = Math.hypot(shade.attributes.position.getX(i), shade.attributes.position.getZ(i)) / .56;
    // Rounding puts some points of the rim a hair beyond it.
    return [.04, .07, .05, .62 * Math.max(0, 1 - reach * reach) ** 1.6];
  }).flat(), 4));
  const shadowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  materials.push(shadowMaterial);
  const shadow = mesh(shade, shadowMaterial, 0, .045, 2.3);
  shadow.castShadow = false;

  const pressed = new Set<string>();
  /** How the thumb leans on the stick of a phone: to the right and toward the visitor, both together 1 at most. */
  const stick = { x: 0, y: 0 };
  /** Where the visitor is trying to go: one unit long, or zero. */
  const wish = { x: 0, z: 0 };
  const pointer = new THREE.Vector2();
  const hum = createHum();
  /** Where the camera would be if nobody were talking. */
  const trailing = new THREE.Vector3();
  const partner = new THREE.Vector3();
  let paused = false;
  /** The visitor looked away: the world lives on, but nothing they have to react to happens. */
  let away = false;
  let warmth = 0;
  let walked = 0;
  /** Seconds he has been on his feet: before long nobody needs to be told the keys. */
  let practice = 0;
  let offer: Action | null | undefined;
  let said = "";
  let contextLost = false;
  let visible = true;
  let lastTime = 0;
  let elapsed = 0;
  let weatherTime = 0;
  let velocityY = 0;
  let nearby = -1;
  let enteredPortal = -1;
  let distance = 19;
  let dirty = true;
  /** What changes in this picture may only show in the next one. */
  let again = false;
  /** Whether motion was off in the last picture. */
  let calm = reduced.matches;
  let lanternPower: number = map.day.lantern;

  const quests = createQuests(mapId, {
    kit, life, visitor, camera, obstacles, canMove, shot: closeUp, hum,
    still: () => reduced.matches,
    touch() {
      dirty = again = true;
      // Behind a dialog nothing runs, but a story that starts over is still put back at once.
      if (paused) queueMicrotask(refresh);
    },
    warm(amount) { warmth = amount; land.setWarmth?.(amount); setMood(); },
  }, host, bubbles);
  function refresh() {
    if (disposed || !paused || !dirty) return;
    quests.update(weatherTime, 0);
    render();
    // Whoever asked for a picture meanwhile is in this one. Time stands still, so asking again would never end.
    dirty = again = false;
  }
  const stationOffers: Action[] = stations.map((_, index) => ({
    target: `station:${index}`,
    hint: index === 0 ? info.statueHint : index === 3 ? `${info.guide.name}. Tekan E atau Interaksi untuk melihat layanan dan kontak.` : `Portal ${navLinks[index].label}. Berjalan masuk atau tekan E.`,
    run: () => onPortal(index),
  }));

  /** `dt` is how much time has passed since the last picture, for whatever slides on the screen. */
  function render(dt = 0) {
    // A picture that was lost cannot come back: what the people are made of was let go once it had been drawn.
    if (open && !disposed && !contextLost) {
      // Keep the shadow area centered on the visitor; whole steps prevent shimmering edges.
      sun.target.position.set(Math.round(player.position.x / 2) * 2, 0, Math.round(player.position.z / 2) * 2 - 3);
      sun.position.copy(sun.target.position).add(sunOffset);
      if (lantern) figure.lamp(lantern.position);
      sun.shadow.needsUpdate = dirty || shadowTick++ % 2 === 0;
      camera.updateMatrixWorld();
      land.update(weatherTime, player.position, camera, closeUp.second(player.position, partner), reduced.matches ? 0 : dt);
      renderer.render(scene, camera);
      stationLabels.place(camera, player.position, dirty || reduced.matches, dt);
      if (dirty || ++reports % 6 === 0) report();
    }
  }
  /** What is going on, for the checks in scripts/. Ten times a second is plenty. */
  function report() {
    const { npcs, actions, shapes, fauna } = life.snapshot();
    host.dataset.weather = `${weatherTime.toFixed(4)},${rotor.rotation.z.toFixed(4)}`;
    host.dataset.npcs = JSON.stringify(npcs);
    host.dataset.npcActions = actions.join(",");
    host.dataset.npcShapes = shapes.join(",");
    host.dataset.fauna = JSON.stringify(fauna);
    host.dataset.portalTime = String(orbit?.rotation.z);
  }
  /** He stands still at once. A key that is held on reports again by itself, and so does a thumb on the stick, which is never quite still. */
  function clearInput() { pressed.clear(); stick.x = stick.y = 0; figure.halt(); }
  function detectStation() {
    const next = stations.findIndex((station) => flat(player.position, station) < station.reach);
    if (next !== nearby || dirty) {
      nearby = next;
      host.dataset.nearby = String(next);
    }
    // What E does here: a story in progress first, then the portfolio, then small talk.
    const best = quests.engaged() ? null : quests.action(stations[next]) ?? (next < 0 ? quests.person() : stationOffers[next]);
    if (best !== offer) {
      offer = best;
      host.dataset.target = best?.target ?? "";
    }
    // With nothing in reach the line tells how to go on: with the story, or else to the portfolio.
    const line = best?.hint ?? (quests.guiding() ? questCopy.follow : info.hint);
    if (line !== said) hint.textContent = nameKey(said = line);
    const inside = stations.findIndex((station) => station.kind === "portal" && Math.abs(player.position.x - station.x) < .65 && Math.abs(player.position.z - station.z) < .5 && player.position.y < .8);
    if (inside < 0) enteredPortal = -1;
    else if (inside !== enteredPortal && !paused) {
      enteredPortal = inside;
      sound.play("portal");
      paused = true;
      schedule();
      onPortal(inside);
    }
  }
  /** Whoever is close enough to draw a look. */
  function passing(): [Point | null, number?] {
    let best: Resident | null = null;
    let nearest = 3.4;
    for (const who of life.residents) {
      const away = flat(who.root.position, player.position);
      if (away < nearest) { nearest = away; best = who; }
    }
    return best ? [best.root.position, best.root.position.y + eyeLevel(best)] : [null];
  }
  /** Tell the sound side what is close enough to be heard. */
  function listen() {
    stations.forEach((station) => { if (station.kind === "portal") hum.near("portal", flat(player.position, station), 7); });
    hum.near("mill", flat(player.position, mill), 10);
    hum.near("water", Math.max(0, land.shore(player.position.x, player.position.z)), 6);
    map.fires.forEach((fire) => hum.near("fire", flat(player.position, fire), 7));
    map.pots.forEach((pot) => hum.near("pot", flat(player.position, pot), 5));
    hum.flush();
  }
  function updateCamera(instant: boolean, dt = .016) {
    const amount = reduced.matches ? 0 : 1;
    // Tracking is essential on the larger map; reduced motion removes lag and parallax.
    const followX = player.position.x;
    const followZ = player.position.z;
    target.set(followX, shot.aim * (isMeadow ? distance / 17 : 1), followZ);
    cameraGoal.set(distance * shot.side + pointer.x * 1.25 * amount + followX, distance * shot.height - pointer.y * .8 * amount, distance * shot.back + followZ);
    if (instant) trailing.copy(cameraGoal);
    else trailing.lerp(cameraGoal, 1 - Math.exp(-4 * dt));
    camera.position.copy(trailing);
    closeUp.apply(target, dt, instant);
    camera.lookAt(target);
    host.dataset.camera = `${camera.position.x.toFixed(3)},${camera.position.y.toFixed(3)},${target.y.toFixed(3)}`;
  }
  function frame(time: number) {
    const dt = Math.min((time - (lastTime || time)) / 1000, .04);
    lastTime = time;
    elapsed += dt;
    // Asked here, because Chrome never reports a change to somebody who has read it already.
    if (calm !== reduced.matches) {
      calm = reduced.matches;
      // Whoever was on his way stops for good now, and not in the middle of a step.
      if (calm) life.settle(player.position);
      dirty = true;
    }
    if (!reduced.matches) {
      weatherTime += dt;
      rotor.rotation.z = -weatherTime * .35;
      // Uneven flicker, like a flame in damp air.
      if (lantern) lantern.intensity = lanternPower * (1 + Math.sin(weatherTime * 9) * .06 + Math.sin(weatherTime * 23.7) * .05);
    }
    const free = Number(!figure.isBusy());
    const right = stick.x * free + Number(pressed.has("d") || pressed.has("arrowright")) - Number(pressed.has("a") || pressed.has("arrowleft"));
    const forward = stick.y * free + Number(pressed.has("s") || pressed.has("arrowdown")) - Number(pressed.has("w") || pressed.has("arrowup"));
    const length = Math.hypot(right, forward);
    // Match movement to the camera's screen axes; normalize diagonal speed.
    wish.x = length && (right * .91 + forward * .41) / length;
    wish.z = length && (-right * .41 + forward * .91) / length;
    const { x: dx, z: dz } = figure.stride(wish, Math.min(length, 1), dt);
    if (dx || dz) {
      const { x, z } = player.position;
      const end = past(x + dx, z + dz);
      if (canMove(end.x, end.z)) Object.assign(player.position, end);
      else {
        player.position.x += dx * room(dx, 0);
        player.position.z += dz * room(0, dz);
        // Wedged between somebody and something round, neither axis alone leads anywhere: take the step as a whole, and they give way a little.
        if (player.position.x === x && player.position.z === z) {
          const part = room(dx, dz, .15);
          player.position.x += dx * part;
          player.position.z += dz * part;
        }
      }
      // One step sounds for every unit walked, never in the air.
      if (player.position.y === 0) walked += Math.hypot(player.position.x - x, player.position.z - z);
      if (walked > .97) { walked = 0; sound.play("step"); }
    }
    if (length && practice < 10 && (practice += dt) >= 10) host.dataset.practised = "true";
    if (player.position.y > 0 || velocityY > 0) {
      dirty = true;
      velocityY = figure.glides() ? Math.max(-1.7, velocityY - (velocityY > 0 ? 9 : 4) * dt) : velocityY - 12 * dt;
      player.position.y = Math.max(0, player.position.y + velocityY * dt);
      if (player.position.y === 0) { velocityY = 0; sound.play("land"); }
    }
    figure.glance(...passing());
    figure.animate(dt);
    shadow.position.set(player.position.x, .045, player.position.z);
    shadow.scale.setScalar(1 - Math.min(player.position.y * .2, .35));
    portals.gates.forEach((gate) => gate?.update(reduced.matches ? 0 : elapsed + gate.index, gate.index === nearby));
    if (!reduced.matches) {
      life.update(weatherTime, dt, player.position, wish);
      life.animateGuide(nearby === 3, player.position, dt);
      serviceMarker.rotation.y = elapsed;
    }
    serviceMarker.visible = !closeUp.taken();
    quests.update(weatherTime, away ? 0 : dt);
    detectStation();
    listen();
    updateCamera(reduced.matches, dt);
    host.dataset.playerX = player.position.x.toFixed(3);
    host.dataset.playerTurn = player.rotation.y.toFixed(3);
    host.dataset.playerZ = player.position.z.toFixed(3);
    host.dataset.playerY = player.position.y.toFixed(3);
    if (!reduced.matches || length || velocityY || dirty) render(dt);
    dirty = again;
    again = false;
  }
  function schedule() {
    lastTime = 0;
    clearInput();
    renderer.setAnimationLoop(open && !contextLost && !paused && visible && !document.hidden ? frame : null);
  }
  function resize() {
    const { width, height } = host.getBoundingClientRect();
    // Zooming the page changes how many pixels there are to fill.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    distance = camera.aspect < 1 ? Math.max(24, 15 / camera.aspect) : 17;
    land.setView(distance, renderer.domElement.height, camera.fov);
    camera.updateProjectionMatrix();
    closeUp.fit(width, height);
    stationLabels.measure(width, height);
    updateCamera(true);
    dirty = true;
    render();
  }
  function pointerMove(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    const rect = host.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, (event.clientY - rect.top) / rect.height * 2 - 1);
  }
  function pointerLeave() { pointer.set(0, 0); }
  function setMood() {
    const mood = document.documentElement.classList.contains("dark") ? map.night : map.day;
    // Lit braziers give the whole map a little of their color.
    light.intensity = mood.fill * (1 + warmth * .06);
    light.color.set(mood.sky).lerp(ember, warmth * .16);
    light.groundColor.set(mood.ground).lerp(ember, warmth * .14);
    sun.intensity = mood.key;
    sun.color.set(mood.sun).lerp(ember, warmth * .1);
    lanternPower = mood.lantern;
    if (lantern) lantern.intensity = lanternPower;
  }
  function themeChange() {
    const isDark = document.documentElement.classList.contains("dark");
    land.setNight(isDark);
    cast.setNight(isDark);
    life.setNight(isDark, reduced.matches);
    if (reduced.matches) life.settle(player.position);
    setMood();
    if (!contextLost) sound.scene(mapId, isDark);
    host.dataset.map = mapId;
    host.dataset.sky = isDark ? "night" : "dusk";
    dirty = true;
    render();
  }
  function lostContext(event: Event) { event.preventDefault(); contextLost = true; renderer.setAnimationLoop(null); clearInput(); quests.interrupt(); sound.scene(null); onError(); }
  function lookAway() { away = true; clearInput(); }
  function lookBack() { away = false; }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); });
  intersection.observe(host);
  const themeObserver = new MutationObserver(themeChange);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  host.addEventListener("pointermove", pointerMove);
  host.addEventListener("pointerleave", pointerLeave);
  window.addEventListener("blur", lookAway);
  for (const type of ["focus", "pointerdown", "keydown"]) window.addEventListener(type, lookBack);
  document.addEventListener("visibilitychange", schedule);
  renderer.domElement.addEventListener("webglcontextlost", lostContext);
  resize();
  themeChange();
  // Asked for all at once, the shaders of the land are built side by side.
  const opening = Promise.race([Promise.all([renderer.compileAsync(scene, camera), cast.ready()]), new Promise((go) => setTimeout(go, patience))]).then(async () => {
    if (disposed) return;
    open = dirty = true;
    schedule();
    render();
    // The very first drawing keeps the graphics card busy, and nobody should see that.
    await breathe(); await breathe();
  });

  function jump() {
    if (!paused && visible && !figure.isBusy() && player.position.y === 0) { velocityY = 4.4; dirty = true; sound.play("jump"); }
  }
  const portraits = createPortraits([
    { set: altar, star: hero, still: true, frame: isMeadow ? [2.9, 2.5, .98] : [2.3, 3.1, 1.83] }, { set: portals.gates[1]?.root }, { set: portals.gates[2]?.root },
    { star: { name: service.name, act: isMeadow ? "wave" : "beckon", at: [0, 0, 0], turn: 0, scale: 1 }, frame: isMeadow ? [2.1, 3.3, 1.5] : [1.7, 2.6, 1.14] },
  ], isMeadow ? 0x4a4438 : 0x354e40, reduced);
  return {
    /** Settles when there is something to see. */
    ready: () => opening,
    /** Show what belongs to a section on a stage of its own. Returns how to put it away. */
    preview: portraits.show,
    setKey(key: string, down: boolean) {
      if (!keys.has(key)) return false;
      if (pressed.has(key) !== down) dirty = true;
      if (!down) pressed.delete(key);
      else if (!paused && visible && !figure.isBusy()) {
        if (key === " " && !pressed.has(key)) jump();
        pressed.add(key);
      }
      return true;
    },
    steer(x: number, y: number) {
      // Only when he sets off or stops: the thumb moves in every picture, and would ask for all the shadows every time.
      if (!(x || y) !== !(stick.x || stick.y)) dirty = true;
      stick.x = x;
      stick.y = y;
    },
    jump,
    clearInput,
    /** Do whatever E does here. Someone talking gets the next line. */
    interact() {
      if (paused) return;
      if (quests.engaged()) { quests.advance(); return; }
      // Something may have ended since the last picture, and left him free for the next.
      detectStation();
      if (!paused) offer?.run();
    },
    // What changed behind a dialog reaches the camera and the visitor in the next picture, and the signs in the one after.
    pause(value: boolean) { paused = value; if (value) quests.hush(); else dirty = again = true; schedule(); },
    reset() { quests.interrupt(); figure.place(spawn.x, spawn.z, 0); velocityY = 0; enteredPortal = -1; clearInput(); pointerLeave(); dirty = true; detectStation(); updateCamera(true); render(); },
    leavePortal() {
      const station = stations[enteredPortal];
      if (station) figure.place(station.x, station.z + 1.3);
      enteredPortal = -1;
      velocityY = 0;
      clearInput();
      dirty = true;
      detectStation();
      updateCamera(true);
      render();
    },
    visit(index: number) {
      const station = stations[index];
      if (!station) return;
      quests.interrupt();
      figure.place(station.x, station.z + station.approach, Math.PI);
      velocityY = 0;
      clearInput();
      dirty = true;
      detectStation();
      updateCamera(true);
      render();
    },
    dispose() {
      portraits.close();
      disposed = true;
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect(); intersection.disconnect(); themeObserver.disconnect();
      host.removeEventListener("pointermove", pointerMove); host.removeEventListener("pointerleave", pointerLeave);
      window.removeEventListener("blur", lookAway); document.removeEventListener("visibilitychange", schedule);
      for (const type of ["focus", "pointerdown", "keydown"]) window.removeEventListener(type, lookBack);
      renderer.domElement.removeEventListener("webglcontextlost", lostContext);
      sound.scene(null);
      quests.dispose();
      life.dispose?.();
      cast.dispose();
      land.dispose();
      scene.traverse((object) => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
      materials.forEach((value) => value.dispose());
      plinth?.texture.dispose();
      // A browser keeps the last sixteen contexts with all their buffers, unless they are handed back.
      renderer.dispose();
      if (!contextLost) renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
