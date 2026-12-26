// The world, the portfolio in it, and the interface around it. The side quests have a check of their own, check-quests.mjs.
// Serve out/ on port 4173, then run with Playwright installed or PLAYWRIGHT_PATH set. `--part name` runs one part.
import assert from "node:assert/strict";
import { runParts, sleep, url } from "./checks/kit.mjs";
import { expectRoom, sizes } from "./checks/layout.mjs";
import { Visitor } from "./checks/visitor.mjs";

const names = ["Tentang", "Keahlian", "Proyek", "Kontak"];
const ids = ["about", "skills", "work", "contact"];
const desktop = { viewport: { width: 1440, height: 900 }, colorScheme: "light" };

/** A fresh page with the game running, and the few things every part needs to look at it. */
async function visit(stage) {
  const page = await stage.open(desktop);
  const scene = page.locator(".game-viewport");
  const modal = page.getByRole("dialog");
  await page.goto(url);
  await page.waitForSelector('.game-exhibit[data-status="ready"]', { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector(".game-viewport").dataset.playerX !== undefined);
  return {
    page, scene, modal,
    look: (name) => scene.getAttribute(`data-${name}`),
    /** Waits for the world to move on from what it reported before. A slow computer only takes longer. */
    changes: (name, before, message) => page.waitForFunction(([name, before]) => document.querySelector(".game-viewport").getAttribute(`data-${name}`) !== before, [name, before], { timeout: 5000 }).catch(() => assert.fail(message)),
    position: () => scene.evaluate((el) => ({ x: Number(el.dataset.playerX), z: Number(el.dataset.playerZ), y: Number(el.dataset.playerY) })),
    button: (name) => page.getByRole("button", { name, exact: true }),
    async open(name) {
      await page.getByRole("navigation", { name: "Akses cepat portfolio" }).getByRole("link", { name, exact: true }).click();
      await modal.waitFor();
    },
    async close() {
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector("dialog").open);
      await page.waitForFunction(() => document.activeElement === document.querySelector(".game-viewport"));
    },
  };
}

async function world(stage) {
  const { page, modal, look, changes, position, button } = await visit(stage);
  assert.equal(await page.locator("h1").count(), 1);
  assert.equal(await page.locator("main > section").count(), 0, "No landing-page sections outside the game");
  assert.equal(await page.locator(".world-portal-labels button").count(), 4);
  assert.equal(await page.getByRole("navigation").count(), 1, "One way to the portfolio, always in the same place");
  assert.equal(await modal.count(), 0, "Content starts hidden");
  assert.equal(await page.locator("canvas").count(), 1);
  assert.equal(await look("sky"), "dusk", "Light theme is a misty dusk");
  const weatherBefore = await look("weather");
  const faunaBefore = await look("fauna");
  assert.equal(new Set((await look("npc-shapes")).split(",")).size, 5, "Residents have five distinct silhouettes");
  const portalBefore = await look("portal-time");
  const npcsBefore = await look("npcs");
  assert.equal(JSON.parse(npcsBefore).length, 5, "Five ambient NPCs populate the swamp");
  await changes("weather", weatherBefore, "Mist, windmill, and trees animate");
  await changes("portal-time", portalBefore, "Portal energy animates in the world");
  await changes("npcs", npcsBefore, "Residents walk independently");
  await changes("fauna", faunaBefore, "Wolves, moths, and crows animate");
  const cameraBefore = await look("camera");
  await page.mouse.move(1000, 300);
  await changes("camera", cameraBefore, "Mouse parallax works");
  await page.keyboard.down("d");
  await page.waitForTimeout(500);
  await page.keyboard.up("d");
  assert.ok((await position()).x > .1, "Keyboard moves immediately without click or focus");
  await page.keyboard.press("Space");
  await page.waitForFunction(() => Number(document.querySelector(".game-viewport").dataset.playerY) > .05);
  await page.waitForFunction(() => Number(document.querySelector(".game-viewport").dataset.playerY) === 0);

  await button("Kembali ke titik awal").click();
  await page.keyboard.down("a");
  await page.waitForTimeout(150);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  const blurred = await position();
  await page.waitForTimeout(200);
  await page.keyboard.up("a");
  assert.deepEqual(await position(), blurred, "Losing window focus clears held keys");
  await button("Kembali ke titik awal").click();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".game-exhibit").getAttribute("data-paused"), "true", "Escape pauses global controls");
  await button("Lanjutkan game").focus();
  await page.keyboard.press("Space");
  await page.waitForFunction(() => document.querySelector(".game-exhibit").dataset.paused === "false");
  await button("Aktifkan dark mode").focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(200);
  assert.equal((await position()).y, 0, "Space activates focused buttons without jumping");
  await page.locator(".game-viewport").focus();
  await button("Aktifkan light mode").click();
  await page.keyboard.press("Space");
  await page.waitForFunction(() => Number(document.querySelector(".game-viewport").dataset.playerY) > .05);
  assert.ok(await button("Aktifkan dark mode").isVisible(), "After a click the space bar belongs to the world again");
}

