import { useEffect, useRef, useState } from "react";
import { mapInfo } from "@/data/maps";
import { endings, grandEnding, questCopy, questOrder, quests, type QuestId } from "@/data/quests";
import { dismissNotice, questState, type Notice } from "@/components/quest-store";
import { QuestIcon } from "./QuestIcon";

/** Reading time in ms, plus a moment to notice that something appeared. */
const readingTime = (text: string) => 2200 + text.length * 55;

/** The last story of a world, and the very last one, are announced by the title they earn. */
function finishing(quest: QuestId) {
  const { map, title } = quests[quest];
  const waiting = questOrder.filter((id) => questState(id).status !== "done");
  if (!waiting.length) return { label: "Semua cerita selesai", title: grandEnding.title };
  if (waiting.every((id) => quests[id].map !== map)) return { label: `Semua cerita ${mapInfo[map].name} selesai`, title: endings[map].title };
  return { label: questCopy.finished, title };
}

/** One notice. Its time stands still while the pointer or the focus rests on it, or while a dialog covers it. */
export function NoticeCard({ notice, held, onJournal }: { notice: Notice; held: boolean; onJournal: () => void }) {
  const [resting, setResting] = useState(false);
  const finished = notice.kind === "finished";
  // Settled once: later progress must not rewrite what was announced.
  const [{ label, title: text }] = useState(() => notice.kind === "item" ? { label: "", title: notice.text } : finished ? finishing(notice.quest) : { label: questCopy.started, title: quests[notice.quest].title });
  const left = useRef(readingTime(text) + (finished ? 2500 : 0));
  const waiting = held || resting;

  useEffect(() => {
    if (waiting) return;
    const since = performance.now();
    const timer = setTimeout(() => dismissNotice(notice.id), left.current);
    return () => { clearTimeout(timer); left.current = Math.max(left.current - (performance.now() - since), 1200); };
  }, [notice.id, waiting]);

  return <div className="notice" data-kind={notice.kind} onPointerEnter={() => setResting(true)} onPointerLeave={() => setResting(false)} onFocus={() => setResting(true)} onBlur={() => setResting(false)}>
    {notice.kind === "item" ? <p>{text}</p> : <>
      <QuestIcon id={notice.quest} size={24} weight={finished ? "fill" : "regular"} />
      <p><span>{label}</span><strong>{text}</strong></p>
      {finished && <button type="button" onClick={onJournal}>Buka jurnal</button>}
    </>}
  </div>;
}
