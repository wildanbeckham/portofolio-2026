import * as THREE from "three";
import { createTreeMaterial, limb, merge, paint, seeded, v, type LandOptions, type Obstacle, type Point } from "@/components/world-kit";

const pond = { x: -12.5, z: 10.5, rx: 4.6, rz: 3.2 };
const waterLevel = -.12;
export const farCastle = { x: -13, z: -55, y: 6.5 };

/** Approximate distance to the edge of the open field: positive inside, negative in the hills. */
function edgeAt(x: number, z: number) {
  const wx = x + Math.sin(z * .21 + .4) * 1.8 + Math.sin(z * .57) * .7;
  const wz = z + Math.sin(x * .19 + 2) * 1.6 + Math.sin(x * .47 + 1) * .7;
  const qx = Math.abs(wx) - 18;
  const qz = Math.abs(wz) - 11;
  return 9 - Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - Math.min(Math.max(qx, qz), 0);
}
const pondAt = (x: number, z: number) => (Math.hypot((x - pond.x) / pond.rx, (z - pond.z) / pond.rz) - 1) * pond.rz + Math.sin(x * 1.3 + z) * .18;

function heightAt(x: number, z: number) {
  const edge = edgeAt(x, z);
  if (edge > 0) return (THREE.MathUtils.smoothstep(pondAt(x, z), -1, .35) - 1) * .7;
  // Hills climb away from the field; they stay low on the camera side so they never block the view.
  const roll = .5 + .5 * Math.sin(x * .11 + 1) * Math.cos(z * .13);
  const north = THREE.MathUtils.smoothstep(-z, -5, 28);
  const hills = THREE.MathUtils.smoothstep(-edge, 0, 32) * THREE.MathUtils.lerp(1.2 + roll * 1.6, 2.5 + roll * 5.5, north) + THREE.MathUtils.smoothstep(-edge, 0, 5) * .3;
  const plateau = 1 - THREE.MathUtils.smoothstep(Math.hypot(x - farCastle.x, z - farCastle.z), 8, 20);
  return THREE.MathUtils.lerp(hills, farCastle.y, plateau);
}

/** The squire fishes from the eastern bank. */
export const anglerSpot = (() => {
  let x = pond.x;
  while (pondAt(x, pond.z) < .45) x += .05;
  return { x, z: pond.z };
})();

const noiseGLSL = `float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float sum = 0.0; float gain = .5; for (int i = 0; i < 5; i++) { sum += gain * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; gain *= .5; } return sum; }`;