async function bounds(stage) {
  const { page, position, button, open, close } = await visit(stage);
  await button("Kembali ke titik awal").click();
  await page.keyboard.down("d");
  await page.waitForFunction(() => Number(document.querySelector(".game-viewport").dataset.playerX) > 6, { timeout: 10000 });
  await page.keyboard.up("d");
  assert.ok((await position()).x > 6, "New map is walkable beyond the previous boundary, including after clicking HUD");
  // South of the contact guide nothing but the shore is in the way.
  await open("Kontak");
  await close();
  await page.keyboard.down("s");
  await page.waitForTimeout(4500);
  await page.keyboard.up("s");
  const edge = await position();
  assert.ok(Math.abs(edge.x) < 26 && Math.abs(edge.z) < 21, "The swamp keeps the visitor inside the map");
}

async function sections(stage) {
  const { page, scene, modal, look, position, button, open, close } = await visit(stage);
  for (let index = 0; index < names.length; index++) {
    await open(names[index]);
    assert.equal(await modal.getAttribute("aria-labelledby"), "portal-title");
    assert.equal(await page.locator("#portal-title").innerText(), names[index]);
    assert.ok(await modal.locator(`#${ids[index]}`).isVisible());
    const portrait = modal.locator(".interaction-portrait-stage");
    await modal.locator('[data-preview="ready"] canvas').waitFor();
    assert.equal(await modal.locator(".interaction-portrait").getAttribute("data-asset"), ["altar", "portal", "portal", "npc"][index]);
    assert.equal(await page.locator("canvas").count(), 2, "One world canvas and one asset canvas");
    const previewBefore = await portrait.getAttribute("data-preview-time");
    const stopped = await position();
    const weatherPaused = await look("weather");
    const npcsPaused = await look("npcs");
    await page.keyboard.press("w");
    await page.waitForTimeout(150);
    assert.deepEqual(await position(), stopped, "Modal pauses the game");
    assert.equal(await look("weather"), weatherPaused, "Modal pauses environment animation");
    assert.equal(await look("npcs"), npcsPaused, "Modal pauses NPC movement");
    if (index !== 0) assert.notEqual(await portrait.getAttribute("data-preview-time"), previewBefore, "Portrait animates while the world is paused");
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      assert.ok(await page.evaluate(() => document.querySelector("dialog").contains(document.activeElement)), "Focus stays inside modal");
    }
    await close();
    assert.equal(await page.locator("canvas").count(), 1, "Closing disposes the asset renderer");
    assert.ok(await scene.evaluate((el) => el === document.activeElement), "Focus returns to game");
    // The altar and service NPC require interaction; portals still open on entry.
    await page.keyboard.down("w");
    if (index === 0 || index === 3) {
      await page.waitForTimeout(300);
      await page.keyboard.up("w");
      assert.equal(await modal.count(), 0, "Approaching statue or NPC does not auto-open content");
      if (index === 0) {
        const p = await position();
        assert.ok(Math.hypot(p.x, p.z) >= 1.8, "Central altar blocks walking through the statue");
        assert.ok(Math.hypot(p.x, p.z) < 2.15, "Statue is reachable from outside its collision boundary");
        await page.keyboard.press("e");
      } else await button("Interaksi E").click();
    }
    await modal.waitFor({ timeout: 5000 });
    await page.keyboard.up("w");
    assert.equal(await page.locator("#portal-title").innerText(), names[index], "Interaction opens the matching content");
    await close();
    await page.waitForTimeout(350);
    assert.equal(await modal.count(), 0, "Closing does not immediately retrigger portal");
  }
}

