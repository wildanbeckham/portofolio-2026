import { resonance, type Bus, type Kit, type Part, type Voice } from "@/components/sound/kit";

const steps: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
/** "A4" is 440 Hz. */
export const hertz = (note: string) => 440 * 2 ** (Number(note[1]) - 4 + steps[note[0]] / 12);

/**
 * The top four courses of a lute, tuned the way real ones are. They belong to one five-note scale, so any
 * order is a tune. Up is the highest and down the lowest, so the ear agrees with the arrow keys.
 */
export const courses = ["G4", "A3", "F3", "D4"] as const;

/**
 * Karplus-Strong: a short shove runs round a loop as long as the string and loses some edge on every lap.
 * `ring` is how long the string sounds, `edge` how long its brightness lasts, both in seconds.
 */
function pull(data: Float32Array, { rate, white }: Kit, pitch: number, { ring, edge, touch, delay, level }: { ring: number; edge: number; touch: number; delay: number; level: number }) {
  const turn = 2 * Math.PI * pitch / rate;
  // The loss at 2 kHz must not depend on the pitch, or low strings buzz on forever.
  const u = 13.8 / (edge * pitch) / (2 * Math.PI * 2000 / rate) ** 2;
  const blur = (2 * u + 1 - Math.sqrt(4 * u + 1)) / (2 * u);
  const lag = Math.atan2(blur * Math.sin(turn), 1 - blur * Math.cos(turn)) / turn;
  const size = Math.floor(rate / pitch - lag - .3);
  // Whole samples are too coarse for a pitch; an all-pass filter adds the missing fraction.
  const rest = rate / pitch - lag - size;
  const bend = (1 - rest) / (1 + rest);
  const keep = 10 ** (-3 / (ring * pitch));

  // Pulled aside a fifth of the way along, with a little scrape, then rounded by a soft fingertip.
  const line = new Float32Array(size);
  for (let i = 0; i < size; i++) line[i] = (i < size * .19 ? .81 : -.19) + white() * .16;
  const round = 1 - Math.exp(-2 * Math.PI * touch / rate);
  let finger = 0;
  for (let i = 0; i < size * 3; i++) line[i % size] = finger += round * (line[i % size] - finger);
  const mean = line.reduce((sum, x) => sum + x, 0) / size;

  let low = 0; let before = 0; let after = 0;
  for (let i = Math.round(delay * rate), at = 0; i < data.length; i++, at = (at + 1) % size) {
    const x = line[at] - (i < size ? mean : 0);
    data[i] += x * level;
    low += (1 - blur) * (x - low);
    after = bend * low + before - bend * after;
    before = low;
    line[at] = after * keep;
  }
}

export type Lute = ReturnType<typeof createLute>;

export function createLute(kit: Kit) {
  /**
   * Every course is a pair of strings a hair apart, over a small wooden belly. The second string starts whole
   * laps later, so both push the same way at first: otherwise they cancel and the pluck swells like an organ.
   */
  function course(note: string, tone: "clear" | "soft" = "clear") {
    const pitch = hertz(note);
    const ring = Math.min(3.4, 1.7 + 280 / pitch);
    return kit.draw(`${note} ${tone}`, ring * .85, (data) => {
      const pair = tone === "clear" ? { edge: .75, touch: 2600 } : { edge: .45, touch: 1300 };
      pull(data, kit, pitch - .1, { ring, delay: 0, level: 1, ...pair });
      pull(data, kit, pitch + .2, { ring: ring * .9, delay: Math.round(.005 * pitch) / pitch, level: .4, ...pair });
      const belly = [resonance(kit.rate, 128, 40), resonance(kit.rate, 235, 60), resonance(kit.rate, 460, 120)];
      for (let i = 0; i < data.length; i++) data[i] += belly.reduce((sum, ring) => sum + ring(data[i]), 0) * .45;
    });
  }
  function pluck(voice: Voice, at: number, note: string, { level = 1, tone = "clear" }: { level?: number; tone?: "clear" | "soft" } = {}) {
    kit.sample(voice, at, course(note, tone), { level });
  }
  return { course, pluck };
}

