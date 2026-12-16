import * as THREE from "three";
import { navLinks } from "@/data/content";
import { mapInfo, type MapId } from "@/data/maps";
import { maps } from "@/components/maps";
import { createRestingKnight } from "@/components/meadow-life";

const keys = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " "]);

export type GameWorld = ReturnType<typeof createGameWorld>;

export function createGameWorld(mapId: MapId, host: HTMLDivElement, hint: HTMLParagraphElement, labels: HTMLDivElement, onPortal: (index: number) => void, onError: () => void) {
  const map = maps[mapId];
  const info = mapInfo[mapId];
  const { stations, spawn, mill, palette, camera: shot } = map;
  const isMeadow = mapId === "meadow";
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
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
  scene.add(sun, sun.target);
  const land = map.createLand(scene, {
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
    const blade = new THREE.Group();
    blade.rotation.z = i * Math.PI / 2 + (mill.ruined && i === 2 ? .16 : 0);
    rotor.add(blade);
    box(.09, 1.2, .07, dark, 0, .7, 0, blade);
    // Torn sails: each blade has lost a different strip.
    for (let strip = 0; strip < 4; strip++) if (!mill.ruined || strip !== i) box(mill.ruined ? .3 - (strip + i) % 3 * .06 : .34, .15, .045, pale, .13, .6 + strip * .19, .04, blade);
  }
  let disposed = false;
  const portalMaterial = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, strength: { value: 0 }, low: { value: new THREE.Color().setStyle(map.portal.low, THREE.LinearSRGBColorSpace) }, high: { value: new THREE.Color().setStyle(map.portal.high, THREE.LinearSRGBColorSpace) } },
    vertexShader: `varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform float time; uniform float strength; uniform vec3 low; uniform vec3 high;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float angle = atan(p.y, p.x);
        float spiral = pow(0.5 + 0.5 * sin(angle * 3.0 + r * 19.0 - time * 2.2), 3.0);
        float ripple = 0.5 + 0.5 * sin(r * 32.0 - time * 3.0);
        float rim = smoothstep(0.65, 0.98, r);
        vec3 color = mix(low, high, spiral * 0.65 + rim * 0.35);
        float alpha = (0.4 + spiral * 0.28 + rim * 0.22 + ripple * 0.06 + strength * 0.08) * (1.0 - smoothstep(0.94, 1.0, r));
        gl_FragColor = vec4(color, alpha);
      }`,
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
  materials.push(portalMaterial);
  const energyMaterial = new THREE.MeshBasicMaterial({ color: map.portal.energy });
  materials.push(energyMaterial);
  function animatePortal(root: THREE.Group) {
    const surface = root.getObjectByName("vortex") as THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
    const orbit = root.getObjectByName("orbit")!;
    const beacon = root.getObjectByName("beacon")!;
    return (time: number, active = false) => {
      surface.material.uniforms.time.value = time;
      surface.material.uniforms.strength.value = active ? 1 : 0;
      orbit.rotation.z = -time * .32;
      orbit.scale.setScalar((active ? 1.06 : 1) + Math.sin(time * 2) * .018);
      beacon.rotation.y = time;
      beacon.position.y = 3 + Math.sin(time * 2) * .12;
    };
  }
  const rings = stations.map((station, index) => {
    if (station.kind !== "portal") return null;
    const root = new THREE.Group();
    root.position.set(station.x, 0, station.z);
    scene.add(root);
    obstacles.push(...[-.96, .96].map((side) => ({ x: station.x + side, z: station.z, r: .35 })));
    mesh(new THREE.CylinderGeometry(1.05, 1.15, .17, 24), dark, 0, .06, 0, root);
    box(.26, 1.6, .4, pale, -.96, .85, 0, root);
    box(.26, 1.6, .4, pale, .96, .85, 0, root);
    const arch = mesh(new THREE.TorusGeometry(.96, .14, 8, 24, Math.PI), pale, 0, 1.65, 0, root);
    arch.castShadow = false;
    const ring = mesh(new THREE.TorusGeometry(.82, .045, 6, 40), energyMaterial, 0, 1.25, 0, root);
    ring.scale.y = 1.35;
    const surfaceMaterial = portalMaterial.clone();
    materials.push(surfaceMaterial);
    const surface = mesh(new THREE.CircleGeometry(.8, 40), surfaceMaterial, 0, 1.25, .015, root);
    surface.name = "vortex";
    surface.scale.y = 1.35;
    surface.castShadow = false;
    const ellipse = new THREE.Group();
    ellipse.position.set(0, 1.25, .08);
    ellipse.scale.y = 1.35;
    root.add(ellipse);
    const orbit = new THREE.Group();
    orbit.name = "orbit";
    ellipse.add(orbit);
    for (let i = 0; i < 3; i++) {
      const arc = mesh(new THREE.TorusGeometry(.72 - i * .12, .012, 4, 32, Math.PI * 1.15), energyMaterial, 0, 0, i * .02, orbit);
      arc.rotation.z = i * Math.PI * .7;
    }
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      mesh(new THREE.OctahedronGeometry(i % 3 ? .027 : .045), energyMaterial, Math.cos(a) * .9, Math.sin(a) * .9, Math.sin(a * 3) * .13, orbit);
    }
    const glow = new THREE.PointLight(map.portal.energy, map.portal.glow, 9, 1.8);
    glow.position.set(station.x, 1.5, station.z + .9);
    scene.add(glow);
    const beacon = mesh(new THREE.OctahedronGeometry(.16, 0), accent, 0, 3, 0, root);
    beacon.name = "beacon";
    return { root, update: animatePortal(root), index };
  });
  const labelNodes = Array.from(labels.querySelectorAll("button"));
  const projected = new THREE.Vector3();

  function robot(coat: THREE.Material, shell = pale, trim = dark, eyes: THREE.Material = energyMaterial) {
    const root = new THREE.Group();
    scene.add(root);
    const body = new THREE.Group();
    root.add(body);
    box(.55, .62, .4, coat, 0, .72, 0, body);
    box(.7, .52, .56, shell, 0, 1.29, 0, body);
    box(.55, .24, .035, trim, 0, 1.29, .3, body);
    box(.1, .075, .03, eyes, -.14, 1.3, .326, body);
    box(.1, .075, .03, eyes, .14, 1.3, .326, body);
    box(.06, .22, .06, trim, 0, 1.65, 0, body);
    mesh(new THREE.SphereGeometry(.085, 8, 6), coat, 0, 1.79, 0, body);
    const legs = [-1, 1].map((side) => box(.18, .38, .24, trim, side * .18, .22, 0, body));
    const arms = [-1, 1].map((side) => box(.15, .48, .19, shell, side * .4, .72, 0, body));
    return { root, body, legs, arms };
  }
  const { root: player, body, legs, arms } = robot(accent);
  player.position.set(spawn.x, 0, spawn.z);
  const flameMaterial = new THREE.MeshBasicMaterial({ color: "#ffc06b" });
  materials.push(flameMaterial);
  function lantern(arm: THREE.Object3D) {
    box(.2, .05, .2, dark, 0, -.3, .16, arm);
    box(.13, .16, .13, flameMaterial, 0, -.4, .16, arm);
    box(.2, .04, .2, dark, 0, -.5, .16, arm);
  }
  if (isMeadow) {
    // Dressed for the field: plumed helm, cape, sword and a shield on the back.
    const steel = material("#8b969b", .45);
    const gold = material("#c79a45", .45);
    const crimson = material("#a3322d");
    crimson.side = THREE.DoubleSide;
    box(.78, .2, .64, steel, 0, 1.52, 0, body);
    box(.6, .12, .5, steel, 0, 1.67, 0, body);
    box(.08, .34, .06, gold, 0, 1.5, .33, body);
    for (const side of [-1, 1]) {
      box(.08, .42, .5, steel, side * .37, 1.26, -.02, body);
      box(.26, .16, .32, steel, side * .42, .98, 0, body);
    }
    for (let i = 0; i < 5; i++) mesh(new THREE.ConeGeometry(.085, .36, 5), crimson, 0, 1.86 - i * .05, .12 - i * .1, body).rotation.x = -.4 - i * .3;
    const cape = box(.62, .78, .04, crimson, 0, .66, -.3, body);
    cape.rotation.x = .14;
    box(.22, .22, .03, gold, 0, .78, .215, body).rotation.z = Math.PI / 4;
    const sword = new THREE.Group();
    sword.position.set(0, -.28, .1);
    sword.rotation.x = Math.PI / 2 + .2;
    arms[1].add(sword);
    box(.07, .95, .025, steel, 0, .56, 0, sword);
    box(.28, .05, .06, gold, 0, .08, 0, sword);
  } else lantern(arms[1]);
  // Warm light the robot carries: always in the swamp, only after dark in the meadow.
  const lanternLight = new THREE.PointLight(0xffa851, 18, 10, 1.7);
  scene.add(lanternLight);

  const altar = new THREE.Group();
  scene.add(altar);
  if (isMeadow) createRestingKnight({ mesh, box, material }, altar);
  else {
    // A stepped stone altar and a larger, motionless carving at the center of the clearing.
    mesh(new THREE.CylinderGeometry(1.55, 1.7, .18, 8), stone, 0, .06, 0, altar);
    mesh(new THREE.CylinderGeometry(1.2, 1.4, .2, 8), pale, 0, .24, 0, altar);
    box(1.05, .55, .95, stone, 0, .6, 0, altar);
    box(1.2, .12, 1.1, pale, 0, .93, 0, altar);
    box(.55, .19, .035, dark, 0, .61, .49, altar);
    const statue = robot(pale, pale, stone, stone);
    altar.add(statue.root);
    statue.root.position.y = .99;
    statue.root.scale.setScalar(1.25);
    statue.arms[0].rotation.x = -.65;
    box(.34, .4, .09, stone, -.5, .88, .24, statue.body).rotation.x = -.35;
  }
  obstacles.push({ x: 0, z: 0, r: 1.8 });

  const life = map.createLife({
    scene, mesh, box, material,
    glow(color) {
      const value = new THREE.MeshBasicMaterial({ color });
      materials.push(value);
      return value;
    },
    isFree: (x, z) => land.canWalk(x, z) && !obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + .15),
    landings: [spawn, ...stations.map((station) => ({ x: station.x, z: station.z + station.approach }))],
  });
  obstacles.push(...life.obstacles);
  const service = life.guide;
  service.position.set(stations[3].x, 0, stations[3].z);
  const serviceMarker = mesh(new THREE.OctahedronGeometry(.12), accent, stations[3].x, 2.7, stations[3].z);
  obstacles.push({ x: stations[3].x, z: stations[3].z, r: .85 });
  const canMove = (x: number, z: number) => land.canWalk(x, z)
    && !obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.r)
    && !life.isBlocked(x, z, player.position, .4);
  const shadowMaterial = new THREE.MeshBasicMaterial({ color: "#0b130e", transparent: true, opacity: .35, depthWrite: false });
  materials.push(shadowMaterial);
  const shadow = mesh(new THREE.CircleGeometry(.5, 24), shadowMaterial, 0, .045, 2.3);
  shadow.rotation.x = -Math.PI / 2;
  shadow.castShadow = false;

  const pressed = new Set<string>();
  const pointer = new THREE.Vector2();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let paused = false;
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
  let lanternPower: number = map.day.lantern;

  function render() {
    if (!disposed) {
      // Keep the shadow area centered on the robot; whole steps prevent shimmering edges.
      sun.target.position.set(Math.round(player.position.x / 2) * 2, 0, Math.round(player.position.z / 2) * 2 - 3);
      sun.position.copy(sun.target.position).add(sunOffset);
      lanternLight.position.set(player.position.x + .3, player.position.y + 1.5, player.position.z + .5);
      sun.shadow.needsUpdate = dirty || shadowTick++ % 2 === 0;
      camera.updateMatrixWorld();
      land.update(weatherTime, player.position, camera);
      renderer.render(scene, camera);
      host.dataset.weather = `${weatherTime.toFixed(4)},${rotor.rotation.z.toFixed(4)}`;
      const inhabitants = life.snapshot();
      host.dataset.npcs = JSON.stringify(inhabitants.npcs);
      host.dataset.npcActions = inhabitants.actions.join(",");
      host.dataset.npcShapes = inhabitants.shapes.join(",");
      host.dataset.fauna = JSON.stringify(inhabitants.fauna);
      host.dataset.windmill = `${windmill.position.x},${windmill.position.z}`;
      host.dataset.portalTime = String(rings[1]?.root.getObjectByName("orbit")?.rotation.z);
      stations.forEach((station, index) => {
        projected.set(station.x, station.labelY, station.z).project(camera);
        const label = labelNodes[index];
        if (label) {
          label.style.left = `${(projected.x * .5 + .5) * 100}%`;
          label.style.top = `${(-projected.y * .5 + .5) * 100}%`;
          // Keep labels clear of the title and objective text.
          const underObjective = camera.aspect > 1 ? projected.x < -.45 && projected.y > .5 : projected.y > .6;
          label.style.visibility = underObjective || projected.z > 1 || projected.z < -1 || Math.abs(projected.x) > .9 || Math.abs(projected.y) > .88 ? "hidden" : "visible";
        }
      });
    }
  }
  function clearInput() { pressed.clear(); }
  function detectStation() {
    const next = stations.findIndex((station) => Math.hypot(player.position.x - station.x, player.position.z - station.z) < station.reach);
    if (next !== nearby || dirty) {
      nearby = next;
      host.dataset.nearby = String(next);
      hint.textContent = next < 0 ? info.hint : next === 0 ? info.statueHint : next === 3 ? "NPC Kontak. Tekan E atau Interaksi untuk melihat layanan dan kontak." : `Portal ${navLinks[next].label}. Berjalan masuk atau tekan E.`;
    }
    const inside = stations.findIndex((station) => station.kind === "portal" && Math.abs(player.position.x - station.x) < .65 && Math.abs(player.position.z - station.z) < .5 && player.position.y < .8);
    if (inside < 0) enteredPortal = -1;
    else if (inside !== enteredPortal && !paused) {
      enteredPortal = inside;
      paused = true;
      schedule();
      onPortal(inside);
    }
  }
  function updateCamera(instant: boolean, dt = .016) {
    const amount = reduced.matches ? 0 : 1;
    // Tracking is essential on the larger map; reduced motion removes lag and parallax.
    const followX = player.position.x;
    const followZ = player.position.z;
    target.set(followX, shot.aim * (isMeadow ? distance / 17 : 1), followZ);
    cameraGoal.set(distance * shot.side + pointer.x * 1.25 * amount + followX, distance * shot.height - pointer.y * .8 * amount, distance * shot.back + followZ);
    if (instant) camera.position.copy(cameraGoal);
    else camera.position.lerp(cameraGoal, 1 - Math.exp(-4 * dt));
    camera.lookAt(target);
    host.dataset.camera = `${camera.position.x.toFixed(3)},${camera.position.y.toFixed(3)},${target.y.toFixed(3)}`;
  }
  function frame(time: number) {
    const dt = Math.min((time - (lastTime || time)) / 1000, .04);
    lastTime = time;
    elapsed += dt;
    if (!reduced.matches) {
      weatherTime += dt;
      rotor.rotation.z = -weatherTime * .35;
      // Uneven flicker, like a flame in damp air.
      lanternLight.intensity = lanternPower * (1 + Math.sin(weatherTime * 9) * .06 + Math.sin(weatherTime * 23.7) * .05);
    }
    const right = Number(pressed.has("d") || pressed.has("arrowright")) - Number(pressed.has("a") || pressed.has("arrowleft"));
    const forward = Number(pressed.has("s") || pressed.has("arrowdown")) - Number(pressed.has("w") || pressed.has("arrowup"));
    const length = Math.hypot(right, forward);
    if (length) {
      // Match movement to the camera's screen axes; normalize diagonal speed.
      const dx = (right * .91 + forward * .41) / length * dt * 4;
      const dz = (-right * .41 + forward * .91) / length * dt * 4;
      if (canMove(player.position.x + dx, player.position.z)) player.position.x += dx;
      if (canMove(player.position.x, player.position.z + dz)) player.position.z += dz;
      player.rotation.y = Math.atan2(dx, dz);
    }
    if (player.position.y > 0 || velocityY > 0) {
      dirty = true;
      velocityY -= 12 * dt;
      player.position.y = Math.max(0, player.position.y + velocityY * dt);
      if (player.position.y === 0) velocityY = 0;
    }
    const stride = length && !reduced.matches ? Math.sin(elapsed * 13) * .5 : 0;
    legs[0].rotation.x = arms[1].rotation.x = stride;
    legs[1].rotation.x = arms[0].rotation.x = -stride;
    body.position.y = reduced.matches ? 0 : (length ? Math.abs(Math.sin(elapsed * 13)) * .045 : Math.sin(elapsed * 2) * .025);
    shadow.position.set(player.position.x, .045, player.position.z);
    shadow.scale.setScalar(1 - Math.min(player.position.y * .2, .35));
    detectStation();
    rings.forEach((portal) => {
      if (!portal) return;
      portal.update(reduced.matches ? 0 : elapsed + portal.index, portal.index === nearby);
    });
    if (!reduced.matches) {
      life.update(weatherTime, dt, player.position);
      life.animateGuide(weatherTime, nearby === 3, player.position, dt);
      serviceMarker.rotation.y = elapsed;
    }
    updateCamera(reduced.matches, dt);
    host.dataset.playerX = player.position.x.toFixed(3);
    host.dataset.playerZ = player.position.z.toFixed(3);
    host.dataset.playerY = player.position.y.toFixed(3);
    if (!reduced.matches || length || velocityY || dirty) render();
    dirty = false;
  }
  function schedule() {
    lastTime = 0;
    clearInput();
    renderer.setAnimationLoop(!contextLost && !paused && visible && !document.hidden ? frame : null);
  }
  function resize() {
    const { width, height } = host.getBoundingClientRect();
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    distance = camera.aspect < 1 ? Math.max(24, 15 / camera.aspect) : 17;
    land.setView(distance, renderer.domElement.height, camera.fov);
    camera.updateProjectionMatrix();
    updateCamera(true);
    render();
  }
  function pointerMove(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    const rect = host.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, (event.clientY - rect.top) / rect.height * 2 - 1);
  }
  function pointerLeave() { pointer.set(0, 0); }
  function themeChange() {
    const isDark = document.documentElement.classList.contains("dark");
    land.setNight(isDark);
    const mood = isDark ? map.night : map.day;
    light.intensity = mood.fill;
    light.color.set(mood.sky);
    light.groundColor.set(mood.ground);
    sun.intensity = mood.key;
    sun.color.set(mood.sun);
    lanternPower = lanternLight.intensity = mood.lantern;
    host.dataset.map = mapId;
    host.dataset.sky = isDark ? "night" : "dusk";
    dirty = true;
    render();
  }
  function motionChange() { dirty = true; updateCamera(true); render(); }
  function lostContext(event: Event) { event.preventDefault(); contextLost = true; renderer.setAnimationLoop(null); clearInput(); onError(); }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); });
  intersection.observe(host);
  const themeObserver = new MutationObserver(themeChange);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  host.addEventListener("pointermove", pointerMove);
  host.addEventListener("pointerleave", pointerLeave);
  window.addEventListener("blur", clearInput);
  document.addEventListener("visibilitychange", schedule);
  reduced.addEventListener("change", motionChange);
  renderer.domElement.addEventListener("webglcontextlost", lostContext);
  resize();
  themeChange();
  schedule();

  function jump() {
    if (!paused && visible && player.position.y === 0) { velocityY = 4.4; dirty = true; }
  }
  let closePreview: (() => void) | undefined;
  function preview(host: HTMLDivElement, index: number) {
    closePreview?.();
    const source = index === 0 ? altar : index === 3 ? service : rings[index]?.root;
    if (!source) return;
    const view = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    view.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    view.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(view.domElement);
    const model = source.clone(true);
    model.position.set(0, 0, 0);
    model.rotation.set(0, -.18, 0);
    // Share world geometry; animated uniforms belong to the portrait alone.
    const vortex = model.getObjectByName("vortex") as THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial> | undefined;
    if (vortex) vortex.material = vortex.material.clone();
    const updatePortal = vortex ? animatePortal(model) : undefined;
    const arm = model.getObjectByName("greeting-arm");
    const stage = new THREE.Scene();
    stage.add(model);
    const fill = new THREE.HemisphereLight(0xe4f5ed, 0x354e40, 3);
    const key = new THREE.DirectionalLight(0xfff7e6, 3);
    key.position.set(-3, 6, 5);
    stage.add(fill, key);
    const lens = new THREE.PerspectiveCamera(34, 1, .1, 40);
    let time = 0;
    let previous = 0;
    let inView = true;
    let closed = false;
    function draw() {
      if (closed) return;
      const still = reduced.matches;
      updatePortal?.(still ? 0 : time, true);
      if (arm) arm.rotation.set(0, 0, still ? 2.3 : 2.3 + Math.sin(time * 2.8) * .22);
      if (index === 3) model.position.y = still ? 0 : Math.sin(time * 2) * .035;
      view.render(stage, lens);
      host.dataset.previewTime = (still ? 0 : time).toFixed(3);
    }
    function tick(now: number) {
      time += Math.min((now - (previous || now)) / 1000, .04);
      previous = now;
      draw();
    }
    function schedulePreview() {
      if (closed) return;
      previous = 0;
      view.setAnimationLoop(!document.hidden && inView && !reduced.matches && index !== 0 ? tick : null);
      draw();
    }
    function resizePreview() {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      view.setSize(width, height, false);
      lens.aspect = width / height;
      lens.updateProjectionMatrix();
      const size = index === 3 ? 3 : 4.2;
      const distance = size / (2 * Math.tan(THREE.MathUtils.degToRad(17))) / Math.min(lens.aspect, 1);
      const center = index === 3 ? 1.15 : 1.55;
      lens.position.set(distance * .25, center + distance * .18, distance);
      lens.lookAt(0, center, 0);
      draw();
    }
    function themePreview() {
      const isDark = document.documentElement.classList.contains("dark");
      fill.intensity = isDark ? 2.5 : 3;
      key.color.set(isDark ? "#c3ddd8" : "#fff7e6");
      draw();
    }
    function previewLost(event: Event) {
      event.preventDefault();
      cleanup();
      host.dataset.preview = "error";
    }
    const observer = new ResizeObserver(resizePreview);
    observer.observe(host);
    const visibility = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; schedulePreview(); });
    visibility.observe(host);
    const theme = new MutationObserver(themePreview);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    reduced.addEventListener("change", schedulePreview);
    document.addEventListener("visibilitychange", schedulePreview);
    view.domElement.addEventListener("webglcontextlost", previewLost);
    function cleanup() {
      if (closed) return;
      closed = true;
      view.setAnimationLoop(null);
      observer.disconnect(); visibility.disconnect(); theme.disconnect();
      reduced.removeEventListener("change", schedulePreview);
      document.removeEventListener("visibilitychange", schedulePreview);
      view.domElement.removeEventListener("webglcontextlost", previewLost);
      vortex?.material.dispose();
      view.dispose(); view.forceContextLoss(); view.domElement.remove();
      if (closePreview === cleanup) closePreview = undefined;
    }
    closePreview = cleanup;
    resizePreview(); themePreview(); schedulePreview();
    host.dataset.preview = "ready";
    return cleanup;
  }
  return {
    preview,
    setKey(key: string, down: boolean) {
      if (!keys.has(key)) return false;
      dirty = true;
      if (!down) pressed.delete(key);
      else if (!paused && visible) {
        if (key === " " && !pressed.has(key)) jump();
        pressed.add(key);
      }
      return true;
    },
    jump,
    clearInput,
    nearby: () => paused ? -1 : nearby,
    pause(value: boolean) { paused = value; schedule(); },
    reset() { player.position.set(spawn.x, 0, spawn.z); player.rotation.y = 0; velocityY = 0; enteredPortal = -1; clearInput(); pointerLeave(); dirty = true; detectStation(); updateCamera(true); render(); },
    leavePortal() {
      const station = stations[enteredPortal];
      if (station) player.position.set(station.x, 0, station.z + 1.3);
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
      player.position.set(station.x, 0, station.z + station.approach);
      player.rotation.y = Math.PI;
      velocityY = 0;
      clearInput();
      dirty = true;
      detectStation();
      updateCamera(true);
      render();
    },
    dispose() {
      closePreview?.();
      disposed = true;
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect(); intersection.disconnect(); themeObserver.disconnect();
      host.removeEventListener("pointermove", pointerMove); host.removeEventListener("pointerleave", pointerLeave);
      window.removeEventListener("blur", clearInput); document.removeEventListener("visibilitychange", schedule);
      reduced.removeEventListener("change", motionChange);
      renderer.domElement.removeEventListener("webglcontextlost", lostContext);
      land.dispose();
      scene.traverse((object) => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
      materials.forEach((value) => value.dispose());
      renderer.dispose(); renderer.domElement.remove();
    },
  };
}
