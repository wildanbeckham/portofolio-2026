// What the browser remembers between visits, and the journal that tells the visitor about it.
import assert from "node:assert/strict";
import { sleep } from "./kit.mjs";
import { every, expectStory, goals } from "./stories.mjs";
import { Visitor } from "./visitor.mjs";

const small = { width: 640, height: 480 };
const done = (goal) => ({ status: "done", found: every(goal) });
const complete = Object.fromEntries(Object.entries(goals).map(([id, goal]) => [id, done(goal)]));
const states = ({ quests }) => Object.values(quests).map(({ status, found }) => `${status} ${found}`);

/** A visit from before the browser knew which story was being followed. */
async function pickUp(stage) {
  const visitor = await Visitor.arrive(stage, { ...small, save: { lanterns: { status: "active", found: [0, 2] } } });
  const { goal } = await expectStory(visitor, "lanterns", "active", 2, "2 dari 4 suluh");
  assert.ok(goal, "The arrow points at one of the braziers that are still dark");
  await visitor.follow("lanterns");
  await visitor.use();
  await expectStory(visitor, "lanterns", "active", 3, "3 dari 4 suluh");
  await visitor.reload();
  await expectStory(visitor, "lanterns", "active", 3, "3 dari 4 suluh");
  await visitor.leave();
}
async function openDamaged(stage, save, expected) {
  const visitor = await Visitor.arrive(stage, { ...small, save });
  assert.deepEqual(states(await visitor.look()), expected, `A damaged save is mended: ${save}`);
  await visitor.leave();
}
/** Private windows and full disks: the stories work, they are just not remembered. */
async function playWithout(stage, script) {
  const visitor = await Visitor.arrive(stage, { ...small, script });
  await visitor.accept("wraith");
  await visitor.until("The story starts anyway", ({ quests, tracker }) => quests.wisps.status === "active" && tracker.includes("0 dari 3 arwah"));
  await visitor.press("j");
  await visitor.until("So does the journal", ({ journal }) => journal);
  await visitor.leave();
}

export async function saves(stage) {
  const fresh = Array(8).fill("new 0");
  await Promise.all([
    pickUp(stage),
    ...["{", "null", "[]", "42", '"lanterns"'].map((save) => openDamaged(stage, save, fresh)),
    openDamaged(stage, JSON.stringify({
      lanterns: null, wisps: { status: "ready" }, fishing: { status: "active", found: [0, 0, 7, -1, "1", 2.5] }, delivery: { status: "active", found: [2, 1, 0] },
      wreath: { status: "flying", found: "all" }, horse: { status: "done", found: [] }, song: { status: "active", found: [0, 1, 2] }, hens: { status: "active", found: "none" }, dragon: done(9), tracked: "dragon",
    }), ["new 0", "ready 3", "active 1", "ready 3", "new 0", "done 1", "ready 3", "active 0"]),
    playWithout(stage, () => { Object.defineProperty(window, "localStorage", { get() { throw new DOMException("Denied", "SecurityError"); } }); }),
    playWithout(stage, () => { Storage.prototype.setItem = () => { throw new DOMException("Full", "QuotaExceededError"); }; }),
  ]);
}

