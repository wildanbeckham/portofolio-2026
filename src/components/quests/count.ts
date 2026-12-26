import { nextStep, notify, questState } from "@/components/quest-store";
import { quests, type QuestId } from "@/data/quests";
import { sound } from "@/components/sound";

/** What comes next in a story that is told in order. */
export function nextItem(id: QuestId) {
  const { found } = questState(id);
  let item = 0;
  while (found.includes(item) && item < quests[id].goal - 1) item++;
  return item;
}

/** Tell how far a story has come, and what follows once everything is found. `first` goes before it. */
export function reportCount(id: QuestId, first = "") {
  const { goal, unit } = quests[id];
  const found = questState(id).found.length;
  notify({ kind: "item", text: `${first && `${first} `}${found} dari ${goal} ${unit}.${found >= goal ? ` ${nextStep(id)}.` : ""}` });
  sound.play("progress");
}
