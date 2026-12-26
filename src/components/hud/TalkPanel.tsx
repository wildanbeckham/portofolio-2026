import { useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { people, questCopy } from "@/data/quests";
import { advance, choose, leaveConversation, type Conversation } from "@/components/quest-store";
import { sound } from "@/components/sound";
import { pressesControl, useGameKeys } from "./keys";
import { SpokenLine } from "./SpokenLine";
import { speak, voices } from "@/components/voice";

const previous = ["arrowleft", "arrowup", "a", "w"];
const following = ["arrowright", "arrowdown", "d", "s"];
/** The answers appear where "Lanjut" was. A press meant for the sentence must not become an answer. */
const settling = 280;

/** Someone is talking to the visitor. E goes on, but first lets them finish the sentence. */
export function TalkPanel({ talk, line, paused }: { talk: Conversation; line: string; paused: boolean }) {
  const reduced = useReducedMotion();
  // Every step of a conversation is a new object, so remembering the last one heard needs no reset.
  const [heard, setHeard] = useState<Conversation | null>(null);
  const [pick, setPick] = useState(0);
  const answers = useRef<(HTMLButtonElement | null)[]>([]);
  const askedAt = useRef(0);
  const person = people[talk.who];
  const { pitch, pace } = voices[talk.who];
  const { words, duration } = useMemo(() => speak(line, pace), [line, pace]);
  const said = !!reduced || heard === talk;
  const asking = said && !!talk.choices && talk.at === talk.lines.length - 1;

  useEffect(() => {
    if (heard === talk) return;
    if (reduced) { sound.play("talk", { pitch }); return; }
    // The cue is a short mumble, so it is played once for every phrase.
    const timers = words.filter(({ opens }) => opens).map(({ at }) => setTimeout(() => sound.play("talk", { pitch }), at));
    timers.push(setTimeout(() => setHeard(talk), duration));
    return () => timers.forEach(clearTimeout);
  }, [talk, heard, words, duration, pitch, reduced]);

  // "Lanjut" makes way for the answers and back; whichever is there now takes the focus.
  useEffect(() => {
    askedAt.current = performance.now();
    if (!paused) answers.current[0]?.focus({ preventScroll: true });
  }, [asking, paused]);

  function answer(yes: boolean) {
    if (performance.now() - askedAt.current > settling) choose(yes);
  }
  function next() {
    if (!said) setHeard(talk);
    else if (asking) answer(pick === 0);
    else advance();
  }
  useGameKeys(!paused, (key, event) => {
    if (key === "escape") leaveConversation();
    // A held key must not race through the lines.
    else if (pressesControl(event)) return event.repeat;
    else if (key === "e" || key === "enter" || key === " ") { if (!event.repeat) next(); }
    else if (asking && previous.includes(key)) answers.current[0]?.focus();
    else if (asking && following.includes(key)) answers.current[1]?.focus();
    // Nobody walks off in the middle of a conversation.
    else return previous.includes(key) || following.includes(key);
    return true;
  });

  return <section className="hud-bubble talk-panel" role="group" aria-label={`Percakapan dengan ${person.name}`}>
    <div className="talk-speaker"><h2>{person.name}</h2><p>{person.role}</p></div>
    <div className="talk-words" onClick={() => setHeard(talk)}><SpokenLine key={`${talk.at} ${line}`} words={words} said={said} /></div>
    <div className="talk-replies">
      {asking && talk.choices
        ? [talk.choices.yes, talk.choices.no].map((reply, index) => <button type="button" key={index} ref={(node) => { answers.current[index] = node; }} data-picked={pick === index} disabled={paused} onFocus={() => setPick(index)} onClick={() => answer(index === 0)}>{reply} <kbd aria-hidden="true">{pick === index ? "E" : index ? "→" : "←"}</kbd></button>)
        : <button type="button" key="next" ref={(node) => { answers.current[0] = node; }} data-picked="true" disabled={paused} onClick={next}>{questCopy.next} <kbd aria-hidden="true">E</kbd></button>}
    </div>
    <button type="button" className="talk-leave" disabled={paused} onClick={leaveConversation}>{questCopy.leave} <kbd aria-hidden="true">Esc</kbd></button>
  </section>;
}
