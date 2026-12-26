import * as THREE from "three";
import { banter, people, type PersonId } from "@/data/quests";
import { createSilhouette } from "@/components/silhouette";
import { flat } from "@/components/quests/stage";
import { voices } from "@/components/voice";
import type { Chat, Resident, Toolkit } from "@/components/world-kit";

type Box = { left: number; top: number; right: number; bottom: number };
type Speech = { node: HTMLElement; who: Resident | null; left: number; x: number; y: number; width: number; height: number; aside: number; over: boolean };

const greetRange = 3.4;
const earshot = 11;
const atOnce = 2;
/** From the edge of the picture, from the visitor, and from a rounded corner to the tail, in pixels. */
const edge = 10;
const gap = 6;
const tail = 20;

/** Everything drawn over the world, so a bubble never covers it. Found by layout, not by name. */
function hudBoxes(layer: HTMLElement): Box[] {
  const frame = layer.getBoundingClientRect();
  const boxes: Box[] = [];
  function add(element: Element, depth: number) {
    if (!(element instanceof HTMLElement) || element.tagName === "DIALOG" || element === layer || getComputedStyle(element).visibility === "hidden") return;
    const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
    if (width < 2 || height < 2) return;
    // A layer that spans the picture is only a container; what counts is inside it.
    if (depth < 3 && width > frame.width * .6) { for (const child of element.children) add(child, depth + 1); return; }
    boxes.push({ left: left - frame.left - 8, top: top - frame.top - 8, right: right - frame.left + 8, bottom: bottom - frame.top + 8 });
  }
  for (const element of layer.parentElement?.children ?? []) if (!element.querySelector("canvas")) add(element, 0);
  return boxes;
}

