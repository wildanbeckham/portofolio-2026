import * as THREE from "three";
import { quests } from "@/data/quests";
import { dropAnnouncement, findItem, notify, questState } from "@/components/quest-store";
import { sound } from "@/components/sound";
import { waterLevel } from "@/components/swamp";
import { createCord } from "@/components/quests/cord";
import { bobber, boneFish, boot, bottle, letter } from "@/components/quests/catches";
import { nextItem } from "@/components/quests/count";
import { softMaterial } from "@/components/quests/shapes";
import { palette } from "@/components/quests/sparks";
import { clamp01, flat, smooth, type Action, type Story, type StoryStage } from "@/components/quests/stage";

type Phase = "rest" | "cast" | "wait" | "bite" | "reel";
const reach = 2.7;
/** A step or two away from where the line was cast means: enough for now. */
const leash = .7;
const castTime = .8;
/** Seconds until the rod has come over from the old man. */
const handover = .36;
const reelTime = 1.15;
/** Seconds to react. Every miss in a row makes the next bite more patient. */
const patience = (misses: number) => Math.min(3.5, 1.2 + misses * .5);

/** Three pulls at Pak Tulang's rod, which he lends for it: wait for the float to go under, then pull at once. */
export function createFishing({ kit, life, visitor, camera, sparks, sign, own, shot, still, touch }: StoryStage): Story & { bobber: () => "idle" | "waiting" | "bite" } {
  const { scene } = kit;
  const id = "fishing";
  const { prompts, task, giver } = quests[id];
  const rod = life.rod!;
  const host = life.residents.find((who) => who.id === giver)!;
  const seat = host.root;
  seat.updateMatrixWorld(true);
  const beside = (x: number, y: number, z: number) => seat.localToWorld(new THREE.Vector3(x, y, z));

  const rest = new THREE.Vector3(rod.rest.x, waterLevel, rod.rest.z);
  const far = beside(0, 0, 3.7).setY(waterLevel);
  const line = own(createCord("#e9e4d2", .008, { segments: 14, sides: 4 }));
  const soft = own(softMaterial(.5));
  const float = new THREE.Mesh(bobber(), soft);
  float.castShadow = true;
  const water = own(createRipples());
  const alarm = sign("news");
  alarm.visible = false;
  scene.add(line.mesh, float, water.mesh, alarm);

  // The catches wait under water until it is their turn.
  const matte = own(softMaterial(.8));
  const glass = own(new THREE.MeshStandardMaterial({ color: "#8fd9ab", roughness: .08, metalness: .1, transparent: true, opacity: .5, emissive: "#1d5a3c", emissiveIntensity: .5 }));
  const bottled = new THREE.Group();
  bottled.add(new THREE.Mesh(letter(), matte), new THREE.Mesh(bottle(), glass));
  bottled.children.forEach((part) => part.position.setY(-.2));
  const catches = [
    { root: new THREE.Group().add(new THREE.Mesh(boot(), matte)), home: beside(.78, .02, .2), turn: 1.9, roll: 0, text: prompts.catch1 },
    { root: new THREE.Group().add(new THREE.Mesh(boneFish(), matte)), home: beside(.62, .07, .66), turn: -.4, roll: Math.PI / 2, text: prompts.catch2 },
    { root: new THREE.Group().add(bottled), home: beside(.66, .1, -.36), turn: .5, roll: Math.PI / 2 - .1, text: prompts.catch3 },
  ];
  for (const { root } of catches) {
    root.visible = false;
    root.traverse((part) => { part.castShadow = true; });
    scene.add(root);
  }

  const bob = rest.clone();
  const from = rest.clone();
  const tip = new THREE.Vector3();
  const top = new THREE.Vector3();
  const stood = new THREE.Vector3();
  const drops = palette("#dff3ea", "#9ed8c4", "#c9efe2");
  let phase: Phase = "rest";
  let age = 0;
  let due = 0;
  let misses = 0;
  /** He came to fish: E casts at once instead of starting small talk. */
  let armed = false;
  let borrowed = false;
  let hop = 0;
  let stir = 0;
  /** The bone fish on its way back into the water. */
  let farewell = -1;

  const near = () => flat(visitor.position, seat.position) < reach;
  const active = () => questState(id).status === "active";
  function enter(next: Phase) { phase = next; age = 0; touch(); }
  function wait(hint = calm) { waiting = hint; due = 1.6 + Math.random() * 2.9; enter("wait"); }
  function splash(at: THREE.Vector3, count: number, power = 1) {
    if (still()) return;
    top.copy(at).setY(waterLevel + .04);
    sparks.burst({ at: top, count, colors: drops, shape: "drop", speed: .8 * power, lift: 1.9 * power, gravity: 7, life: .8, size: .075, radius: .08 });
    stir = 1;
  }
  function stop() {
    if (phase !== "rest" && phase !== "reel") { from.copy(bob); enter("rest"); }
    shot.close(id);
  }

  /** From one hand to the other, and back again. */
  function borrow(on: boolean) {
    if (on === borrowed) return;
    borrowed = on;
    rod.lend(on);
    visitor.carry("rod", on, rod.root);
  }

  const target = `quest:${id}:rod`;
  function cast() {
    armed = true;
    dropAnnouncement();
    stood.copy(visitor.position);
    const empty = !borrowed && !still();
    borrow(true);
    visitor.face(far, waterLevel);
    // Half from the side, where the rod can be seen. An upright phone has no room for that and looks across the water.
    const ahead = Math.atan2(far.x - stood.x, far.z - stood.z);
    const frame = camera.aspect < 1 ? { rise: .42, room: 2, back: 10, facing: ahead - .4 } : { rise: .36, room: 3.1, back: 8, facing: ahead + .95 };
    shot.open(id, stood, far, { height: 1.9, lift: .28, upright: .24, low: .27, eyes: .5, ...frame });
    from.copy(bob);
    if (still()) { sound.play("cast"); bob.copy(far); wait(); return; }
    enter("cast");
    if (empty) age = -handover; else fling();
  }
  function fling() { visitor.gesture("cast"); sound.play("cast"); }
  function pull() {
    misses = 0;
    visitor.gesture("pull");
    sound.play("reel");
    splash(bob, 26, 1.3);
    from.copy(bob);
    enter("reel");
  }
  function early() {
    sound.play("miss", { volume: .6 });
    hop = 1;
    stir = Math.max(stir, .5);
    wait(rash);
  }
  // While the line is out the visitor watches the hint, so that is where a miss is explained: it goes once something bites.
  const [calm, rash, late] = [prompts.wait, prompts.early, prompts.late].map((hint): Action => ({ target, hint, run: early }));
  let waiting = calm;
  const actions: Record<Exclude<Phase, "wait">, Action> = {
    rest: { target, hint: prompts.cast, run: cast },
    cast: { target, hint: prompts.wait, run() { /* Still flying. */ } },
    bite: { target, hint: prompts.bite, run: pull },
    reel: { target, hint: task, run() { /* Something is coming up. */ } },
  };

  /** Lay a catch down beside the old man. */
  function lay({ root, home, turn, roll }: typeof catches[number]) {
    root.visible = true;
    root.position.copy(home);
    root.rotation.set(0, turn, roll, "YXZ");
  }
  function land(index: number) {
    const caught = catches[index];
    lay(caught);
    findItem(id, index);
    notify({ kind: "item", text: caught.text });
    sound.play("place", { volume: .7 });
    sound.play("progress");
    if (index === 1) { farewell = 0; if (still()) caught.root.visible = false; }
    from.copy(bob);
    enter("rest");
    if (!active()) shot.close(id);
  }

  function updateReel() {
    const index = nextItem(id);
    const caught = catches[index];
    const t = still() ? 1 : clamp01(age / reelTime);
    rod.bend(Math.sin(Math.min(1, t * 1.5) * Math.PI * .6) * (1 - t * .6));
    caught.root.visible = true;
    // A tall arc out of the water, tumbling once around.
    caught.root.position.lerpVectors(far, caught.home, smooth(t));
    caught.root.position.y += Math.sin(t * Math.PI) * 1.75;
    caught.root.rotation.set(0, caught.turn + (1 - t) * 5, caught.roll + (1 - t) * 4, "YXZ");
    bob.copy(caught.root.position);
    bob.y += .32;
    if (t > .08 && t < .75) sparks.burst({ at: caught.root.position, count: 1, colors: drops, shape: "drop", speed: .15, gravity: 6, life: .7, size: .06, radius: .15 });
    if (t === 1) land(index);
  }

  return {
    id,
    bobber: () => phase === "wait" ? "waiting" : phase === "bite" ? "bite" : "idle",
    action: () => active() && near() && (armed || phase !== "rest") ? phase === "wait" ? waiting : actions[phase] : null,
    goal(out) { out.set(seat.position.x, 0, seat.position.z); return true; },
    begin() { if (near() && active()) cast(); },
    interrupt() { stop(); borrow(false); armed = false; },
    sync(instant) {
      const { status, found } = questState(id);
      if (!instant) { if (status === "active" && !found.length) armed = true; return; }
      phase = "rest";
      shot.close(id);
      borrow(false);
      armed = false;
      misses = 0;
      farewell = -1;
      bob.copy(rest);
      from.copy(rest);
      catches.forEach((caught, index) => { caught.root.visible = false; if (index !== 1 && found.includes(index)) lay(caught); });
    },
    update(time, dt) {
      age += dt;
      const lively = still() ? 0 : 1;
      if (phase === "rest" || phase === "reel") {
        if (!near()) armed = false;
        const left = flat(visitor.position, stood) > leash;
        if (left) shot.close(id);
        // The last catch is admired for a moment before the old man has his rod back.
        if (phase === "rest" && (left || !active() && age > .7)) borrow(false);
      } else if (!active() || !near() || flat(visitor.position, stood) > leash) stop();

      let dip = 0;
      let bend = 0;
      if (phase === "rest") {
        // His own float drifts back to its usual place, and now and then something nibbles.
        const t = still() ? 1 : smooth(clamp01(age / .9));
        bob.lerpVectors(from, rest, t);
        if (t < 1) bob.y += Math.sin(t * Math.PI) * .5;
        const nibble = Math.max(0, Math.sin(time * .7) - .9) * 10 * lively;
        dip = nibble * .06;
        bend = -nibble * .1;
      } else if (phase === "cast") {
        if (age >= 0 && age < dt) fling();
        const t = clamp01(age / castTime);
        rod.tip(tip);
        if (t < .4) { bob.lerpVectors(from, tip, smooth(t / .4)); bend = smooth(t / .4) * .9; }
        else {
          const out = (t - .4) / .6;
          bob.lerpVectors(tip, far, out);
          bob.y += Math.sin(out * Math.PI) * .8;
          bend = .9 - Math.min(1, out * 2.2) * 1.15 + Math.max(0, out - .6) * .6;
        }
        if (t === 1) { bob.copy(far); splash(far, 12, .7); wait(); }
      } else if (phase === "wait") {
        bob.copy(far);
        if (age >= due) { sound.play("bite"); splash(far, 16, .8); enter("bite"); }
      } else if (phase === "bite") {
        bob.copy(far);
        dip = .27 + Math.sin(time * 17) * .05 * lively;
        bend = -.62 - Math.sin(time * 19) * .16 * lively;
        stir = 1;
        if (age > patience(misses)) {
          misses++;
          sound.play("miss");
          hop = .7;
          wait(late);
        }
      }
      if (phase === "reel") updateReel(); else rod.bend(bend);

      hop = Math.max(0, hop - dt * 2.4);
      const floating = phase === "wait" || phase === "bite" || phase === "rest";
      float.position.copy(bob);
      if (floating) float.position.y += (Math.sin(time * 2.4) * .018 + Math.sin(hop * Math.PI) * .3) * lively - dip;
      float.rotation.set(Math.sin(time * 1.9) * .1 * lively + dip * .8, 0, Math.sin(time * 1.5 + 1) * .12 * lively + (floating ? 0 : Math.sin(age * 14) * .4));
      alarm.visible = phase === "bite";
      if (alarm.visible) {
        alarm.position.set(far.x, .42 + Math.abs(Math.sin(time * 7)) * .14 * lively, far.z);
        alarm.rotation.y = .4;
        alarm.scale.setScalar(still() ? 1.2 : 1.2 * Math.min(1, age * 7) * (1 + Math.max(0, .25 - age) * 1.6));
      }
      stir = Math.max(floating ? .14 : 0, stir - dt * .7);
      water.show(bob.x, bob.z, floating ? stir : stir * .6, still() ? 1.7 : time);

      rod.follow(still() ? Infinity : dt);
      rod.tip(tip);
      top.copy(float.position);
      top.y += .31;
      line.span(tip, top, phase === "bite" || phase === "reel" ? .01 : .16);

      if (farewell >= 0) {
        // The cousin flops twice, then goes home.
        farewell += dt;
        const { root, home, turn } = catches[1];
        const leap = clamp01((farewell - 1.5) / .85);
        root.visible = leap < 1 && !still();
        root.position.lerpVectors(home, far, leap);
        root.position.y += leap ? Math.sin(leap * Math.PI) * 1.3 : Math.abs(Math.sin(farewell * 8)) * .14 * Math.min(1, farewell);
        root.rotation.set(leap * 2.6, turn, Math.PI / 2 + (leap ? 0 : Math.sin(farewell * 16) * .35), "YXZ");
        if (leap === 1 || still()) { farewell = -1; splash(far, 14, .8); root.visible = false; }
      }
    },
  };
}

/** Rings running out over the water around the float. */
function createRipples() {
  const uniforms = { time: { value: 0 }, stir: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: "varying vec2 vPlace; void main() { vPlace = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec2 vPlace; uniform float time; uniform float stir;
      void main() {
        float r = length(vPlace); float speed = .55 + stir * .5;
        float wave = fract(r * 1.55 - time * speed); float ring = smoothstep(.0, .1, wave) * (1.0 - smoothstep(.1, .34, wave));
        float fade = smoothstep(.05, .16, r) * (1.0 - smoothstep(.35 + stir * .75, .55 + stir * .95, r));
        gl_FragColor = vec4(.84, .97, .9, ring * fade * (.2 + stir * .6));
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2), material);
  mesh.position.y = waterLevel + .025;
  mesh.renderOrder = 1;
  return {
    mesh,
    show(x: number, z: number, amount: number, time: number) {
      mesh.position.x = x;
      mesh.position.z = z;
      uniforms.stir.value = amount;
      uniforms.time.value = time;
    },
    dispose() { material.dispose(); },
  };
}
