// A phone and two thumbs: no keyboard, no mouse, and no word about keys on the screen.
import assert from "node:assert/strict";
import { expectStory, hears, isHinted, repeatVerse } from "./stories.mjs";
import { Visitor } from "./visitor.mjs";
import { sleep } from "./kit.mjs";

const phone = { width: 390, height: 844, touch: true };
const middle = async (locator) => { const { x, y, width, height } = await locator.boundingBox(); return { x: x + width / 2, y: y + height / 2 }; };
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

/** One thumb walks or rests on the stick, the other hand does everything else. */
async function bothThumbs(stage) {
  const visitor = await Visitor.arrive(stage, { ...phone, width: 844, height: 390 });
  const { page } = visitor;
  const { x: ringX, y: ringY, rim } = await visitor.stick();
  const walking = { x: ringX + rim * .8, y: ringY, id: 1 };
  const buttons = page.locator(".game-action-buttons button");
  const tapBeside = async (locator) => {
    const second = { ...await middle(locator), id: 2 };
    // All of it at once, or a busy machine would make a long press of it.
    await Promise.all([
      visitor.touch("touchStart", walking, second),
      // No thumb lies quite still.
      visitor.touch("touchMove", { ...walking, y: walking.y + 1 }, second),
      // Only the finger named here is lifted. Without a name it would be both.
      visitor.touch("touchEnd", second),
    ]);
  };
  await visitor.touch("touchStart", walking);
  const { x } = await visitor.look();
  await visitor.until("The first thumb walks", (seen) => seen.x > x + .3);
  await tapBeside(buttons.first());
  await visitor.until("The second one jumps", ({ y }) => y > .1);
  const landed = await visitor.until("And he comes down again, still walking", ({ y }) => y === 0);
  await visitor.until("The walk goes on", (seen) => seen.x > landed.x + .2);
  await visitor.touch("touchEnd");

  // The thumb stays where it is while somebody talks, and what the other hand taps counts, once each time.
  await visitor.meet("golem");
  Object.assign(walking, { x: ringX, y: ringY });
  await visitor.touch("touchStart", walking);
  await tapBeside(buttons.last());
  const { talk } = await visitor.until("The other hand starts a talk", ({ talk }) => talk);
  assert.equal(talk.line, "Gempal jalan... pelan.", "One tap does one thing");
  // The sentence ends by itself. Only the next one shows that the tap counted.
  await visitor.until("He has said it", ({ talk }) => talk?.said);
  await tapBeside(page.locator(".talk-replies button").first());
  const talking = await visitor.until("The tap goes on with it", ({ talk }) => talk?.line === "Tapi Gempal selalu sampai.");
  await tapBeside(page.locator(".talk-leave"));
  await visitor.until("And ends it", (seen) => !seen.talk);
  await visitor.never("A thumb at rest leaves him where he stood, face to face", (seen) => Math.hypot(seen.x - talking.x, seen.z - talking.z) > .05 || Math.cos(seen.turn - talking.turn) < .95, 500);
  // Lifted during a talk and put back where the stick was, the thumb lies on the panel. The other hand counts all the same.
  await tapBeside(buttons.last());
  await visitor.until("They talk once more", ({ talk }) => talk);
  await visitor.touch("touchEnd");
  await visitor.touch("touchStart", walking);
  await sleep(700);
  await tapBeside(page.locator(".talk-leave"));
  await visitor.until("And that ends as well", (seen) => !seen.talk);
  await visitor.touch("touchEnd");
  await visitor.touch("touchStart", walking);
  await tapBeside(visitor.button("Nyalakan suara"));
  await visitor.button("Matikan suara").waitFor({ timeout: 5000 });
  await tapBeside(visitor.menu("Proyek"));
  await visitor.until("And opens a section", ({ section }) => section === "Proyek");
  await tapBeside(visitor.button("Tutup modal dan kembali bermain"));
  await visitor.until("And closes it", ({ section, paused }) => !section && !paused);
  await visitor.touch("touchEnd");

  // To the statue, and in the middle of the last step the other thumb asks for it.
  await page.getByRole("button", { name: "Kembali ke titik awal" }).tap();
  Object.assign(walking, { x: ringX, y: ringY - rim * .8 });
  await visitor.touch("touchStart", walking);
  await visitor.until("The statue is in reach", ({ target }) => target === "station:0");
  await tapBeside(buttons.last());
  await visitor.until("The second thumb opens the section", ({ section }) => section === "Tentang");
  await visitor.touch("touchEnd");
  await visitor.leave();
}

