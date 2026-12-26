import { useEffect, useRef, useState } from "react";
import { questCopy, questOrder } from "@/data/quests";
import { resetQuests, useProgress } from "@/components/quest-store";

/** Starting over asks once more, right where it was asked for. */
export function JournalReset() {
  const progress = useProgress();
  const [step, setStep] = useState<"offer" | "ask" | "done">("offer");
  const offer = useRef<HTMLButtonElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);

  // The focus follows the question, and never lands on the button that erases everything.
  useEffect(() => {
    if (step === "ask") { asked.current = true; keep.current?.focus(); }
    else if (step === "offer" && asked.current) offer.current?.focus();
  }, [step]);
  function startOver() {
    resetQuests();
    setStep("done");
    document.getElementById("journal-title")?.focus();
  }

  const begun = questOrder.some((id) => progress[id].status !== "new");
  if (!begun && step !== "done") return null;
  return <div className="journal-reset">
    {step === "offer" && <button ref={offer} type="button" onClick={() => setStep("ask")}>{questCopy.reset}</button>}
    {step === "ask" && <>
      <p>{questCopy.resetConfirm}</p>
      <div>
        <button type="button" className="journal-action" onClick={startOver}>{questCopy.resetYes}</button>
        <button ref={keep} type="button" className="journal-action" onClick={() => setStep("offer")}>{questCopy.resetNo}</button>
      </div>
    </>}
    <p role="status">{step === "done" && "Semua cerita kembali ke halaman pertama."}</p>
  </div>;
}
