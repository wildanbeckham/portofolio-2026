import type { MapId } from "@/data/maps";
import type { Calls } from "@/components/sound/calls";
import type { Bus, Kit, Part, Setup } from "@/components/sound/kit";

type Air = { filter: BiquadFilterType; /** From still air to a strong gust. */ pitch: [number, number]; q: number; level: [number, number] };

/** The ambient bed of each map, by day and by night. Every wait is drawn anew, so it never loops. */
export function createScenes(kit: Kit, calls: Calls): Record<MapId, (night: boolean) => Setup> {
  const { context, between, random, oneOf } = kit;

  /** Leaves and grass: thousands of tiny brushes instead of an even hiss. */
  const rustle = () => kit.draw("rustle", 8.3, (data) => {
    let touch = 0; let last = 0; let soft = 0;
    const chance = 130 / kit.rate; const fade = 1 - 90 / kit.rate;
    for (let i = 0; i < data.length; i++) {
      if (random() < chance) touch += random() ** 3;
      touch *= fade;
      const x = kit.white() * (touch + .03);
      soft += .45 * (x - last - soft);
      last = x;
      data[i] = soft;
    }
  }, { channels: 2, loop: true });

  /** Layers of moving air that rise and fall together. Every few seconds the wind changes its mind. */
  function wind(bus: Bus, at: number, buffer: AudioBuffer, layers: Air[]): Part {
    const voice = bus.voice();
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    const blow = ([still, strong]: [number, number], gust: number) => still + (strong - still) * gust;
    // It is blowing already when a scene fades in, or every change would pass through dead calm.
    const nodes = layers.map(({ filter, pitch, q, level }) => {
      const band = new BiquadFilterNode(context, { type: filter, frequency: blow(pitch, .5), Q: q });
      const loud = new GainNode(context, { gain: blow(level, .5) });
      source.connect(band).connect(loud).connect(voice.input);
      return { band, loud };
    });
    voice.run(source, at, undefined, between(0, buffer.duration));
    return (when) => {
      const gust = random() ** 1.6;
      const seconds = between(2.5, 6);
      // The noise underneath is a loop; a drifting speed keeps it from ever coming round the same.
      source.playbackRate.setTargetAtTime(between(.88, 1.12), when, seconds / 2);
      layers.forEach(({ pitch, level }, i) => {
        nodes[i].band.frequency.setTargetAtTime(blow(pitch, gust), when, seconds / 3);
        nodes[i].loud.gain.setTargetAtTime(blow(level, gust), when, seconds / 3);
      });
      return seconds;
    };
  }

  /** Crickets keep their place and their own pace, and rest whenever they like. */
  function crickets(bus: Bus, count: number, gain: number): [number, Part][] {
    return Array.from({ length: count }, (_, i) => {
      const side = (i % 2 ? 1 : -1) * between(.25, .95);
      const far = between(.45, 1);
      const one = { pan: side, speed: between(.94, 1.2), pulses: oneOf([3, 4, 4, 5]), every: between(.36, .62), gain: gain * far };
      return [between(0, 5), (at) => calls.cricket(bus, at, one) + between(1.2, 9)];
    });
  }

  return {
    swamp: (night) => (bus, at) => {
      const pond = [{ kind: 0, pan: -.65, speed: .92, gain: .12 }, { kind: 1, pan: .7, speed: 1, gain: .13 }, { kind: 2, pan: .2, speed: 1.12, gain: .12 }, { kind: 0, pan: .9, speed: 1.18, gain: .11 }];
      let turn = 0;
      return [
        [2, wind(bus, at, kit.pink(), [
          { filter: "bandpass", pitch: [190, 360], q: .8, level: [.036, .09] },
          // The hollow note wind finds between bare trunks.
          { filter: "bandpass", pitch: [330, 510], q: 7, level: [.015, .16] },
        ])],
        [1, wind(bus, at, rustle(), [{ filter: "bandpass", pitch: [1500, 2300], q: .5, level: [.005, .035] }])],
        [between(.8, 2.5), (when) => {
          const one = pond[turn % pond.length];
          turn += oneOf([1, 1, 2, 3]);
          // One frog often sets off another across the water, and now and then the whole pond falls silent.
          return calls.frog(bus, when, { ...one, gain: one.gain * between(.55, 1) }) + (random() < .4 ? between(.1, .7) : random() < .3 ? between(9, 18) : between(2, 7));
        }],
        ...crickets(bus, night ? 6 : 2, .032),
        [between(2, 5), (when) => { calls.drip(bus, when, between(.04, .12)); return between(1.6, 7); }],
        [between(7, 14), (when) => (night ? calls.owl(bus, when, .03) : calls.crow(bus, when, .075)) + between(28, 70)],
      ];
    },
    meadow: (night) => (bus, at) => [
      [1, wind(bus, at, rustle(), [
        { filter: "bandpass", pitch: [1900, 3000], q: .5, level: [.024, .115] },
      ])],
      [2, wind(bus, at, kit.pink(), [
        { filter: "bandpass", pitch: [300, 520], q: .8, level: [.03, .085] },
      ])],
      ...(night ? [
        ...crickets(bus, 4, .036),
        [between(6, 12), (when: number) => calls.owl(bus, when, .025) + between(30, 80)] as [number, Part],
      ] : ([
        [between(.6, 2), (when) => calls.birds.thrush(bus, when, .042 * between(.45, 1)) + (random() < .55 ? between(.5, 1.6) : between(5, 13))],
        [between(2, 6), (when) => calls.birds.tit(bus, when, .028 * between(.5, 1)) + between(6, 18)],
        [between(4, 9), (when) => calls.birds.warbler(bus, when, .032 * between(.45, 1)) + between(7, 20)],
        [between(14, 30), (when) => calls.birds.cuckoo(bus, when, .034) + between(40, 90)],
      ] as [number, Part][])),
    ],
  };
}