/** A hand that rests on the screen, and two fingers that are about to make the page larger, press nothing. */
async function rests(stage) {
  const visitor = await Visitor.arrive(stage, phone);
  const { page } = visitor;
  const thumb = { ...await visitor.stick(), id: 1 };
  const hand = { ...await middle(visitor.menu("Kontak")), id: 2 };
  await visitor.touch("touchStart", thumb);
  await visitor.touch("touchStart", thumb, hand);
  await sleep(800);
  await visitor.touch("touchEnd", hand);
  await visitor.never("A hand that lay on a word opens nothing", ({ section }) => section);
  await visitor.touch("touchEnd");

  await visitor.menu("Proyek").tap();
  await visitor.until("A tap does", ({ section }) => section === "Proyek");
  // The picture leads to another website, where nobody goes now.
  await page.evaluate(() => { window.clicks = 0; document.addEventListener("click", (event) => { window.clicks++; event.preventDefault(); }, true); });
  const picture = page.locator(".project-preview");
  await picture.scrollIntoViewIfNeeded();
  Object.assign(thumb, await middle(picture));
  const finger = (far) => ({ x: thumb.x + 50 + far, y: thumb.y - 40, id: 2 });
  await visitor.touch("touchStart", thumb);
  await visitor.touch("touchStart", thumb, finger(0));
  await visitor.touch("touchMove", thumb, finger(20));
  await visitor.touch("touchEnd", finger(20));
  await visitor.touch("touchEnd");
  await sleep(300);
  assert.equal(await page.evaluate(() => window.clicks), 0, "Two fingers on the page press nothing they lie on");
  await visitor.leave();
}

/** The stick: he walks the way the thumb leans, the faster the further it leans, and stands still when it lets go. */
async function leans(stage) {
  const visitor = await Visitor.arrive(stage, phone);
  const { page } = visitor;
  const { x, y, rim } = await visitor.stick();
  /** Where the thumb is when it leans this way on the screen (0 is right, 90 is down), so many times the way to the rim. */
  const spot = (degrees, far) => ({ x: x + Math.cos(degrees * Math.PI / 180) * rim * far, y: y + Math.sin(degrees * Math.PI / 180) * rim * far });
  const knob = () => page.locator(".game-stick").getAttribute("data-held");
  const home = async () => { await visitor.touch("touchEnd"); await page.getByRole("button", { name: "Kembali ke titik awal" }).tap(); await sleep(200); };
  /** So much time passes in the game. */
  const pass = async (seconds) => { const { time } = await visitor.look(); return visitor.until("Time goes by", (seen) => seen.time > time + seconds); };
  const lean = async (degrees, far) => { await visitor.touch("touchStart", { x, y }); await visitor.touch("touchMove", spot(degrees, far)); };
  /** How he walks a moment after the thumb has leaned over: which way on the screen, and how far in a second. */
  async function walk(degrees, far) {
    await lean(degrees, far);
    const from = await pass(.4);
    const to = await pass(.15);
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    await home();
    return { way: Math.atan2(dx * .41 + dz * .91, dx * .91 - dz * .41) * 180 / Math.PI, pace: Math.hypot(dx, dz) / (to.time - from.time) };
  }
  const apart = (a, b) => Math.abs((a - b + 540) % 360 - 180);
  for (const degrees of [0, 25, 90, 160, 180]) {
    const { way, pace } = await walk(degrees, .8);
    assert.ok(apart(way, degrees) < 8, `The thumb leans to ${degrees} and he walks to ${Math.round(way)}`);
    assert.ok(pace > 3.8, `Near the rim he runs: ${pace.toFixed(2)}`);
  }
  const { pace: stroll } = await walk(0, .16);
  assert.ok(stroll > .8 && stroll < 2.4, `A little is a stroll: ${stroll.toFixed(2)}`);
  assert.ok((await walk(0, 3)).pace > 3.8, "The thumb may slide far beyond the ring");

  // On its way back to the middle a thumb slips a little too far. It wants him to stand, not to turn round.
  await lean(0, .8);
  const { turn } = await pass(.4);
  for (const far of [.4, 0, -.17, 0]) await visitor.touch("touchMove", spot(0, far));
  await visitor.touch("touchMove", spot(0, -.17));
  assert.ok(Math.abs((await pass(.3)).turn - turn) < .1, "Back in the middle he still looks where he ran");
  await home();
  // Nor does it ever lie still. Running to and fro he stays on his line all the same.
  const line = await visitor.look();
  await visitor.touch("touchStart", { x, y });
  for (const degrees of Array(4).fill([-1, 0, 181, 180]).flat()) { await visitor.touch("touchMove", spot(degrees, .8)); await pass(.22); }
  const after = await visitor.look();
  assert.ok(Math.cos(after.turn - turn) < -.9, "With the thumb on the other side he looks back");
  const aside = (after.x - line.x) * .41 + (after.z - line.z) * .91;
  assert.ok(Math.abs(aside) < .5, `Running to and fro he stays on his line: ${aside.toFixed(2)}`);
  await home();

  // Nor does it have to hit the ring at all.
  const start = await visitor.look();
  await visitor.touch("touchStart", spot(135, 1.3));
  await visitor.until("A thumb beside the ring steers as well", (seen) => seen.x < start.x - .3);
  await home();

  // In the very middle he stands. Letting go, or a touch the system takes away, stops him.
  const rest = await visitor.look();
  await visitor.touch("touchStart", { x: x + 3, y: y - 2 });
  await visitor.never("Resting on the middle is no walk", (seen) => Math.hypot(seen.x - rest.x, seen.z - rest.z) > .01, 300);
  assert.equal(await knob(), "true");
  for (const end of ["touchEnd", "touchCancel"]) {
    await visitor.touch("touchMove", spot(0, .8));
    const from = await visitor.look();
    await visitor.until("He sets off", (seen) => Math.hypot(seen.x - from.x, seen.z - from.z) > .3);
    await visitor.touch(end);
    await sleep(300);
    assert.equal(await knob(), "false", "The knob is back in the middle");
    const stood = await visitor.look();
    await visitor.never(`He stands still after a ${end}`, (seen) => seen.x !== stood.x || seen.z !== stood.z, 300);
    await visitor.touch("touchStart", { x, y });
  }

  // A thumb that lets go while it still moves would throw a page, and the browser would take the next tap for the hand that stops it.
  // Unlike the two buttons beside the stick, the one for a break needs that tap.
  const flick = async (held) => {
    await visitor.touch("touchMove", spot(150, .9));
    await sleep(60);
    assert.equal(await knob(), held, "The knob leans with the thumb, but not during a break");
    // A thumb that has rested throws nothing. Once more, and now it lets go at once.
    await visitor.touch("touchEnd");
    await lean(150, .9);
    await visitor.touch("touchEnd");
    await sleep(60);
  };
  for (let round = 0; round < 3; round++) {
    await flick("true");
    await visitor.button("Jeda game").tap();
    await visitor.until("The tap after a flick counts", ({ paused }) => paused);
    await visitor.touch("touchStart", { x, y });
    await flick("false");
    await visitor.button("Lanjutkan game").tap();
    await visitor.until("During a break as well", ({ paused }) => !paused);
    await visitor.touch("touchStart", { x, y });
  }

  // What stops the game stops him too, although the thumb is still there.
  await visitor.touch("touchMove", spot(0, .8));
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await sleep(100);
  const blurred = await visitor.look();
  await visitor.never("Nobody walks while the page has no focus", (seen) => seen.x !== blurred.x || seen.z !== blurred.z, 300);
  await visitor.touch("touchEnd");
  await visitor.leave();
}

