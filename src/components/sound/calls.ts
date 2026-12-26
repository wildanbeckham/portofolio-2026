import { clamp, resonance, type Bus, type Kit, type Voice } from "@/components/sound/kit";

/** Pulses pushed through a few resonances. Slow pulses creak and croak, fast ones caw. */
type Throat = {
  seconds: number;
  /** Pulses per second. Like `loud`, it runs over the length of the call, from 0 to 1. */
  pitch: (x: number) => number;
  loud: (x: number) => number;
  /** Frequency, width and strength of each resonance. */
  tube: readonly (readonly [number, number, number])[];
  rough?: number;
  breath?: number;
  /** Where the pulses themselves lose their edge, in Hz. Far away and wet is dull. */
  soft?: number;
};

const arch = (x: number) => Math.sin(Math.PI * Math.min(Math.max(x, 0), 1));

export function createCalls(kit: Kit) {
  const { between, oneOf, white, rate } = kit;

  function throat(name: string, { seconds, pitch, loud, tube, rough = 0, breath = 0, soft = 1100 }: Throat) {
    return kit.draw(name, seconds + .08, (data) => {
      const blur = 1 - Math.exp(-2 * Math.PI * soft / rate);
      let shove = 0;
      const rings = tube.map(([frequency, width, strength]) => ({ ring: resonance(rate, frequency, width), strength }));
      let phase = 1;
      let slip = 1;
      for (let i = 0; i < data.length; i++) {
        const x = i / rate / seconds;
        let push = 0;
        if (x < 1) {
          phase += pitch(x) * slip / rate;
          if (phase >= 1) {
            phase -= 1;
            slip = 1 + white() * rough;
            push = loud(x) * (1 + white() * rough);
          }
          if (breath) push += white() * breath * loud(x);
        }
        shove += blur * (push - shove);
        data[i] = rings.reduce((sum, { ring, strength }) => sum + ring(shove) * strength, 0);
      }
    });
  }

  const frogs = [
    // A plucked, rubbery "gung".
    () => throat("frog-low", { seconds: .28, pitch: (x) => 205 - 45 * x, loud: (x) => Math.min(x / .08, 1) * Math.exp(-x * 4), tube: [[330, 70, 1], [690, 130, .5], [1250, 260, .18]], rough: .02 }),
    // A slow rattle that swells and stops: "krrrok".
    () => throat("frog-rattle", { seconds: .4, pitch: (x) => 36 + 20 * x, loud: (x) => .25 + .75 * Math.sin(Math.PI / 2 * Math.min(x * 1.15, 1)), tube: [[560, 110, 1], [1180, 190, .45], [2050, 320, .14]], rough: .06 }),
    // Two syllables, the second one higher.
    () => throat("frog-double", { seconds: .32, pitch: (x) => x < .36 ? 88 : 108 + 24 * x, loud: (x) => x < .3 ? arch(x / .3) * .7 : x < .4 ? 0 : arch((x - .4) / .6), tube: [[480, 90, 1], [980, 170, .5], [1900, 300, .16]], rough: .04 }),
  ];
  const caw = () => throat("caw", { seconds: .36, pitch: (x) => 360 + 95 * arch(x * .9) - 40 * x, loud: (x) => Math.min(x / .1, 1) * Math.min((1 - x) / .35, 1), tube: [[880, 220, 1], [1420, 280, .8], [2250, 480, .3]], rough: .05, breath: .05, soft: 2600 });
  const snort = () => throat("snort", { seconds: .55, pitch: () => 24, loud: (x) => Math.min(x / .05, 1) * (1 - x) ** 1.4 * (.5 + .5 * Math.cos(2 * Math.PI * (13 * x - 3 * x * x))), tube: [[340, 220, 1], [760, 380, .9], [1500, 700, .5]], breath: 1, soft: 900 });
  /** One "kok" of a hen who is busy: a short, hollow pop from the throat. */
  const cluck = () => throat("cluck", { seconds: .09, pitch: (x) => 345 - 95 * x, loud: (x) => Math.min(x / .08, 1) * Math.exp(-x * 3.2) * Math.min((1 - x) / .2, 1), tube: [[790, 150, 1], [1720, 260, .55], [2850, 420, .22]], rough: .04, breath: .05, soft: 2300 });
  /** The long one at the end that rises like a question. */
  const query = () => throat("query", { seconds: .34, pitch: (x) => 330 + 190 * arch(x * .8) + 60 * x, loud: (x) => Math.min(x / .2, 1) * Math.min((1 - x) / .4, 1) * .9, tube: [[860, 170, 1], [1840, 290, .6], [3000, 460, .25]], rough: .05, breath: .08, soft: 2500 });
  /** Caught: up in one shriek, and down again complaining. */
  const squawk = () => throat("squawk", { seconds: .42, pitch: (x) => 470 + 430 * arch(Math.min(x * 1.5, 1) * .8) - 120 * x, loud: (x) => Math.min(x / .06, 1) * Math.min((1 - x) / .5, 1), tube: [[1150, 240, 1], [2150, 380, .75], [3350, 560, .35]], rough: .14, breath: .16, soft: 3600 });
  /** Dry wood turning on dry wood: it sticks, gives, and sticks again. */
  const creak = (kind: number) => throat(`creak-${kind}`, {
    seconds: [.95, .7, 1.15][kind],
    pitch: (x) => [26 + 34 * arch(x), 48 - 22 * x, 22 + 18 * arch(x * 2 % 1)][kind],
    loud: (x) => arch(x) ** .7,
    tube: [[268, 22, 1], [447, 30, .8], [735, 46, .5], [1240, 80, .25]], rough: .16, soft: 1500,
  });

  /** One chirp: a few short pulses of a single high note. */
  const chirp = (pulses: number) => kit.draw(`chirp-${pulses}`, pulses * .03 + .01, (data) => {
    for (let i = 0; i < data.length; i++) {
      const beat = i / rate / .03;
      const pulse = Math.floor(beat);
      const x = (beat - pulse) / .62;
      const strength = (.55 + .45 * arch((pulse + .7) / pulses)) * (x < 1 ? arch(x) ** 1.4 : 0);
      data[i] = pulse < pulses ? strength * Math.sin(2 * Math.PI * 3000 * i / rate) : 0;
    }
  });

  /** A whistled line on one oscillator: each note slides from its first pitch to its second, then rests. */
  function whistle(voice: Voice, at: number, notes: readonly (readonly [from: number, to: number, seconds: number, rest: number, level?: number])[]) {
    const { context } = kit;
    const source = new OscillatorNode(context);
    const loud = new GainNode(context, { gain: 0 });
    let t = at;
    for (const [from, to, seconds, rest, level = 1] of notes) {
      source.frequency.setValueAtTime(from, t);
      source.frequency.exponentialRampToValueAtTime(to, t + seconds);
      loud.gain.setValueAtTime(0, t);
      loud.gain.linearRampToValueAtTime(level, t + seconds * .3);
      loud.gain.linearRampToValueAtTime(level * .7, t + seconds * .65);
      loud.gain.linearRampToValueAtTime(0, t + seconds);
      t += seconds + rest;
    }
    source.connect(loud).connect(voice.input);
    voice.run(source, at, t);
    return t - at;
  }

  // From here on: whole performances. Each places itself, sounds, and returns how long it takes.

  function frog(bus: Bus, at: number, { kind, pan, speed, gain }: { kind: number; pan: number; speed: number; gain: number }) {
    const voice = bus.voice({ gain, pan, air: .3 });
    let t = 0;
    for (let left = Math.floor(between(1, 5)); left; left--) {
      kit.sample(voice, at + t, frogs[kind](), { speed: speed * between(.97, 1.03), level: between(.7, 1) });
      t += between(.42, .95);
    }
    return t;
  }

  function cricket(bus: Bus, at: number, { pan, speed, pulses, every, gain }: { pan: number; speed: number; pulses: number; every: number; gain: number }) {
    const voice = bus.voice({ gain, pan, air: .25 });
    const count = Math.round(between(4, 13));
    let t = 0;
    for (let i = 0; i < count; i++) {
      kit.sample(voice, at + t, chirp(pulses), { speed: speed * between(.995, 1.005), level: Math.min(1, .5 + i * .2, .5 + (count - i) * .2) * between(.85, 1) });
      t += every * between(.95, 1.06);
    }
    return t;
  }

  /** Far away, so mostly echo: one long call, a silence, then a short one and a long one. */
  function owl(bus: Bus, at: number, gain: number) {
    const voice = bus.voice({ gain, pan: between(-.8, .8), air: 1.1 });
    const pitch = between(335, 365);
    return whistle(voice, at, [
      [pitch * .96, pitch, .42, between(1.1, 1.6)],
      [pitch * .97, pitch * .99, .16, .13, .6],
      [pitch * .98, pitch * 1.01, .2, .08, .8],
      [pitch, pitch * .94, .75, .1],
    ]);
  }

  function crow(bus: Bus, at: number, gain: number) {
    const voice = bus.voice({ gain, pan: between(-.9, .9), air: .8 });
    const speed = between(.92, 1.04);
    let t = 0;
    for (let left = oneOf([2, 3, 3]); left; left--) {
      kit.sample(voice, at + t, caw(), { speed: speed * between(.98, 1.02), level: between(.75, 1) });
      t += between(.52, .7);
    }
    return t;
  }

  function drip(bus: Bus, at: number, gain: number) {
    const voice = bus.voice({ gain, pan: between(-.8, .8), air: 1.2 });
    const pitch = between(620, 1500);
    kit.tone(voice, at, { pitch: [pitch, pitch * 1.35], seconds: .09, attack: .002 });
    if (kit.random() < .5) kit.tone(voice, at + between(.09, .16), { pitch: [pitch * 1.2, pitch * 1.7], seconds: .06, attack: .002, level: .45 });
  }

  /** Birds, each with a line of its own that is never sung twice the same way. */
  const birds = {
    /** Two notes back and forth, like a small saw. */
    tit(bus: Bus, at: number, gain: number) {
      const voice = bus.voice({ gain, pan: between(-.85, .85), air: .35 });
      const high = between(3500, 3900);
      return whistle(voice, at, Array.from({ length: Math.round(between(2, 4)) }, () => [[high, high * .97, .085, .045], [high * .77, high * .75, .12, .075, .85]] as const).flat());
    },
    /** A slow, round phrase that wanders through the key of the lute. */
    thrush(bus: Bus, at: number, gain: number) {
      const voice = bus.voice({ gain, pan: between(-.7, .7), air: .5 });
      const scale = [1319, 1568, 1760, 1976, 2349, 2637];
      let place = Math.floor(between(1, 5));
      return whistle(voice, at, Array.from({ length: Math.round(between(3, 5)) }, () => {
        place = clamp(place + oneOf([-2, -1, 1, 2]), 0, scale.length - 1);
        const note = scale[place];
        return [note * between(.93, 1.05), note, between(.11, .26), between(.03, .12), between(.6, 1)] as const;
      }));
    },
    /** Quick drops tumbling down, with a flick at the end. */
    warbler(bus: Bus, at: number, gain: number) {
      const voice = bus.voice({ gain, pan: between(-.9, .9), air: .4 });
      const count = Math.round(between(6, 10));
      const top = between(3600, 4100);
      return whistle(voice, at, [
        ...Array.from({ length: count }, (_, i) => { const note = top * .94 ** i; return [note, note * .84, .055, between(.028, .04), .5 + .5 * arch((i + 1) / count)] as const; }),
        [top * .6, top * .82, .1, .05, .8],
      ]);
    },
    cuckoo(bus: Bus, at: number, gain: number) {
      const voice = bus.voice({ gain, pan: between(-.8, .8), air: 1 });
      return whistle(voice, at, Array.from({ length: Math.round(between(2, 4)) }, () => [[672, 659, .15, .11], [527, 523, .24, .75, .9]] as const).flat());
    },
  };

  return { frog, cricket, owl, crow, drip, birds, caw, creak, snort, cluck, query, squawk };
}
export type Calls = ReturnType<typeof createCalls>;