/** One clump of tapered, curved blades with upward normals for soft, painterly light. */
function grassClump(seed: number, blades: number, spread: number) {
  const random = seeded(seed);
  const positions: number[] = [];
  const colors: number[] = [];
  const root = new THREE.Color("#59611f");
  const middle = new THREE.Color("#8f9535");
  const tip = new THREE.Color("#d8c963");
  for (let i = 0; i < blades; i++) {
    const a = random() * Math.PI * 2;
    const facing = random() * Math.PI;
    const x = Math.cos(a) * spread * Math.sqrt(random());
    const z = Math.sin(a) * spread * Math.sqrt(random());
    const h = .32 + random() * .34;
    const lean = .06 + random() * .2;
    const w = .022 + random() * .014;
    const [cx, cz, lx, lz] = [Math.cos(facing) * w, Math.sin(facing) * w, Math.cos(a) * lean, Math.sin(a) * lean];
    const mid = [x + lx * .3, h * .55, z + lz * .3];
    const quad = [[x - cx, 0, z - cz], [x + cx, 0, z + cz], [mid[0] + cx * .8, mid[1], mid[2] + cz * .8], [mid[0] - cx * .8, mid[1], mid[2] - cz * .8], [x + lx, h, z + lz]];
    for (const index of [0, 1, 2, 0, 2, 3, 3, 2, 4]) {
      positions.push(...quad[index]);
      const color = index < 2 ? root : index < 4 ? middle : tip;
      colors.push(color.r, color.g, color.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(positions.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function flower(petal: string, heart: string, petals: number, size: number, height: number, seed: number) {
  const random = seeded(seed);
  const parts: THREE.BufferGeometry[] = [paint(limb(v(0, 0, 0), v(.02, height, 0), .012, .008, 3), "#66752c", random)];
  for (let i = 0; i < petals; i++) {
    const leaf = new THREE.CircleGeometry(size * .48, 3).scale(.75, 1, 1).translate(0, size * .55, 0).rotateX(-Math.PI / 2 + .45).rotateY(i / petals * Math.PI * 2).translate(.02, height, 0);
    parts.push(paint(leaf, petal, random));
  }
  parts.push(paint(new THREE.OctahedronGeometry(size * .28).translate(.02, height + .015, 0), heart, random));
  const geometry = merge(parts);
  const normal = geometry.attributes.normal;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  return geometry;
}

function oak(seed: number, leaves: string[], detail = 0) {
  const random = seeded(seed);
  const parts = [paint(limb(v(0, -.3, 0), v(.1, 1.9, 0), .34, .2, 7), "#4f4130", random)];
  for (const [x, z] of [[.8, .2], [-.7, .4], [.1, -.8]]) parts.push(paint(limb(v(.08, 1.6, 0), v(x, 2.7, z), .13, .06, 5), "#4f4130", random));
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const reach = i < 8 ? .95 + random() * .35 : 0;
    const clump = new THREE.IcosahedronGeometry(.95 - i * .035, detail).scale(1.1, .78, 1.1).translate(Math.cos(a) * reach, 2.6 + i * .17, Math.sin(a) * reach);
    parts.push(paint(clump, leaves[i % leaves.length], random));
  }
  return merge(parts);
}

function poplar(seed: number) {
  const random = seeded(seed);
  const parts = [paint(limb(v(0, -.3, 0), v(0, 1.4, 0), .16, .12, 6), "#57472f", random)];
  for (let i = 0; i < 5; i++) parts.push(paint(new THREE.IcosahedronGeometry(.72 - i * .1, 0).scale(1, 1.35, 1).translate((random() - .5) * .2, 1.6 + i * .85, (random() - .5) * .2), ["#6d7630", "#8a8236", "#5c6b30"][i % 3], random));
  return merge(parts);
}

export function createMeadow(scene: THREE.Scene, options: LandOptions) {
  const random = seeded(77);
  // Touch devices draw a lighter field.
  const density = window.matchMedia("(pointer: coarse)").matches ? .5 : 1;
  const group = new THREE.Group();
  scene.add(group);
  const materials: THREE.Material[] = [];
  const keep = <T extends THREE.Material>(material: T) => { materials.push(material); return material; };
  const obstacles: Obstacle[] = [];
  const fog = new THREE.Fog("#a3a67c", 26, 120);
  scene.fog = fog;
  scene.background = fog.color;
  const uniforms = {
    time: { value: 0 },
    player: { value: new THREE.Vector3() },
    focus: { value: new THREE.Vector3(0, 0, -17) },
    horizon: { value: fog.color },
    night: { value: 0 },
    pointScale: { value: 800 },
  };
  const curves = options.trails.map((points) => new THREE.CatmullRomCurve3(points.map(({ x, z }) => v(x, 0, z))));
  const trailPoints = curves.flatMap((curve) => curve.getSpacedPoints(Math.ceil(curve.getLength() / .4)));
  const trailDistance = (x: number, z: number) => trailPoints.reduce((nearest, point) => Math.min(nearest, Math.hypot(x - point.x, z - point.z)), Infinity);
  const inClearing = (x: number, z: number, extra = 0) => options.clearings.some((spot) => Math.hypot(x - spot.x, z - spot.z) < spot.r + extra);
  const canWalk = (x: number, z: number) => edgeAt(x, z) > .75 && pondAt(x, z) > .35;

  // Brushed sky: slow cream clouds over a deep teal storm front, stars at night.
  const skyMaterial = keep(new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 vDirection; void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 vDirection; uniform float time; uniform float night; uniform vec3 horizon; ${noiseGLSL}
      void main() {
        vec3 d = normalize(vDirection);
        float angle = atan(d.x, -d.z);
        vec2 p = vec2(angle * 3.4 + time * .006, d.y * 8.5);
        vec2 warp = vec2(fbm(p * 1.1 + 3.0), fbm(p * 1.1 + 11.0));
        float body = fbm(p + warp * 1.7);
        float strokes = fbm(vec2(p.x * 2.0 + p.y * 1.5, p.y * 7.0 - p.x * 2.0) + warp * 3.0);
        float cloud = smoothstep(.43, .68, body + strokes * .16);
        vec3 storm = mix(vec3(.085, .15, .145), vec3(.2, .25, .19), smoothstep(.32, .6, body));
        vec3 cream = mix(vec3(.34, .34, .22), vec3(.78, .69, .42), smoothstep(.35, .75, strokes + warp.x * .3));
        vec3 day = mix(storm, cream, cloud * .82);
        vec3 dusk = mix(vec3(.012, .025, .06), vec3(.07, .095, .15), cloud * .8);
        vec2 grid = vec2(angle, d.y) * 90.0;
        float star = step(.985, hash(floor(grid))) * smoothstep(.35, .0, length(fract(grid) - .5)) * (1.0 - cloud);
        vec3 moonAt = normalize(vec3(-.16, .1, -1.0));
        float moon = smoothstep(.9991, .9994, dot(d, moonAt));
        dusk += star * .8 + moon * vec3(.95, .93, .8) + pow(max(dot(d, moonAt), 0.0), 220.0) * vec3(.16, .18, .2);
        vec3 color = mix(day, dusk, night);
        color = mix(horizon, color, smoothstep(-.01, .085, d.y));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(230, 32, 20), skyMaterial);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  group.add(sky);

  const terrain = new THREE.PlaneGeometry(250, 250, 180, 180).rotateX(-Math.PI / 2);
  const surface = terrain.attributes.position;
  const terrainColors = new Float32Array(surface.count * 3);
  const lush = new THREE.Color("#66702a");
  const gold = new THREE.Color("#93893a");
  const soil = new THREE.Color("#7d6538");
  const mud = new THREE.Color("#4f4a2c");
  const mixed = new THREE.Color();
  // Pack vertices toward the field, where the pond and trails need the detail.
  const squeeze = (value: number) => { const t = value / 125; return Math.sign(t) * (Math.abs(t) * .4 + Math.abs(t) ** 3 * .6) * 125; };
  for (let i = 0; i < surface.count; i++) {
    const x = squeeze(surface.getX(i));
    const z = squeeze(surface.getZ(i));
    surface.setXYZ(i, x, heightAt(x, z), z);
    const patch = .5 + .5 * Math.sin(x * .23 + Math.sin(z * .19) * 2) * Math.cos(z * .21 + Math.sin(x * .13));
    mixed.copy(lush).lerp(gold, patch);
    if (edgeAt(x, z) > -1) {
      mixed.lerp(soil, (1 - THREE.MathUtils.smoothstep(trailDistance(x, z), .4, 1.2)) * .9);
      mixed.lerp(mud, 1 - THREE.MathUtils.smoothstep(pondAt(x, z), .1, 1));
    }
    mixed.multiplyScalar(.9 + random() * .2);
    terrainColors.set([mixed.r, mixed.g, mixed.b], i * 3);
  }
  terrain.setAttribute("color", new THREE.BufferAttribute(terrainColors, 3));
  terrain.computeVertexNormals();
  const ground = new THREE.Mesh(terrain, keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
  ground.receiveShadow = true;
  group.add(ground);

  const water = new THREE.Mesh(new THREE.PlaneGeometry(pond.rx * 2.6, pond.rz * 2.8).rotateX(-Math.PI / 2), keep(new THREE.ShaderMaterial({
    uniforms, transparent: true,
    vertexShader: "varying vec2 vPlace; void main() { vec4 world = modelMatrix * vec4(position, 1.0); vPlace = world.xz; gl_Position = projectionMatrix * viewMatrix * world; }",
    fragmentShader: `varying vec2 vPlace; uniform float time; uniform float night; ${noiseGLSL}
      void main() {
        float ripple = noise(vPlace * vec2(1.3, 3.2) + vec2(time * .25, time * .12)) * .6 + noise(vPlace * 5.0 - vec2(time * .3, 0.0)) * .4;
        vec3 color = mix(vec3(.05, .11, .1), vec3(.3, .33, .22), smoothstep(.25, .8, ripple));
        color += smoothstep(.72, .8, ripple) * vec3(.5, .45, .28);
        gl_FragColor = vec4(mix(color, color * vec3(.22, .32, .55), night), .9);
        #include <colorspace_fragment>
      }`,
  })));
  water.position.set(pond.x, waterLevel, pond.z);
  group.add(water);

  // Grass and flowers bend in travelling gusts and part around the player.
  const plantMaterial = keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  plantMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = uniforms.time;
    shader.uniforms.walker = uniforms.player;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float windTime; uniform vec3 walker;").replace("#include <project_vertex>", `
      vec4 mvPosition = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      vec2 base = instanceMatrix[3].xz;
      float tall = position.y * length(instanceMatrix[1].xyz);
      float gust = sin(windTime * 1.5 - base.x * .32 + base.y * .18) + .45 * sin(windTime * 3.1 - base.x * .9 + base.y * .5);
      mvPosition.xz += vec2(.34, -.08) * (gust * .5 + .55) * tall * tall;
      vec2 away = base - walker.xz;
      float push = max(0.0, 1.0 - length(away) / .95) * step(walker.y, .5);
      mvPosition.xz += normalize(away + .001) * push * tall * .9;
      mvPosition.y -= push * tall * .55;
      mvPosition = viewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`);
    // Keep the upward normals on both faces, otherwise half of every clump turns black.
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
  };
  const solidMaterial = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true, side: THREE.DoubleSide }));
  const treeMaterial = keep(createTreeMaterial(uniforms));

  type Placement = Point & { scale: number; y?: number; turn?: number; tilt?: number; tint?: THREE.Color; stretch?: number };
  const dummy = new THREE.Object3D();
  function plant(geometry: THREE.BufferGeometry, material: THREE.Material, places: Placement[], castShadow = false) {
    const instances = new THREE.InstancedMesh(geometry, material, places.length);
    places.forEach((place, index) => {
      dummy.position.set(place.x, place.y ?? heightAt(place.x, place.z), place.z);
      dummy.rotation.set(place.tilt ?? 0, place.turn ?? random() * Math.PI * 2, 0, "YXZ");
      dummy.scale.set(place.scale, place.scale * (place.stretch ?? .85 + random() * .35), place.scale);
      dummy.updateMatrix();
      instances.setMatrixAt(index, dummy.matrix);
      if (place.tint) instances.setColorAt(index, place.tint);
    });
    instances.castShadow = castShadow;
    instances.receiveShadow = true;
    instances.frustumCulled = false;
    group.add(instances);
  }
  function scatter(count: number, width: number, depth: number, accept: (x: number, z: number) => boolean, scale: () => number) {
    const places: Placement[] = [];
    for (let attempt = 0; attempt < count * 30 && places.length < count; attempt++) {
      const x = (random() - .5) * width;
      const z = (random() - .5) * depth;
      if (accept(x, z)) places.push({ x, z, scale: scale() });
    }
    return places;
  }

  const tints = ["#ffffff", "#d9e6a0", "#f6d98a", "#b8c878", "#e8c878"].map((color) => new THREE.Color(color));
  const openGround = (x: number, z: number) => pondAt(x, z) > .25 && trailDistance(x, z) > .62 && Math.hypot(x, z) > 1.5;
  const grass = scatter(Math.round(10000 * density), 72, 58, (x, z) => edgeAt(x, z) > -6 && openGround(x, z), () => .75 + random() * .65);
  for (const clump of grass) {
    const patch = .5 + .5 * Math.sin(clump.x * .23 + Math.sin(clump.z * .19) * 2) * Math.cos(clump.z * .21 + Math.sin(clump.x * .13));
    clump.tint = tints[Math.min(4, Math.floor(patch * 3 + random() * 2))];
  }
  grass.forEach((clump) => { if (edgeAt(clump.x, clump.z) < .6) clump.scale *= 1.55; });
  [0, 1, 2].forEach((part) => plant(grassClump(part + 4, 11, .42), plantMaterial, grass.filter((_, i) => i % 3 === part)));

  // Flowers gather in drifts, with a few strays in between.
  const kinds: [string, string, number, number, number][] = [
    ["#ff8a1f", "#7a3c12", 7, .15, .46], ["#ffd02e", "#b5701a", 6, .12, .36], ["#e0301e", "#2a1612", 5, .15, .5],
    ["#f7f1dd", "#e0a526", 8, .12, .34], ["#e8488f", "#f3c14a", 6, .13, .44], ["#8f62c9", "#f1cf5c", 5, .11, .4],
  ];
  kinds.forEach(([petal, heart, petals, size, height], kind) => {
    const drift = (x: number, z: number) => Math.sin(x * .55 + kind * 2.1) * Math.cos(z * .6 - kind * 1.3) + Math.sin((x + z) * .23 + kind);
    const places = scatter(Math.round([1050, 1300, 620, 900, 480, 420][kind] * density), 64, 50, (x, z) => edgeAt(x, z) > -5 && openGround(x, z) && (drift(x, z) > .55 || random() < .06), () => .8 + random() * .6);
    // The fallen knight rests in the thickest flowers.
    for (let i = 0; i < 46; i++) {
      const a = random() * Math.PI * 2;
      const reach = 1.35 + random() * random() * 2.6;
      const x = Math.cos(a) * reach;
      const z = Math.sin(a) * reach;
      if (trailDistance(x, z) > .5 || reach < 2) places.push({ x, z, scale: .6 + random() * .35 + Math.max(0, reach - 2) * .3 });
    }
    plant(flower(petal, heart, petals, size, height, kind + 20), plantMaterial, places);
  });

  // The border: a broken dry-stone wall woven with flowering hedges, then trees on the hills.
  const stones: Placement[] = [];
  const hedges: Placement[] = [];
  for (let step = 0; step < 520; step++) {
    const a = step / 520 * Math.PI * 2;
    let reach = 8;
    while (edgeAt(Math.cos(a) * reach, Math.sin(a) * reach) > .1 && reach < 45) reach += .1;
    const x = Math.cos(a) * reach;
    const z = Math.sin(a) * reach;
    const previous = stones.at(-1) ?? hedges.at(-1);
    if (previous && Math.hypot(previous.x - x, previous.z - z) < .3) continue;
    const ruined = Math.sin(step * .13) + Math.sin(step * .047 + 2) > .55;
    if (ruined) { if (step % 3 === 0) hedges.push({ x, z, scale: .75 + random() * .5 }); }
    else for (let layer = 0; layer < 3; layer++) {
      if (layer === 2 && random() < .4) continue;
      stones.push({ x: x + (random() - .5) * .16, z: z + (random() - .5) * .16, y: .13 + layer * .21, scale: .85 + random() * .35, turn: random() * 3, stretch: .85 });
    }
    if (step % 11 === 0) hedges.push({ x: x * 1.05, z: z * 1.05, scale: .7 + random() * .7 });
  }
  plant(paint(new THREE.DodecahedronGeometry(.24, 0).scale(1.25, .62, 1), "#8c8770", random), solidMaterial, stones, true);
  const bush = merge([...[[0, .3, 0, .62], [.5, .22, .1, .45], [-.45, .25, .15, .48], [.05, .25, -.4, .46]].map(([x, y, z, r], i) => paint(new THREE.IcosahedronGeometry(r, 0).scale(1, .85, 1).translate(x, y, z), i % 2 ? "#5d6b2c" : "#4d5d2a", random)),
    ...Array.from({ length: 16 }, (_, i) => { const a = i * 2.4; return paint(new THREE.OctahedronGeometry(.06).translate(Math.cos(a) * (.4 + random() * .25), .45 + random() * .3, Math.sin(a) * (.35 + random() * .2)), i % 3 ? "#f3e6c8" : "#e86f8e", random); })]);
  plant(bush, treeMaterial, hedges);

  const grown: Placement[] = [];
  const inner: Placement[] = [];
  const outer: Placement[] = [];
  for (let attempt = 0; attempt < 5000; attempt++) {
    const x = (random() - .5) * 150;
    const z = -20 + (random() - .5) * 130;
    const edge = edgeAt(x, z);
    const inside = edge > 2;
    if (!inside && (edge > -2.5 || outer.length >= 230)) continue;
    if (inside && (inner.length >= 7 || pondAt(x, z) < 1.4 || trailDistance(x, z) < 2.4 || inClearing(x, z, 1.5) || Math.hypot(x, z) < 12.5 || z > 7)) continue;
    // Leave a wide avenue open toward the distant castle.
    if (!inside && z < -18 && Math.abs(x - farCastle.x * (-z / 55)) < 8) continue;
    const grove = Math.sin(x * .14 + 1) * Math.cos(z * .12) + Math.sin(x * .05 - z * .07);
    if (!inside && grove < .15 && random() > .12) continue;
    if (grown.some((tree) => Math.hypot(tree.x - x, tree.z - z) < (inside ? 8 : 2.6))) continue;
    const place = { x, z, scale: inside ? .95 : .9 + random() * .6 };
    grown.push(place);
    if (inside) { inner.push(place); obstacles.push({ x, z, r: .6 }); } else outer.push(place);
  }
  const green = ["#62702f", "#76802f", "#54652d"];
  plant(oak(1, green, 1), treeMaterial, inner, true);
  plant(oak(2, ["#8f8433", "#a5882f", "#74752e"]), treeMaterial, outer.filter((_, i) => i % 3 === 0));
  plant(oak(3, green), treeMaterial, outer.filter((_, i) => i % 3 === 1));
  plant(poplar(4), treeMaterial, outer.filter((_, i) => i % 3 === 2));

  const boulders = scatter(34, 56, 42, (x, z) => edgeAt(x, z) > 1.5 && pondAt(x, z) > .6 && trailDistance(x, z) > 1.4 && !inClearing(x, z), () => .4 + random() * .9);
  boulders.filter(({ scale }) => scale > .75).forEach(({ x, z, scale }) => obstacles.push({ x, z, r: scale * .5 }));
  plant(paint(new THREE.DodecahedronGeometry(.5, 0).scale(1.15, .75, 1), "#8a866c", random), solidMaterial, boulders, true);

  const slabs: Placement[] = [];
  for (const curve of curves) {
    const length = curve.getLength();
    for (let at = 2.4; at < length - 1.2; at += .95) {
      const point = curve.getPointAt(at / length);
      slabs.push({ x: point.x + (random() - .5) * .5, z: point.z + (random() - .5) * .5, y: 0, scale: .7 + random() * .4, stretch: 1 });
    }
  }
  plant(paint(new THREE.CylinderGeometry(.36, .4, .05, 6), "#a39a7a", random), solidMaterial, slabs);

  // Relics of an old battle: swords left standing, with a shield here and there.
  const relics = scatter(26, 48, 36, (x, z) => edgeAt(x, z) > 2 && pondAt(x, z) > 1 && trailDistance(x, z) > 1.1 && trailDistance(x, z) < 6 && !inClearing(x, z), () => .9 + random() * .3)
    .map((place) => ({ ...place, tilt: (random() - .5) * .5, stretch: 1 }));
  const sword = merge([
    paint(new THREE.BoxGeometry(.075, .95, .02).translate(0, .42, 0), "#a9b0ae", random),
    paint(new THREE.BoxGeometry(.34, .05, .06).translate(0, .92, 0), "#9a7b3c", random),
    paint(new THREE.CylinderGeometry(.022, .022, .24, 5).translate(0, 1.06, 0), "#4a3022", random),
    paint(new THREE.OctahedronGeometry(.05).translate(0, 1.2, 0), "#b08d4a", random),
  ]);
  plant(sword, solidMaterial, relics, true);
  const shield = merge([
    paint(new THREE.CylinderGeometry(.3, .3, .05, 12).rotateX(Math.PI / 2).translate(0, .22, .12), "#7c2f28", random),
    paint(new THREE.TorusGeometry(.3, .028, 4, 14).translate(0, .22, .14), "#b08d4a", random),
    paint(new THREE.SphereGeometry(.07, 6, 4).translate(0, .22, .16), "#b08d4a", random),
  ]).rotateX(-.45) as THREE.BufferGeometry;
  plant(shield, solidMaterial, relics.filter((_, i) => i % 3 === 0).map((place) => ({ ...place, x: place.x + .25, tilt: 0 })), true);

  // Pennants mark the trails, so every gate can be found across the open field.
  const banners: Point[] = [];
  curves.forEach((curve, index) => {
    const length = curve.getLength();
    for (let at = 4; at < length - 2.2; at += 5.2) {
      const point = curve.getPointAt(at / length);
      const tangent = curve.getTangentAt(at / length);
      const side = (banners.length + index) % 2 ? 1.2 : -1.2;
      const spot = { x: point.x - tangent.z * side, z: point.z + tangent.x * side };
      if (trailDistance(spot.x, spot.z) > .9 && pondAt(spot.x, spot.z) > .6) banners.push(spot);
    }
  });
  obstacles.push(...banners.map((spot) => ({ ...spot, r: .25 })));
  plant(merge([
    paint(new THREE.CylinderGeometry(.03, .045, 2.5, 6).translate(0, 1.2, 0), "#5c452c", random),
    paint(new THREE.ConeGeometry(.055, .2, 6).translate(0, 2.55, 0), "#c9a14f", random),
    paint(new THREE.CylinderGeometry(.015, .015, .62, 5).rotateZ(Math.PI / 2).translate(.3, 2.32, 0), "#5c452c", random),
  ]), solidMaterial, banners.map((spot) => ({ ...spot, scale: 1, stretch: 1, turn: -.35 })), true);
  const clothMaterial = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  clothMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = uniforms.time;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float windTime;").replace("#include <begin_vertex>", `#include <begin_vertex>
      float hang = 2.32 - position.y;
      transformed.z += sin(windTime * 3.0 + hang * 4.0 + instanceMatrix[3].x) * hang * .16;`);
  };
  const cloth = new THREE.PlaneGeometry(.52, 1.05, 4, 8).translate(.32, 1.79, 0);
  const clothPosition = cloth.attributes.position;
  // Swallowtail hem.
  for (let i = 0; i < clothPosition.count; i++) if (clothPosition.getY(i) < 1.3) clothPosition.setY(i, clothPosition.getY(i) + (1 - Math.abs(clothPosition.getX(i) - .32) / .26) * .26);
  plant(paint(cloth, "#9c2f2a", () => .5), clothMaterial, banners.map((spot) => ({ ...spot, scale: 1, stretch: 1, turn: -.35 })), true);

  // Drifting petals by day, fireflies by night, always around the player.
  const moteCount = Math.round(190 * density);
  const motes = new THREE.BufferGeometry();
  motes.setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: moteCount * 3 }, () => random()), 3));
  motes.setAttribute("phase", new THREE.Float32BufferAttribute(Array.from({ length: moteCount }, () => random() * 60), 1));
  const drift = new THREE.Points(motes, keep(new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute float phase; uniform float time; uniform float night; uniform float pointScale; uniform vec3 player; varying float vPhase;
      void main() {
        vPhase = phase;
        vec3 area = vec3(34.0, 4.2, 30.0);
        vec3 flow = vec3(time * mix(1.1, .15, night), -time * mix(.16, 0.0, night), time * -.2);
        vec3 corner = vec3(player.x - 17.0, .15, player.z - 19.0);
        vec3 p = mod(position * area + flow - corner, area) + corner;
        p.y = .15 + mod(position.y * area.y + flow.y, area.y) + sin(time * 1.3 + phase) * .25;
        p.x += sin(time * .9 + phase) * .4;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv; gl_PointSize = mix(.085, .16, night) * pointScale / -mv.z;
      }`,
    fragmentShader: `varying float vPhase; uniform float time; uniform float night;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float a = time * 2.0 + vPhase;
        vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
        float petal = 1.0 - smoothstep(.75, .95, length(q * vec2(1.0, 1.9)));
        float pick = fract(vPhase * 7.3);
        vec3 tone = pick < .35 ? vec3(1.0, .62, .25) : pick < .65 ? vec3(1.0, .93, .8) : pick < .85 ? vec3(.95, .42, .6) : vec3(1.0, .85, .3);
        float firefly = pow(max(0.0, 1.0 - length(p)), 1.6) * (.3 + .7 * pow(.5 + .5 * sin(time * 1.8 + vPhase), 2.0));
        gl_FragColor = vec4(mix(tone, vec3(.95, 1.0, .5), night), mix(petal * .85, firefly, night));
      }`,
  })));
  drift.frustumCulled = false;
  group.add(drift);

  return {
    obstacles,
    canWalk,
    setView(distance: number, pixelHeight: number, fov: number) {
      fog.near = distance * 1.5;
      fog.far = Math.min(distance * 7, 165);
      uniforms.pointScale.value = pixelHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
    },
    setNight(night: boolean) {
      fog.color.set(night ? "#26344a" : "#a3a67c");
      uniforms.night.value = night ? 1 : 0;
    },
    update(time: number, player: THREE.Vector3, camera: THREE.Camera) {
      uniforms.time.value = time;
      uniforms.player.value.copy(player);
      uniforms.focus.value.set(player.x, player.y + .9, player.z).applyMatrix4(camera.matrixWorldInverse);
      sky.position.copy(camera.position);
    },
    dispose() {
      group.traverse((object) => {
        if (object instanceof THREE.InstancedMesh) object.dispose();
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) object.geometry.dispose();
      });
      materials.forEach((material) => material.dispose());
    },
  };
}
