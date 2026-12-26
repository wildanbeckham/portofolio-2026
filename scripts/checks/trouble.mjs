// Everything a visitor should not do in the middle of a story, and does anyway.
import assert from "node:assert/strict";
import { sleep } from "./kit.mjs";
import { every, expectStory, goals, isHinted } from "./stories.mjs";
import { Visitor } from "./visitor.mjs";

const sections = ["Tentang", "Keahlian", "Proyek", "Kontak"];
/** Every state a story can be in, and what the visitor carries or leads along then. */
const situations = {
  new: () => ({ status: "new", found: [] }),
  begun: () => ({ status: "active", found: [] }),
  halfway: (goal) => ({ status: "active", found: every(Math.max(1, goal - 1)) }),
  delivering: (goal) => ({ status: "active", found: every(goal) }),
  ready: (goal) => ({ status: "ready", found: every(goal) }),
  done: (goal) => ({ status: "done", found: every(goal) }),
};

/** The portfolio comes first: whatever the stories are up to, all four sections open from the menu and in the world. */
export const freedom = (map) => (stage) => Promise.all(Object.entries(situations).map(async ([name, make]) => {
  const save = Object.fromEntries(Object.entries(goals).map(([id, goal]) => [id, make(goal)]));
  const visitor = await Visitor.arrive(stage, { map, width: 640, height: 480, save });
  const opens = (label, how) => visitor.until(`${label} opens ${how} with every story ${name}`, ({ section }) => section === label);
  const back = async () => { await visitor.press("Escape"); await visitor.until("Back in the game", ({ section, playing, paused }) => !section && playing && !paused); };
  for (const [index, label] of sections.entries()) {
    await visitor.menu(label).click();
    await opens(label, "from the menu");
    await back();
    if (index === 1 || index === 2) {
      await visitor.hold(["w"]);
      await opens(label, "on foot").finally(() => visitor.hold([]));
    } else {
      // Something a story wants done right here goes first. After that E means the station again.
      const { target } = await visitor.until("E does something here", ({ target }) => target);
      if (target !== `station:${index}`) {
        await visitor.use();
        const { talk } = await visitor.until("It happens", (seen) => seen.target !== target);
        if (talk) await visitor.press("Escape");
        const guide = map === "swamp" ? { x: 12.5, z: 7.5 } : { x: 14.6, z: 8.4 };
        await visitor.reach(index ? guide : { x: 0, z: 0 }, (target) => target === `station:${index}`);
      }
      await visitor.use();
      await opens(label, "with E");
    }
    await back();
  }
  await visitor.leave();
}));

/** Nobody is stuck: the game goes on and the keys walk him somewhere else. */
async function walksAgain(visitor) {
  await visitor.until("Nothing holds him any more", ({ talk, melody, talking, section, paused, playing }) => !talk && !melody && !talking && !section && !paused && playing);
  const { x, z } = await visitor.look();
  for (const key of ["s", "d", "a", "w"]) {
    await visitor.hold([key]);
    await sleep(220);
    await visitor.hold([]);
    const seen = await visitor.look();
    if (Math.hypot(seen.x - x, seen.z - z) > .3) return;
  }
  assert.fail(`He cannot walk away from ${x},${z}`);
}
/** The panel stays clear of the edges, the header and the way to the portfolio. */
async function fits(visitor, width, height) {
  await visitor.page.setViewportSize({ width, height });
  await sleep(350);
  const box = await visitor.page.evaluate(() => {
    const rect = (selector) => { const { left, top, right, bottom } = document.querySelector(selector).getBoundingClientRect(); return { left, top, right, bottom }; };
    return { panel: rect(".hud-bubble"), menu: rect(".world-shortcuts"), tools: rect(".world-tools"), scrolls: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight };
  });
  const about = `${width}x${height}: ${JSON.stringify(box)}`;
  assert.ok(box.panel.left >= 0 && box.panel.right <= width && box.panel.top > box.tools.bottom && box.panel.bottom <= box.menu.top, `The panel has its own place at ${about}`);
  assert.ok(box.menu.bottom <= height && !box.scrolls, `The menu stays in view at ${about}`);
}
const sizes = [[320, 740], [390, 844], [768, 900], [1024, 768], [844, 390], [960, 640]];
/** The graphics card takes the picture away. Often the browser brings it back a moment later. */
const loseContext = (page, back = false) => page.evaluate((back) => {
  const context = document.querySelector(".game-viewport canvas").getContext("webgl2").getExtension("WEBGL_lose_context");
  context.loseContext();
  if (back) setTimeout(() => context.restoreContext(), 200);
}, back);

