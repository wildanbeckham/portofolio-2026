import { quests, type QuestId } from "@/data/quests";
import { QuestIcon } from "./QuestIcon";

/** "2 dari 4 suluh", with one drawing per thing to find: coloured in once it is found. */
export function QuestTally({ id, found }: { id: QuestId; found: number }) {
  const { goal, unit } = quests[id];
  return <p className="quest-tally">
    <span className="quest-tally-marks">{Array.from({ length: goal }, (_, index) => <QuestIcon key={index} id={id} size={16} weight={index < found ? "fill" : "regular"} data-found={index < found} />)}</span>
    <span>{found} dari {goal} {unit}</span>
  </p>;
}