/**
 * Damar's song: sixteen bars in G with a lowered seventh, the old, warm folk scale. It opens with the verse the
 * visitor played back to him (up, right, down, left, up in quests/song.ts), and that line comes back twice.
 * The answers climb one step higher each time, to C, to D, to E, before the tune comes home.
 * Written like tablature, six half beats to a bar: the tune, and the chord broken underneath it. Dashes ring on.
 */
const song: [tune: string, under: string][] = [
  ["G4 -- D4 F3 -- A3", "G2 -- -- F2 C3 --"],
  ["G4 -- -- -- A4 B4", "G2 -- D3 G3 B3 --"],
  ["C5 -- B4 A4 -- G4", "C3 -- G3 F2 -- C3"],
  ["A4 -- -- D4 -- --", "D3 -- A3 -- F3 A3"],
  ["G4 -- D4 F3 -- A3", "G2 -- B3 F2 C3 --"],
  ["G4 -- -- -- B4 C5", "G2 -- D3 G3 D4 --"],
  ["D5 -- C5 A4 -- F4", "F2 -- C3 F3 -- A3"],
  ["G4 -- -- -- -- --", "G2 -- D3 G3 B3 D4"],
  ["C5 -- G4 B4 -- D5", "C3 -- E3 G2 -- D3"],
  ["C5 -- -- -- C5 D5", "C3 -- G3 C4 E4 --"],
  ["E5 -- D5 C5 -- B4", "A2 -- E3 A3 -- E3"],
  ["A4 -- -- F4 -- D4", "D3 -- A3 D4 -- A3"],
  ["G4 -- D4 F3 -- A3", "G2 D3 B3 F2 C3 --"],
  ["G4 -- -- -- A4 B4", "E2 -- B2 G3 B3 --"],
  ["C5 -- B4 A4 -- F4", "A2 -- E3 F2 -- C3"],
  ["G4 -- -- -- -- --", "G2 -- D3 G3 B3 D4"],
];
const pace = .34;

/** Plays the song round and round. Walking away and back picks it up at the start of the same line. */
export function createSong(kit: Kit, lute: Lute) {
  let step = 0;
  return (bus: Bus): Part => {
    let sung: Voice | undefined;
    let chord: Voice[] = [];
    step -= step % 24;
    return (at) => {
      const bar = Math.floor(step / 6);
      const beat = step % 6;
      if (bar === song.length) { step = 0; return 2; }
      step++;
      const [tune, under] = song[bar].map((line) => line.split(" ")[beat]);
      // Nobody plays like a clock: small slips, a lean on the first beat, a swell towards the highest line.
      const lean = (beat ? .84 : 1) * (.84 + .16 * Math.sin(Math.PI * (step / 96) ** 1.6));
      if (tune !== "--") {
        sung?.stop(at, .14);
        sung = bus.voice({ gain: .22 * lean * kit.between(.9, 1), pan: .08, air: .22 });
        lute.pluck(sung, at + kit.between(0, .012), tune);
      }
      // A new bass note is a new grip: the fingers leave the old chord.
      if (!beat || under[1] === "2") { chord.forEach((voice) => voice.stop(at, .3)); chord = []; }
      // The odd inner note is left out, so no two rounds are quite the same.
      if (under !== "--" && (!beat || under[1] === "2" || kit.random() > .1)) {
        const voice = bus.voice({ gain: .22 * lean * kit.between(.4, .5), pan: -.12, air: .16 });
        lute.pluck(voice, at + kit.between(.004, .02), under, { tone: "soft" });
        chord.push(voice);
      }
      // The last bar of each half breathes out.
      return pace * (bar % 8 === 7 ? 1 + beat * .025 : 1);
    };
  };
}