export async function interrupted(stage) {
  const visitor = await Visitor.arrive(stage);
  const { page } = visitor;
  const greet = async () => { await visitor.meet("wraith"); await visitor.use(); return visitor.until("Sela talks", ({ talk }) => talk?.name === "Sela"); };
  const goesOn = async () => { const { talk } = await visitor.look(); await visitor.use(); await visitor.until("The talk goes on", (seen) => seen.talk && (seen.talk.line !== talk.line || seen.talk.said !== talk.said)); };

  await greet();
  for (const [width, height] of sizes) await fits(visitor, width, height);
  await goesOn();
  await page.getByRole("button", { name: "Aktifkan dark mode" }).click();
  await goesOn();

  // The journal and a pause hold the talk. It neither runs on behind them nor gets lost.
  await visitor.press("j");
  assert.ok(!(await visitor.look()).journal, "J belongs to the game, and the game waits");
  await page.locator(".journal-button").click();
  await visitor.until("The journal covers the talk", ({ journal, talk }) => journal && talk);
  await visitor.press("Escape");
  await visitor.until("Escape closes the journal and nothing else", ({ journal, talk, paused }) => !journal && talk && !paused);
  await visitor.button("Jeda game").click();
  const held = await visitor.until("The talk is paused", ({ paused, talk }) => paused && talk);
  await visitor.press("e");
  await sleep(200);
  assert.deepEqual((await visitor.look()).talk, held.talk, "Nothing is answered behind a paused game");
  await visitor.press("Escape");
  await visitor.until("Escape ends the pause first", ({ paused, talk }) => !paused && talk);
  await visitor.press("Escape");
  await walksAgain(visitor);

  // The portfolio comes first.
  await greet();
  await page.evaluate(() => { location.hash = "#work"; });
  await visitor.until("A link opens its section and ends the talk", ({ section, talk }) => section === "Proyek" && !talk);
  await page.goBack();
  await walksAgain(visitor);
  await greet();
  await visitor.menu("Keahlian").click();
  await visitor.until("So does a shortcut", ({ section, talk }) => section === "Keahlian" && !talk);
  await visitor.press("Escape");
  await visitor.until("Back in the game", ({ section }) => !section);
  await visitor.button("Kembali ke titik awal").click();
  await greet();
  await visitor.button("Kembali ke titik awal").click();
  await visitor.until("Being put somewhere else ends the talk", ({ talk, talking }) => !talk && !talking);

  // Hammering E reads on and says yes, but never skips the question before anyone can read it.
  await greet();
  for (const end = Date.now() + 2600; Date.now() < end; await sleep(70)) await visitor.press("e");
  await visitor.until("The story has begun", ({ quests }) => quests.wisps.status === "active");
  if ((await visitor.look()).talk) await visitor.press("Escape");
  await walksAgain(visitor);

  await greet();
  await visitor.button("Pindah ke map Padang Ksatria").click();
  await visitor.settle("meadow");
  await walksAgain(visitor);
  await visitor.meet("bard");
  await visitor.use();
  await visitor.until("Damar talks", ({ talk }) => talk?.name === "Damar");
  await loseContext(page);
  await visitor.until("Without a picture nobody talks", ({ status, talk }) => status === "error" && !talk);
  await visitor.menu("Kontak").click();
  await visitor.until("The portfolio is still there", ({ section }) => section === "Kontak");
  await visitor.press("Escape");
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await visitor.settle("meadow");
  await visitor.page.locator(".game-viewport").focus();
  await walksAgain(visitor);
  assert.equal((await visitor.look()).quests.wisps.status, "active", "The stories know where they were");

  // The same behind an open section, and this time the browser brings the picture back.
  await visitor.menu("Proyek").click();
  await visitor.until("A section covers the world", ({ section }) => section === "Proyek");
  await loseContext(page, true);
  await visitor.until("The picture is gone", ({ status }) => status === "error");
  await sleep(600);
  await visitor.press("Escape");
  await visitor.until("The section closes all the same", ({ section }) => !section);
  await visitor.menu("Keahlian").click();
  await visitor.until("The menu works without the world", ({ section }) => section === "Keahlian");
  await visitor.press("Escape");
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await visitor.settle("meadow");
  await visitor.menu("Tentang").click();
  await visitor.until("And every other one opens", ({ section }) => section === "Tentang");
  await visitor.press("Escape");
  await walksAgain(visitor);
}

