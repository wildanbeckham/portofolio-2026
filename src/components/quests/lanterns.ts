import * as THREE from "three";
import { quests } from "@/data/quests";
import { findItem, questState } from "@/components/quest-store";
import { sound } from "@/components/sound";
import { limb, merge, seeded, v } from "@/components/world-kit";
import { createFlame } from "@/components/quests/flame";
import { reportCount } from "@/components/quests/count";
import { palette } from "@/components/quests/sparks";
import { approach, flat, smooth, type Action, type Story, type StoryStage } from "@/components/quests/stage";

/** Beside the trails and well apart, one on the way to every corner of the swamp. */
const brazierSpots = [{ x: -1.2, z: -11.6 }, { x: 6.4, z: -6.75 }, { x: 11.97, z: 4.95 }, { x: -10.9, z: -.84 }];
const reach = 1.75;
const bowl = 1.08;
/** Seconds until the lantern has reached the coals. */
const kindling = .4;

/** Four cold stone braziers. Lighting them all warms the swamp for good. */
export function createLanterns({ kit, visitor, obstacles, hum, sparks, own, shine, still, touch, warm }: StoryStage): Story {
  const { scene, mesh, material } = kit;
  const id = "lanterns";
  const random = seeded(77);
  const stone = material("#69766c");
  const worn = material("#87947f");
  const moss = material("#5d7a45");
  const iron = material("#2c3431", .55);
  const coal = material("#231f1c");
  const wood = material("#54402f");

  // Eight-sided like the altar, with a waist, a carved collar and a wide bowl.
  const profile = (points: [number, number][]) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 8);
  const shaft = profile([[0, .3], [.3, .3], [.25, .36], [.2, .62], [.23, .74], [.29, .78], [.29, .84], [.24, .86], [.36, .96], [.47, 1.1], [.47, 1.16], [.39, 1.16], [.33, 1.06], [0, 1.03]]);
  const steps = merge([
    new THREE.CylinderGeometry(.5, .58, .16, 8).translate(0, .06, 0).toNonIndexed(),
    new THREE.CylinderGeometry(.36, .43, .18, 8).translate(0, .22, 0).toNonIndexed(),
  ]);
  const ring = new THREE.TorusGeometry(.475, .026, 6, 8).rotateX(Math.PI / 2).rotateY(Math.PI / 8).translate(0, 1.15, 0);
  const cushions = merge([[.42, .13, .2, .15], [-.2, .15, .42, .12], [-.4, .1, -.3, .17], [.18, .31, .27, .08], [-.3, .72, .06, .07]].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 1).scale(1, .5, 1).translate(x, y, z)));
  const embers = merge(Array.from({ length: 9 }, (_, i) => new THREE.DodecahedronGeometry(.075 + random() * .04, 0).rotateX(random() * 3).translate(Math.cos(i * 2.4) * .055 * i ** .8, bowl + random() * .03, Math.sin(i * 2.4) * .055 * i ** .8)));
  const sticks = merge([0, 1, 2, 3].map((i) => limb(v(Math.cos(i * 1.7) * .27, bowl + .01, Math.sin(i * 1.7) * .27), v(-Math.cos(i * 1.7 + .5) * .05, bowl + .25 + i % 2 * .05, -Math.sin(i * 1.7 + .5) * .05), .032, .022, 5)));

  const light = new THREE.PointLight("#ff9a3d", 0, 9.5, 1.6);
  scene.add(light);
  let lamp = 0;
  const fire = palette("#ffd27a", "#ff9d3a", "#ff6a26");
  const spot = new THREE.Vector3();

  const braziers = brazierSpots.map(({ x, z }, index) => {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    root.rotation.set((random() - .5) * .05, random() * 6, (random() - .5) * .05);
    scene.add(root);
    mesh(shaft, worn, 0, 0, 0, root);
    mesh(steps, stone, 0, 0, 0, root);
    mesh(ring, iron, 0, 0, 0, root);
    mesh(cushions, moss, 0, 0, 0, root).castShadow = false;
    const glowing = coal.clone();
    glowing.emissive.set("#ff5a14");
    glowing.emissiveIntensity = 0;
    mesh(embers, own(glowing), 0, 0, 0, root).castShadow = false;
    mesh(sticks, wood, 0, 0, 0, root);
    obstacles.push({ x, z, r: .62 });
    const flame = createFlame(.95, 1.35, index * 3.7);
    own(flame.material);
    flame.position.set(x, bowl - .02, z);
    scene.add(flame);
    const pool = shine("pool", "#ff9b3f", 7.4);
    pool.position.set(x, .07, z);
    const halo = shine("halo", "#ff9a3c", 3.3);
    halo.position.set(x, bowl + .45, z);
    const action: Action = {
      target: `quest:${id}:${index}`, hint: quests[id].prompts.near,
      run() {
        visitor.face(brazierSpots[index]);
        visitor.gesture("kindle");
        if (!still()) braziers[index].wait = kindling;
        sound.play("ignite");
        findItem(id, index);
        reportCount(id);
      },
    };
    return { index, flame, pool, halo, glowing, action, lit: 0, wanted: 0, wait: 0 };
  });

  // Two moths for every fire. They live on the graphics card and only show where something burns.
  const moths = own(createMoths());
  scene.add(moths.mesh);
  let warmth = 0;
  let ember = 0;

  return {
    id,
    action() {
      if (questState(id).status !== "active") return null;
      let best: Action | null = null;
      let nearest = reach;
      for (const { index, action, wanted } of braziers) {
        const distance = flat(visitor.position, brazierSpots[index]);
        if (!wanted && distance < nearest) { nearest = distance; best = action; }
      }
      return best;
    },
    goal(out) {
      let nearest = Infinity;
      for (const { index, wanted } of braziers) {
        const distance = flat(visitor.position, brazierSpots[index]);
        if (wanted || distance >= nearest) continue;
        nearest = distance;
        out.set(brazierSpots[index].x, 0, brazierSpots[index].z);
      }
      return nearest < Infinity;
    },
    sync(instant) {
      const { found } = questState(id);
      for (const brazier of braziers) {
        brazier.wanted = Number(found.includes(brazier.index));
        if (instant || still()) brazier.lit = brazier.wanted;
      }
      if (instant || still()) warmth = -1;
    },
    update(time, dt) {
      let nearest = Infinity;
      let closest = -1;
      let total = 0;
      for (const brazier of braziers) {
        const { index, flame, pool, halo, glowing, wanted } = brazier;
        if (brazier.wait > 0) {
          brazier.wait -= dt;
          if (brazier.wait > 0) continue;
          const { x, z } = brazierSpots[index];
          sparks.burst({ at: spot.set(x, bowl + .2, z), count: 46, colors: fire, speed: 1.5, lift: 1.7, gravity: 1.3, life: 1.3, size: .1, radius: .2, stagger: .25 });
        }
        brazier.lit = approach(brazier.lit, wanted, dt / (wanted ? .9 : .3));
        const lit = brazier.lit;
        total += wanted;
        // Catches slowly, flares up, then settles.
        const amount = lit === 1 ? 1 : smooth(lit) * (1 + Math.sin(lit * Math.PI) * .35);
        const flicker = still() ? 1 : 1 + Math.sin(time * 9 + index * 2) * .05 + Math.sin(time * 21.7 + index) * .04;
        flame.burn(amount, time);
        pool.setPower(amount * .5 * flicker);
        halo.setPower(amount * .42 * flicker);
        glowing.emissiveIntensity = amount * 1.3 * flicker;
        moths.show(index, amount);
        if (!lit) continue;
        const distance = flat(visitor.position, brazierSpots[index]);
        hum.near("fire", distance, 8);
        if (distance < nearest) { nearest = distance; closest = index; }
      }
      moths.update(time);
      // One light is shared: it fades out before it moves on to another fire.
      if (closest >= 0) {
        const { x, z } = brazierSpots[closest];
        const here = light.position.x === x && light.position.z === z;
        lamp = still() ? 1 : approach(lamp, here ? 1 : 0, dt * 3);
        if (lamp === 0 || still()) light.position.set(x, bowl + .75, z);
        light.intensity = 15 * lamp * braziers[closest].lit * (still() ? 1 : 1 + Math.sin(time * 11) * .08 + Math.sin(time * 27) * .05);
        ember -= dt;
        if (ember < 0 && nearest < 14 && !still()) {
          ember = .16 + Math.random() * .3;
          sparks.burst({ at: spot.set(x, bowl + .5, z), count: 1, colors: fire, speed: .25, lift: .8, gravity: -.1, life: 2.2, size: .055, radius: .16 });
        }
      } else light.intensity = 0;
      const wanted = total / braziers.length;
      if (warmth !== wanted) {
        warmth = warmth < 0 || still() ? wanted : approach(warmth, wanted, dt * .22);
        warm(smooth(warmth));
        touch();
      }
    },
  };
}

