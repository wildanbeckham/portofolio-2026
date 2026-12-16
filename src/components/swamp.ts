import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type Point = { x: number; z: number };
type Obstacle = Point & { r: number };

const waterLevel = -.13;
/** Dry ground needed under the robot, so its feet never hang over the water. */
const bankMargin = .4;
const trailHalfWidth = .72;
const ponds = [
  { x: 8.6, z: -6.2, rx: 2.5, rz: 4.4 },
  { x: -2.5, z: -6.6, rx: 4.6, rz: 1.5 },
  { x: -11.5, z: 6.5, rx: 4.4, rz: 3 },
  { x: 3.6, z: 11.2, rx: 3.6, rz: 2.2 },
  { x: 17, z: 1.4, rx: 2.4, rz: 1.8 },
];

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Approximate distance to the nearest shore: positive on dry land, negative in the swamp. */
export function landAt(x: number, z: number) {
  const wx = x + Math.sin(z * .31 + .7) * 1.6 + Math.sin(z * .73 + 2) * .8;
  const wz = z + Math.sin(x * .27 + 1.3) * 1.7 + Math.sin(x * .61) * .9;
  const qx = Math.abs(wx) - 18;
  const qz = Math.abs(wz) - 13;
  let land = 4 - Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - Math.min(Math.max(qx, qz), 0);
  for (const pond of ponds) {
    land = Math.min(land, (Math.hypot((wx - pond.x) / pond.rx, (wz - pond.z) / pond.rz) - 1) * Math.min(pond.rx, pond.rz));
  }
  return land;
}

function heightAt(x: number, z: number) {
  const land = landAt(x, z);
  // Flat where the robot walks, then a soft bank that disappears under the water.
  const bank = THREE.MathUtils.smoothstep(land, -1.5, bankMargin);
  return (bank - 1) * .75;
}

function limb(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, sides = 5) {
  const direction = to.clone().sub(from);
  const geometry = new THREE.CylinderGeometry(r1, r0, direction.length(), sides, 1, true);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()));
  const middle = from.clone().add(to).multiplyScalar(.5);
  return geometry.translate(middle.x, middle.y, middle.z);
}

