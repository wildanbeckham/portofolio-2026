import * as THREE from "three";
import { quests } from "@/data/quests";
import { closeMelody, currentMelody, dropAnnouncement, findItem, openMelody, questState, setMelody, stringTones, type Melody } from "@/components/quest-store";
import { sound } from "@/components/sound";
import { nextItem } from "@/components/quests/count";
import { join, loft, tint } from "@/components/quests/shapes";
import { palette } from "@/components/quests/sparks";
import { clamp01, flat, smooth, type Action, type Story, type StoryStage } from "@/components/quests/stage";
import { eyeLevel } from "@/components/world-kit";

/** Each verse picks up the last one and takes it a little further. */
const verses = [[0, 3, 0], [0, 3, 2, 1], [0, 3, 2, 1, 0]];
const noteTime = .62;
const reach = 3.1;

/** Damar's lost song: he plays a verse, the visitor plays it back. */
export function createSong({ kit, life, visitor, camera, shot, hum, sparks, own, still, touch }: StoryStage): Story & { playing: () => boolean } {
  const { scene } = kit;
  const id = "song";
  const { prompts, giver } = quests[id];
  const lute = life.lute!;
  const bard = life.residents.find((who) => who.id === giver)!;
  const notes = createNotes();
  scene.add(notes.root);
  const start = new THREE.Vector3();
  const glitter = palette("#ffe08a", "#ffffff", "#ffc62e");

  let open = false;
  let armed = false;
  let age = 0;
  let verse = 0;
  let beat = -1;
  /** The visitor's own note keeps its string lit for a moment. */
  let ring = 0;
  let hello = 0;

  const near = () => flat(visitor.position, bard.root.position) < reach;
  function play(note: number, loud = 1) {
    sound.play("note", { pitch: note, volume: loud });
    if (still()) return;
    lute.strings(start);
    notes.release(start, note);
  }
  function phase(next: Melody["phase"], text: string) {
    age = 0;
    beat = -1;
    setMelody({ phase: next, text, lit: null, step: next === "right" ? verses[verse].length : 0, length: verses[verse].length });
    touch();
  }
  function listen() { verse = nextItem(id); phase("listen", prompts.listen); }
  function begin() {
    if (open || !near() || questState(id).status !== "active") return;
    open = armed = true;
    dropAnnouncement();
    verse = nextItem(id);
    age = -.35;
    beat = -1;
    bard.converse(true);
    lute.play(true);
    visitor.busy(true);
    visitor.face(bard.root.position, bard.root.position.y + eyeLevel(bard));
    shot.open(id, visitor.position, bard.root.position, { facing: bard.faces(visitor.position) });
    openMelody({ phase: "listen", lit: null, step: 0, length: verses[verse].length, text: prompts.listen }, { note: answer, leave: close });
    if (still()) life.settle(visitor.position);
    touch();
  }
  function close() {
    if (!open) return;
    open = false;
    bard.converse(false);
    lute.play(false);
    visitor.busy(false);
    shot.close(id);
    closeMelody();
    if (still()) life.settle(visitor.position);
    touch();
  }
  function answer(note: number) {
    const step = currentMelody()?.step ?? 0;
    play(note);
    ring = .3;
    if (note !== verses[verse][step]) {
      sound.play("wrong");
      phase("wrong", prompts.wrong);
      setMelody({ lit: note });
      return;
    }
    if (step + 1 < verses[verse].length) { setMelody({ step: step + 1, lit: note }); return; }
    const text = [prompts.right1, prompts.right2, prompts.right3][verse];
    const last = verse === verses.length - 1;
    phase("right", text);
    setMelody({ lit: note });
    findItem(id, verse);
    sound.play("progress");
    if (still()) return;
    lute.strings(start);
    sparks.burst({ at: start, count: last ? 44 : 22, colors: glitter, shape: "star", speed: 1.6, lift: 1, gravity: .7, life: 1.4, size: .17, radius: .2, stagger: .2 });
  }
  const action: Action = { target: `quest:${id}:listen`, hint: prompts.start, run: begin };

  return {
    id,
    playing: () => open,
    action: () => !open && armed && near() && questState(id).status === "active" ? action : null,
    goal(out) { out.copy(bard.root.position).setY(0); return true; },
    begin,
    interrupt() { close(); armed = false; },
    sync(instant) {
      if (instant) { close(); armed = false; return; }
      const { status, found } = questState(id);
      if (status === "active" && !found.length) armed = true;
    },
    update(time, dt) {
      if (!near() && !open) armed = false;
      const melody = currentMelody();
      if (open && melody) {
        age += dt;
        ring = Math.max(0, ring - dt);
        if (melody.phase === "listen") {
          const sequence = verses[verse];
          const now = Math.floor(age / noteTime);
          // Every string goes dark for a breath before the next one, so repeated notes stay readable.
          const lit = age >= 0 && now < sequence.length && age - now * noteTime < noteTime * .74 ? sequence[now] : null;
          if (now > beat && now < sequence.length) { beat = now; play(sequence[now]); }
          if (lit !== melody.lit) setMelody({ lit });
          if (age > sequence.length * noteTime + .15) { phase("repeat", prompts.repeat); }
        } else {
          if (!ring && melody.lit !== null) setMelody({ lit: null });
          if (melody.phase === "wrong" && age > 1.5) listen();
          else if (melody.phase === "right" && age > 1.7) { if (questState(id).status === "active") listen(); else close(); }
        }
      }
      if (questState(id).status === "done" && !open) {
        // From now on the meadow has a song of its own.
        const distance = flat(visitor.position, bard.root.position);
        hum.near("lute", distance, 11);
        lute.play(distance < 11);
        hello -= dt;
        if (distance < 13 && hello < 0 && !still()) { hello = .9 + Math.random() * .8; lute.strings(start); notes.release(start, Math.floor(Math.random() * 4), .7); }
      } else if (!open) {
        lute.play(false);
        // Until then he keeps looking for it, one doubtful note after the other.
        hello -= dt;
        if (hello < 0 && lute.strums()) {
          hello = .8 + Math.random() * 1.8;
          const note = Math.floor(Math.random() * 4);
          kit.noise("note", bard.root.position, 9, { pitch: note, volume: .6 });
          if (flat(visitor.position, bard.root.position) < 13 && !still()) { lute.strings(start); notes.release(start, note, .6); }
        }
      }
      notes.update(time, dt);
    },
  };

  /** Colored notes that float up from the strings. A small pool, reused in turn. */
  function createNotes() {
    const root = new THREE.Group();
    const quaver = join([
      tint(new THREE.SphereGeometry(.082, 14, 10).scale(1.22, .86, .55).rotateZ(.42), "#ffffff"),
      tint(new THREE.CapsuleGeometry(.0145, .36, 3, 8).translate(.083, .2, 0), "#ffffff"),
      loft([{ at: [.083, .385, 0], w: .017, h: .034 }, { at: [.15, .325, 0], w: .015, h: .03 }, { at: [.195, .24, 0], w: .012, h: .02 }, { at: [.175, .15, 0], w: .004, h: .006 }], 8),
    ]);
    const twin = join([
      ...[-1, 1].flatMap((side) => [tint(new THREE.SphereGeometry(.074, 14, 10).scale(1.22, .86, .55).rotateZ(.42).translate(side * .115 - .05, side * .02, 0), "#ffffff"), tint(new THREE.CapsuleGeometry(.0135, .33, 3, 8).translate(side * .115 + .025, .185 + side * .02, 0), "#ffffff")]),
      tint(new THREE.BoxGeometry(.255, .05, .03).rotateZ(.17).translate(.025, .355, 0), "#ffffff"),
    ]);
    const inks = stringTones.map((color) => own(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .55, roughness: .4, fog: false })));
    const pool = Array.from({ length: 12 }, (_, index) => {
      const mesh = new THREE.Mesh(index % 3 === 2 ? twin : quaver, inks[0]);
      mesh.visible = false;
      root.add(mesh);
      return { mesh, age: 9, from: new THREE.Vector3(), aside: new THREE.Vector3(), sway: index * 1.9, size: 1 };
    });
    let next = 0;
    const life = 2.3;
    return {
      root,
      release(at: THREE.Vector3, note: number, size = 1) {
        const free = pool[next];
        next = (next + 1) % pool.length;
        free.from.copy(at);
        // To one side of the picture and the other in turn, so that none passes in front of his face.
        free.aside.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize().multiplyScalar(next % 2 ? .46 : -.46);
        free.age = 0;
        free.size = size;
        free.mesh.material = inks[note];
        free.mesh.visible = true;
      },
      update(time: number, dt: number) {
        for (const note of pool) {
          const { mesh, from, aside, sway } = note;
          if (!mesh.visible) continue;
          note.age += dt;
          const t = clamp01(note.age / life);
          mesh.visible = t < 1;
          mesh.position.copy(from).addScaledVector(aside, smooth(Math.min(1, t * 4.5)) + t * (.5 + .4 * Math.sin(sway)));
          mesh.position.x += Math.sin(t * 5 + sway) * .16 * t;
          mesh.position.y += t * 1.75;
          mesh.position.z += Math.cos(t * 4 + sway) * .16 * t + .1;
          mesh.rotation.set(0, .35 + Math.sin(time * 1.6 + sway) * .35, Math.sin(time * 3 + sway) * .22);
          mesh.scale.setScalar(note.size * 1.15 * Math.min(1, t * 9) * (1 - clamp01((t - .72) / .28)));
        }
      },
    };
  }
}