/** The same for the two small games: a melody and a line in the water. */
export async function halfway(stage) {
  const melody = async () => {
    const visitor = await Visitor.arrive(stage, { map: "meadow", save: { song: { status: "active", found: [0] } } });
    const { page } = visitor;
    const listen = async () => {
      await visitor.meet("bard");
      await visitor.use();
      await visitor.until("Damar talks", ({ talk }) => talk);
      await visitor.listen();
      await visitor.until("And plays", ({ melody }) => melody?.phase === "listen");
    };
    await listen();
    for (const [width, height] of sizes) await fits(visitor, width, height);
    await visitor.button("Jeda game").click();
    await visitor.until("Paused", ({ paused }) => paused);
    await sleep(3200);
    assert.equal((await visitor.look()).melody.phase, "listen", "The verse waits as well");
    await visitor.press("Escape");
    await visitor.until("His turn comes after the pause", ({ melody, paused }) => !paused && melody?.phase === "repeat", 12000);
    // Every key at once: wrong notes only ever start the verse again.
    for (const key of ["e", " ", "Enter", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight", "w", "a", "s", "d", "j"]) await visitor.press(key);
    const seen = await visitor.look();
    assert.ok(seen.melody && !seen.journal && !seen.paused && seen.quests.song.found === 1, "Hammering keys breaks nothing");
    await visitor.button("Kembali ke titik awal").click();
    await visitor.until("Being put somewhere else ends the melody", ({ melody, talking }) => !melody && !talking);
    await listen();
    await visitor.button("Pindah ke map Hutan Rawa").click();
    await visitor.settle("swamp");
    await walksAgain(visitor);
    await visitor.button("Pindah ke map Padang Ksatria").click();
    await visitor.settle("meadow");
    await listen();
    await loseContext(page);
    await visitor.until("Without a picture there is no melody", ({ status, melody }) => status === "error" && !melody);
    await visitor.leave();
  };
  const fishing = async () => {
    const visitor = await Visitor.arrive(stage, { save: { fishing: { status: "active", found: [0] } } });
    const cast = async () => {
      await visitor.meet("fisherman");
      await visitor.use();
      await visitor.until("He talks", ({ talk }) => talk);
      await visitor.listen();
      await visitor.until("The reminder leads straight on to fishing", ({ bobber }) => bobber === "waiting", 12000);
    };
    await cast();
    // Leaving the window is a pause too.
    await visitor.until("Something bites", ({ bobber }) => bobber === "bite", 12000);
    await visitor.page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await sleep(2500);
    assert.equal((await visitor.look()).bobber, "bite", "The fish waits until he looks again");
    await visitor.page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await visitor.use();
    await expectStory(visitor, "fishing", "active", 2, "2 dari 3 tangkapan");
    await isHinted(visitor, "Tekan E untuk melempar kail.");
    await visitor.use();
    await visitor.until("The line is out", ({ bobber }) => bobber === "waiting");
    await visitor.menu("Proyek").click();
    await visitor.until("A shortcut works with the line out", ({ section }) => section === "Proyek");
    await visitor.press("Escape");
    await visitor.until("The line is in again", ({ bobber, section }) => bobber === "idle" && !section);
    await visitor.button("Pindah ke map Padang Ksatria").click();
    await visitor.settle("meadow");
    await visitor.until("The other world has its own stories", ({ tracker }) => !tracker);
    await visitor.button("Pindah ke map Hutan Rawa").click();
    await visitor.settle("swamp");
    await expectStory(visitor, "fishing", "active", 2, "2 dari 3 tangkapan");
    await cast();
    await visitor.leave();
  };
  await Promise.all([melody(), fishing()]);
}

/** And for what he carries: a bowl in his hand, a hen on his head. They come along wherever he is put, and wait where they were if he leaves the world. */
export async function carrying(stage) {
  const through = async (visitor, still) => {
    await visitor.menu("Kontak").click();
    await visitor.until("A shortcut works with his hands full", ({ section }) => section === "Kontak");
    await visitor.press("Escape");
    await visitor.until("And nothing is lost", (seen) => !seen.section && seen.playing && still(seen));
    await visitor.button("Kembali ke titik awal").click();
    await sleep(300);
    await visitor.until("Nor by being put somewhere else", still);
  };
  const bowl = async () => {
    // Another story leads the way, until he takes something that will not wait.
    const visitor = await Visitor.arrive(stage, { save: { delivery: { status: "active", found: [0] }, lanterns: { status: "active", found: [] }, tracked: "lanterns" } });
    const take = async () => {
      await visitor.reach(({ people: { "bakso-seller": [x, z] } }) => ({ x, z }), (target) => target === "quest:delivery:take:1");
      await visitor.use();
      await visitor.until("The bowl is in his hand", ({ gauge }) => gauge === "Masih panas");
    };
    await visitor.until("The arrow belongs to the other story", ({ tracker }) => tracker.includes("0 dari 4 suluh"));
    await take();
    await visitor.until("The arrow leads to whoever is hungry", ({ goal, people: { "plague-doctor": [x, z] } }) => goal && Math.hypot(goal.x - x, goal.z - z) < 1);
    await through(visitor, ({ gauge }) => gauge);
    const showTheWay = async (story) => {
      await visitor.page.locator(".journal-button").click();
      await visitor.page.locator(".journal-entry", { hasText: story }).getByRole("button", { name: "Tunjukkan arah" }).click();
      if ((await visitor.look()).journal) await visitor.press("Escape");
    };
    await showTheWay("Suluh yang Padam");
    await visitor.until("The heat belongs to the soup, not to the torches", ({ journal, tracker, gauge }) => !journal && tracker.includes("0 dari 4 suluh") && !gauge);
    await showTheWay("Bakso Pesan Antar");
    await visitor.until("It is still in his hand", ({ journal, gauge }) => !journal && gauge);
    await visitor.button("Pindah ke map Padang Ksatria").click();
    await visitor.settle("meadow");
    await visitor.until("Nobody carries soup into another world", ({ gauge, tracker }) => !gauge && !tracker);
    await visitor.button("Pindah ke map Hutan Rawa").click();
    await visitor.settle("swamp");
    await expectStory(visitor, "delivery", "active", 1, "1 dari 3 pesanan");
    await take();
    await visitor.leave();
  };
  const hen = async () => {
    const visitor = await Visitor.arrive(stage, { map: "meadow", reduced: true, save: { hens: { status: "active", found: [0, 1] } } });
    const grab = async () => {
      const { target } = await visitor.follow("hens");
      assert.equal(target, "quest:hens:2", "Two are home, one is not");
      await visitor.use();
      await visitor.until("She sits on his head, and the arrow points home", (seen) => !seen.target.startsWith("quest:hens") && seen.goal && Math.hypot(seen.goal.x - 19.5, seen.goal.z - 9.1) < 1);
    };
    await grab();
    await through(visitor, ({ goal }) => goal && Math.hypot(goal.x - 19.5, goal.z - 9.1) < 1);
    await visitor.button("Pindah ke map Hutan Rawa").click();
    await visitor.settle("swamp");
    await visitor.button("Pindah ke map Padang Ksatria").click();
    await visitor.settle("meadow");
    await expectStory(visitor, "hens", "active", 2, "2 dari 3 ayam");
    await grab();
    await visitor.walk(({ goal, x, z }) => goal ?? { x, z }, { until: ({ quests }) => quests.hens.status === "ready" });
    await visitor.leave();
  };
  await Promise.all([bowl(), hen()]);
}

/** Runs in the page, first of all: one download never ends, two fail for good, and one gets through with the second try. */
function onABadLine() {
  const { fetch } = window;
  const asked = window.asked = {};
  window.fetch = (url, options) => {
    const [, who] = /people\/(.+)\.clay/.exec(url) ?? [];
    asked[who] = (asked[who] ?? 0) + 1;
    if (who === "wraith") return new Promise((_, fail) => { options.signal.addEventListener("abort", () => fail(options.signal.reason)); });
    if (who === "fisherman" || who === "ferryman" || (who === "traveler" && asked[who] === 1)) return Promise.reject(new TypeError("Failed to fetch"));
    return fetch(url, options);
  };
}

/** Runs in the page, first of all: the line goes with the first figure that is asked for, and is back three seconds later. */
function betweenNetworks() {
  const { fetch } = window;
  const asked = window.asked = new Set();
  let line;
  Object.defineProperty(navigator, "onLine", { get: () => line !== false });
  window.fetch = async (url, options) => {
    if (!/people\//.test(url)) return fetch(url, options);
    asked.add(url);
    if (line === undefined) { line = false; setTimeout(() => { line = true; dispatchEvent(new Event("online")); }, 3000); }
    if (!line) throw new TypeError("Failed to fetch");
    const response = await fetch(url, options);
    asked.delete(url);
    return response;
  };
}

/** Whoever is late holds nobody up and has nothing to say yet. Whoever cannot come at all still has his story. */
export async function latecomers(stage) {
  await Promise.all([missing(stage), lostLine(stage)]);
}

/** Three seconds without a line, and everybody still comes. */
async function lostLine(stage) {
  const visitor = await Visitor.arrive(stage, { script: betweenNetworks });
  await visitor.page.waitForFunction(() => window.asked.size === 0 && performance.getEntriesByType("resource").filter(({ name }) => name.includes("/people/")).length >= 10);
  await visitor.leave();
}

async function missing(stage) {
  const visitor = await Visitor.arrive(stage, { script: onABadLine });
  assert.equal(await visitor.page.evaluate(() => window.asked.traveler), 2, "The visitor himself gets a second try");
  await visitor.walk(({ people: { wraith: [x, z] } }) => ({ x, z }), { within: 1 });
  await visitor.never("Nobody talks to an empty place", ({ target }) => target === "person:wraith");
  await visitor.meet("bakso-seller");
  await visitor.accept("fisherman");
  await visitor.until("His story begins without him", ({ quests }) => quests.fishing.status === "active");
  await visitor.menu("Kontak").click();
  await visitor.page.locator(".portrait-fallback").waitFor();
  await visitor.leave();
}

/** Cut short, nothing is left over: no thanks that nobody heard, no news of a story that has not begun, no camera down at the water. */
export async function leftovers(stage) {
  const thanks = async (map, leave) => {
    const visitor = await Visitor.arrive(stage, { save: { lanterns: situations.ready(goals.lanterns) } });
    await visitor.meet("witch");
    await visitor.use();
    await visitor.until("She says thank you", ({ talk }) => talk?.line === "Nah, sekarang kabutnya tahu diri.");
    await leave(visitor);
    await visitor.settle(map);
    const { quests, notices } = await visitor.look();
    assert.deepEqual([quests.lanterns.status, notices], ["ready", []], "Thanks he left can still be heard");
    await visitor.leave();
  };
  const line = async () => {
    const visitor = await Visitor.arrive(stage);
    const { page } = visitor;
    const height = ({ camera }) => Number(camera.split(",")[1]);
    // Before anybody talks: after a talk the camera still takes its time to come up.
    const usual = height(await visitor.look());
    const startOver = async () => {
      await page.locator(".journal-button").click();
      await visitor.until("The journal is open", ({ journal }) => journal);
      const book = page.locator("dialog.journal");
      await book.getByRole("button", { name: "Ulangi semua cerita" }).click();
      await book.getByRole("button", { name: "Ya, ulangi" }).click();
      await visitor.press("Escape");
      await visitor.until("Back in the game", ({ journal, playing }) => !journal && playing);
    };
    await visitor.accept("fisherman");
    await isHinted(visitor, "Tekan E untuk melempar kail.");
    await visitor.use();
    await visitor.until("The camera goes down to the water", (seen) => seen.bobber === "waiting" && height(seen) < usual - 2);
    await startOver();
    await visitor.until("The line is in, and the camera comes up again", (seen) => seen.bobber !== "waiting" && height(seen) > usual - .5);
    // Casting took the announcement away. This time it is still there when he starts over.
    await visitor.accept("fisherman");
    await visitor.until("The story is announced", ({ notices }) => notices.length);
    await startOver();
    // It takes a moment to fade, but would stay for seconds if nobody took it away.
    await visitor.until("No news of a story that has not begun", ({ notices }) => !notices.length, 500);
    await visitor.leave();
  };
  await Promise.all([
    thanks("meadow", (visitor) => visitor.button("Pindah ke map Padang Ksatria").click()),
    thanks("swamp", async ({ page }) => { await loseContext(page); await page.getByRole("button", { name: "Coba lagi" }).click(); }),
    line(),
  ]);
}

/** Notes down every picture the graphics card is asked to keep. Runs in the page, first of all. */
function countPictures() {
  const pictures = window.pictures = new Set();
  const { getContext } = HTMLCanvasElement.prototype;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const context = getContext.call(this, kind, ...rest);
    if (context && kind.startsWith("webgl")) pictures.add(context);
    return context;
  };
}

/** Back and forth between the maps with every story halfway: a world he has left is gone, and gives back what it took from the graphics card. */
export async function travel(stage) {
  const save = Object.fromEntries(Object.entries(goals).map(([id, goal]) => [id, situations.halfway(goal)]));
  const visitor = await Visitor.arrive(stage, { save, script: countPictures });
  const { quests } = await visitor.look();
  const only = async (about) => {
    const seen = await visitor.page.evaluate(() => ({ made: window.pictures.size, kept: [...window.pictures].filter((context) => !context.isContextLost()).length, canvases: document.querySelectorAll("canvas").length }));
    assert.deepEqual({ kept: seen.kept, canvases: seen.canvases }, { kept: 1, canvases: 1 }, `One world at a time, ${about}`);
    return seen.made;
  };
  assert.equal(await only("on arrival"), 1, "The pictures are counted");
  const trips = [["meadow", "Padang Ksatria"], ["swamp", "Hutan Rawa"], ["meadow", "Padang Ksatria"], ["swamp", "Hutan Rawa"]];
  for (const [index, [map, name]] of trips.entries()) {
    // An open section shows its gate on a small stage of its own.
    await visitor.menu("Proyek").click();
    await visitor.until("The section is open", ({ section }) => section === "Proyek");
    await visitor.press("Escape");
    await visitor.until("And closed again", ({ section, playing }) => !section && playing);
    const before = await visitor.page.evaluate(() => window.pictures.size);
    await visitor.button(`Pindah ke map ${name}`).click();
    await visitor.settle(map);
    assert.equal(await only(`trip ${index + 1}`), before + 1, "Every trip builds a new world");
  }
  await walksAgain(visitor);
  assert.deepEqual((await visitor.look()).quests, quests, "The stories came along unchanged");
}
