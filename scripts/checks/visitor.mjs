// A visitor for check-quests.mjs who plays with real input only: held keys, or a thumb on the stick of a phone.
// Nobody tells him the map. He walks toward the goal the world names, and learns where things stand by bumping into them.
import assert from "node:assert/strict";
import { caution, Ground, sights } from "./ground.mjs";
import { sleep, url } from "./kit.mjs";

const speed = 4;
/** Where the walking keys lead: along the screen, which is turned a little against the world. */
const compass = { d: [.91, -.41], a: [-.91, .41], s: [.41, .91], w: [-.41, -.91] };
const ways = ["d", "ds", "s", "sa", "a", "aw", "w", "wd"].map((name) => {
  const keys = [...name];
  const [x, z] = [0, 1].map((axis) => keys.reduce((sum, key) => sum + compass[key][axis], 0));
  return { keys, x: x / Math.hypot(x, z), z: z / Math.hypot(x, z) };
});
/** The same ways for a thumb: to the right and down on the screen. */
const leans = { d: [1, 0], a: [-1, 0], s: [0, 1], w: [0, -1] };

/** Notes down the melody, so that nothing is missed between two looks. Runs in the page, first of all. */
function payAttention() {
  window.notesHeard = [];
  let phase;
  let lit = -1;
  new MutationObserver(() => {
    const pad = document.querySelector(".melody-pad");
    if (pad?.dataset.phase !== phase) {
      phase = pad?.dataset.phase;
      lit = -1;
      if (phase === "listen") window.notesHeard = [];
    }
    const now = pad ? Array.from(pad.querySelectorAll(".melody-strings button")).findIndex((node) => node.dataset.lit === "true") : -1;
    if (now !== lit) {
      lit = now;
      if (lit >= 0 && phase === "listen") window.notesHeard.push(lit);
    }
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-lit", "data-phase"] });
}

/** Everything a visitor can see or hear, read in one go. Runs in the page. */
function lookAround() {
  const scene = document.querySelector(".game-viewport");
  const shell = document.querySelector(".game-exhibit");
  const text = (selector) => document.querySelector(selector)?.textContent.trim() ?? "";
  const { playerX, playerY, playerZ, playerTurn, goal, people, quests, fauna, target = "", talking = "", bobber, map, camera } = scene.dataset;
  const panel = document.querySelector(".talk-panel");
  const pad = document.querySelector(".melody-pad");
  const [goalX, goalZ] = (goal || "").split(",").map(Number);
  return {
    frame: window.framesSeen, time: window.timeSeen, x: Number(playerX), y: Number(playerY), z: Number(playerZ), turn: Number(playerTurn), map, camera, target, talking, bobber,
    status: shell.dataset.status, paused: shell.dataset.paused === "true",
    goal: goal ? { x: goalX, z: goalZ } : null,
    people: JSON.parse(people || "{}"), quests: JSON.parse(quests || "{}"), fauna: JSON.parse(fauna || "[]"),
    hint: text(".game-hint"), tracker: text(".quest-tracker"), gauge: text(".quest-gauge"), left: Number(document.querySelector(".quest-gauge")?.style.getPropertyValue("--left") ?? 0), count: text(".journal-button-count"),
    notices: Array.from(document.querySelectorAll(".notice"), (node) => node.textContent.trim()),
    spoken: Array.from(document.querySelectorAll('.world-bubbles p[data-on="true"]'), (node) => node.textContent),
    talk: panel && { name: text(".talk-speaker h2"), line: text(".spoken-line"), said: panel.querySelector(".spoken-line").dataset.said === "true", replies: Array.from(panel.querySelectorAll(".talk-replies button"), (node) => node.firstChild.textContent.trim()) },
    melody: pad && { phase: pad.dataset.phase, heard: window.notesHeard, text: pad.querySelector("[role=status]").textContent, steps: pad.querySelectorAll(".melody-steps i").length },
    section: document.querySelector("dialog.portal-modal").open ? text("#portal-title") : "", journal: document.querySelector("dialog.journal").open,
    playing: document.activeElement === scene,
  };
}

const learned = {};
/** What the line at the bottom says while nothing is in reach: how the story goes on, or how to find the portfolio. */
const follow = "Ikuti panah emas di kakimu.";
const explore = { swamp: "Ikuti jalan setapak dan lentera untuk menemukan gerbang.", meadow: "Ikuti jalan setapak dan panji merah untuk menemukan gerbang." };

export class Visitor {
  /** `save` is what the browser remembers from an earlier visit. */
  static async arrive({ open }, { map = "swamp", width = 960, height = 640, reduced = false, touch = false, save, script } = {}) {
    const page = await open({ viewport: { width, height }, colorScheme: "light", reducedMotion: reduced ? "reduce" : "no-preference", isMobile: touch, hasTouch: touch });
    await page.addInitScript(payAttention);
    if (script) await page.addInitScript(script);
    // Only for the first page of the visit: after a reload the browser's own memory counts.
    await page.addInitScript(([map, save]) => {
      try {
        if (sessionStorage.getItem("arrived")) return;
        sessionStorage.setItem("arrived", "yes");
        localStorage.setItem("map", map);
        if (save !== undefined) localStorage.setItem("quests", typeof save === "string" ? save : JSON.stringify(save));
      } catch { /* A visitor who blocks storage. */ }
    }, [map, save]);
    const visitor = new Visitor(page, touch && await page.context().newCDPSession(page));
    await page.goto(url);
    await visitor.settle(map);
    return visitor;
  }
  held = [];
  constructor(page, finger) { this.page = page; this.finger = finger; }

  async settle(map) {
    await this.page.waitForSelector('.game-exhibit[data-status="ready"]', { timeout: 60000 });
    await this.page.waitForFunction((map) => { const { dataset } = document.querySelector(".game-viewport"); return dataset.people && (!map || dataset.map === map); }, map, { timeout: 60000 });
    this.map = (await this.look()).map;
    this.ground = learned[this.map] ??= new Ground(this.map);
  }
  async reload() { await this.page.reload(); await this.settle(this.map); }
  /** The visit is over. */
  leave() { return this.page.close(); }
  look() { return this.page.evaluate(lookAround); }
  /** What the browser would still know after a reload. */
  memory() { return this.page.evaluate(() => JSON.parse(localStorage.getItem("quests"))); }

  /**
   * Wait until something can be seen; otherwise fail and tell what was there instead. On a slow machine the game runs in
   * slow motion, so patience is counted in pictures as well: 25 of them make a second in the game.
   */
  async until(what, test, timeout = 8000) {
    const began = Date.now();
    const first = (await this.look()).frame;
    for (;;) {
      const seen = await this.look();
      if (test(seen)) return seen;
      const waited = Date.now() - began;
      if (waited > timeout && (waited > timeout * 4 || (seen.frame - first) * 40 > timeout)) assert.fail(`${what}\nSeen instead: ${JSON.stringify({ ...seen, fauna: undefined, people: undefined })}`);
      await sleep(20);
    }
  }
  /** Nothing changes for a moment. */
  async never(what, test, ms = 400) {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) { const seen = await this.look(); assert.ok(!test(seen), `${what}\nSeen instead: ${JSON.stringify({ ...seen, fauna: undefined, people: undefined })}`); }
  }

  press(key) { return this.page.keyboard.press(key); }
  button(name) { return this.page.getByRole("button", { name, exact: true }); }
  /** One of the four words at the bottom of the screen that open the portfolio. */
  menu(name) { return this.page.getByRole("navigation").getByRole("link", { name, exact: true }); }
  /** Do whatever E does here, the way this visitor can. */
  use() { return this.finger ? this.page.locator(".game-action-buttons button").last().tap() : this.press("e"); }
  /** The middle of the stick on a phone, and how far it is from there to the rim. */
  async stick() {
    const { x, y, width, height } = await this.page.locator(".game-stick").boundingBox();
    return { x: x + width / 2, y: y + height / 2, rim: width / 2 };
  }
  touch(type, ...touchPoints) { return this.finger.send("Input.dispatchTouchEvent", { type, touchPoints }); }
  async hold(keys) {
    if (keys.join() === this.held.join()) return;
    if (this.finger) {
      if (!keys.length) await this.touch("touchEnd");
      else {
        const { x, y, rim } = await this.stick();
        if (!this.held.length) await this.touch("touchStart", { x, y });
        const [right, down] = [0, 1].map((axis) => keys.reduce((sum, key) => sum + leans[key][axis], 0));
        await this.touch("touchMove", { x: x + right * rim * .7, y: y + down * rim * .7 });
      }
    } else {
      for (const key of this.held) if (!keys.includes(key)) await this.page.keyboard.up(key);
      for (const key of keys) if (!this.held.includes(key)) await this.page.keyboard.down(key);
    }
    this.held = keys;
  }

  /** Walk to a point, or to wherever `to(seen)` says right now, until within reach or until `until(seen)`. */
  async walk(to, { within = .6, until, timeout = 45000 } = {}) {
    const began = Date.now();
    let first = Infinity;
    let frame = 0;
    let route = null;
    let company = [];
    let planned = 0;
    let before = null;
    let way = null;
    /** The way he was last told to go, and the picture in which he has come round to it. Until then nothing can be said about walls. */
    let faced = null;
    let round = 0;
    /** Where he was when he last got anywhere, and when. */
    let since = null;
    /** How long the last small step was, in seconds. */
    let tapped = 0;
    try {
      // In pictures as well, see until().
      while (Date.now() - began < timeout || (Date.now() - began < timeout * 4 && (frame - first) * 40 < timeout)) {
        const now = Date.now();
        const seen = await this.look();
        frame = seen.frame;
        first = Math.min(first, frame);
        // A talk ends, and a story begins, one picture before the world takes note of it. A busy machine can take long for that one.
        if (frame === first) { await sleep(20); continue; }
        if (until?.(seen)) return seen;
        assert.equal(seen.section, "", "The way never leads into a portal by accident");
        if (!seen.target && !seen.talk && !seen.melody) assert.equal(seen.hint, seen.goal ? follow : explore[this.map], "The hint tells how to go on");
        const goal = typeof to === "function" ? to(seen) : to;
        assert.ok(goal, `There is a goal to walk to: ${JSON.stringify(seen.quests)}`);
        if (Math.hypot(goal.x - seen.x, goal.z - seen.z) <= within) return seen;
        const { beasts, berth } = sights[this.map];
        const everybody = [...Object.values(seen.people).map(([x, z]) => ({ x, z, r: 1.1 })), ...seen.fauna.slice(0, beasts).map(([x, , z]) => ({ x, z, r: berth }))];
        // Walk around them all, except whoever he is going to see.
        const crowd = everybody.filter((one) => Math.hypot(one.x - goal.x, one.z - goal.z) > .3);
        this.ground.tread(seen.x, seen.z);
        // Standing still means a wall only if the game really moved on meanwhile.
        if (before && seen.frame > round && seen.frame - before.frame > 2) {
          // Each axis is stopped on its own, so the one that did not move tells where something stands.
          const reach = (tapped || Math.min((now - before.now) / 1000, (seen.frame - before.frame) / 60)) * speed;
          const halted = (moved, wanted) => Math.abs(wanted) > .05 && Math.abs(moved) < Math.abs(wanted) * .15;
          const [stopX, stopZ] = [halted(seen.x - before.x, way.x * reach), halted(seen.z - before.z, way.z * reach)];
          if (stopX || stopZ) {
            const passing = everybody.some((one) => Math.hypot(one.x - seen.x, one.z - seen.z) < one.r + .4);
            if (stopX) this.ground.bump(seen, Math.sign(way.x), 0, passing);
            if (stopZ) this.ground.bump(seen, 0, Math.sign(way.z), passing);
            route = null;
          }
        }
        // Nowhere new for a while: in a corner, or back and forth past a gap. Step aside, best where there is room, and look again.
        if (!since || Math.hypot(seen.x - since.x, seen.z - since.z) > 2.2) since = { x: seen.x, z: seen.z, now };
        else if (now - since.now > 3000) {
          since.now = now;
          const aside = ways.filter((each) => each !== way && !this.ground.swallows(seen, each, caution)).sort(() => Math.random() - .5);
          const step = aside.find(({ x, z }) => this.ground.clear(seen, { x: seen.x + x * 1.2, z: seen.z + z * 1.2 }, crowd, now)) ?? aside[0];
          route = way = before = faced = null;
          tapped = 0;
          await this.hold(step?.keys ?? []);
          await sleep(200 + Math.random() * 250);
          continue;
        }
        if (tapped) { tapped = 0; way = before = null; }
        if (!route || now - planned > 900) {
          // Around everybody if possible, otherwise past them, otherwise past those who will have moved on by then.
          route = this.ground.route(seen, goal, within, company = crowd, now) ?? this.ground.route(seen, goal, within, company = [], now) ?? this.ground.route(seen, goal, within, [], Number.MAX_VALUE);
          planned = now;
          // Somebody he is looking for may stand where he cannot go. They will not stay there for ever.
          if (!route) { way = before = null; await this.hold([]); await sleep(300); continue; }
        }
        const away = (point) => Math.hypot(point.x - seen.x, point.z - seen.z);
        const ahead = route.findLast((point) => away(point) < 7 && this.ground.clear(seen, point, company, now))
          ?? route[Math.min(route.length - 1, 2 + route.reduce((nearest, point, index) => away(point) < away(route[nearest]) ? index : nearest, 0))];
        const along = (each) => each.x * (ahead.x - seen.x) + each.z * (ahead.z - seen.z);
        const safe = ways.filter((each) => !this.ground.swallows(seen, each, .9));
        const open = safe.filter((each) => along(each) > 0 && this.ground.clear(seen, { x: seen.x + each.x * .7, z: seen.z + each.z * .7 }, [], now));
        const offered = [open, safe, ways].find(({ length }) => length);
        const best = offered.reduce((a, b) => along(b) > along(a) ? b : a);
        // Not every step a new direction: only when it is clearly the better one, or the old one leads nowhere.
        if (!offered.includes(way) || along(best) > along(way) * 1.08) {
          if (best !== faced) round = seen.frame + 8 + 4 * (faced ? Math.acos(Math.max(-1, Math.min(1, best.x * faced.x + best.z * faced.z))) : Math.PI);
          way = faced = best;
          before = null;
          await this.hold(best.keys);
        }
        if (!before || seen.frame - before.frame > 2) before = { x: seen.x, z: seen.z, frame: seen.frame, now };
        // Toward a portal only in short steps: a busy computer may take a moment before he can look again.
        if (this.ground.swallows(seen, way, caution)) { await sleep(70); await this.hold([]); tapped = .07; }
        await sleep(25);
      }
    } finally { await this.hold([]); }
    const { x, z, target } = await this.look();
    assert.fail(`Too far to walk within ${timeout / 1000} s. Got to ${x},${z} at "${target}"`);
  }
  /** Walk until E would do the right thing, and still would once he stands still. */
  async reach(to, wanted) {
    for (let tries = 0; tries < 12; tries++) {
      // Within earshot first. Closer only if somebody or something else is nearer from there.
      await this.walk(to, { within: tries ? .2 : 1.2, until: ({ target }) => wanted(target) });
      await sleep(80);
      const seen = await this.look();
      if (wanted(seen.target)) return seen;
    }
    const { x, z, target } = await this.look();
    assert.fail(`E never does what he came for. At ${x},${z} it means "${target}"`);
  }
  /** Walk up to someone until the hint offers a talk. */
  meet(id) { return this.reach(({ people }) => ({ x: people[id][0], z: people[id][1] }), (target) => target === `person:${id}`); }
  /** Follow the golden arrow until E would do something for this story. */
  follow(quest) { return this.reach(({ goal }) => goal, (target) => target.startsWith(`quest:${quest}:`)); }

  /** Read on until the talk is over or an answer is wanted. Returns every line that was said. */
  async listen() {
    const lines = [];
    for (;;) {
      const { talk } = await this.look();
      if (!talk) return lines;
      if (lines.at(-1) !== talk.line) lines.push(talk.line);
      if (talk.replies.length > 1) return lines;
      // The first press lets them finish the sentence, the second goes on.
      if (this.finger) await this.page.locator(".talk-replies button").tap(); else await this.press("e");
      await this.until("The talk goes on", (seen) => seen.talk?.line !== talk.line || seen.talk?.said !== talk.said || seen.talk?.replies.length !== talk.replies.length);
    }
  }
  /** Give the first or the second answer. */
  async answer(yes) {
    const { talk: { replies } } = await this.look();
    // The panel ignores a press that was still meant for the sentence.
    await sleep(320);
    if (this.finger) await this.page.locator(".talk-replies button").nth(yes ? 0 : 1).tap();
    else { if (!yes) await this.press("ArrowRight"); await this.press("e"); }
    await this.until("The answer is taken", ({ talk }) => talk?.replies.length !== replies.length);
  }
  /** Greet someone and say yes to their story. */
  async accept(id) {
    await this.meet(id);
    await this.use();
    await this.until("A talk opens", ({ talk }) => talk);
    const lines = await this.listen();
    await this.answer(true);
    return [...lines, ...await this.listen()];
  }
  /** Go back to whoever asked and hear the thanks. */
  async handIn(id) {
    await this.meet(id);
    await this.use();
    await this.until("A talk opens", ({ talking }) => talking === id);
    return this.listen();
  }
}