async function contents(stage) {
  const { page, modal, look, position, button, open, close } = await visit(stage);
  await open("Keahlian");
  for (const category of ["Styling", "Mobile & CMS", "Tools", "Frontend"]) {
    await modal.getByRole("button", { name: category, exact: false }).click();
    assert.ok(await modal.locator(".skill-token").count() > 0);
  }
  await close();
  await open("Proyek");
  for (const project of await modal.locator(".project-index button").all()) {
    await project.click();
    assert.equal(await modal.locator(".project-info h3").innerText(), (await project.innerText()).replace(/^\d+\s*/, "").trim());
  }
  await close();
  await open("Kontak");
  assert.equal(await modal.locator(".npc-services li").count(), 3, "Contact NPC presents three services");
  assert.equal(await modal.getByRole("link", { name: /Email/ }).getAttribute("href"), "mailto:wildanbeckham5@gmail.com");
  await page.evaluate(() => { window.open = (url) => { window.__draftUrl = url; return null; }; });
  await modal.getByLabel("Nama", { exact: true }).fill("Portal Check");
  await modal.getByLabel("Email", { exact: true }).fill("check@example.com");
  await modal.getByLabel("Pesan", { exact: true }).fill("Website React & Next.js");
  const writingPosition = await position();
  await modal.getByLabel("Pesan", { exact: true }).press("End");
  await page.keyboard.type(" wasd ej");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await modal.getByLabel("Pesan", { exact: true }).inputValue(), "Website React & Next.js wasd ej", "Game keys type normally in form fields");
  assert.equal(await modal.count(), 1, "J is a letter here, not the journal");
  assert.deepEqual(await position(), writingPosition, "Typing and cursor keys do not move the visitor");
  await modal.getByRole("button", { name: "Kirim ke WhatsApp" }).click();
  const draft = new URL(await page.evaluate(() => window.__draftUrl));
  assert.equal(draft.pathname, "/6285157283329");
  assert.ok(draft.searchParams.get("text").includes("React & Next.js"));
  const field = await modal.getByLabel("Pesan", { exact: true }).boundingBox();
  await page.mouse.move(field.x + 30, field.y + 24);
  await page.mouse.down();
  await page.mouse.move(6, field.y + 24, { steps: 6 });
  await page.mouse.up();
  assert.equal(await modal.getByLabel("Pesan", { exact: true }).inputValue(), "Website React & Next.js wasd ej", "Marking text and letting go beside the section keeps what was written");
  await page.mouse.click(6, 300);
  await page.waitForFunction(() => !document.querySelector("dialog").open, undefined, { timeout: 3000 }).catch(() => assert.fail("A click beside the section closes it"));

  await button("Jeda game").click();
  await open("Tentang");
  await close();
  assert.equal(await page.locator(".game-exhibit").getAttribute("data-paused"), "true", "Manual pause survives modal");
  const manualWeather = await look("weather");
  await page.waitForTimeout(200);
  assert.equal(await look("weather"), manualWeather, "Manual pause stops the environment");
  await button("Lanjutkan game").click();
}

