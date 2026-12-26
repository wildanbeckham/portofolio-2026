// A phone and two thumbs: no keyboard, no mouse, and no word about keys on the screen.
import assert from "node:assert/strict";
import { expectStory, hears, isHinted, repeatVerse } from "./stories.mjs";
import { Visitor } from "./visitor.mjs";

const phone = { width: 390, height: 844, touch: true };
async function readsNoKeys(visitor) {
  const text = await visitor.page.evaluate(() => Array.from(document.querySelectorAll(".game-hint, .notices, .talk-panel, .melody-pad, .quest-tracker"), (node) => node.innerText).join("\n"));
  assert.doesNotMatch(text, /\bE\b|\bEsc\b|\bSpace\b|\bWASD\b/, "A phone has no keys to press");
}

async function lightBraziers(stage) {
  const visitor = await Visitor.arrive(stage, { ...phone, save: { lanterns: { status: "active", found: [0, 1] } } });
  const { page } = visitor;
  for (const count of [3, 4]) {
    const { target } = await visitor.follow("lanterns");
    await isHinted(visitor, "Suluh ini padam. Tekan E untuk menyalakannya.");
    await readsNoKeys(visitor);
    await visitor.use();
    await visitor.until("It is lit", (seen) => seen.target !== target);
    await hears(visitor, `${count} dari 4 suluh.`);
  }
  await expectStory(visitor, "lanterns", "ready", 4, "Kembali ke Nyai Lumut");
  assert.equal((await visitor.handIn("witch"))[0], "Nah, sekarang kabutnya tahu diri.");
  await expectStory(visitor, "lanterns", "done", 4);
  await page.locator(".journal-button").tap();
  await visitor.until("A tap opens the journal", ({ journal }) => journal);
  await page.getByRole("button", { name: "Buka Tentang" }).tap();
  await visitor.until("The keepsake opens its section", ({ section, journal }) => section === "Tentang" && !journal);
  await page.getByRole("button", { name: "Tutup modal dan kembali bermain" }).tap();
  await visitor.until("Back in the game", ({ section, paused }) => !section && !paused);
  await visitor.leave();
}

async function playSong(stage) {
  const visitor = await Visitor.arrive(stage, { ...phone, map: "meadow" });
  const { page } = visitor;
  await visitor.meet("bard");
  await isHinted(visitor, "Damar. Tekan E untuk mengobrol.");
  await visitor.use();
  await visitor.until("A tap starts the talk", ({ talk }) => talk?.name === "Damar");
  await visitor.listen();
  await readsNoKeys(visitor);
  await visitor.answer(false);
  await visitor.listen();
  await visitor.until("No means no", ({ talk, quests }) => !talk && quests.song.status === "new");
  await visitor.accept("bard");
  await expectStory(visitor, "song", "active", 0, "Ulangi nada yang dimainkan Damar");
  await visitor.use();
  await visitor.until("The strings come out", ({ melody }) => melody);
  await readsNoKeys(visitor);
  const strum = (note) => page.locator(".melody-strings button").nth(note).tap();
  for (const length of [3, 4, 5]) assert.equal((await repeatVerse(visitor, strum)).length, length);
  await expectStory(visitor, "song", "ready", 3, "Bicara dengan Damar");
  assert.equal((await visitor.handIn("bard"))[0], "Utuh! Laguku utuh lagi!");
  await expectStory(visitor, "song", "done", 3);
  await visitor.leave();
}

/** One thumb walks, the other one jumps and does things. The browser never makes a click of the second one. */
async function bothThumbs(stage) {
  const visitor = await Visitor.arrive(stage, { ...phone, width: 844, height: 390 });
  const { page, finger } = visitor;
  const middle = async (locator) => { const { x, y, width, height } = await locator.boundingBox(); return { x: x + width / 2, y: y + height / 2 }; };
  const walking = { ...await middle(visitor.button("Gerak kanan")), id: 1 };
  const buttons = page.locator(".game-action-buttons button");
  const tapBeside = async (locator) => {
    const second = { ...await middle(locator), id: 2 };
    await finger.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [walking, second] });
    // Whoever is missing now has been lifted. "touchEnd" would lift them all.
    await finger.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [walking] });
  };
  await finger.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [walking] });
  const { x } = await visitor.look();
  await visitor.until("The first thumb walks", (seen) => seen.x > x + .3);
  await tapBeside(buttons.first());
  await visitor.until("The second one jumps", ({ y }) => y > .1);
  const landed = await visitor.until("And he comes down again, still walking", ({ y }) => y === 0);
  await visitor.until("The walk goes on", (seen) => seen.x > landed.x + .2);
  await finger.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await visitor.leave();
}

export const touch = (stage) => Promise.all([lightBraziers(stage), playSong(stage), bothThumbs(stage)]);
