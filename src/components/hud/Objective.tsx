import { mapInfo, type MapId } from "@/data/maps";
import { questCopy, questOrder, quests } from "@/data/quests";
import { useProgress } from "@/components/quest-store";

/** What there is to find in this world, and that somebody waits for help while that is so. */
export function Objective({ map }: { map: MapId }) {
  const progress = useProgress();
  const asked = questOrder.some((id) => quests[id].map === map && progress[id].status === "new");
  return <p>{mapInfo[map].objective}{asked && ` ${questCopy.asking}`}</p>;
}
