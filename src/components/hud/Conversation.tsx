import { people } from "@/data/quests";
import { useConversation } from "@/components/quest-store";
import { nameKey } from "@/components/touch";
import { TalkPanel } from "./TalkPanel";

/** The panel shows a line word by word; screen readers hear the whole line once, from a region that is always there. */
export function Conversation({ paused }: { paused: boolean }) {
  const talk = useConversation();
  const person = talk && people[talk.who];
  const line = talk && nameKey(talk.lines[talk.at]);
  return <>
    <p className="sr-only" aria-live="polite">{talk && person && `${talk.at ? "" : `${person.name}, ${person.role}. `}${line}`}</p>
    {talk && line && <TalkPanel talk={talk} line={line} paused={paused} />}
  </>;
}