async function layouts(stage) {
  const { page, modal, open, close } = await visit(stage);
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), `Game fits ${width}x${height}`);
    await open("Kontak");
    assert.ok(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth), "Modal has no horizontal overflow");
    await modal.locator('[data-preview="ready"] canvas').waitFor();
    const body = await modal.locator(".portal-modal-body").boundingBox();
    const picture = await modal.locator(".interaction-portrait-stage").boundingBox();
    assert.ok(body.height > height * .6 && picture.height > 120, `An open section has room for its words and its picture at ${width}x${height}: ${Math.round(body.height)}, ${Math.round(picture.height)}`);
    const content = await modal.locator(".portal-modal-content").boundingBox();
    const portrait = await modal.locator(".interaction-portrait").boundingBox();
    assert.ok(width < 768 ? portrait.y + portrait.height <= content.y + 1 : portrait.x >= content.x + content.width - 1, "Asset sits above content on mobile and beside it on desktop");
    assert.ok(await modal.locator(".portal-modal-content").evaluate((el) => el.scrollWidth <= el.clientWidth), "Content fits the narrower reading column");
    await close();
  }
}

/** The interface around the world: tools, a followed story, news, the journal, a conversation and a melody, at every size. */
const interfaceAt = (width, height) => async (stage) => {
  const touch = width < 600 || height < 500;
  const about = `${width}x${height}`;
  const names = [/^Jurnal, \d dari 8 cerita selesai$/, /^Pindah ke map /, /^(Nyalakan|Matikan) suara$/, /^Aktifkan (dark|light) mode$/, /^Jeda game$/, /^Kembali ke titik awal$/];
  const visitor = await Visitor.arrive(stage, { width, height, touch, save: { lanterns: { status: "active", found: [0, 1] }, song: { status: "active", found: [0] } } });
  const { page } = visitor;
  const settle = () => sleep(450);
  const has = (seen, wanted) => { for (const name of wanted.split(" ")) assert.ok(seen.includes(name), `There is a ${name} at ${about}: ${[...new Set(seen)]}`); };

  await settle();
  const seen = await expectRoom(page, `walking at ${about}`);
  has(seen, "name tool tracker hint arrow action menu");
  assert.deepEqual([seen.filter((name) => name === "tool").length, seen.filter((name) => name === "arrow").length], [6, 4]);
  const tools = page.locator(".world-tools button");
  for (const [index, name] of names.entries()) {
    assert.match(await tools.nth(index).getAttribute("aria-label"), name);
    const box = await tools.nth(index).boundingBox();
    assert.ok(box.width >= 40 && box.height >= 40, `A finger can hit ${name} at ${about}`);
  }

  await page.locator(".journal-button").click();
  const journal = page.locator("dialog.journal");
  await journal.waitFor();
  await settle();
  const page1 = await journal.boundingBox();
  assert.ok(page1.x >= 0 && page1.y >= 0 && page1.x + page1.width <= width && page1.y + page1.height <= height, `The journal fits ${about}`);
  assert.ok(await journal.evaluate((el) => Array.from([el, ...el.querySelectorAll("*")]).every((node) => getComputedStyle(node).overflowX === "visible" || node.scrollWidth <= node.clientWidth + 1)), `Nothing in the journal runs over its edge at ${about}`);
  assert.equal(await page.locator("canvas").count(), 1, "The journal needs no 3D of its own");
  const [last, exit] = [journal.locator(".journal-reset"), page.getByRole("button", { name: "Tutup jurnal" })];
  await last.scrollIntoViewIfNeeded();
  assert.ok(await last.isVisible() && await exit.isVisible(), `The last page and the way out are in reach at ${about}`);
  await exit.click();
  await visitor.until("The journal closes", ({ journal, paused }) => !journal && !paused);

  // Saying yes brings the news on screen, a talk and a melody bring a panel.
  await visitor.meet("wraith");
  await visitor.use();
  await visitor.until("Sela talks", ({ talk }) => talk);
  await settle();
  has(await expectRoom(page, `talking at ${about}`), "name tool panel menu");
  await visitor.listen();
  await sleep(200);
  has(await expectRoom(page, `asked at ${about}`), "name tool panel menu");
  for (const reply of await page.locator(".talk-replies button").all()) assert.ok((await reply.boundingBox()).height >= 40, `A finger can hit every answer at ${about}`);
  await visitor.answer(true);
  await visitor.listen();
  await visitor.until("The news is out", ({ notices, talk }) => !talk && notices.length === 1);
  await settle();
  has(await expectRoom(page, `with news at ${about}`), "name tool notice hint arrow action menu");

  await visitor.button("Pindah ke map Padang Ksatria").click();
  await visitor.settle("meadow");
  await visitor.meet("bard");
  await visitor.use();
  await visitor.until("Damar talks", ({ talk }) => talk);
  await visitor.listen();
  await visitor.until("The strings come out", ({ melody }) => melody);
  await settle();
  has(await expectRoom(page, `playing at ${about}`), "name tool panel menu");
  for (const string of await page.locator(".melody-strings button").all()) {
    const box = await string.boundingBox();
    assert.ok(box.width >= 40 && box.height >= 40, `A finger can hit every string at ${about}`);
  }
};