/** Behind somebody who walks more slowly he goes at her pace. By fits and starts, every step would throw his body forward. */
async function follows(stage) {
  const visitor = await Visitor.arrive(stage, phone);
  const { x, y, rim } = await visitor.stick();
  await visitor.page.evaluate(() => {
    window.paces = [];
    const { dataset } = document.querySelector(".game-viewport");
    let last;
    (function note() {
      const [x, z] = [dataset.playerX, dataset.playerZ].map(Number);
      const [herX, herZ] = JSON.parse(dataset.people).wraith;
      if (last && window.timeSeen > last.time && Math.hypot(herX - x, herZ - z) < 1.8) window.paces.push(Math.hypot(x - last.x, z - last.z) / (window.timeSeen - last.time));
      last = { x, z, time: window.timeSeen };
      requestAnimationFrame(note);
    })();
  });
  await visitor.touch("touchStart", { x, y });
  const { time } = await visitor.look();
  for (let seen; (seen = await visitor.look()).time < time + 8;) {
    const [dx, dz] = [seen.people.wraith[0] - seen.x, seen.people.wraith[1] - seen.z];
    const way = Math.atan2(dx * .41 + dz * .91, dx * .91 - dz * .41);
    await visitor.touch("touchMove", { x: x + Math.cos(way) * rim * .8, y: y + Math.sin(way) * rim * .8 });
  }
  await visitor.touch("touchEnd");
  const paces = await visitor.page.evaluate(() => window.paces);
  const jumps = paces.filter((pace, index) => index && Math.abs(pace - paces[index - 1]) > 2.7).length;
  assert.ok(paces.length > 60, `He was at her heels: ${paces.length} pictures`);
  // A machine that stutters makes some of its own.
  assert.ok(jumps < paces.length * .15, `He follows at an even pace, which jumped ${jumps} times in ${paces.length} pictures`);
  await visitor.leave();
}

export const touch = (stage) => Promise.all([lightBraziers(stage), playSong(stage), bothThumbs(stage), rests(stage), leans(stage), follows(stage)]);
