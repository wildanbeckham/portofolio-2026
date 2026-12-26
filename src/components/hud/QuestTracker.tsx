import { Footprints } from "@phosphor-icons/react";
import type { CSSProperties } from "react";
import type { MapId } from "@/data/maps";
import { questCopy, quests } from "@/data/quests";
import { isDelivering, nextStep, useGauge, useGuide, useProgress, useTracked } from "@/components/quest-store";
import { QuestIcon } from "./QuestIcon";

/** What to do next and how far it is, for the one story the visitor follows on this map. */
export function QuestTracker({ map }: { map: MapId }) {
  const id = useTracked();
  const steps = useGuide();
  const gauge = useGauge();
  const progress = useProgress();
  if (!id || quests[id].map !== map) return null;
  const { title, goal, unit } = quests[id];
  const state = progress[id];
  if (state.status === "done") return null;
  const counting = goal > 1 && state.status === "active" && !isDelivering(id, state);
  return <aside className="quest-tracker" aria-label="Cerita yang kamu ikuti">
    <QuestIcon id={id} size={20} weight="fill" />
    <div>
      <strong>{title}</strong>
      <p>{nextStep(id, state)}</p>
      <p className="quest-tracker-facts">
        {counting && <span>{state.found.length} dari {goal} {unit}</span>}
        {gauge?.quest === id && <span className="quest-gauge" data-low={gauge.low} style={{ "--left": gauge.left } as CSSProperties}>{gauge.text}<i aria-hidden="true" /></span>}
        {steps !== null && <span><Footprints size={13} weight="fill" aria-hidden="true" />{steps} {questCopy.steps}</span>}
      </p>
    </div>
  </aside>;
}
