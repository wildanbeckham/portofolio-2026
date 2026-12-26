import type { MapId } from "@/data/maps";
import { createEngine, type Engine } from "@/components/sound/engine";

/** One-shot sounds the world and the quests can ask for. */
export type Cue =
  | "step" | "jump" | "land" | "open" | "close" | "portal"
  | "talk" | "accept" | "progress" | "complete" | "finale"
  | "ignite" | "wisp" | "cast" | "bite" | "reel" | "miss" | "pick" | "place" | "horse"
  | "note" | "wrong" | "ting" | "cluck" | "squawk" | "howl" | "caw" | "gust";
/** Things that hum quietly nearby. Loudness is set by how close the player stands. */
export type Source = "fire" | "water" | "portal" | "mill" | "lute" | "pot";
export type CueOptions = {
  /** For "note": 0 to 3, one per lute string. For "talk": 0.5 (deep) to 2 (small). "wisp", "horse" and the hens take 0.5 to 2 as well. */
  pitch?: number;
  volume?: number;
  /** -1 left to 1 right. */
  pan?: number;
};

const storageKey = "sound";
/** Browsers only allow sound after one of these. A touch counts when the finger lifts, not when it lands. */
const gestures = ["keydown", "pointerdown", "pointerup", "touchend"];
/** How far ahead sounds are planned, in seconds: enough to survive a slow frame while a map loads. */
const ahead = 1.2;

const listeners = new Set<() => void>();
let on: boolean | undefined;
let live: { context: AudioContext; engine: Engine } | undefined;
// What the world last asked for. It is remembered while sound is off or asleep and caught up with later.
let paused = false;
let place: MapId | null = null;
let dark = false;
const around = new Map<Source, number>();
let hushed = 0;
let missed: { cue: Cue; options?: CueOptions; at: number } | undefined;
let planner = 0;
let bedtime = 0;

function chosen() {
  if (on === undefined && typeof window !== "undefined") {
    on = false;
    try { on = localStorage.getItem(storageKey) === "on" && typeof AudioContext !== "undefined"; } catch { /* Without storage every visit starts silent. */ }
  }
  return on ?? false;
}

function listen(active: boolean) {
  for (const type of gestures) {
    if (active) window.addEventListener(type, start, { capture: true, passive: true });
    else window.removeEventListener(type, start, { capture: true });
  }
}
/** Sound was chosen on an earlier visit: wait quietly for the first key or touch. */
function standBy() { if (chosen() && !live) listen(true); }

function start() {
  if (navigator.userActivation?.hasBeenActive === false) return;
  if (!live) {
    try {
      const context = new AudioContext();
      live = { context, engine: createEngine(context) };
      // A phone call or a strict browser can stop the context; the next gesture brings it back.
      context.onstatechange = () => listen(awake() && context.state !== "running");
      document.addEventListener("visibilitychange", settle);
    } catch {
      sound.setEnabled(false);
      return;
    }
  }
  settle();
}

function stop() {
  listen(false);
  window.clearInterval(planner);
  window.clearTimeout(bedtime);
  document.removeEventListener("visibilitychange", settle);
  if (!live) return;
  const { context, engine } = live;
  live = undefined;
  context.onstatechange = null;
  engine.hush(true);
  window.setTimeout(() => { context.close().catch(() => {}); }, 200);
}

const awake = () => !!live && !paused && !document.hidden;

/** Bring the context in line with what is wanted: running and audible, or faded out and asleep. */
function settle() {
  if (!live) return;
  const { context, engine } = live;
  window.clearInterval(planner);
  window.clearTimeout(bedtime);
  if (!awake()) {
    engine.hush(document.hidden);
    bedtime = window.setTimeout(() => { context.suspend().catch(() => {}); }, document.hidden ? 150 : 950);
    return;
  }
  listen(context.state !== "running");
  context.resume().catch(() => { /* Still waiting for a gesture. */ });
  engine.scene(place, dark);
  around.forEach((amount, source) => engine.near(source, amount));
  engine.wake();
  const plan = () => engine.pump(context.currentTime + ahead);
  plan();
  planner = window.setInterval(plan, 300);
}

/** Every call is safe while sound is off, waiting for a gesture, or not supported at all. */
export const sound = {
  enabled: () => chosen(),
  setEnabled(next: boolean) {
    if (typeof window === "undefined") return;
    on = next && typeof AudioContext !== "undefined";
    try { localStorage.setItem(storageKey, on ? "on" : "off"); } catch { /* The choice then lasts for this visit only. */ }
    if (on) { listen(true); start(); } else stop();
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    standBy();
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  play(cue: Cue, options?: CueOptions) {
    if (!live || document.hidden) return;
    // A dialog may say "pause" just before it plays its cue, or play it just before it says "go on".
    if (paused && performance.now() - hushed > 150) missed = { cue, options, at: performance.now() };
    else live.engine.play(cue, options);
  },
  /** The ambient bed of a map; null when the world goes away. */
  scene(map: MapId | null, night = false) {
    // Whatever hummed nearby belongs to the world that goes away.
    if (!map) around.forEach((_, source) => sound.near(source, 0));
    place = map;
    dark = night;
    standBy();
    if (awake()) live?.engine.scene(map, night);
  },
  near(source: Source, amount: number) {
    around.set(source, amount);
    if (awake()) live?.engine.near(source, amount);
  },
  /** Fade everything out while the game is paused or a dialog is open. */
  pause(next: boolean) {
    if (next === paused) return;
    paused = next;
    hushed = performance.now();
    settle();
    if (missed && !paused && hushed - missed.at < 250) sound.play(missed.cue, missed.options);
    missed = undefined;
  },
};
