import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useNotices } from "@/components/quest-store";
import { NoticeCard } from "./NoticeCard";

/**
 * Short messages at the top. While `held` nobody can see them, so they all wait. While the visitor is `busy` with a talk or a melody
 * only what was announced waits: word of a small step is old news by then. The region is always there, so screen readers announce what appears in it.
 * Whatever leaves gives up its place at once, so the next message appears right there instead of below it.
 */
export function Notices({ held, busy, onJournal }: { held: boolean; busy: boolean; onJournal: () => void }) {
  const notices = useNotices();
  const reduced = useReducedMotion();
  return <div className="notices" aria-live="polite" aria-relevant="additions">
    <AnimatePresence initial={false} mode="popLayout">
      {notices.map((notice) => <motion.div key={notice.id} layout={!reduced} initial={reduced ? false : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -8, transition: { duration: reduced ? 0 : .12 } }} transition={{ duration: .28, ease: [.22, 1, .36, 1] }}>
        <NoticeCard notice={notice} held={held || (busy && notice.kind !== "item")} onJournal={onJournal} />
      </motion.div>)}
    </AnimatePresence>
  </div>;
}
