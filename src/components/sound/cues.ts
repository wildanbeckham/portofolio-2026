import type { MapId } from "@/data/maps";
import type { Cue } from "@/components/sound";
import type { Calls } from "@/components/sound/calls";
import { clamp, type Kit, type Voice } from "@/components/sound/kit";
import { courses, hertz, type Lute } from "@/components/sound/lute";

/** Level, echo and how many may sound at once. The levels were set by measuring how loud each one is. */
export const mix: Record<Cue, readonly [level: number, air: number, most: number]> = {
  step: [.339, .06, 2], jump: [.462, .08, 2], land: [.194, .08, 2],
  open: [.112, .15, 2], close: [.113, .15, 2], portal: [.15, .4, 1],
  talk: [.306, .1, 1], accept: [.145, .25, 2], progress: [.149, .25, 2], complete: [.146, .3, 1], finale: [.251, .35, 1],
  ignite: [.294, .15, 2], wisp: [.0966, .5, 2],
  cast: [.41, .15, 1], bite: [.192, .15, 1], reel: [.412, .1, 1], miss: [.16, .2, 1],
  pick: [.311, .15, 2], place: [.167, .2, 2], horse: [.27, .15, 2],
  note: [.186, .2, 4], wrong: [.144, .1, 1], ting: [.085, .12, 3],
  cluck: [.2, .12, 3], squawk: [.16, .15, 2], howl: [.058, .8, 2], caw: [.16, .35, 2], gust: [.55, .3, 2],
};

/** What the chords below are plucked on. A string takes some milliseconds to compute, so the engine does it ahead. */
export const strings = ["G4", "D4", "F3", "A3", "B4", "G3", "B3", "C4", "F4", "D3", "G2"];
/** How long a wrong note may ring before the hand of "wrong" lands on the strings. */
export const handfall = .13;

/** Mouth shapes for talking without words: oh, oo, ah, uh, mm. */
const vowels = [[430, 820], [330, 740], [620, 1080], [500, 1150], [270, 920]] as const;
/** Every step of a quest answers a little higher than the one before. */
const climb = [["D5", "G5"], ["E5", "A5"], ["G5", "B5"], ["A5", "D6"], ["B5", "E6"]] as const;

