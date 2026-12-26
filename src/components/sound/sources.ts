import type { Source } from "@/components/sound";
import type { Calls } from "@/components/sound/calls";
import type { Kit, Setup } from "@/components/sound/kit";
import { createSong, hertz, type Lute } from "@/components/sound/lute";

/** Things that sound while the player stands near them. */
export function createSources(kit: Kit, calls: Calls, lute: Lute): Record<Source, Setup> {
  const { context, between, random, white, rate } = kit;
  const song = createSong(kit, lute);

  /** The body of a fire: a low flutter under tiny snaps that come in flurries, each with its own length and colour. */
  const flames = () => kit.draw("flames", 6.5, (data) => {
    let low = 0; let flutter = 0; let snap = 0; let fade = 0; let tint = 0; let colour = .2; let busy = 0;
    const flurry = Math.round(rate / 3);
    for (let i = 0; i < data.length; i++) {
      if (i % flurry === 0) busy = between(1, 26) * random() / rate;
      flutter += .0011 * (white() - flutter);
      low += .024 * (white() - low);
      if (random() < busy) { colour = between(.05, .22); snap = between(.3, 1) * (.05 / colour) ** .5; fade = between(250, 1000) / rate; }
      snap *= 1 - fade;
      tint += colour * (white() - tint);
      data[i] = low * (.09 + flutter * 5) + tint * (snap + .01);
    }
  }, { loop: true });
  const pop = (kind: number) => kit.draw(`pop-${kind}`, .05, (data) => {
    const pitch = [780, 1250, 1900][kind];
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      data[i] = (white() * .6 + Math.sin(2 * Math.PI * pitch * t)) * Math.exp(-t * [260, 380, 520][kind]);
    }
  });

  return {
    fire: (bus, at) => {
      // Two copies at different speeds, one to each side: together they take minutes to come round again.
      for (const [side, speed] of [[-.4, 1], [.4, .84]]) {
        const voice = bus.voice({ gain: .26, pan: side, air: .08 });
        const source = new AudioBufferSourceNode(context, { buffer: flames(), loop: true, playbackRate: speed });
        source.connect(voice.input);
        voice.run(source, at, undefined, between(0, 6));
      }
      return [[between(.2, .8), (when) => {
        const spark = bus.voice({ gain: .11 * between(.45, 1) ** 2, pan: between(-.5, .5), air: .12 });
        let t = 0;
        // Sometimes one snap sets off a few more.
        for (let left = random() < .3 ? Math.round(between(2, 5)) : 1; left; left--) {
          kit.sample(spark, when + t, pop(Math.floor(between(0, 3))), { speed: between(.8, 1.4), level: between(.4, 1) });
          t += between(.03, .14);
        }
        return t + between(.25, 2);
      }]];
    },

    water: (bus, at) => {
      let side = 1;
      const voice = bus.voice({ gain: .045, air: .1 });
      const source = new AudioBufferSourceNode(context, { buffer: kit.pink(), loop: true });
      source.connect(new BiquadFilterNode(context, { type: "bandpass", frequency: 620, Q: .6 })).connect(voice.input);
      voice.run(source, at, undefined, between(0, 6));
      return [[0, (when) => {
        side = -side;
        const seconds = between(.55, 1.15);
        const lap = bus.voice({ gain: between(.55, 1.1), pan: side * between(.1, .6), air: .15 });
        const pitch = between(280, 420);
        kit.hiss(lap, when, { pitch: [pitch, pitch * 2.4, pitch * .9], q: 1, level: .1, seconds, swell: .35 });
        // The hollow "glup" of water caught under the bank.
        for (let left = Math.round(between(1, 4)), t = seconds * .35; left; left--, t += between(.07, .2)) {
          const bubble = between(260, 640);
          kit.tone(lap, when + t, { pitch: [bubble, bubble * between(1.25, 1.7)], level: between(.04, .12), seconds: between(.06, .13), attack: .006 });
        }
        // Small waves come in twos and threes.
        return random() < .45 ? seconds * between(.7, 1) : seconds + between(.5, 2.2);
      }]];
    },

    portal: (bus, at) => {
      const voice = bus.voice({ gain: .043, air: .3 });
      // An open fifth, every note doubled a hair apart so it slowly beats.
      for (const [note, level] of [["G2", .4], ["D3", .4], ["G3", .6], ["D4", .35], ["G4", .15]] as const) for (const apart of [-.28, .33]) {
        const source = new OscillatorNode(context, { frequency: hertz(note) + apart * (1 + level) });
        source.connect(new GainNode(context, { gain: level / 2 })).connect(voice.input);
        voice.run(source, at);
      }
      return [[0, (when) => {
        // Air drawn round the ring, about once every three seconds.
        const side = random() < .5 ? -1 : 1;
        const swirl = bus.voice({ gain: .36, pan: side * .4, air: .4 });
        kit.hiss(swirl, when, { pitch: [500, 1500, 700], q: 2.4, level: .05, seconds: 3.4, swell: .5 });
        kit.tone(swirl, when + between(.2, 1.4), { pitch: hertz(kit.oneOf(["D5", "G5", "A5", "B5"])), level: .012, seconds: 2.4, swell: .4 });
        return 2.6 * between(.9, 1.1);
      }]];
    },

    mill: (bus) => {
      let blade = 0;
      return [[between(0, .6), (when) => {
        // The rotor turns .35 radians per second, so a sail comes past every four and a half.
        const sail = bus.voice({ gain: .8, pan: .15, air: .12 });
        kit.hiss(sail, when, { pitch: [190, 420, 210], q: .9, level: .07, seconds: 2.6, swell: .45 });
        if (blade++ % 4 !== 2) {
          const wood = bus.voice({ gain: .12 * between(.65, 1), pan: -.1, air: .18 });
          kit.sample(wood, when + between(.5, 1.3), calls.creak(Math.floor(random() * 3)), { speed: between(.86, 1.1) });
        }
        return Math.PI / 2 / .35 * between(.97, 1.03);
      }]];
    },

    pot: (bus, at) => {
      // Something good on the fire: a low simmer, and bubbles that swell whenever a spoon comes round.
      const voice = bus.voice({ gain: .06, air: .06 });
      const source = new AudioBufferSourceNode(context, { buffer: kit.pink(), loop: true, playbackRate: .8 });
      source.connect(new BiquadFilterNode(context, { type: "bandpass", frequency: 330, Q: .8 })).connect(voice.input);
      voice.run(source, at, undefined, between(0, 6));
      return [[between(0, .2), (when) => {
        const blub = bus.voice({ gain: between(.45, 1), pan: between(-.25, .25), air: .08 });
        let t = 0;
        for (let left = Math.round(between(2, 8)); left; left--, t += between(.05, .19)) {
          const size = between(150, 430);
          kit.tone(blub, when + t, { pitch: [size, size * between(1.5, 2.1)], level: between(.04, .13), seconds: between(.045, .1), attack: .005 });
        }
        return t + between(.05, .55);
      }]];
    },

    lute: (bus) => [[.1, song(bus)]],
  };
}
