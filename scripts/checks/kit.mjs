// What check-browser.mjs and check-quests.mjs share: where the site is, and a way to run many parts at once.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
const args = ["--enable-gpu", "--ignore-gpu-blocklist", ...(process.platform === "win32" ? ["--use-angle=d3d11"] : [])];
const pictures = join(tmpdir(), "portfolio-checks");

export const url = (process.env.PORTFOLIO_URL || "http://127.0.0.1:4173").replace(/\/+$/, "");
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Room for this many worlds at once. With more, all of them get slow, and the clock inside the game with them. */
let room = Number(process.env.WORLDS) || Math.max(2, Math.min(14, Math.floor(availableParallelism() / 2)));
const waiting = [];
function enter() { return room > 0 ? void room-- : new Promise((go) => { waiting.push(go); }); }
function leave() { const next = waiting.shift(); if (next) next(); else room++; }

/** A development server also reports what it cannot compile of some other page. */
const elsewhere = /^\.\/src\//;
function collectErrors(page, errors) {
  page.on("pageerror", (error) => errors.push(error.message));
  // A file that is missing counts as well: the world would do without it, and nobody would notice.
  page.on("console", (message) => { if (message.type() === "error" && !elsewhere.test(message.text())) errors.push(`${message.text()} ${message.location().url}`); });
}
/**
 * A development server swaps new code in whenever somebody saves a file, and puts a button of its own over the game.
 * Neither belongs under a running check. The finished site has no such socket and no such button.
 */
async function holdStill(page) {
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.textContent = "nextjs-portal { display: none; }";
    document.head.append(style);
  }));
  await page.routeWebSocket(/\/_next\//, (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      if (typeof message !== "string" || !/^\{"type":"(?:building|built|reloadPage|serverComponentChanges|turbopack-message)"/.test(message)) socket.send(message);
    });
  });
}

/** Counts the pictures, and the time in the game: however long a picture takes, there it is never more than .04 s. Runs in the page, first of all. */
function keepTime() {
  window.framesSeen = 0;
  window.timeSeen = 0;
  let last;
  requestAnimationFrame(function count(time) {
    window.framesSeen++;
    window.timeSeen += Math.min(time - (last ?? time), 40) / 1000;
    last = time;
    requestAnimationFrame(count);
  });
}

async function runPart(name, play) {
  let began = 0;
  let browser;
  const seconds = () => began ? ((Date.now() - began) / 1000).toFixed(1) : 0;
  const errors = [];
  const pages = new Set();
  /**
   * Every page gets a world and a browser storage of its own. Close it when it is done, others may be waiting for its place.
   * What it reports in the console counts as an error, unless `errors` is false.
   */
  async function open(options, { errors: listen = true } = {}) {
    await enter();
    began ||= Date.now();
    browser ??= chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge", headless: true, args });
    const page = await (await browser).newPage(options);
    pages.add(page);
    page.once("close", () => { pages.delete(page); leave(); });
    if (listen) collectErrors(page, errors);
    await holdStill(page);
    await page.addInitScript(keepTime);
    return page;
  }
  try {
    await play({ open });
    assert.deepEqual(errors, [], "No browser runtime errors");
    console.log(`${name}: OK (${seconds()} s)`);
    return true;
  } catch (error) {
    console.error(`${name}: FAILED after ${seconds()} s\n${error.stack}`);
    if (errors.length) console.error(`Reported by the page:\n${errors.join("\n")}`);
    mkdirSync(pictures, { recursive: true });
    for (const [index, page] of [...pages].entries()) {
      const path = join(pictures, `${name}-${index}.png`);
      await page.screenshot({ path, timeout: 5000 }).then(() => console.error(`How it looked: ${path}`), () => {});
    }
    return false;
  } finally {
    for (const page of pages) await page.close().catch(() => {});
    await (await browser)?.close();
  }
}

/**
 * Run independent parts side by side, each in a browser of its own: separate processes keep many 3D worlds at full
 * speed where a shared one would not. `--part name` runs only that part and may be repeated.
 */
export async function runParts(parts) {
  const wanted = process.argv.flatMap((arg, index, all) => arg === "--part" ? [all[index + 1]] : []);
  const unknown = wanted.filter((name) => !(name in parts));
  if (unknown.length) throw new Error(`No part named ${unknown.join(", ")}. There are: ${Object.keys(parts).join(", ")}`);
  const chosen = Object.entries(parts).filter(([name]) => !wanted.length || wanted.includes(name));
  const began = Date.now();
  const passed = (await Promise.all(chosen.map((part) => runPart(...part)))).filter(Boolean).length;
  console.log(`${passed} of ${chosen.length} parts OK in ${((Date.now() - began) / 1000).toFixed(0)} s`);
  if (passed < chosen.length) process.exitCode = 1;
}