function createMoths() {
  const perFire = 2;
  const position: number[] = [];
  const seat: number[] = [];
  brazierSpots.forEach(({ x, z }, fire) => {
    for (let i = 0; i < perFire; i++) for (const side of [-1, 1]) {
      // One wing: a rounded triangle folded along the body.
      for (const [px, pz] of [[0, .05], [1, .11], [.75, -.09], [0, .05], [.75, -.09], [0, -.07]]) { position.push(px * side, 0, pz); seat.push(x, z, fire, i + fire * .37); }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("seat", new THREE.Float32BufferAttribute(seat, 4));
  const lit = new THREE.Vector4();
  const uniforms = { time: { value: 0 }, lit: { value: lit } };
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 seat; uniform float time; uniform vec4 lit; varying float vShade;
      vec3 path(float t) { return vec3(cos(t * 1.9) * (.55 + .16 * sin(t * 2.7)), 1.62 + .24 * sin(t * 1.3 + 1.0) + .07 * sin(t * 6.1), sin(t * 1.9) * (.55 + .16 * cos(t * 3.1))); }
      void main() {
        float shown = seat.z < .5 ? lit.x : seat.z < 1.5 ? lit.y : seat.z < 2.5 ? lit.z : lit.w;
        float t = time * (.9 + fract(seat.w * 3.1) * .4) + seat.w * 11.0;
        vec3 here = path(t); vec3 ahead = normalize(path(t + .03) - here); vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), ahead)); vec3 up = cross(ahead, side);
        float beat = sin(time * 34.0 + seat.w * 9.0) * .95 + .25;
        float span = abs(position.x) * .085;
        vec3 wing = side * sign(position.x) * span * cos(beat) + up * span * sin(beat) + ahead * position.z * .8;
        vShade = .75 + .3 * sin(beat);
        gl_Position = projectionMatrix * viewMatrix * vec4(vec3(seat.x, 0.0, seat.y) + here + wing * shown, 1.0);
      }`,
    fragmentShader: "varying float vShade; void main() { gl_FragColor = vec4(vec3(.96, .83, .62) * vShade, 1.0); }",
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return {
    mesh,
    show(fire: number, amount: number) { lit.setComponent(fire, amount); },
    update(time: number) { uniforms.time.value = time; mesh.visible = lit.x + lit.y + lit.z + lit.w > 0; },
    dispose() { material.dispose(); },
  };
}
