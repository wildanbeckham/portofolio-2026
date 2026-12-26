import * as THREE from "three";
import { quests } from "@/data/quests";
import { findItem, notify, questState } from "@/components/quest-store";
import { sound } from "@/components/sound";
import { turnTo } from "@/components/world-kit";
import { reportCount } from "@/components/quests/count";
import { join } from "@/components/quests/shapes";
import { screenColor } from "@/components/quests/shine";
import { palette } from "@/components/quests/sparks";
import { approach, clamp01, flat, smooth, type Story, type StoryStage } from "@/components/quests/stage";

/** Quiet corners away from the trails, each in another direction. */
const wispSpots = [{ x: -9, z: -13 }, { x: -3.5, z: 12.5 }, { x: 18, z: -2.5 }];
const tones = ["#59bdff", "#6fa4ff", "#57d2f2"];
const joinRange = 1.75;
/** Close enough to the altar to fly the last bit on their own. */
const homeRange = 4.4;
const float = 1.12;
const flight = 2.1;

type Mode = "lost" | "following" | "rising" | "home";

function soul(tone: string, seed: number) {
  // A drop turned upside down: a round head that thins out into a tail.
  const outline = [[0, -.52], [.012, -.5], [.03, -.4], [.055, -.29], [.09, -.19], [.13, -.1], [.158, 0], [.158, .06], [.135, .115], [.09, .155], [.04, .172], [0, .175]];
  const geometry = new THREE.LatheGeometry(new THREE.SplineCurve(outline.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(26).map((point) => point.setX(Math.max(0, point.x))), 20);
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, seed: { value: seed }, drag: { value: new THREE.Vector3() }, shown: { value: 0 }, tone: { value: screenColor(tone) } },
    vertexShader: `uniform float time; uniform float seed; uniform vec3 drag; varying vec3 vNormalV; varying vec3 vView; varying float vDown;
      void main() {
        float down = clamp(-position.y / .52, 0.0, 1.0); vDown = down;
        vec3 p = position;
        p.x += sin(time * 5.2 + seed - down * 5.0) * .085 * down * down; p.z += cos(time * 4.3 + seed - down * 4.0) * .06 * down * down;
        vec4 world = modelMatrix * vec4(p, 1.0); world.xyz += drag * down * sqrt(down);
        vec4 mv = viewMatrix * world; vView = -mv.xyz; vNormalV = normalMatrix * normal; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 tone; uniform float shown; uniform float time; uniform float seed; varying vec3 vNormalV; varying vec3 vView; varying float vDown;
      void main() {
        float facing = clamp(dot(normalize(vNormalV), normalize(vView)), 0.0, 1.0); float rim = pow(1.0 - facing, 1.4);
        vec3 color = mix(vec3(.94, 1.0, 1.0), tone, clamp(rim * .95 + vDown * .75, 0.0, 1.0));
        float shimmer = .94 + .06 * sin(time * 9.0 + seed * 3.0);
        gl_FragColor = vec4(color * shimmer, (.96 - rim * .3) * (1.0 - smoothstep(.35, 1.0, vDown) * .95) * shown);
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 3;
  return mesh;
}

/** Three small lost spirits. They come along when the visitor walks up, and stay above the altar for good. */
export function createWisps({ kit, visitor, sparks, own, shine, still, touch }: StoryStage): Story {
  const { scene } = kit;
  const id = "wisps";
  const { prompts } = quests[id];
  const dust = palette("#bfe9ff", "#6fc0ff", "#e8fbff");
  const eyes = join([-1, 1].map((side) => new THREE.SphereGeometry(.03, 12, 10).scale(.95, 1.5, .55).rotateY(side * .4).translate(side * .062, .035, .139)));
  const dark = own(new THREE.MeshBasicMaterial({ color: "#0c1c30", transparent: true }));
  const point = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  /** Who follows whom, first one first. */
  const chain: number[] = [];
  let mood = questState(id).status;

  // Nobody stands on top of them while they hide.
  kit.landings.push(...wispSpots);
  const wisps = wispSpots.map((spot, index) => {
    const root = new THREE.Group();
    root.position.set(spot.x, float, spot.z);
    scene.add(root);
    const body = soul(tones[index], index * 2.3);
    own(body.material);
    const face = new THREE.Mesh(eyes, own(dark.clone()));
    // Drawn after the body, or its glow would wash over them.
    face.renderOrder = 4;
    root.add(body, face);
    const halo = shine("halo", tones[index], 2.1);
    const pool = shine("pool", tones[index], 3.6);
    pool.position.y = .07;
    return {
      index, spot, root, body, face, halo, pool, size: [1.05, .92, 1][index],
      mode: "lost" as Mode, age: 0, delay: 0, shown: 0, tear: index * .7, blink: index, velocity: new THREE.Vector3(), from: new THREE.Vector3(), drag: new THREE.Vector3(),
    };
  });
  type Wisp = typeof wisps[number];
  // Light from above settles on the clearing once they are home.
  const blessing = shine("pool", "#7cc6ff", 10);
  blessing.position.y = .08;
  let blessed = 0;

  function orbit({ index }: Wisp, time: number, out: THREE.Vector3) {
    const angle = time * .62 + index * Math.PI * 2 / 3;
    const radius = 1.55 + Math.sin(time * .9 + index * 2.1) * .3;
    return out.set(Math.cos(angle) * radius, 3.05 + Math.sin(time * 1.35 + index * 2.4) * .3, Math.sin(angle) * radius);
  }
  function burst(wisp: Wisp, count: number) {
    sparks.burst({ at: wisp.root.position, count, colors: dust, shape: "star", speed: 1.3, lift: .3, gravity: .4, life: 1.1, size: .16, radius: .12 });
  }
  /** Right behind whoever is ahead, for the moment they join and after a teleport. */
  function snap(wisp: Wisp) {
    const back = .95 + chain.indexOf(wisp.index) * .6;
    wisp.root.position.set(visitor.position.x - Math.sin(visitor.facing) * back, visitor.position.y + float, visitor.position.z - Math.cos(visitor.facing) * back);
    wisp.velocity.set(0, 0, 0);
  }
  function follow(wisp: Wisp, time: number, dt: number) {
    const { root, velocity } = wisp;
    const place = chain.indexOf(wisp.index);
    const ahead = place ? wisps[chain[place - 1]].root.position : visitor.position;
    if (still() || flat(root.position, visitor.position) > 6.5) {
      const far = flat(root.position, visitor.position) > 6.5;
      snap(wisp);
      if (far) burst(wisp, 10);
      return;
    }
    const gap = Math.max(.001, flat(root.position, ahead));
    const wanted = place ? .62 : 1;
    anchor.set(ahead.x + (root.position.x - ahead.x) / gap * wanted, visitor.position.y + float + Math.sin(time * 2.6 + wisp.index * 1.7) * .13, ahead.z + (root.position.z - ahead.z) / gap * wanted);
    // A loose spring in small steps: it overshoots a little and never explodes on a slow frame.
    for (let step = 0; step < 2; step++) {
      point.subVectors(anchor, root.position).multiplyScalar(34).addScaledVector(velocity, -7.5);
      velocity.addScaledVector(point, dt / 2);
      root.position.addScaledVector(velocity, dt / 2);
    }
  }
  function home(wisp: Wisp) {
    chain.splice(chain.indexOf(wisp.index), 1);
    // The others move up, but not in time as well.
    for (const index of chain) wisps[index].delay -= .5;
    wisp.mode = "rising";
    wisp.age = 0;
    wisp.from.copy(wisp.root.position);
    sound.play("wisp", { pitch: 1.25 + wisp.index * .1 });
    burst(wisp, 14);
    findItem(id, wisp.index);
    // They arrive close together, so the last one says what comes next.
    if (questState(id).status === "ready") { reportCount(id); return; }
    notify({ kind: "item", text: prompts.home });
    sound.play("progress");
  }

  function updateWisp(wisp: Wisp, time: number, dt: number) {
    const { root, spot, velocity } = wisp;
    const distance = flat(root.position, visitor.position);
    let facing = root.rotation.y;
    let shown = 1;
    wisp.age += dt;
    if (wisp.mode === "lost") {
      const lively = still() ? 0 : 1;
      root.position.set(spot.x + (Math.sin(time * .7 + wisp.index) * .16 + Math.sin(time * 31) * .009) * lively, float - .08 + Math.sin(time * 1.6 + wisp.index * 2) * .09 * lively, spot.z + (Math.cos(time * .55 + wisp.index) * .16 + Math.cos(time * 27) * .009) * lively);
      velocity.set(0, 0, 0);
      facing = distance < 6 ? Math.atan2(visitor.position.x - root.position.x, visitor.position.z - root.position.z) : .4 + Math.sin(time * .5 + wisp.index) * 1.1 * lively;
      // Until somebody asked, they are too shy to be met.
      if (mood === "new") shown = distance < 3.6 ? 0 : .85;
      else if (mood === "active" && distance < joinRange) {
        wisp.mode = "following";
        wisp.age = 0;
        chain.push(wisp.index);
        sound.play("wisp");
        notify({ kind: "item", text: prompts.follow });
        burst(wisp, 18);
        touch();
      }
      wisp.tear -= dt;
      if (mood === "active" && wisp.tear < 0 && distance < 12) {
        wisp.tear = .8 + Math.random() * .9;
        point.set(Math.sin(root.rotation.y) * .15, 0, Math.cos(root.rotation.y) * .15).add(root.position);
        sparks.burst({ at: point, count: 1, colors: dust, shape: "drop", speed: .1, gravity: 3, life: .75, size: .07 });
      }
    } else if (wisp.mode === "following") {
      follow(wisp, time, dt);
      facing = Math.atan2(visitor.position.x - root.position.x, visitor.position.z - root.position.z);
      if (Math.hypot(visitor.position.x, visitor.position.z) < homeRange) {
        // One after the other, so each of them is seen off.
        wisp.delay += dt;
        if (wisp.delay > .2 + chain.indexOf(wisp.index) * .5) home(wisp);
      } else wisp.delay = 0;
    } else {
      const t = wisp.mode === "rising" && !still() ? clamp01(wisp.age / flight) : 1;
      orbit(wisp, still() ? 0 : time, point);
      if (t < 1) {
        // Up in a widening curl.
        const amount = smooth(t);
        root.position.lerpVectors(wisp.from, point, amount);
        const curl = Math.sin(t * Math.PI) * .7;
        root.position.x += Math.cos(t * 9) * curl;
        root.position.z += Math.sin(t * 9) * curl;
        if (Math.random() < dt * 30) sparks.burst({ at: root.position, count: 1, colors: dust, shape: "star", speed: .2, gravity: .5, life: .9, size: .13 });
      } else {
        wisp.mode = "home";
        root.position.copy(point);
      }
      const angle = Math.atan2(root.position.z, root.position.x);
      facing = still() ? .4 : Math.atan2(-Math.sin(angle), Math.cos(angle));
    }
    if (wisp.mode === "home") velocity.set(-Math.sin(time * .62 + wisp.index * 2.1), 0, Math.cos(time * .62 + wisp.index * 2.1)).multiplyScalar(1.1);
    root.rotation.y = still() ? facing : turnTo(root.rotation.y, facing, Math.min(1, dt * 6));
    root.rotation.z = still() ? 0 : Math.sin(time * 1.8 + wisp.index) * .08;
    wisp.shown = still() ? shown : approach(wisp.shown, shown, dt * 2.2);
  }

  return {
    id,
    action: () => null,
    goal(out) {
      let nearest = chain.length ? Math.hypot(visitor.position.x, visitor.position.z) : Infinity;
      if (chain.length) out.set(0, 0, 0);
      for (const { mode, spot } of wisps) {
        const distance = flat(spot, visitor.position);
        if (mode === "lost" && distance < nearest) { nearest = distance; out.set(spot.x, 0, spot.z); }
      }
      return nearest < Infinity;
    },
    sync(instant) {
      const state = questState(id);
      mood = state.status;
      if (!instant) return;
      chain.length = 0;
      for (const wisp of wisps) {
        wisp.mode = state.found.includes(wisp.index) ? "home" : "lost";
        wisp.age = wisp.delay = 0;
        wisp.shown = wisp.mode === "home" ? 1 : 0;
      }
    },
    update(time, dt) {
      let homes = 0;
      for (const wisp of wisps) {
        updateWisp(wisp, time, dt);
        const { root, body, face, halo, pool, size, shown, velocity, drag } = wisp;
        const { uniforms } = body.material;
        const visible = shown > .01;
        root.visible = visible;
        uniforms.shown.value = shown;
        uniforms.time.value = still() ? 0 : time;
        // The tail trails behind and swings back.
        point.copy(velocity).multiplyScalar(-.13).clampLength(0, .5);
        drag.lerp(point, still() ? 1 : Math.min(1, dt * 7));
        uniforms.drag.value.copy(drag);
        root.scale.setScalar(size * (.6 + .4 * shown));
        wisp.blink -= dt;
        if (wisp.blink < -.13) wisp.blink = 1.5 + Math.random() * 3;
        face.scale.y = wisp.blink < 0 && !still() ? .12 : 1;
        face.material.opacity = shown;
        const quiver = still() ? 1 : wisp.mode === "lost" ? .86 + Math.sin(time * 13 + wisp.index) * .1 + Math.sin(time * 29) * .05 : 1;
        halo.position.copy(root.position);
        halo.setPower(.62 * shown * quiver);
        pool.position.set(root.position.x, .07, root.position.z);
        pool.setPower(.34 * shown * quiver * clamp01(1.6 - root.position.y * .45));
        homes += Number(wisp.mode === "home");
      }
      blessed = still() ? homes : approach(blessed, homes, dt * .8);
      blessing.setPower(blessed * .075);
    },
  };
}