function paint(source: THREE.BufferGeometry, color: string, random: () => number) {
  const geometry = source.index ? source.toNonIndexed() : source;
  if (geometry !== source) source.dispose();
  geometry.deleteAttribute("uv");
  const base = new THREE.Color(color);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 3) {
    const shade = .82 + random() * .36;
    for (let j = 0; j < 3; j++) colors.set([base.r * shade, base.g * shade, base.b * shade], (i + j) * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function merge(parts: THREE.BufferGeometry[]) {
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return geometry;
}

const bark = "#4b463b";
const moss = "#5d6b45";
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function roots(random: () => number, spread: number) {
  return Array.from({ length: 5 }, (_, i) => {
    const a = i * Math.PI * .4 + random();
    return paint(limb(v(Math.cos(a) * .1, .75, Math.sin(a) * .1), v(Math.cos(a) * spread, -.12, Math.sin(a) * spread), .14, .05, 4), bark, random);
  });
}

function hangingMoss(at: THREE.Vector3, length: number, random: () => number) {
  return paint(new THREE.ConeGeometry(.07 + random() * .06, length, 3, 1, true).rotateX(Math.PI).translate(at.x, at.y - length / 2, at.z), moss, random);
}

/** Bare, crooked tree with clawing branches. */
function deadTree(seed: number) {
  const random = seeded(seed);
  const parts = roots(random, .75);
  const spine = [v(0, -.1, 0), v(.16, 1.3, -.08), v(-.14, 2.6, .12), v(.22, 3.8, .05), v(.05, 4.9, -.2)];
  for (let i = 0; i < 4; i++) parts.push(paint(limb(spine[i], spine[i + 1], .27 - i * .06, .21 - i * .06, 6), bark, random));
  for (let i = 0; i < 8; i++) {
    const level = 1.2 + i * .3;
    const start = spine[Math.floor(level)].clone().lerp(spine[Math.min(Math.floor(level) + 1, 4)], level % 1);
    const a = i * 2.4 + random() * .7;
    const reach = 1.35 - i * .09 + random() * .35;
    const elbow = start.clone().add(v(Math.cos(a) * reach * .6, .25 + random() * .35, Math.sin(a) * reach * .6));
    const tip = elbow.clone().add(v(Math.cos(a + .6) * reach * .6, .5 - random() * .75, Math.sin(a + .6) * reach * .6));
    const claw = elbow.clone().add(v(Math.cos(a - .7) * reach * .45, .5 + random() * .3, Math.sin(a - .7) * reach * .45));
    parts.push(paint(limb(start, elbow, .085, .055, 4), bark, random), paint(limb(elbow, tip, .05, .012, 3), bark, random), paint(limb(elbow, claw, .042, .01, 3), bark, random));
    if (i % 2 === 0) parts.push(hangingMoss(elbow, .5 + random() * .6, random));
  }
  return merge(parts);
}

/** Swamp cypress: flared trunk, heavy crown, moss curtains. */
function cypress(seed: number) {
  const random = seeded(seed);
  const parts = roots(random, 1);
  const top = v(.2, 5.2, -.1);
  parts.push(paint(limb(v(0, -.2, 0), v(.05, 1.3, 0), .5, .24, 7), bark, random), paint(limb(v(.05, 1.3, 0), top, .24, .12, 6), bark, random));
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const reach = i ? .65 + random() * .6 : 0;
    const center = v(top.x + Math.cos(a) * reach, 3.9 + i * .26 + random() * .2, top.z + Math.sin(a) * reach);
    const radius = .95 - i * .06;
    const clump = new THREE.IcosahedronGeometry(radius, 0);
    clump.scale(1.15, .52, 1.15).rotateY(random() * 3).translate(center.x, center.y, center.z);
    parts.push(paint(clump, i % 2 ? "#33452f" : "#293b2b", random));
    for (let j = 0; j < 2; j++) {
      const b = random() * Math.PI * 2;
      parts.push(hangingMoss(center.clone().add(v(Math.cos(b) * radius * .75, -.12, Math.sin(b) * radius * .75)), .7 + random() * .9, random));
    }
  }
  return merge(parts);
}

/** Tall ragged fir, used to close the forest wall. */
function fir(seed: number) {
  const random = seeded(seed);
  const parts = [paint(limb(v(0, -.2, 0), v(.06, 2, 0), .24, .16, 6), bark, random)];
  for (let i = 0; i < 5; i++) {
    const cone = new THREE.ConeGeometry(1.35 - i * .22, 1.75 - i * .1, 7, 1, true);
    const position = cone.attributes.position;
    for (let p = 0; p < position.count; p++) if (position.getY(p) < 0) position.setY(p, position.getY(p) - (p % 2) * .4);
    cone.rotateY(random() * 3).rotateZ((random() - .5) * .16).translate(.05, 1.9 + i * .88, 0);
    parts.push(paint(cone, i % 2 ? "#2f4434" : "#263a2d", random));
  }
  return merge(parts);
}

function tuft(color: string, blades: number, height: number, width: number, seed: number) {
  const random = seeded(seed);
  return merge(Array.from({ length: blades }, () => {
    const h = height * (.6 + random() * .4);
    const blade = new THREE.ConeGeometry(width, h, 3, 1, true).translate(0, h / 2, 0);
    blade.rotateZ((random() - .5) * .75).rotateY(random() * Math.PI * 2).translate((random() - .5) * .22, 0, (random() - .5) * .22);
    return paint(blade, color, random);
  }));
}

function cattail(seed: number) {
  const random = seeded(seed);
  return merge([tuft("#56653b", 4, 1.15, .028, seed), ...[0, 1].map((i) => {
    const x = i * .16 - .08;
    return merge([
      paint(new THREE.CylinderGeometry(.012, .016, 1.2 + i * .25, 3, 1, true).translate(x, .6 + i * .12, i * .07), "#657044", random),
      paint(new THREE.CylinderGeometry(.045, .045, .26, 5).translate(x, 1.2 + i * .25, i * .07), "#4c3423", random),
    ]);
  })]);
}

export function createSwamp(scene: THREE.Scene, options: { trails: Point[][]; clearings: Obstacle[] }) {
  const random = seeded(2026);
  const group = new THREE.Group();
  scene.add(group);
  const materials: THREE.Material[] = [];
  const keep = <T extends THREE.Material>(material: T) => { materials.push(material); return material; };
  const obstacles: Obstacle[] = [];
  const fog = new THREE.Fog("#57665c", 15, 40);
  scene.fog = fog;
  scene.background = fog.color;
  const uniforms = {
    time: { value: 0 },
    player: { value: new THREE.Vector3() },
    focus: { value: new THREE.Vector3(0, 0, -17) },
    mistColor: { value: fog.color },
    mistNear: { value: 15 },
    mistFar: { value: 40 },
    night: { value: 0 },
    pointScale: { value: 800 },
  };
  const fogFunction = `uniform float mistNear; uniform float mistFar; uniform vec3 mistColor;
    float haze(float depth) { return smoothstep(mistNear, mistFar, depth); }`;

  const trails = options.trails.map((points) => new THREE.CatmullRomCurve3(points.map(({ x, z }) => v(x, 0, z))));
  const trailPoints = trails.flatMap((trail) => trail.getSpacedPoints(Math.ceil(trail.getLength() / .35)));
  const trailDistance = (x: number, z: number) => trailPoints.reduce((nearest, point) => Math.min(nearest, Math.hypot(x - point.x, z - point.z)), Infinity);
  const canWalk = (x: number, z: number) => landAt(x, z) > bankMargin || trailDistance(x, z) < trailHalfWidth;

  // One continuous surface runs under the swamp and dissolves into the fog: there is no map edge to see.
  const terrain = new THREE.PlaneGeometry(84, 76, 168, 152).rotateX(-Math.PI / 2);
  const surface = terrain.attributes.position;
  const terrainColors = new Float32Array(surface.count * 3);
  const mud = new THREE.Color("#3b382b");
  const mossy = new THREE.Color("#51613f");
  const grass = new THREE.Color("#43543a");
  const dirt = new THREE.Color("#66593f");
  const mixed = new THREE.Color();
  for (let i = 0; i < surface.count; i++) {
    const x = surface.getX(i);
    const z = surface.getZ(i);
    const land = landAt(x, z);
    surface.setY(i, heightAt(x, z));
    const patch = .5 + .5 * Math.sin(x * .9 + Math.sin(z * .7) * 2) * Math.cos(z * .8 + Math.sin(x * .5));
    mixed.copy(grass).lerp(mossy, patch).lerp(mud, 1 - THREE.MathUtils.smoothstep(land, .1, 1.5));
    if (land > -2) mixed.lerp(dirt, (1 - THREE.MathUtils.smoothstep(trailDistance(x, z), .45, 1.5)) * .8);
    mixed.multiplyScalar(.88 + random() * .24);
    terrainColors.set([mixed.r, mixed.g, mixed.b], i * 3);
  }
  terrain.setAttribute("color", new THREE.BufferAttribute(terrainColors, 3));
  terrain.computeVertexNormals();
  const ground = new THREE.Mesh(terrain, keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
  ground.receiveShadow = true;
  group.add(ground);

  const water = new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), keep(new THREE.ShaderMaterial({
    uniforms, transparent: true,
    vertexShader: `varying vec3 vWorld; varying float vDepth;
      void main() { vec4 world = modelMatrix * vec4(position, 1.0); vWorld = world.xyz; vec4 mv = viewMatrix * world; vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vWorld; varying float vDepth; uniform float time; uniform float night; uniform vec3 player; ${fogFunction}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 p = vWorld.xz;
        float ripple = noise(p * 1.7 + vec2(time * .16, time * .09)) * .6 + noise(p * 3.9 - vec2(time * .2, -time * .13)) * .4;
        float scum = smoothstep(.56, .68, noise(p * .42 + 7.0) * .7 + noise(p * 1.9) * .3);
        vec3 color = mix(vec3(.018, .032, .024), vec3(.058, .085, .062), ripple);
        color = mix(color, vec3(.075, .105, .032) * (.75 + noise(p * 9.0) * .5), scum * .75);
        float glint = smoothstep(.7, .78, ripple) * (1.0 - scum);
        color += glint * mix(vec3(.09, .105, .09), vec3(.06, .11, .12), night);
        float lantern = exp(-dot(p - player.xz, p - player.xz) * .09);
        color += vec3(.17, .09, .03) * lantern * (.25 + glint + ripple * .4) * (.4 + night * .6);
        color *= mix(1.0, .62, night);
        gl_FragColor = vec4(mix(color, mistColor, haze(vDepth)), .93);
        #include <colorspace_fragment>
      }`,
  })));
  water.position.y = waterLevel;
  group.add(water);

  // Trees share one material: gentle wind, plus a dithered window so they never hide the robot.
  const treeMaterial = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide }));
  treeMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = uniforms.time;
    shader.uniforms.focus = uniforms.focus;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float windTime;").replace("#include <begin_vertex>", `#include <begin_vertex>
      float windPhase = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .4;
      transformed.x += sin(windTime * 1.1 + windPhase) * position.y * position.y * .0045;
      transformed.z += cos(windTime * .8 + windPhase) * position.y * position.y * .003;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 focus;").replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
      vec3 seen = -vViewPosition;
      float gap = length(seen.xy / seen.z - focus.xy / focus.z);
      float behind = smoothstep(-.4, .4, focus.z + .9 - seen.z);
      float opacityHere = max(behind, smoothstep(.14, .34, gap)) * smoothstep(.48, .74, seen.z / focus.z);
      float dither = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
      if (opacityHere <= dither) discard;`);
  };
  const plantMaterial = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide }));

  type Placement = Point & { scale: number; y?: number; turn?: number };
  const dummy = new THREE.Object3D();
  function plant(geometry: THREE.BufferGeometry, material: THREE.Material, places: Placement[], castShadow = false) {
    const instances = new THREE.InstancedMesh(geometry, material, places.length);
    places.forEach((place, index) => {
      dummy.position.set(place.x, place.y ?? heightAt(place.x, place.z), place.z);
      dummy.rotation.y = place.turn ?? random() * Math.PI * 2;
      dummy.scale.set(place.scale, place.scale * (.9 + random() * .25), place.scale);
      dummy.updateMatrix();
      instances.setMatrixAt(index, dummy.matrix);
    });
    instances.castShadow = castShadow;
    instances.receiveShadow = true;
    // Instances span the whole map, and a shared geometry keeps the draw count low.
    instances.frustumCulled = false;
    group.add(instances);
    return instances;
  }

  const lanterns: Point[] = [];
  trails.forEach((trail, index) => {
    const length = trail.getLength();
    for (let at = 3.6; at < length - 2; at += 4.6) {
      const point = trail.getPointAt(at / length);
      const tangent = trail.getTangentAt(at / length);
      const side = (lanterns.length + index) % 2 ? 1.25 : -1.25;
      const lantern = { x: point.x - tangent.z * side, z: point.z + tangent.x * side };
      if (trailDistance(lantern.x, lantern.z) > 1) lanterns.push(lantern);
    }
  });
  obstacles.push(...lanterns.map((lantern) => ({ ...lantern, r: .3 })));

  // Trees: loose inside the clearing, then an unbroken wall from the shore into the fog.
  const inner: Placement[] = [];
  const wall: Placement[] = [];
  const far: Placement[] = [];
  const grown: Placement[] = [];
  for (let attempt = 0; attempt < 14000; attempt++) {
    const x = (random() - .5) * 80;
    const z = (random() - .5) * 72;
    const land = landAt(x, z);
    const isInner = land > .9;
    const inPond = land < .9 && Math.abs(x) < 15 && Math.abs(z) < 10;
    // Keep ponds open so they read as water; the outer shore is the thickest part.
    if (inPond && (land > -.2 || random() > .012)) continue;
    const spacing = isInner ? 3.1 : land > -5 ? 1.25 : 1.9;
    if (isInner && inner.length >= 46) continue;
    if (trailDistance(x, z) < (isInner ? 1.9 : 1.5)) continue;
    if (options.clearings.some((clearing) => Math.hypot(x - clearing.x, z - clearing.z) < clearing.r)) continue;
    if (grown.some((tree) => Math.hypot(x - tree.x, z - tree.z) < spacing)) continue;
    const place = { x, z, scale: isInner ? .62 + random() * .35 : .95 + random() * .6 };
    grown.push(place);
    if (isInner) { inner.push(place); obstacles.push({ x, z, r: .5 }); }
    else {
      (land > -5 ? wall : far).push(place);
      // Trunks on the bank are solid too, so the robot stops in front of them.
      if (land > -.5) obstacles.push({ x, z, r: .8 });
    }
  }
  const split = (places: Placement[], parts: number) => Array.from({ length: parts }, (_, index) => places.filter((_, i) => i % parts === index));
  const species = [deadTree(11), cypress(23), deadTree(47), fir(5)];
  // Only bare trees stand inside the clearing, so leafy crowns never cover the play area.
  split(inner, 2).forEach((places, i) => plant(species[i * 2], treeMaterial, places, true));
  // The wall skips shadow casting: it is off the play area and would cost most of the frame.
  split(wall, 4).forEach((places, i) => plant(species[i], treeMaterial, places));
  split(far, 2).forEach((places, i) => plant(species[i ? 3 : 1], treeMaterial, places));

  function scatter(count: number, accept: (land: number, x: number, z: number) => boolean, scale: () => number, y?: number) {
    const places: Placement[] = [];
    for (let attempt = 0; attempt < count * 40 && places.length < count; attempt++) {
      const x = (random() - .5) * 56;
      const z = (random() - .5) * 48;
      if (accept(landAt(x, z), x, z)) places.push({ x, z, scale: scale(), y });
    }
    return places;
  }
  plant(tuft("#4f6138", 5, .42, .03, 3), plantMaterial, scatter(1100, (land, x, z) => land > .3 && trailDistance(x, z) > .85, () => .6 + random() * .9));
  plant(cattail(9), plantMaterial, scatter(620, (land, x, z) => land > -.8 && land < .25 && trailDistance(x, z) > 1 && !options.clearings.some((spot) => Math.hypot(x - spot.x, z - spot.z) < spot.r), () => .65 + random() * .6));
  const pad = paint(new THREE.CircleGeometry(.3, 9, .3, Math.PI * 1.82).rotateX(-Math.PI / 2), "#4d6b3c", random);
  plant(pad, plantMaterial, scatter(330, (land, x, z) => land < -.75 && land > -7 && trailDistance(x, z) > .9, () => .5 + random() * 1.1, waterLevel + .015));
  plant(paint(new THREE.DodecahedronGeometry(.34, 0).scale(1.2, .65, 1), "#4c5549", random), plantMaterial, scatter(90, (land, x, z) => land > -.5 && land < .35 && trailDistance(x, z) > 1.1, () => .5 + random() * 1.1), true);

  // Faintly glowing mushrooms cluster around the inner trees.
  const capMaterial = keep(new THREE.MeshBasicMaterial({ color: "#79c9a0" }));
  const mushrooms = inner.flatMap((tree, i) => i % 2 ? [] : Array.from({ length: 4 }, () => {
    const a = random() * Math.PI * 2;
    return { x: tree.x + Math.cos(a) * (.45 + random() * .3), z: tree.z + Math.sin(a) * (.45 + random() * .3), scale: .6 + random() * .8 };
  }));
  plant(new THREE.SphereGeometry(.085, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .75, 1).translate(0, .15, 0), capMaterial, mushrooms);
  plant(paint(new THREE.CylinderGeometry(.022, .03, .16, 5).translate(0, .08, 0), "#9aa38d", random), plantMaterial, mushrooms);

  // Worn flagstones on land become a plank boardwalk wherever the trail meets water.
  const slabs: Placement[] = [];
  const planks: Placement[] = [];
  const posts: Placement[] = [];
  for (const trail of trails) {
    const length = trail.getLength();
    for (let at = 1.9, step = 0; at < length - 1; at += .34, step++) {
      const point = trail.getPointAt(at / length);
      const tangent = trail.getTangentAt(at / length);
      const turn = Math.atan2(tangent.x, tangent.z);
      if (landAt(point.x, point.z) < bankMargin + .3) {
        planks.push({ x: point.x, z: point.z, y: 0, scale: 1, turn: turn + (random() - .5) * .1 });
        if (step % 4 === 0) posts.push(...[-.84, .84].map((side) => ({ x: point.x - tangent.z * side, z: point.z + tangent.x * side, y: -.55, scale: 1 })));
      } else if (step % 3 === 0) slabs.push({ x: point.x + (random() - .5) * .3, z: point.z + (random() - .5) * .3, y: 0, scale: .75 + random() * .35, turn: turn + (random() - .5) * .7 });
    }
  }
  plant(paint(new THREE.CylinderGeometry(.42, .46, .05, 6), "#737a6c", random), plantMaterial, slabs);
  plant(paint(new THREE.BoxGeometry(1.66, .07, .28), "#6a563d", random), plantMaterial, planks, true);
  plant(paint(new THREE.CylinderGeometry(.06, .08, 1.15, 5).translate(0, .5, 0), "#4d3f2d", random), plantMaterial, posts, true);

  const lanternPost = merge([
    paint(limb(v(0, -.3, 0), v(.09, 1.75, 0), .07, .05), "#40372a", random),
    paint(limb(v(.09, 1.68, 0), v(.48, 1.78, 0), .04, .03, 4), "#40372a", random),
    paint(new THREE.ConeGeometry(.17, .12, 4).translate(.46, 1.65, 0), "#2c2c26", random),
    paint(new THREE.BoxGeometry(.2, .04, .2).translate(.46, 1.31, 0), "#2c2c26", random),
  ]);
  const flameMaterial = keep(new THREE.MeshBasicMaterial({ color: "#ffb65c" }));
  const lamps = lanterns.map((lantern) => ({ ...lantern, y: 0, scale: 1, turn: random() * Math.PI * 2 }));
  plant(lanternPost, plantMaterial, lamps, true);
  plant(new THREE.BoxGeometry(.14, .26, .14).translate(.46, 1.46, 0), flameMaterial, lamps);

  const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const uvVertex = `varying vec2 vUv; varying float vDepth; varying vec2 vPlace;
    void main() { vUv = uv * 2.0 - 1.0; vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0); vPlace = world.xz; vec4 mv = viewMatrix * world; vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const poolMaterial = keep(new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: uvVertex,
    fragmentShader: `varying vec2 vUv; varying float vDepth; varying vec2 vPlace; uniform float time; uniform float night; ${fogFunction}
      void main() {
        float glow = pow(max(0.0, 1.0 - length(vUv)), 2.0);
        float flicker = .9 + .1 * sin(time * 7.0 + floor(vPlace.x * .2) * 4.0);
        gl_FragColor = vec4(vec3(1.0, .56, .2), glow * flicker * mix(.3, .42, night) * (1.0 - haze(vDepth)));
      }`,
  }));
  const pools = plant(quad, poolMaterial, lanterns.map((lantern) => ({ ...lantern, y: .05, scale: 5.2 })));
  pools.receiveShadow = false;

  // Low fog banks drift over the swamp.
  const bankMaterial = keep(new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: uvVertex,
    fragmentShader: `varying vec2 vUv; varying float vDepth; varying vec2 vPlace; uniform float time; uniform float night; ${fogFunction}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float cloud = noise(vPlace * .32 + vec2(time * .12, -time * .05)) * .65 + noise(vPlace * .85 - vec2(time * .09, 0.0)) * .35;
        float alpha = smoothstep(.3, .85, cloud) * smoothstep(1.0, .25, length(vUv)) * .5;
        gl_FragColor = vec4(mistColor * mix(1.45, 2.3, night), alpha * (1.0 - haze(vDepth) * .6));
        #include <colorspace_fragment>
      }`,
  }));
  const banks = [[-12, 6], [9, -6], [-3, -7], [4, 12], [17, 2], [-20, -6], [21, -11], [-8, 17], [14, 16], [-13, -16], [5, -19], [24, 6], [-24, 10]]
    .map(([x, z], i) => ({ x, z, y: .55 + i % 3 * .3, scale: 13 + i % 4 * 2, turn: 0 }));
  plant(quad, bankMaterial, banks).receiveShadow = false;

  // Sprites: wandering wisps, fireflies, lantern halos, and eyes that shut when the robot comes close.
  const sprites: { x: number; y: number; z: number; size: number; kind: number; phase: number }[] = [];
  const addSprites = (count: number, kind: number, accept: (land: number) => boolean, y: () => number, size: () => number) =>
    scatter(count, accept, () => 1).forEach(({ x, z }) => sprites.push({ x, z, y: y(), size: size(), kind, phase: random() * 60 }));
  addSprites(120, 0, (land) => land > -5, () => .4 + random() * 1.8, () => .1 + random() * .08);
  addSprites(16, 1, (land) => land < -.5 && land > -4, () => .6 + random() * .7, () => .8 + random() * .4);
  addSprites(34, 2, (land) => land < -1.2 && land > -4.5, () => .9 + random() * 1.5, () => .5 + random() * .25);
  const spriteGeometry = new THREE.BufferGeometry();
  spriteGeometry.setAttribute("position", new THREE.Float32BufferAttribute(sprites.flatMap(({ x, y, z }) => [x, y, z]), 3));
  spriteGeometry.setAttribute("traits", new THREE.Float32BufferAttribute(sprites.flatMap(({ size, kind, phase }) => [size, kind, phase]), 3));
  const glows = new THREE.Points(spriteGeometry, keep(new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 traits; uniform float time; uniform float pointScale; uniform vec3 player; varying vec3 vTraits; varying float vDepth; varying float vShy;
      void main() {
        vTraits = traits;
        vec3 p = position;
        if (traits.y < 1.5) p += vec3(sin(time * .5 + traits.z), sin(time * .9 + traits.z * 2.0) * .3, cos(time * .4 + traits.z * 1.3)) * (traits.y < .5 ? .7 : 1.1);
        vShy = smoothstep(4.5, 7.0, distance(p.xz, player.xz));
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vDepth = -mv.z;
        gl_Position = projectionMatrix * mv; gl_PointSize = traits.x * pointScale / vDepth;
      }`,
    fragmentShader: `varying vec3 vTraits; varying float vDepth; varying float vShy; uniform float time; uniform float night; ${fogFunction}
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        vec3 color; float alpha;
        if (vTraits.y < .5) {
          color = vec3(.85, .95, .42);
          alpha = pow(max(0.0, 1.0 - r), 1.5) * (.35 + .65 * pow(.5 + .5 * sin(time * 1.7 + vTraits.z), 2.0)) * 1.3;
        } else if (vTraits.y < 1.5) {
          color = mix(vec3(.32, .85, .68), vec3(.9, 1.0, .95), smoothstep(.3, 0.0, r));
          alpha = pow(max(0.0, 1.0 - r), 2.6) * (.8 + .2 * sin(time * 2.3 + vTraits.z));
        } else {
          float blink = smoothstep(0.0, .12, abs(fract(time * .13 + vTraits.z) - .5) - .012) * vShy;
          vec2 eye = vec2(abs(p.x) - .46, p.y + (abs(p.x) - .46) * -.35);
          float lid = length(eye / vec2(.27, max(.17 * blink, .001)));
          float slit = smoothstep(.02, .06, abs(eye.x));
          color = vec3(1.0, .5, .12);
          alpha = (1.0 - smoothstep(.7, 1.0, lid)) * slit * step(.05, blink) + exp(-dot(eye, eye) * 14.0) * .22 * blink;
        }
        gl_FragColor = vec4(color, alpha * mix(.75, 1.0, night) * (1.0 - haze(vDepth)));
      }`,
  })));
  glows.frustumCulled = false;
  group.add(glows);

  return {
    obstacles,
    canWalk,
    trailDistance,
    uniforms,
    setView(distance: number, pixelHeight: number, fov: number) {
      // Fog scales with the camera distance so phones, which sit further back, stay readable.
      fog.near = uniforms.mistNear.value = distance * .86;
      fog.far = uniforms.mistFar.value = distance * 2.15;
      uniforms.pointScale.value = pixelHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
    },
    setNight(night: boolean) {
      fog.color.set(night ? "#1a2a29" : "#65756a");
      uniforms.night.value = night ? 1 : 0;
      capMaterial.color.set(night ? "#6fd3a4" : "#8fb898");
    },
    update(time: number, player: THREE.Vector3, camera: THREE.Camera) {
      uniforms.time.value = time;
      uniforms.player.value.copy(player);
      uniforms.focus.value.set(player.x, player.y + .9, player.z).applyMatrix4(camera.matrixWorldInverse);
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