async function links(stage) {
  const { page, modal, open, close } = await visit(stage);
  await page.goto(`${url}/#skills`);
  await modal.waitFor();
  assert.equal(await page.locator("#portal-title").innerText(), "Keahlian", "Existing anchors open the matching portal");
  await modal.locator('[data-preview="ready"] canvas').waitFor();
  await close();
  await open("Proyek");
  await page.goBack();
  await page.waitForFunction(() => !document.querySelector("dialog").open);
  // The journal makes room when a section comes back.
  await page.keyboard.press("j");
  await page.locator("dialog.journal").waitFor();
  await page.goForward();
  await page.locator("dialog.portal-modal").waitFor();
  assert.equal(await page.locator("#portal-title").innerText(), "Proyek");
  assert.equal(await modal.count(), 1, "Only one dialog at a time");
  // Back and forward faster than a dialog can report that it closed.
  await page.evaluate(async () => { history.back(); await new Promise((done) => { addEventListener("hashchange", done, { once: true }); }); history.forward(); });
  await page.waitForTimeout(400);
  assert.deepEqual([await modal.count(), await page.evaluate(() => location.hash)], [1, "#work"], "The section and the address agree");
  await close();
  await page.waitForFunction(() => !location.hash, undefined, { timeout: 3000 }).catch(() => assert.fail("Closing cleans up the address"));
  const steps = await page.evaluate(() => history.length);
  for (const name of ["Keahlian", "Kontak"]) { await open(name); await close(); }
  assert.equal(await page.evaluate(() => history.length), steps, "However many sections were read, there is one step back at most");
  await page.goto(`${url}/#contact`);
  await page.reload();
  await modal.waitFor();
  assert.ok(!await page.locator(".portrait-fallback").isVisible(), "While the world is still loading nothing is said to be missing");
  assert.equal(await page.locator("#portal-title").innerText(), "Kontak", "A shared link opens its section on arrival");
}

async function themes(stage) {
  const { page, scene, modal, look, button, open, close } = await visit(stage);
  await button("Aktifkan dark mode").click();
  await page.reload();
  await page.waitForSelector('.game-exhibit[data-status="ready"]');
  assert.ok(await page.locator("html").evaluate((el) => el.classList.contains("dark")));
  assert.equal(await look("sky"), "night", "Dark theme is night");
  await button("Pindah ke map Padang Ksatria").click();
  await page.waitForSelector('.game-exhibit[data-status="ready"][data-map="meadow"]');
  await page.waitForFunction(() => document.querySelector(".game-viewport").dataset.map === "meadow");
  assert.equal(await page.locator("canvas").count(), 1, "Switching maps replaces the world canvas");
  assert.equal(new Set((await look("npc-shapes")).split(",")).size, 5, "The meadow has its own five residents");
  await page.reload();
  await page.waitForFunction(() => document.querySelector(".game-viewport")?.dataset.map === "meadow");
  await button("Pindah ke map Hutan Rawa").click();
  await page.waitForFunction(() => document.querySelector(".game-viewport").dataset.map === "swamp");
  await page.emulateMedia({ reducedMotion: "reduce" });
  // A busy page hears about it late, and the world with its next picture.
  await page.waitForFunction(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.waitForTimeout(300);
  const staticCamera = await look("camera");
  const staticWeather = await look("weather");
  const staticNpcs = await look("npcs");
  await page.mouse.move(200, 250);
  await page.waitForTimeout(200);
  assert.equal(await look("camera"), staticCamera);
  assert.equal(await look("weather"), staticWeather, "Reduced motion stops mist, trees, and windmill");
  assert.equal(await look("npcs"), staticNpcs, "Reduced motion stops ambient NPC wandering");
  await open("Proyek");
  await modal.locator('[data-preview="ready"] canvas').waitFor();
  const reducedPreview = await modal.locator(".interaction-portrait-stage").getAttribute("data-preview-time");
  await page.waitForTimeout(250);
  assert.equal(await modal.locator(".interaction-portrait-stage").getAttribute("data-preview-time"), reducedPreview, "Reduced motion stops portrait animation");
  await modal.locator("canvas").evaluate((canvas) => canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true })));
  assert.ok(await modal.locator(".portrait-fallback").isVisible(), "Lost portrait context has a readable fallback");
  assert.ok(await modal.locator("#work").isVisible(), "Content survives portrait failure");
  await close();
  assert.ok(await scene.isVisible());
}

