import { MapTrifold } from "@phosphor-icons/react";
import { mapInfo, type MapId } from "@/data/maps";
import { endings, questCopy, questOrder, quests } from "@/data/quests";
import { useProgress } from "@/components/quest-store";
import { JournalEntry } from "./JournalEntry";

/** The stories of one world. The world the visitor is not in offers the way there. */
export function JournalChapter({ map, here, onGuide, onSection, onTravel }: { map: MapId; here: boolean; onGuide: () => void; onSection: (index: number) => void; onTravel: () => void }) {
  const progress = useProgress();
  const stories = questOrder.filter((id) => quests[id].map === map);
  const complete = stories.every((id) => progress[id].status === "done");
  return <section className="journal-chapter" aria-labelledby={`journal-${map}`}>
    <div className="journal-chapter-head">
      <h3 id={`journal-${map}`}>{questCopy.storiesIn} {mapInfo[map].name}</h3>
      {!here && <button type="button" className="journal-action" onClick={onTravel}><MapTrifold size={16} aria-hidden="true" />{questCopy.goThere}</button>}
    </div>
    {complete && <div className="journal-ending"><h4>{endings[map].title}</h4><p>{endings[map].text}</p></div>}
    <ul>{stories.map((id) => <JournalEntry key={id} id={id} here={here} onGuide={onGuide} onSection={onSection} />)}</ul>
  </section>;
}
