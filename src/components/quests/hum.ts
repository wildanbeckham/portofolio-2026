import { sound, type Source } from "@/components/sound";
import { clamp01 } from "@/components/quests/stage";

export type Hum = ReturnType<typeof createHum>;

/** Gathers how close the visitor is to everything that hums, and passes only real changes on. */
export function createHum() {
  const now = new Map<Source, number>();
  const told = new Map<Source, number>();
  return {
    /** Several fires can call this in one frame; the nearest one wins. */
    near(source: Source, distance: number, reach: number) {
      const loud = clamp01(1 - distance / reach) ** 2;
      if (loud > (now.get(source) ?? 0)) now.set(source, loud);
    },
    flush() {
      for (const [source, loud] of now) {
        const before = told.get(source) ?? 0;
        if (Math.abs(loud - before) > .02 || loud === 0 && before !== 0) {
          told.set(source, loud);
          sound.near(source, loud);
        }
        now.set(source, 0);
      }
    },
  };
}