export function createCues(kit: Kit, calls: Calls, lute: Lute, ground: () => MapId | null): Record<Cue, (voice: Voice, at: number, pitch?: number) => void> {
  const { context, between, random, oneOf } = kit;
  let foot = 1;
  let climbed = 0;

  /** The same voice, heard through a filter. */
  function through(voice: Voice, options: BiquadFilterOptions): Voice {
    const band = new BiquadFilterNode(context, options);
    band.connect(voice.input);
    return { ...voice, input: band };
  }
  /** A soft mallet on wood. */
  function chime(voice: Voice, at: number, note: string, level = 1, seconds = .9) {
    const pitch = hertz(note);
    kit.tone(voice, at, { pitch, level, seconds });
    kit.tone(voice, at, { pitch: pitch * 2, level: level * .2, seconds: seconds * .5 });
    kit.tone(voice, at, { pitch: pitch * 5.4, level: level * .09, seconds: .05, attack: .001 });
  }
  function horn(voice: Voice, at: number, notes: readonly string[], seconds: number, level = 1) {
    const bell = through(voice, { type: "lowpass", frequency: 1100, Q: .4 });
    for (const note of notes) for (const apart of [.998, 1.0025]) kit.tone(bell, at, { type: "sawtooth", pitch: hertz(note) * apart, level: level * .12, seconds, swell: .14 });
  }
  function strum(voice: Voice, at: number, notes: readonly string[], level = 1, gap = .055) {
    notes.forEach((note, i) => lute.pluck(voice, at + i * gap, note, { level: level * (.8 + .2 * i / notes.length) }));
  }
  /** Something small goes into the water: the hollow it leaves closes with a rising "plop". */
  function plop(voice: Voice, at: number, level: number) {
    kit.tone(voice, at, { pitch: [270, 640], level, seconds: .1, attack: .006 });
    kit.hiss(voice, at, { pitch: [1500, 700], q: .7, level: level * .35, seconds: .16, attack: .01 });
    kit.tone(voice, at + .11, { pitch: [720, 1150], level: level * .3, seconds: .06 });
  }
  function click(voice: Voice, at: number, pitch: number, level: number) {
    kit.hiss(voice, at, { pitch, q: 3, level, seconds: .016, attack: .001 });
  }

  return {
    step(voice, at) {
      const weight = between(.8, 1.05);
      foot = -foot;
      // Heel, then toe. The swamp gives way underfoot, the meadow brushes past.
      kit.tone(voice, at, { pitch: [118 + foot * 7 + between(-8, 8), 62], level: .3 * weight, seconds: .07 });
      kit.hiss(voice, at, { pitch: [between(620, 900), 380], q: .7, level: .55 * weight, seconds: between(.07, .1), attack: .007 });
      if (ground() === "swamp") kit.hiss(voice, at + between(.04, .06), { pitch: [between(300, 420), between(700, 950)], q: 2.2, level: .4 * weight, seconds: .08, swell: .6 });
      else kit.hiss(voice, at + between(.03, .055), { pitch: between(1700, 2600), q: 1, level: .22 * weight, seconds: between(.07, .11), swell: .3 });
    },
    jump(voice, at) {
      kit.hiss(voice, at, { pitch: [380, between(1100, 1300)], q: .9, level: .7, seconds: .22, swell: .35 });
      kit.tone(voice, at, { pitch: [130, 185], level: .1, seconds: .1, swell: .4 });
    },
    land(voice, at) {
      kit.tone(voice, at, { pitch: [between(108, 122), 48], level: 1, seconds: .17 });
      kit.hiss(voice, at, { pitch: [850, 300], q: .6, level: .6, seconds: .13, attack: .005 });
      kit.hiss(voice, at + .03, { pitch: [1800, 1300], q: .5, level: .2, seconds: .16, swell: .2 });
    },
    open(voice, at) {
      kit.hiss(voice, at, { pitch: [900, 2400], q: .8, level: .12, seconds: .2, swell: .45 });
      chime(voice, at + .02, "G4", .7, .5);
      chime(voice, at + .11, "D5", .8, .8);
    },
    close(voice, at) {
      kit.hiss(voice, at, { pitch: [2100, 800], q: .8, level: .12, seconds: .2, swell: .35 });
      chime(voice, at + .02, "D5", .7, .4);
      chime(voice, at + .1, "G4", .8, .6);
    },
    portal(voice, at) {
      // Its height comes early: a dialog follows at once and lets it finish only just.
      kit.hiss(voice, at, { pitch: [320, 2000, 900, 500], q: 1.7, level: .8, seconds: .95, swell: .24 });
      ["G3", "D4", "G4", "B4"].forEach((note, i) => kit.tone(voice, at + i * .03, { pitch: [hertz(note) * .7, hertz(note), hertz(note), hertz(note)], level: .22, seconds: 1, swell: .26 }));
      ["D6", "G6", "A6", "B6", "D7"].forEach((note, i) => kit.tone(voice, at + .16 + i * .06, { pitch: hertz(note), level: .05, seconds: .4, attack: .01 }));
    },
    talk(voice, at, pitch = 1) {
      const size = clamp(pitch, .5, 2);
      const head = size ** .35;
      const base = 150 * size * between(.95, 1.05);
      const source = new OscillatorNode(context, { type: "sawtooth", frequency: base });
      const cords = new BiquadFilterNode(context, { type: "lowpass", frequency: 1300 * head, Q: .3 });
      const loud = new GainNode(context, { gain: 0 });
      const mouth = [[4, 1], [8, .5], [10, .1]].map(([Q, gain]) => {
        const band = new BiquadFilterNode(context, { type: "bandpass", Q });
        cords.connect(band).connect(new GainNode(context, { gain })).connect(loud);
        return band;
      });
      source.connect(cords);
      // Small voices carry further than deep ones; even that out.
      loud.connect(new GainNode(context, { gain: size ** -.4 })).connect(voice.input);
      loud.gain.setValueAtTime(0, at);
      const count = Math.floor(between(3, 6));
      // Most lines settle at the end, some lift like a question.
      const last = random() < .3 ? 1.16 : .86;
      let t = at;
      for (let i = 0; i < count; i++) {
        const seconds = between(.11, .17) / size ** .2;
        const [low, high] = oneOf(vowels);
        source.frequency.setTargetAtTime(base * (i === count - 1 ? last : between(.94, 1.14)), t, .045);
        [low, high, 2400].forEach((frequency, k) => mouth[k].frequency.setTargetAtTime(frequency * head, t, i ? .025 : .001));
        loud.gain.linearRampToValueAtTime(between(.75, 1), t + seconds * .45);
        t += i === count - 1 ? seconds * 1.7 : seconds;
        loud.gain.linearRampToValueAtTime(i === count - 1 ? 0 : between(.25, .4), t);
      }
      voice.run(source, at, t + .02);
    },
    accept(voice, at) {
      climbed = 0;
      strum(voice, at, ["D4", "G4", "B4"], .9, .1);
      chime(voice, at + .3, "D5", .35, .9);
    },
    progress(voice, at) {
      const [first, second] = climb[Math.min(climbed++, climb.length - 1)];
      // A breath late: it nearly always answers another cue of the same moment.
      chime(voice, at + .09, first, .8, .5);
      chime(voice, at + .19, second, .8, .9);
    },
    complete(voice, at) {
      climbed = 0;
      strum(voice, at, ["F3", "A3", "C4", "F4"], .7);
      strum(voice, at + .46, ["G3", "B3", "D4", "G4"], .9);
      ["B4", "D5", "G5"].forEach((note, i) => chime(voice, at + .72 + i * .11, note, .4 + i * .05, 1.3));
    },
    finale(voice, at) {
      climbed = 0;
      // Ta, ta-ta, taaa: two short calls, a step up, and home.
      horn(voice, at, ["F4", "A4", "C5"], .3);
      horn(voice, at + .36, ["F4", "A4", "C5"], .17);
      horn(voice, at + .54, ["F4", "A4", "C5"], .17);
      horn(voice, at + .72, ["G4", "B4", "D5", "G5"], 2.2);
      strum(voice, at + .72, ["G2", "D3", "G3", "B3", "D4", "G4"], .55, .035);
      ["D6", "G6", "B6", "D7", "G7"].forEach((note, i) => chime(voice, at + 1 + i * .12, note, .14, .9));
    },
    ignite(voice, at) {
      kit.hiss(voice, at, { filter: "lowpass", pitch: [240, 1700, 360], q: .6, level: .9, seconds: .8, swell: .2 });
      kit.tone(voice, at, { pitch: [108, 52], level: .6, seconds: .24, attack: .012 });
      for (let i = 0; i < 6; i++) click(voice, at + between(.12, .8), between(1300, 3000), between(.2, .7));
    },
    wisp(voice, at, pitch = 1) {
      const size = clamp(pitch, .5, 2);
      const glide = (...path: number[]) => path.map((x) => x * size);
      const cry = kit.tone(voice, at, { pitch: glide(620, 1010, 830), level: .5, seconds: 1, swell: .3 });
      const echo = kit.tone(voice, at + .06, { pitch: glide(930, 1515, 1245), level: .12, seconds: .94, swell: .35 });
      const shiver = new OscillatorNode(context, { frequency: between(5.6, 7) });
      const depth = new GainNode(context, { gain: 24 * size });
      shiver.connect(depth).connect(cry.frequency);
      depth.connect(echo.frequency);
      voice.run(shiver, at, at + 1);
      kit.hiss(voice, at, { pitch: [1400, 2500, 1900], q: 4, level: .16, seconds: .95, swell: .35 });
    },
    cast(voice, at) {
      // In time with the throw in quests/fishing.ts: back, whip forward, and the float lands after .8 s.
      kit.hiss(voice, at, { pitch: [420, 900], q: 1, level: .14, seconds: .28, swell: .6 });
      kit.hiss(voice, at + .24, { pitch: [600, 2400, 900], q: 1.1, level: .6, seconds: .28, swell: .35 });
      for (let i = 0; i < 11; i++) click(voice, at + .37 + i * .036, 2600, .1);
      plop(voice, at + .8, .8);
    },
    bite(voice, at) {
      // Pulled under, then two bright pairs of notes nobody misses.
      kit.tone(voice, at, { pitch: [600, 180], level: .8, seconds: .12 });
      kit.tone(voice, at + .08, { pitch: [220, 620], level: .5, seconds: .1, attack: .006 });
      [0, .09, .24, .33].forEach((t, i) => chime(voice, at + t, i % 2 ? "D6" : "G5", .9, .4));
    },
    reel(voice, at) {
      // Out of the water at once; then the line comes in while the catch flies over, dripping. It lands after 1.15 s.
      kit.hiss(voice, at, { pitch: [600, 1700, 1000], q: .6, level: .5, seconds: .45, swell: .16 });
      kit.tone(voice, at, { pitch: [230, 560], level: .3, seconds: .13, attack: .008 });
      for (let i = 0, t = .1; i < 16; i++, t += .042 + i * .0024) click(voice, at + t, i % 2 ? 2100 : 1700, 1);
      for (let i = 0; i < 4; i++) {
        const drop = between(800, 1500);
        kit.tone(voice, at + .4 + i * .16 + between(0, .08), { pitch: [drop, drop * 1.4], level: .07, seconds: .06, attack: .003 });
      }
    },
    ting(voice, at, pitch = 1) {
      // A tin spoon on a china bowl that rests in a hand: bright, and gone at once.
      const china = 2150 * clamp(pitch, .5, 2) * between(.985, 1.015);
      for (const [ratio, level, seconds] of [[1, .8, .34], [1.58, .5, .24], [2.41, .28, .15], [3.37, .14, .08]]) kit.tone(voice, at, { pitch: china * ratio, level, seconds, attack: .001 });
      click(voice, at, 3400, .3);
    },
    cluck(voice, at, pitch = 1) {
      const size = clamp(pitch, .5, 2);
      let t = at;
      // "Kok, kok", and now and then the long one that wants to know something.
      for (let left = oneOf([1, 2, 2, 3]); left; left--) { kit.sample(voice, t, calls.cluck(), { speed: size * between(.94, 1.06), level: between(.7, 1) }); t += between(.17, .27); }
      if (random() < .3) kit.sample(voice, t, calls.query(), { speed: size * between(.95, 1.05), level: .8 });
    },
    squawk(voice, at, pitch = 1) {
      const size = clamp(pitch, .5, 2);
      kit.sample(voice, at, calls.cluck(), { speed: size * 1.25, level: .8 });
      kit.sample(voice, at + .09, calls.squawk(), { speed: size * between(.95, 1.05) });
      for (let i = 0; i < 6; i++) kit.hiss(voice, at + .05 + i * .066, { pitch: [between(700, 900), 380], q: .7, level: .5 - i * .05, seconds: .055, swell: .3 });
    },
    caw(voice, at, pitch = 1) {
      const size = clamp(pitch, .5, 2);
      // He complains while his wings are already beating.
      for (let left = oneOf([2, 3]), t = .06; left; left--, t += between(.36, .46)) kit.sample(voice, at + t, calls.caw(), { speed: size * between(.97, 1.04), level: between(.75, 1) });
      for (let i = 0; i < 9; i++) kit.hiss(voice, at + i * .068, { pitch: [between(620, 820), 340], q: .7, level: .45 - i * .04, seconds: .055, swell: .3 });
    },
    gust(voice, at) {
      // A wing as big as a sail pushes the air down, and the grass answers.
      kit.hiss(voice, at, { filter: "lowpass", pitch: [90, between(300, 380), 120], q: .7, level: 1, seconds: .85, swell: .42 });
      kit.hiss(voice, at + .22, { pitch: [between(700, 900), 420], q: .6, level: .16, seconds: .8, swell: .35 });
    },
    howl(voice, at, pitch = 1) {
      const size = clamp(pitch, .5, 2) * between(.96, 1.04);
      const seconds = between(2.7, 3.1);
      // It climbs, holds on with a shiver, and sinks away at the end.
      const line = [205, 400, 442, 436, 430, 402, 280].map((note) => note * size);
      const throat = through(voice, { type: "lowpass", frequency: 950 * size, Q: 1.2 });
      const cries = [
        kit.tone(throat, at, { type: "triangle", pitch: line, level: .8, seconds, swell: .3 }),
        kit.tone(throat, at, { pitch: line.map((note) => note * 2.006), level: .18, seconds, swell: .38 }),
      ];
      const shiver = new OscillatorNode(context, { frequency: between(4.4, 5.4) });
      const depth = new GainNode(context, { gain: 5 * size });
      shiver.connect(depth);
      for (const { frequency } of cries) depth.connect(frequency);
      voice.run(shiver, at, at + seconds);
      kit.hiss(voice, at, { pitch: line.map((note) => note * 2.1), q: 3, level: .1, seconds, swell: .3 });
    },
    miss(voice, at) {
      plop(voice, at, .5);
      chime(voice, at + .14, "A4", .7, .4);
      chime(voice, at + .32, "F4", .7, .7);
    },
    pick(voice, at) {
      click(voice, at, 2700, .8);
      kit.hiss(voice, at + .015, { pitch: [1900, 1300], q: .8, level: .25, seconds: .09, attack: .004 });
      chime(voice, at + .06, oneOf(["B5", "D6", "E6"]), .4, .5);
    },
    place(voice, at) {
      // Put down and tucked in, with one low note that every step of "progress" can ring over.
      kit.hiss(voice, at, { pitch: [1000, 1900, 1200], q: .6, level: .4, seconds: .2, swell: .35 });
      kit.tone(voice, at + .09, { pitch: [200, 125], level: .45, seconds: .09 });
      kit.hiss(voice, at + .1, { pitch: [1300, 800], q: .6, level: .3, seconds: .2, swell: .2 });
      chime(voice, at + .09, "G4", .6, .8);
    },
    horse(voice, at, pitch = 1) {
      const size = clamp(pitch, .5, 2) * between(.95, 1.05);
      kit.sample(voice, at, calls.snort(), { speed: size, level: .8 });
      [.64, .84].forEach((t, i) => {
        kit.tone(voice, at + t, { pitch: [(430 - i * 40) * size, 300 * size], level: .5, seconds: .05, attack: .002 });
        kit.tone(voice, at + t, { pitch: [150 * size, 85 * size], level: .8, seconds: .09, attack: .003 });
        click(voice, at + t, 1300, .4);
      });
    },
    note(voice, at, pitch = 0) {
      lute.pluck(voice, at, courses[clamp(Math.round(pitch), 0, 3)]);
    },
    wrong(voice, at) {
      // Just after the visitor's own note, a flat hand on the strings: a dull thump, not a buzzer.
      const slap = at + handfall;
      lute.pluck(voice, slap, "E3", { level: .8, tone: "soft" });
      lute.pluck(voice, slap + .02, "F3", { level: .8, tone: "soft" });
      kit.tone(voice, slap, { pitch: [170, 105], level: .3, seconds: .1 });
      voice.stop(slap + .13, .16);
    },
  };
}