export async function journal(stage) {
  const { lanterns, wisps, fishing, delivery } = complete;
  const visitor = await Visitor.arrive(stage, { save: { lanterns, wisps, fishing, delivery, wreath: { status: "active", found: [0, 1] }, horse: { status: "ready", found: [0] } } });
  const { page } = visitor;
  const book = page.locator("dialog.journal");
  const act = (name) => book.getByRole("button", { name, exact: true });
  const isOpen = () => visitor.until("The journal is open", ({ journal, paused }) => journal && paused);
  const isClosed = () => visitor.until("The journal is closed and the game goes on", ({ journal, paused, playing }) => !journal && !paused && playing);
  const entry = (title) => book.locator(".journal-entry", { hasText: title });

  await page.getByRole("button", { name: "Jurnal, 4 dari 8 cerita selesai" }).click();
  await isOpen();
  assert.deepEqual(await book.locator(".journal-entry").evaluateAll((nodes) => nodes.map((node) => node.dataset.status)), ["done", "done", "done", "done", "active", "active", "new", "new"], "This world comes first");
  assert.equal(await book.locator(".journal-ending").count(), 1, "A finished world gets its ending");
  assert.equal(await book.locator(".journal-grand").count(), 0);
  assert.equal(await entry("Bunga untuk Sang Ksatria").locator(".journal-action").count(), 0, "No arrow for a story in the other world");
  for (let i = 0; i < 24; i++) {
    await visitor.press("Tab");
    assert.ok(await book.evaluate((node) => node.contains(document.activeElement)), "Focus stays inside the journal");
  }
  await visitor.press("Escape");
  await isClosed();
  await visitor.press("j");
  await isOpen();
  await visitor.press("j");
  await isClosed();
  await visitor.press("j");
  await isOpen();
  await page.mouse.click(4, 320);
  await isClosed();

  // The way to the other world, and an arrow to whichever story he picks there.
  await visitor.press("j");
  await isOpen();
  await act("Pindah ke sana").click();
  await visitor.settle("meadow");
  await visitor.until("The story underway here takes the lead", ({ journal, tracker, goal }) => !journal && tracker.includes("2 dari 5 bunga") && goal);
  await visitor.press("j");
  await isOpen();
  await entry("Kuda yang Lepas").getByRole("button", { name: "Tunjukkan arah" }).click();
  await isClosed();
  await visitor.until("The arrow points to the other story", ({ tracker, goal }) => tracker.includes("Kembali ke Raka") && goal);
  await visitor.press("j");
  await isOpen();
  await act("Berhenti menunjukkan arah").click();
  await visitor.press("Escape");
  await isClosed();
  await visitor.until("No arrow, no tracker", ({ tracker, goal }) => !tracker && !goal);
  await visitor.press("j");
  await isOpen();
  await entry("Lagu yang Hilang").getByRole("button", { name: "Tunjukkan arah" }).click();
  await isClosed();
  await visitor.until("The arrow also leads to somebody he has not talked to yet", ({ tracker, goal }) => tracker.includes("Temui Damar") && goal);

  // Starting over asks once more, and the first answer under the finger is the harmless one.
  await visitor.press("j");
  await isOpen();
  await act("Ulangi semua cerita").click();
  assert.ok(await act("Batal").evaluate((node) => node === document.activeElement));
  await visitor.press("Enter");
  assert.ok(await act("Ulangi semua cerita").evaluate((node) => node === document.activeElement), "Focus returns to where the question came from");
  assert.equal((await visitor.look()).count, "4/8", "Changing his mind changes nothing");
  await visitor.press("Enter");
  await act("Ya, ulangi").click();
  await book.getByText("Semua cerita kembali ke halaman pertama.").waitFor();
  assert.ok(await book.evaluate((node) => node.contains(document.activeElement)), "Focus is not lost with the question");
  assert.equal(await book.locator('.journal-entry[data-status="new"]').count(), 8);
  await visitor.press("Escape");
  await isClosed();
  await visitor.reload();
  const seen = await visitor.look();
  assert.deepEqual([...new Set(states(seen)), seen.tracker, seen.count, seen.notices.length], ["new 0", "", "0/8", 0], "Starting over survives a reload");
}

/** All of them done: the last page thanks the visitor and shows the way to the contact page. */
export async function ending(stage) {
  const visitor = await Visitor.arrive(stage, { map: "meadow", save: complete });
  const seen = await visitor.look();
  assert.deepEqual([seen.count, seen.tracker, seen.goal, seen.notices.length], ["8/8", "", null, 0], "Old news is not news");
  await visitor.press("j");
  await visitor.until("The journal is open", ({ journal }) => journal);
  const book = visitor.page.locator("dialog.journal");
  assert.equal(await book.locator(".journal-ending").count(), 2);
  await book.locator(".journal-grand button").click();
  await visitor.until("The last page leads to the contact page", ({ section, journal }) => section === "Kontak" && !journal);
  await visitor.press("Escape");
  await visitor.until("Back in the game", ({ section, playing }) => !section && playing);
  // Everybody still has something to say.
  await visitor.meet("bard");
  await visitor.use();
  await visitor.until("He talks", ({ talk }) => talk);
  assert.equal((await visitor.listen()).length, 1);
  await visitor.until("The game goes on", ({ talk, playing }) => !talk && playing);
  await sleep(100);
}
