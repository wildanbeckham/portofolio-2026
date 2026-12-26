import { useSyncExternalStore } from "react";
import { people, questCopy, questOrder, quests, type PersonId, type QuestId } from "@/data/quests";

/**
 * Where the 3D world and the HUD meet. The world reports what happened, the HUD shows it, and
 * neither imports the other. Quest progress survives a reload; everything else is momentary.
 */

// Progress ------------------------------------------------------------------------------------

/** new: not accepted. active: things to find or deliver. ready: go back to the giver. done. */
export type QuestStatus = "new" | "active" | "ready" | "done";
export type QuestState = { readonly status: QuestStatus; readonly found: readonly number[] };
export type Progress = { readonly [id in QuestId]: QuestState };

const storageKey = "quests";
const fresh: QuestState = { status: "new", found: [] };
const untouched = Object.fromEntries(questOrder.map((id) => [id, fresh])) as Progress;

function createValue<T>(initial: T) {
  const listeners = new Set<() => void>();
  let value = initial;
  return {
    get: () => value,
    set(next: T) {
      if (Object.is(next, value)) return;
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}

/** What was saved, next to the story the visitor was following. */
type Save = Partial<Record<QuestId, Partial<QuestState>>> & { tracked?: QuestId };

/** A save may be old, damaged or edited by hand. Whatever does not add up is set right, so no story can get stuck. */
function restore(id: QuestId, saved: Save): QuestState {
  const { status, found } = saved[id] ?? {};
  if (status !== "active" && status !== "ready" && status !== "done") return fresh;
  const all = Array.from({ length: quests[id].goal }, (_, item) => item);
  const items = Array.isArray(found) ? [...new Set(found)].filter((item) => all.includes(item)) : [];
  if (status !== "active") return { status, found: items.length === all.length ? items : all };
  return { status: items.length === all.length && !("deliver" in quests[id]) ? "ready" : status, found: items };
}
function load() {
  let progress = untouched;
  let tracked: QuestId | null = null;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Save | null;
    if (saved && typeof saved === "object") {
      progress = Object.fromEntries(questOrder.map((id) => [id, restore(id, saved)])) as Progress;
      tracked = questOrder.find((id) => id === saved.tracked && progress[id].status !== "done") ?? null;
    }
  } catch { /* Unreadable or blocked: every story starts at its first page. */ }
  return { progress: createValue(progress), tracked: createValue(tracked) };
}

let kept: ReturnType<typeof load> | undefined;
const memory = () => kept ??= load();
function save() {
  const { progress, tracked } = memory();
  try { localStorage.setItem(storageKey, JSON.stringify({ ...progress.get(), tracked: tracked.get() ?? undefined })); } catch { /* Progress then lasts for this visit only. */ }
}
function change(id: QuestId, next: QuestState) {
  const { progress } = memory();
  progress.set({ ...progress.get(), [id]: next });
  save();
}

export const questState = (id: QuestId) => memory().progress.get()[id];
export const onProgress = (listener: () => void) => memory().progress.subscribe(listener);
export function useProgress() {
  return useSyncExternalStore(onProgress, () => memory().progress.get(), () => untouched);
}

/** Everything is found, but it still has to be brought somewhere. */
export function isDelivering(id: QuestId, state = questState(id)) {
  return state.status === "active" && "deliver" in quests[id] && state.found.length >= quests[id].goal;
}
/** The single line that tells the visitor what to do next. */
export function nextStep(id: QuestId, state = questState(id)) {
  const quest = quests[id];
  if (state.status === "new") return `${questCopy.from} ${people[quest.giver].name}`;
  if (state.status === "ready") return quest.turnIn;
  if (isDelivering(id, state) && "deliver" in quest) return quest.deliver;
  return quest.task;
}

export function acceptQuest(id: QuestId) {
  if (questState(id).status !== "new") return;
  change(id, { status: "active", found: [] });
  // What gets cold in his hands comes first.
  if (!gauge.get()) track(id);
  notify({ kind: "started", quest: id });
}
/** Mark one thing as found. The last one makes the quest ready, unless there is a delivery to make. */
export function findItem(id: QuestId, item: number) {
  const { status, found } = questState(id);
  if (status !== "active" || found.includes(item)) return;
  const next = [...found, item];
  change(id, { status: next.length >= quests[id].goal && !("deliver" in quests[id]) ? "ready" : "active", found: next });
}
export function deliverQuest(id: QuestId) {
  if (isDelivering(id)) change(id, { ...questState(id), status: "ready" });
}
export function completeQuest(id: QuestId) {
  if (questState(id).status !== "ready") return;
  change(id, { ...questState(id), status: "done" });
  if (trackedQuest() === id) track(null);
  notify({ kind: "finished", quest: id });
}
/** Start every story over. The world listens to progress and puts its things back. */
export function resetQuests() {
  const { progress, tracked } = memory();
  progress.set(untouched);
  tracked.set(null);
  guide.set(null);
  notices.set([]);
  try { localStorage.removeItem(storageKey); } catch { /* Nothing was stored. */ }
}

// Guidance ------------------------------------------------------------------------------------

/** Whole steps to the tracked goal, or null when there is nothing to point at on this map. */
const guide = createValue<number | null>(null);
export function track(id: QuestId | null) {
  if (trackedQuest() === id) return;
  memory().tracked.set(id);
  save();
}
export const trackedQuest = () => memory().tracked.get();
const onTracked = (listener: () => void) => memory().tracked.subscribe(listener);
export function setGuide(steps: number | null) { guide.set(steps); }

/** Something that runs out while the visitor carries it: for which story, what to call it, how much is left, from 0 to 1, and whether that is little. */
export type Gauge = { readonly quest: QuestId; readonly text: string; readonly left: number; readonly low: boolean };
const gauge = createValue<Gauge | null>(null);
export function setGauge(next: Gauge | null) {
  const now = gauge.get();
  if (next && now && next.text === now.text && next.left === now.left) return;
  gauge.set(next);
}
export function useGauge() { return useSyncExternalStore(gauge.subscribe, gauge.get, () => null); }
export function useTracked() {
  return useSyncExternalStore(onTracked, trackedQuest, () => null);
}
export function useGuide() { return useSyncExternalStore(guide.subscribe, guide.get, () => null); }

// Conversation --------------------------------------------------------------------------------

export type Outcome = "finished" | "yes" | "no" | "left";
export type Conversation = {
  readonly who: PersonId;
  readonly lines: readonly string[];
  readonly at: number;
  /** Two answers offered together with the last line. */
  readonly choices: { readonly yes: string; readonly no: string } | null;
};
const conversation = createValue<Conversation | null>(null);
let settle: ((outcome: Outcome) => void) | undefined;

/** Opens the conversation panel. `onEnd` runs exactly once, after the panel has closed. */
export function startConversation(next: { who: PersonId; lines: readonly string[]; choices?: { yes: string; no: string } }, onEnd?: (outcome: Outcome) => void) {
  endConversation("left");
  settle = onEnd;
  conversation.set({ who: next.who, lines: next.lines, choices: next.choices ?? null, at: 0 });
}
function endConversation(outcome: Outcome) {
  if (!conversation.get()) return;
  const done = settle;
  settle = undefined;
  conversation.set(null);
  done?.(outcome);
}
/** E, Enter or the button: the next line, or the end. Waits for an answer when there is a choice. */
export function advance() {
  const current = conversation.get();
  if (!current) return;
  if (current.at < current.lines.length - 1) conversation.set({ ...current, at: current.at + 1 });
  else if (!current.choices) endConversation("finished");
}
export function choose(yes: boolean) {
  const current = conversation.get();
  if (current?.choices && current.at === current.lines.length - 1) endConversation(yes ? "yes" : "no");
}
export function leaveConversation() { endConversation("left"); }
export const currentConversation = () => conversation.get();
export function useConversation() { return useSyncExternalStore(conversation.subscribe, conversation.get, () => null); }

// The bard's melody ---------------------------------------------------------------------------

/** The four strings, in the air and under the finger: up, left, down, right. */
export const stringTones = ["#e9a915", "#3d97de", "#e2623f", "#a678e0"];
export type Melody = {
  /** listen: the notes are playing. repeat: the visitor's turn. right or wrong: a short reply. */
  readonly phase: "listen" | "repeat" | "right" | "wrong";
  /** Which of the four strings is sounding right now. */
  readonly lit: number | null;
  /** Notes repeated correctly so far, out of `length`. */
  readonly step: number;
  readonly length: number;
  readonly text: string;
};
const melody = createValue<Melody | null>(null);
let strum: ((note: number) => void) | undefined;
let stopMelody: (() => void) | undefined;
/** The world runs the melody: it sets the state and hears each note the visitor plays. */
export function openMelody(state: Melody, handlers: { note: (note: number) => void; leave: () => void }) {
  strum = handlers.note;
  stopMelody = handlers.leave;
  melody.set(state);
}
export function setMelody(state: Partial<Melody>) {
  const current = melody.get();
  if (current) melody.set({ ...current, ...state });
}
export function closeMelody() { strum = stopMelody = undefined; melody.set(null); }
export function playNote(note: number) { if (melody.get()?.phase === "repeat") strum?.(note); }
export function leaveMelody() { stopMelody?.(); }
export const currentMelody = () => melody.get();
export function useMelody() { return useSyncExternalStore(melody.subscribe, melody.get, () => null); }

// Notices -------------------------------------------------------------------------------------

/** item: a small step forward or a line spoken on the spot. */
export type Notice = { readonly id: number; readonly kind: "started" | "finished"; readonly quest: QuestId } | { readonly id: number; readonly kind: "item"; readonly text: string };
type NewNotice = { kind: "started" | "finished"; quest: QuestId } | { kind: "item"; text: string };
const notices = createValue<readonly Notice[]>([]);
let noticeCount = 0;
function withdraw(...kinds: Notice["kind"][]) {
  const left = notices.get().filter(({ kind }) => !kinds.includes(kind));
  if (left.length < notices.get().length) notices.set(left);
}
export function notify(notice: NewNotice) {
  // A small notice replaces whatever was said before it, so quick progress never piles up. What was achieved stays until it is read.
  if (notice.kind === "item") withdraw("started", "item");
  notices.set([...notices.get(), { ...notice, id: ++noticeCount } as Notice].slice(-3));
}
/** The visitor is in the middle of it already: the announcement would only cover the picture. */
export function dropAnnouncement() { withdraw("started"); }
export function dismissNotice(id: number) { notices.set(notices.get().filter((notice) => notice.id !== id)); }
const noNotices: readonly Notice[] = [];
export function useNotices() { return useSyncExternalStore(notices.subscribe, notices.get, () => noNotices); }

/** The world is going away: close whatever it had open. Progress stays. */
export function clearMoment() {
  endConversation("left");
  closeMelody();
  guide.set(null);
  gauge.set(null);
  notices.set([]);
}
