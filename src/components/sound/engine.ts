import type { MapId } from "@/data/maps";
import type { Cue, CueOptions, Source } from "@/components/sound";
import { createCalls } from "@/components/sound/calls";
import { createCues, handfall, mix, strings } from "@/components/sound/cues";
import { clamp, createBus, createKit, type Bus, type Part, type Setup, type Voice } from "@/components/sound/kit";
import { createLute } from "@/components/sound/lute";
import { createScenes } from "@/components/sound/scenes";
import { createSources } from "@/components/sound/sources";

export type Engine = ReturnType<typeof createEngine>;

/** Something that keeps sounding: a bed or a nearby thing, with the parts that still have turns to take. */
type Playing = { bus: Bus; parts: { next: number; act: Part }[] };

/** A step ahead of the clock, so the audio thread never receives a sound that should have begun already. */
const soon = .015;
/** The same cue twice within this time is heard once. */
const apart = .04;
const crowd = 14;

/** Straight until half scale, then bent, so no pile of sounds can ever pass -1.6 dBFS. */
function ceiling() {
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = i / 1024 - 1;
    const over = Math.max(Math.abs(x) - .5, 0);
    curve[i] = Math.sign(x) * (Math.min(Math.abs(x), .5) + .38 * Math.tanh(over / .38));
  }
  return curve;
}

/**
 * The synthesiser behind `sound`. It knows nothing about switches, tabs or storage, and its only clock is
 * the context, so exactly the same sounds can be rendered offline and measured.
 */
export function createEngine(context: BaseAudioContext, random: () => number = Math.random) {
  const kit = createKit(context, random);
  // Nothing below this is music, only strain on small speakers.
  const master = new BiquadFilterNode(context, { type: "highpass", frequency: 45, Q: .7 });
  const squeeze = new DynamicsCompressorNode(context, { threshold: -20, knee: 12, ratio: 5, attack: .003, release: .22 });
  // The compressor lifts everything to make up for what it takes. This takes most of the lift back out and sets
  // the overall level: beds near -36 LUFS and the loudest fanfare near -20, well under any music or video.
  const trim = new GainNode(context, { gain: .64 });
  const limit = new WaveShaperNode(context, { curve: ceiling() });
  const room = new ConvolverNode(context, { buffer: kit.room() });
  master.connect(squeeze).connect(trim).connect(limit).connect(context.destination);
  room.connect(master);
  const out = { dry: master, wet: room };
  const world = createBus(context, out, 1);
  const front = createBus(context, out, 1);

  const calls = createCalls(kit);
  const lute = createLute(kit);
  const scenes = createScenes(kit, calls);
  const sources = createSources(kit, calls, lute);
  let place: { map: MapId; night: boolean; playing: Playing } | undefined;
  const cues = createCues(kit, calls, lute, () => place?.map ?? null);

  const playing = new Set<Playing>();
  let leaving: Playing[] = [];
  const nearby = new Map<Source, { playing: Playing; amount: number }>();
  const heard = new Map<string, number>();
  const speaking: { cue: Cue; voice: Voice }[] = [];
  const unstrung = [...strings];
  let horizon = 0;

  function begin(setup: Setup, at: number): Playing {
    const bus = createBus(context, world);
    const thing = { bus, parts: setup(bus, at).map(([wait, act]) => ({ next: at + wait, act })) };
    playing.add(thing);
    advance(thing);
    return thing;
  }
  function advance({ parts }: Playing) {
    for (const part of parts) {
      // After a stall, carry on from now instead of catching up all at once.
      if (part.next < context.currentTime) part.next = context.currentTime + soon;
      while (part.next < horizon) part.next += Math.max(part.act(part.next), .02);
    }
  }
  function end(thing: Playing, at: number, seconds: number) {
    playing.delete(thing);
    thing.bus.fade(0, at, seconds);
    thing.bus.stop(at + seconds * 1.3);
  }

  return {
    /** Plan everything that sounds before `until`. Called a few times a second, or once when rendering offline. */
    pump(until: number) {
      horizon = until;
      playing.forEach(advance);
      leaving = leaving.filter(({ bus }) => bus.voices.size);
      // One string at a time, or the first chord would make the picture stutter.
      const next = unstrung.shift();
      if (next) lute.course(next);
    },
    play(cue: Cue, { pitch, volume = 1, pan = 0 }: CueOptions = {}, at = context.currentTime + soon) {
      const key = cue === "note" ? `note ${pitch}` : cue;
      if (!(volume > 0) || Math.abs(at - (heard.get(key) ?? -1)) < apart) return;
      heard.set(key, at);
      const [level, air, most] = mix[cue];
      const same = speaking.filter((one) => one.cue === cue);
      const oldest = same.length >= most ? same[0] : speaking.length >= crowd ? speaking[0] : undefined;
      if (oldest) {
        oldest.voice.stop(at);
        speaking.splice(speaking.indexOf(oldest), 1);
      }
      const voice: Voice = front.voice({ gain: level * Math.min(volume, 1.5), pan: clamp(pan || 0, -1, 1), air }, () => {
        const index = speaking.findIndex((one) => one.voice === voice);
        if (index >= 0) speaking.splice(index, 1);
      });
      if (cue === "wrong") speaking.forEach((one) => { if (one.cue === "note") one.voice.stop(at + handfall, .09); });
      speaking.push({ cue, voice });
      cues[cue](voice, at, Number.isFinite(pitch) ? pitch : undefined);
    },
    scene(map: MapId | null, night = false) {
      if (place?.map === (map ?? undefined) && (!place || place.night === night)) return;
      const at = context.currentTime + soon;
      // Whoever was already on the way out hurries up, so quick changes never pile up.
      leaving.forEach(({ bus }) => { bus.fade(0, at, .25); bus.stop(at + .3); });
      leaving = [];
      if (place) { end(place.playing, at, map ? 3.6 : 2.4); leaving.push(place.playing); }
      place = undefined;
      if (!map) return;
      place = { map, night, playing: begin(scenes[map](night), at) };
      place.playing.bus.fade(1, at, 3);
    },
    near(source: Source, amount: number) {
      const known = nearby.get(source);
      const at = context.currentTime + soon;
      if (!(amount > 0)) {
        if (known) { nearby.delete(source); end(known.playing, at, .8); }
        return;
      }
      // Told again after every pause: only a change that can be heard is worth passing on.
      if (Math.abs((known?.amount ?? 0) - amount) < .02) return;
      const thing = known ?? { playing: begin(sources[source], at), amount };
      thing.amount = amount;
      nearby.set(source, thing);
      // The amount is the gain: whoever knows the distances decides how they fall off.
      thing.playing.bus.fade(Math.min(amount, 1), at, .7);
    },
    /** The world goes quiet at once, but a cue may finish: it is often what announced the silence. */
    hush(sudden: boolean) {
      const at = context.currentTime;
      world.fade(0, at, sudden ? .1 : .25);
      front.fade(0, sudden ? at : at + .45, sudden ? .1 : .35);
    },
    wake() {
      const at = context.currentTime;
      world.fade(1, at, .6);
      front.fade(1, at, .03);
    },
  };
}
