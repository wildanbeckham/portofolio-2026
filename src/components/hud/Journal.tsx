import { X } from "@phosphor-icons/react";
import type { RefObject } from "react";
import { mapOrder, type MapId } from "@/data/maps";
import { grandEnding, questCopy, questOrder } from "@/data/quests";
import { useProgress } from "@/components/quest-store";
import { JournalChapter } from "./JournalChapter";
import { JournalReset } from "./JournalReset";
import { Modal } from "./Modal";

type JournalProps = {
  ref: RefObject<HTMLDialogElement | null>;
  open: boolean;
  map: MapId;
  onClose: () => void;
  onSection: (index: number) => void;
  onTravel: (map: MapId) => void;
};

/** The traveller's notebook: one page for the world you are in, one for the other. */
export function Journal({ ref, open, map, onClose, onSection, onTravel }: JournalProps) {
  const progress = useProgress();
  const done = questOrder.filter((id) => progress[id].status === "done").length;
  const close = () => ref.current?.close();
  return <Modal ref={ref} open={open} className="journal" aria-labelledby="journal-title" onClose={onClose}
    onKeyDown={(event) => { if (event.key.toLowerCase() === "j" && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) close(); }}>
    {open && <>
      <button type="button" className="icon-button journal-close" aria-label="Tutup jurnal" onClick={close}><X size={20} /></button>
      <p className="journal-ribbon" aria-hidden="true"><strong>{done}</strong>/{questOrder.length}</p>
      <div className="journal-spread">
        <h2 id="journal-title" tabIndex={-1}>{questCopy.journalTitle}</h2>
        <div className="journal-intro"><p>{questCopy.journalIntro}</p><p>{done ? `${done} dari ${questOrder.length} cerita selesai.` : questCopy.noKeepsakes}</p></div>
        {done === questOrder.length && <div className="journal-grand"><div><h3>{grandEnding.title}</h3><p>{grandEnding.text}</p></div><button type="button" onClick={() => onSection(grandEnding.station)}>{grandEnding.action}</button></div>}
        {[map, ...mapOrder.filter((id) => id !== map)].map((id) => <JournalChapter key={id} map={id} here={id === map} onGuide={close} onSection={onSection} onTravel={() => onTravel(id)} />)}
        <JournalReset />
      </div>
    </>}
  </Modal>;
}
