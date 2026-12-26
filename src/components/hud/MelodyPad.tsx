import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { people, quests } from "@/data/quests";
import { leaveMelody, playNote, stringTones, useMelody, useProgress } from "@/components/quest-store";
import { useGameKeys } from "./keys";
import { QuestTally } from "./QuestTally";

/** The order is the store's: 0 up, 1 left, 2 down, 3 right. Colour, place and arrow each tell them apart. */
const strings = [
  { name: "Atas", icon: ArrowUp, keys: ["arrowup", "w"] },
  { name: "Kiri", icon: ArrowLeft, keys: ["arrowleft", "a"] },
  { name: "Bawah", icon: ArrowDown, keys: ["arrowdown", "s"] },
  { name: "Kanan", icon: ArrowRight, keys: ["arrowright", "d"] },
];

/** The bard's four strings, laid out around the sound hole the way the arrow keys lie under the hand. */
export function MelodyPad({ paused }: { paused: boolean }) {
  const melody = useMelody();
  const verses = useProgress().song.found.length;
  const pad = useRef<HTMLElement>(null);
  /** The string under the visitor's finger answers at once, before the world has reacted. */
  const [touched, setTouched] = useState<number | null>(null);
  const open = melody !== null;
  const bard = people[quests.song.giver];

  useEffect(() => {
    if (open && !paused) pad.current?.focus({ preventScroll: true });
  }, [open, paused]);
  useEffect(() => {
    if (touched === null) return;
    const timer = setTimeout(() => setTouched(null), 220);
    return () => clearTimeout(timer);
  }, [touched]);

  function play(note: number) {
    if (melody?.phase !== "repeat") return;
    setTouched(note);
    playNote(note);
  }
  useGameKeys(open && !paused, (key, event) => {
    const note = strings.findIndex(({ keys }) => keys.includes(key));
    if (key === "escape") leaveMelody();
    else if (note < 0) return false;
    else if (!event.repeat) play(note);
    return true;
  });

  if (!melody) return null;
  const { phase, lit, step, length, text } = melody;
  return <section ref={pad} className="hud-bubble melody-pad" role="group" aria-label={`Nada dari ${bard.name}`} tabIndex={-1} data-phase={phase}>
    <div className="talk-speaker"><h2>{bard.name}</h2><p>{bard.role}</p></div>
    <div className="melody-words"><p role="status">{text}</p><QuestTally id="song" found={verses} /></div>
    {/* The notes themselves, for those who cannot see them light up. */}
    <p className="sr-only" aria-live="polite">{phase === "listen" && lit !== null && strings[lit].name}</p>
    <div className="melody-strings">
      {strings.map(({ name, icon: Arrow }, note) => <button type="button" key={name} aria-label={`Nada ${name.toLowerCase()}`} aria-disabled={phase !== "repeat"} data-lit={lit === note || touched === note} disabled={paused} style={{ "--string": stringTones[note] } as CSSProperties}
        onPointerDown={() => play(note)}
        // A pointer has already played its note; this is for Enter, Space and assistive technology.
        onClick={(event) => { if (event.detail === 0) play(note); }}><Arrow size={26} weight="bold" /></button>)}
      <span className="melody-steps" role="img" aria-label={`${step} dari ${length} nada`}>{Array.from({ length }, (_, index) => <i key={index} data-on={phase === "right" || index < step} style={{ rotate: `${index / length}turn` }} />)}</span>
    </div>
    <button type="button" className="talk-leave" disabled={paused} onClick={leaveMelody}>Berhenti dulu <kbd aria-hidden="true">Esc</kbd></button>
  </section>;
}
