import type { PersonId } from "@/data/quests";

/** pitch: for the "talk" cue, .5 deep to 2 small. pace: how slowly someone speaks, 1 is usual. */
export type Voice = { pitch: number; pace: number };

export const voices: Record<PersonId, Voice> = {
  wraith: { pitch: 1.5, pace: 1.15 },
  witch: { pitch: 1.2, pace: 1 },
  shaman: { pitch: .75, pace: 1.1 },
  golem: { pitch: .5, pace: 1.9 },
  "plague-doctor": { pitch: .95, pace: .9 },
  fisherman: { pitch: .65, pace: 1.2 },
  "bakso-seller": { pitch: 1.05, pace: .85 },
  knight: { pitch: 1, pace: .9 },
  paladin: { pitch: 1.3, pace: 1.05 },
  ranger: { pitch: 1.25, pace: .95 },
  bard: { pitch: 1.1, pace: .85 },
  squire: { pitch: 1.8, pace: .8 },
  angler: { pitch: .7, pace: 1.1 },
  cook: { pitch: 1.35, pace: .95 },
};

/** `at` is when the word is said, in ms. `opens` marks the first word after a breath. */
export type SpokenWord = { text: string; at: number; opens: boolean };

/** Give a line the rhythm of speech: long words take longer, and punctuation is a breath. */
export function speak(line: string, pace: number) {
  let at = 0;
  let end = 0;
  let opens = true;
  const words = line.split(" ").map((text): SpokenWord => {
    const word = { text, at, opens };
    const breath = /\.\.\.\W*$/.test(text) ? 420 : /[.?!]\W*$/.test(text) ? 260 : /,$/.test(text) ? 130 : 0;
    end = at + (35 + (text.match(/[aiueo]+/gi)?.length ?? 1) * 52) * pace;
    at = end + breath;
    opens = breath > 0;
    return word;
  });
  return { words, duration: end };
}
