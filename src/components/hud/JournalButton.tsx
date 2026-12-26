import { BookOpenText } from "@phosphor-icons/react";
import { questCopy, questOrder } from "@/data/quests";
import { useProgress } from "@/components/quest-store";

/** Opens the journal and shows how many stories are finished. */
export function JournalButton({ onOpen }: { onOpen: () => void }) {
  const progress = useProgress();
  const done = questOrder.filter((id) => progress[id].status === "done").length;
  return <button type="button" className="icon-button journal-button" aria-haspopup="dialog" aria-label={`${questCopy.journal}, ${done} dari ${questOrder.length} cerita selesai`} onClick={onOpen}>
    <BookOpenText size={18} /><span className="journal-button-name">{questCopy.journal}</span><span className="journal-button-count" data-empty={!done}>{done}<i>/{questOrder.length}</i></span>
  </button>;
}