async function touch(stage) {
  const page = await stage.open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.goto(url);
  await page.waitForSelector('.game-exhibit[data-status="ready"]');
  const bounds = await page.getByRole("button", { name: "Gerak kanan" }).boundingBox();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }] });
  await page.waitForTimeout(600);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  assert.ok(Number(await page.locator(".game-viewport").getAttribute("data-player-x")) > .1);
  await page.getByRole("navigation").getByRole("link", { name: "Proyek", exact: true }).tap();
  assert.ok(await page.getByRole("dialog").isVisible());
  const body = page.locator(".portal-modal-body");
  assert.ok(await body.evaluate((el) => { el.scrollTop = el.scrollHeight; return el.scrollTop > 100; }), "On a phone a section scrolls together with its portrait");
  await page.getByRole("button", { name: "Tutup modal dan kembali bermain" }).tap();
  await page.getByRole("navigation").getByRole("link", { name: "Kontak", exact: true }).tap();
  await page.locator("#contact").waitFor();
  assert.equal(await body.evaluate((el) => el.scrollTop), 0, "Every section begins at its top");
  await page.getByRole("button", { name: "Tutup modal dan kembali bermain" }).tap();
}

async function fallback(stage) {
  // Three.js reports the missing context itself, so what the page says here is no news.
  const page = await stage.open(undefined, { errors: false });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) { return type.startsWith("webgl") ? null : original.call(this, type, ...args); };
  });
  await page.goto(url);
  await page.waitForSelector('.game-exhibit[data-status="error"]');
  for (const name of names) {
    await page.getByRole("navigation").getByRole("link", { name, exact: true }).click();
    assert.ok(await page.getByRole("dialog").isVisible(), "Content remains accessible without WebGL");
    assert.ok(await page.locator(".portrait-fallback").isVisible(), "Asset fallback is available without WebGL");
    await page.keyboard.press("Escape");
  }
  assert.ok(await page.locator(".game-hint").isHidden(), "Nobody is told how to walk through a world that is not there");
  await page.locator(".journal-button").click();
  assert.ok(await page.locator("dialog.journal").isVisible(), "The journal does not need the world either");
}

/** On a slow line the menu can be seen long before the page can answer. A tap in that time still counts. */
async function early(stage) {
  const page = await stage.open(desktop);
  let wake;
  const asleep = new Promise((go) => { wake = go; });
  await page.route("**/*.js*", async (route) => { await asleep; await route.continue(); });
  await page.goto(url, { waitUntil: "commit" });
  await page.getByRole("navigation").getByRole("link", { name: "Proyek", exact: true }).click();
  assert.equal(await page.locator("#work").count(), 0, "Nothing can open yet");
  wake();
  await page.locator("#work").waitFor();
  assert.ok(await page.getByRole("dialog").isVisible());
}

await runParts({
  world, bounds, sections, contents, layouts,
  ...Object.fromEntries(sizes.map(([width, height]) => [`interface-${width}`, interfaceAt(width, height)])),
  links, themes, touch, fallback, early,
});
