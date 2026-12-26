import { Bird, BowlSteam, FishSimple, Flame, Flower, Ghost, Horse, MusicNote, type Icon, type IconProps } from "@phosphor-icons/react";
import type { QuestId } from "@/data/quests";

const icons: Record<QuestId, Icon> = { lanterns: Flame, wisps: Ghost, fishing: FishSimple, delivery: BowlSteam, wreath: Flower, horse: Horse, song: MusicNote, hens: Bird };

/** The small drawing that stands for a story, wherever it is mentioned. */
export function QuestIcon({ id, ...props }: { id: QuestId } & IconProps) {
  const Drawing = icons[id];
  return <Drawing aria-hidden="true" {...props} />;
}
