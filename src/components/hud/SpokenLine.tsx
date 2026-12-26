import type { SpokenWord } from "@/components/voice";

/** Words arrive one by one, as if spoken. The line is laid out in full from the start, so nothing jumps. */
export function SpokenLine({ words, said }: { words: SpokenWord[]; said: boolean }) {
  return <p className="spoken-line" data-said={said} aria-hidden="true">
    {words.map(({ text, at }, index) => <span key={index} style={{ animationDelay: `${at}ms` }}>{text} </span>)}
  </p>;
}