/** Short lines above people's heads: a greeting for the visitor, or something overheard. */
export function createBubbles(layer: HTMLElement, { residents, chats }: { residents: readonly Resident[]; chats: readonly Chat[] }, { noise }: Pick<Toolkit, "noise">, camera: THREE.Camera, above: (id: PersonId) => number) {
  const speeches: Speech[] = Array.from(layer.querySelectorAll("p"), (node) => ({ node, who: null, left: 0, x: 0, y: 0, width: 0, height: 0, aside: 0, over: false }));
  // The paragraphs outlive a map.
  for (const { node } of speeches) node.dataset.over = "false";
  const greeted = new Set<string>();
  const said = new Map<string, number>();
  const projected = new THREE.Vector3();
  const silhouette = createSilhouette();
  /** Two residents whose words are on the screen right now, and when the next line is due. */
  let scene: { chat: Chat; lines: readonly string[]; first: 0 | 1; next: number; wait: number } | null = null;
  const heard = new Map<string, number>();
  let boxes: Box[] = [];
  /** What a notch takes away on either side. The stylesheet knows. */
  let notch = [0, 0];
  let pause = 5;
  let survey = 0;
  let last = "";

  /** Station labels and notices move, so this is repeated while anybody speaks. */
  function lookAround() {
    const { paddingLeft, paddingRight } = getComputedStyle(layer);
    notch = [paddingLeft, paddingRight].map(parseFloat);
    boxes = hudBoxes(layer);
    survey = .25;
  }
  function hush(speech: Speech) {
    if (!speech.who) return;
    speech.who = null;
    delete speech.node.dataset.on;
  }
  /** Whether a bubble would stay inside the picture and off the interface. `spare` asks for a little more room than that. */
  function fits({ width, height }: Speech, x: number, bottom: number, spare: number) {
    const left = x - width / 2 - spare;
    const right = x + width / 2 + spare;
    const top = bottom - height - 12 - spare;
    return left >= notch[0] && right <= layer.clientWidth - notch[1] && top >= 8 && bottom + spare <= layer.clientHeight - 8
      && !boxes.some((other) => left < other.right && right > other.left && top < other.bottom && bottom + spare > other.top);
  }
  /**
   * Moves a bubble to its speaker. It slides aside at the edge of the picture, and when the visitor walks behind it,
   * as far as its tail still reaches the speaker. False when there is no room for it.
   */
  function place(speech: Speech, who: Resident, player: THREE.Vector3, ease: number) {
    const { clientWidth: width, clientHeight: height } = layer;
    projected.set(who.root.position.x, who.root.position.y + who.top + .2 + above(who.id as PersonId), who.root.position.z).project(camera);
    if (projected.z > 1) return false;
    const speaker = (projected.x * .5 + .5) * width;
    const y = (-projected.y * .5 + .5) * height;
    const half = speech.width / 2;
    const reach = half - tail;
    const spare = speech.who ? 0 : 12;
    const inside = Math.min(width - notch[1] - edge - half, Math.max(notch[0] + edge + half, speaker));
    let aside = 0;
    silhouette.follow(player, camera, width, height);
    let over = silhouette.covered(inside - half - gap, y - speech.height - 12, inside + half + gap, y);
    if (over) {
      const { left, right } = silhouette.box;
      const free = right < speaker ? right + gap + half : left - gap - half;
      if (Math.abs(free - speaker) <= reach - (speech.over ? 8 : 0) && fits(speech, free, y, spare)) { aside = free - inside; over = false; }
      // Directly behind it, or with no room to move, he shines through instead. But nobody starts talking right in front of him.
      else if (!speech.who) return false;
    }
    if (!aside && (Math.abs(inside - speaker) > reach || !fits(speech, inside, y, spare))) return false;
    if (over !== speech.over) speech.node.dataset.over = String(speech.over = over);
    speech.aside += (aside - speech.aside) * ease;
    const x = inside + speech.aside;
    if (Math.abs(x - speech.x) > .4) {
      speech.x = x;
      speech.node.style.left = `${(x / width * 100).toFixed(2)}%`;
      speech.node.style.setProperty("--aside", `${(x - speaker).toFixed(1)}px`);
    }
    if (Math.abs(y - speech.y) > .4) { speech.y = y; speech.node.style.top = `${(y / height * 100).toFixed(2)}%`; }
    return true;
  }
  function say(who: Resident, text: string, player: THREE.Vector3) {
    const speech = speeches.filter((other) => !other.who).sort((a, b) => a.left - b.left)[0];
    if (!speech || who.awaited() || speeches.some((other) => other.who === who) || speeches.filter((other) => other.who).length >= atOnce) return false;
    speech.node.textContent = text;
    speech.width = speech.node.offsetWidth;
    speech.height = speech.node.offsetHeight;
    speech.x = speech.y = -1;
    if (survey <= 0) lookAround();
    if (!place(speech, who, player, 1)) return false;
    speech.who = who;
    speech.left = 1.8 + text.length * .055;
    speech.node.dataset.on = "true";
    noise("talk", who.root.position, 13, { pitch: voices[who.id as PersonId].pitch, volume: .7 });
    last = who.id;
    return true;
  }
  const distance = (who: Resident, player: THREE.Vector3) => flat(who.root.position, player);
  /** Pick up what two residents have to say to each other, as soon as they stand face to face. */
  function overhear(player: THREE.Vector3) {
    for (const chat of chats) {
      if (!chat.near || chat.told || distance(chat.who[1], player) > earshot) continue;
      const [a, b] = chat.who.map(({ id }) => id);
      const known = banter.filter(({ who }) => who.includes(a as PersonId) && who.includes(b as PersonId));
      if (!known.length) continue;
      const pair = [a, b].sort().join();
      const turn = heard.get(pair) ?? Math.floor(Math.random() * known.length);
      heard.set(pair, turn + 1);
      const { who, lines } = known[turn % known.length];
      chat.told = true;
      scene = { chat, lines, first: who[0] === a ? 0 : 1, next: 0, wait: .5 };
      return;
    }
  }
  /** One line after the other, each with its speaker. Without room on the screen the line is only seen, not read. */
  function tell(dt: number, player: THREE.Vector3) {
    if (!scene) return;
    const { chat, lines, first, next } = scene;
    if (!chats.includes(chat)) { scene = null; return; }
    scene.wait -= dt;
    chat.left = Math.max(chat.left, 1.2);
    if (scene.wait > 0) return;
    if (next === lines.length) { chat.left = .4; scene = null; pause = Math.max(pause, 5); return; }
    chat.speaker = next % 2 === 0 ? first : first ? 0 : 1;
    const text = lines[next];
    say(chat.who[chat.speaker], text, player);
    scene.next++;
    scene.wait = 1.5 + text.length * .052;
  }

  return {
    hushAll() { speeches.forEach(hush); },
    /** Something nobody should miss: whoever else was talking falls silent for it. False when there is no room for it. */
    speak(who: Resident, text: string, player: THREE.Vector3) {
      speeches.forEach(hush);
      if (scene) scene.chat.left = 0;
      scene = null;
      pause = Math.max(pause, 6);
      greeted.add(who.id);
      return say(who, text, player);
    },
    /** They have met: no greeting after a whole conversation. */
    met(id: string) { greeted.add(id); },
    update(dt: number, player: THREE.Vector3, quiet: boolean, still: boolean) {
      if (quiet) { speeches.forEach(hush); if (scene) scene.chat.left = 0; scene = null; return; }
      survey -= dt;
      if (survey <= 0 && speeches.some((speech) => speech.who)) lookAround();
      for (const speech of speeches) {
        if (!speech.who) continue;
        speech.left -= dt;
        if (speech.left <= 0 || !place(speech, speech.who, player, still ? 1 : Math.min(1, dt * 9))) hush(speech);
      }
      for (const who of residents) {
        if (greeted.has(who.id) || distance(who, player) > greetRange) continue;
        if (say(who, people[who.id as PersonId].greeting, player)) { greeted.add(who.id); pause = Math.max(pause, 6); }
      }
      if (still) return;
      if (!scene) overhear(player);
      tell(dt, player);
      pause -= dt;
      if (pause > 0 || scene) return;
      const near = residents.filter((who) => who.id !== last && distance(who, player) < earshot && distance(who, player) > 1.2);
      const who = near[Math.floor(Math.random() * near.length)];
      // Nobody around, or no room on screen: try again shortly.
      pause = 1.5;
      if (!who) return;
      const { chatter } = people[who.id as PersonId];
      const turn = said.get(who.id) ?? Math.floor(Math.random() * chatter.length);
      if (say(who, chatter[turn % chatter.length], player)) { said.set(who.id, turn + 1); pause = 8 + Math.random() * 8; }
    },
  };
}
