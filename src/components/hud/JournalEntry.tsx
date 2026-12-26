import { NavigationArrow } from "@phosphor-icons/react";
import { navLinks } from "@/data/content";
import { people, questCopy, quests, type QuestId } from "@/data/quests";
import { nextStep, track, useProgress, useTracked } from "@/components/quest-store";
import { QuestIcon } from "./QuestIcon";
import { QuestTally } from "./QuestTally";

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** One story in the journal: pencilled in while it waits, in ink while it runs, stamped once it is done. */
export function JournalEntry({ id, here, onGuide, onSection }: { id: QuestId; here: boolean; onGuide: () => void; onSection: (index: number) => void }) {
  const state = useProgress()[id];
  const guided = useTracked() === id;
  const quest = quests[id];
  const giver = people[quest.giver];
  const done = state.status === "done";
  const running = state.status === "active" || state.status === "ready";
  const status = done ? "done" : running ? "active" : "new";
  return <li className="journal-entry" data-status={status}>
    <QuestIcon id={id} size={30} weight={done ? "duotone" : running ? "regular" : "light"} />
    <h4><span>{quest.title}</span></h4>
    <p className="journal-status">{questCopy.status[status]}</p>
    <div className="journal-entry-text">
      {done && <p>{quest.after}</p>}
      {running && <p>{nextStep(id, state)}</p>}
      {status === "new" && <p>{quest.teaser}</p>}
      {state.status === "active" && quest.goal > 1 && <QuestTally id={id} found={state.found.length} />}
      <div className="journal-way">
        <p className="journal-from">{done ? "" : running ? "Dari " : `${questCopy.from} `}{giver.name}, {lowerFirst(giver.role)}</p>
        {!done && here && <button type="button" className="journal-action" onClick={() => { track(guided ? null : id); if (!guided) onGuide(); }}>
          <NavigationArrow size={16} weight="fill" aria-hidden="true" />{guided ? questCopy.stopGuide : questCopy.guide}
        </button>}
      </div>
      {done && <div className="keepsake">
        <p className="keepsake-label">{questCopy.keepsakes}</p>
        <h5>{quest.keepsake.title}</h5>
        <p>{quest.keepsake.text}</p>
        <button type="button" className="journal-action" onClick={() => onSection(quest.keepsake.station)}>Buka {navLinks[quest.keepsake.station].label}</button>
      </div>}
    </div>
  </li>;
}
