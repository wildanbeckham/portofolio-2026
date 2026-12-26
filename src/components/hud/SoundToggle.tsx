import { SpeakerHigh, SpeakerSlash } from "@phosphor-icons/react";
import { useSyncExternalStore } from "react";
import { questCopy } from "@/data/quests";
import { sound } from "@/components/sound";

const subscribe = (listener: () => void) => sound.subscribe(listener);

export function SoundToggle() {
  const on = useSyncExternalStore(subscribe, () => sound.enabled(), () => false);
  return <button type="button" className="icon-button" aria-label={on ? questCopy.soundOff : questCopy.soundOn} onClick={() => sound.setEnabled(!on)}>
    {on ? <SpeakerHigh size={18} /> : <SpeakerSlash size={18} />}
  </button>;
}
