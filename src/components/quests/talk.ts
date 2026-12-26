import { people, questCopy, questOrder, quests, type PersonId, type QuestId } from "@/data/quests";
import { acceptQuest, completeQuest, currentConversation, leaveConversation, questState, startConversation, track, trackedQuest, type Outcome, type QuestStatus } from "@/components/quest-store";
import { sound } from "@/components/sound";
import { nameKey } from "@/components/touch";
import { speak, voices } from "@/components/voice";
import { eyeLevel, type Point, type Resident } from "@/components/world-kit";
import { flat, type Action, type Story, type StoryStage } from "@/components/quests/stage";

const reach = 1.9;
/** Seconds of rest after a talk: one press of E too many must not start it all over. */
const rest = .5;

/** Who says what, and in which order. The panel itself belongs to the HUD. */
export function createTalk({ life, visitor, shot, still, touch }: StoryStage, stories: Story[], { onMet, onThanked }: { onMet: (id: PersonId) => void; onThanked: (who: Resident) => void }) {
  const spoken = new Map<PersonId, number>();
  let partner: Resident | null = null;
  /** The world itself ends the talk: nothing may follow from it. */
  let cut = false;
  let resting = 0;
  /** What is being said right now. Every line is a new object. */
  let line: ReturnType<typeof currentConversation> = null;

  const talkers = life.residents.map((who) => {
    const id = who.id as PersonId;
    const quest: QuestId | undefined = questOrder.find((key) => quests[key].giver === id);
    const action: Action = { target: `person:${id}`, hint: `${people[id].name}. ${questCopy.talkTo}`, run: () => begin(who, id, quest) };
    return { who, quest, action };
  });

  function say(who: PersonId, lines: readonly string[], then: (outcome: Outcome) => void, choices?: { yes: string; no: string }) {
    startConversation({ who, lines, choices }, (outcome) => { if (cut) finish(); else then(outcome); });
    touch();
  }
  function finish() {
    partner?.converse(false);
    partner = null;
    resting = rest;
    visitor.busy(false);
    shot.close("talk");
    if (still()) life.settle(visitor.position);
    touch();
  }
  /** Something new every time, starting over once all of it was told. */
  function smallTalk(who: PersonId, done: QuestId | undefined) {
    const lines: (readonly string[])[] = [...(done ? [[quests[done].after]] : []), ...people[who].talk];
    const turn = spoken.get(who) ?? 0;
    spoken.set(who, turn + 1);
    return lines[turn % lines.length];
  }

  function begin(who: Resident, id: PersonId, quest: QuestId | undefined) {
    partner = who;
    onMet(id);
    who.converse(true);
    visitor.busy(true);
    visitor.face(who.root.position, who.root.position.y + eyeLevel(who));
    shot.open("talk", visitor.position, who.root.position, { height: Math.max(1.85, who.top), facing: who.faces(visitor.position), eyes: who.root.position.y + eyeLevel(who) });
    if (still()) life.settle(visitor.position);
    const status = quest && questState(quest).status;
    if (!quest || status === "done") { say(id, smallTalk(id, quest), finish); return; }
    const { offer, yes, no, accepted, declined, reminder, thanks } = quests[quest];
    if (status === "ready") say(id, thanks, () => {
      finish();
      spoken.set(id, 0);
      completeQuest(quest);
      sound.play("complete");
      who.cheer();
      onThanked(who);
    });
    else if (status === "active") say(id, [reminder], (outcome) => {
      finish();
      if (outcome === "finished") stories.find((story) => story.id === quest)?.begin?.();
    });
    else say(id, offer, (outcome) => {
      if (outcome === "yes") {
        acceptQuest(quest);
        sound.play("accept");
        say(id, [accepted], finish);
      } else if (outcome === "no") {
        if (trackedQuest() === quest) track(null);
        say(id, [declined], finish);
      } else finish();
    }, { yes, no });
  }

  /** Whoever stands closest, if anybody is near enough. With a status, only givers whose story is that far. */
  function closest(wanted?: QuestStatus) {
    if (resting > 0) return null;
    let best: typeof talkers[number] | null = null;
    let nearest = Infinity;
    for (const talker of talkers) {
      if (talker.who.awaited()) continue;
      if (wanted && (!talker.quest || questState(talker.quest).status !== wanted)) continue;
      const { position } = talker.who.root;
      const away = flat(position, visitor.position);
      if (away >= reach) continue;
      // Between two people it is the one he turned to, unless the other one is much closer.
      const distance = away - regard(position);
      if (distance < nearest) { nearest = distance; best = talker; }
    }
    return best;
  }
  /** How directly the visitor looks at something: 1 is straight ahead, -1 behind his back. */
  function regard({ x, z }: Point) {
    const dx = x - visitor.position.x;
    const dz = z - visitor.position.z;
    return (Math.sin(visitor.facing) * dx + Math.cos(visitor.facing) * dz) / (Math.hypot(dx, dz) || 1);
  }

  return {
    partner: () => partner,
    update(dt: number) {
      resting = Math.max(0, resting - dt);
      if (line === currentConversation()) return;
      line = currentConversation();
      if (line) partner?.converse(true, speak(nameKey(line.lines[line.at]), voices[line.who].pace).duration / 1000);
    },
    person: () => closest()?.action ?? null,
    /** Givers who come before a station: any who wait for the visitor, and one with a new story if he turned to them. */
    giver(station?: Point): Action | null {
      const waiting = closest("ready");
      if (waiting || !station) return waiting?.action ?? null;
      const fresh = closest("new");
      return fresh && regard(fresh.who.root.position) > regard(station) ? fresh.action : null;
    },
    /** End it from the world's side: a teleport, or the world going away. */
    close() {
      if (!partner) return;
      cut = true;
      if (currentConversation()) leaveConversation(); else finish();
      cut = false;
    },
  };
}
