// The side quests, each played from the first hello to the keepsake.
import assert from "node:assert/strict";
import { sleep } from "./kit.mjs";
import { Visitor } from "./visitor.mjs";

const strings = ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"];
export const every = (goal) => Array.from({ length: goal }, (_, item) => item);

/** How much there is to find or to do in each story. */
export const goals = { lanterns: 4, wisps: 3, fishing: 3, delivery: 3, wreath: 5, horse: 1, song: 3, hens: 3 };

/** The world, the tracker and the browser's memory have to tell the same story. */
export async function expectStory(visitor, id, status, found, tracker) {
  const seen = await visitor.until(`${id} is ${status}, ${found} found, and the tracker says ${tracker ?? "nothing"}`, ({ quests, tracker: line }) => quests[id].status === status && quests[id].found === found && (tracker ? line.includes(tracker) : line === ""));
  const kept = (await visitor.memory())[id];
  assert.deepEqual([kept.status, kept.found.length], [status, found], "Progress is saved at once");
  return seen;
}
export const hears = (visitor, text, timeout) => visitor.until(`A notice says "${text}"`, ({ notices }) => notices.some((notice) => notice.includes(text)), timeout);
/** Without a keyboard the hint names the button instead of the key. */
export function isHinted(visitor, text) {
  const expected = visitor.finger ? text.replace("Tekan E", "Tekan Interaksi") : text;
  return visitor.until(`The hint says "${expected}"`, ({ hint }) => hint === expected);
}

/** A finished story: its keepsake opens the right section, and everything is still there after a reload. */
async function keep(visitor, { id, goal, keepsake, section }) {
  const { page } = visitor;
  await visitor.until("The journal counts one finished story", ({ count }) => count === "1/8");
  await visitor.until("Nothing is left to point at", ({ goal, tracker }) => !goal && !tracker);
  await visitor.press("j");
  await visitor.until("J opens the journal", ({ journal, paused }) => journal && paused);
  const entry = page.locator('.journal-entry[data-status="done"]');
  assert.equal(await entry.count(), 1);
  assert.equal(await entry.locator(".journal-status").innerText(), "Selesai");
  assert.equal(await entry.locator(".keepsake h5").innerText(), keepsake);
  await entry.getByRole("button", { name: `Buka ${section}` }).click();
  await visitor.until("The keepsake opens its section", (seen) => seen.section === section && !seen.journal);
  await visitor.press("Escape");
  await visitor.until("Escape leads back into the game", (seen) => !seen.section && !seen.paused && seen.playing);
  await visitor.reload();
  const { quests, tracker, count } = await visitor.look();
  assert.deepEqual(quests[id], { status: "done", found: goal }, "A finished story survives a reload");
  assert.deepEqual([tracker, count], ["", "1/8"]);
  await visitor.leave();
}

/** Play back the verse he just heard. Returns it. */
export async function repeatVerse(visitor, strum = (note) => visitor.press(strings[note])) {
  const { melody } = await visitor.until("Damar plays a verse and hands over", ({ melody }) => melody?.phase === "repeat");
  assert.equal(melody.heard.length, melody.steps, "Every note of the verse lights up");
  assert.equal(melody.text, "Giliranmu. Ulangi nadanya.");
  for (const note of melody.heard) { await strum(note); await sleep(60); }
  return melody.heard;
}
async function catchOne(visitor, count, text) {
  await isHinted(visitor, "Tekan E untuk melempar kail.");
  await visitor.use();
  await visitor.until("Something bites", ({ bobber }) => bobber === "bite", 12000);
  await visitor.use();
  await visitor.until(`Catch ${count} is on land`, ({ quests }) => quests.fishing.found === count);
  await hears(visitor, text);
}

/** Every story takes the same options as Visitor.arrive(), for example { reduced: true }. */
export const stories = {
  async lanterns(stage, options) {
    const visitor = await Visitor.arrive(stage, options);
    const fresh = await visitor.look();
    assert.ok(Object.values(fresh.quests).every(({ status, found }) => status === "new" && !found), "Every story waits to be asked for");
    assert.deepEqual([fresh.tracker, fresh.goal, fresh.count, fresh.notices], ["", null, "0/8", []], "Nothing pops up uninvited");
    await visitor.meet("witch");
    await isHinted(visitor, "Nyai Lumut. Tekan E untuk mengobrol.");

    const { x, z, camera } = await visitor.look();
    await visitor.use();
    await visitor.until("The camera comes closer", (seen) => seen.talk?.name === "Nyai Lumut" && seen.talking === "witch" && seen.camera !== camera);
    await visitor.page.keyboard.down("s");
    await sleep(250);
    await visitor.page.keyboard.up("s");
    const engaged = await visitor.look();
    assert.deepEqual([engaged.x, engaged.z], [x, z], "Nobody walks off in the middle of a talk");
    assert.equal((await visitor.listen()).length, 3);
    assert.deepEqual((await visitor.look()).talk.replies, ["Mau, di mana suluhnya?", "Nanti dulu, ya"]);
    await visitor.answer(false);
    assert.deepEqual(await visitor.listen(), ["Tidak apa-apa. Gelapnya juga tidak ke mana-mana."]);
    const refused = await visitor.until("The game goes on", ({ talk, playing }) => !talk && playing);
    assert.deepEqual([refused.quests.lanterns.status, refused.tracker, await visitor.memory()], ["new", "", null], "No means no");

    const said = await visitor.accept("witch");
    assert.equal(said.at(-1), "Cari tiang batu yang dingin di pinggir jalan setapak. Dekati, lalu tekan E.");
    await hears(visitor, "Cerita baru");
    await expectStory(visitor, "lanterns", "active", 0, "Nyalakan suluh batu di tepi jalan");
    // Whoever asks again while it is still dark hears a reminder, unless a brazier is in reach already.
    const near = await visitor.until("E does something here", ({ target }) => target);
    if (near.target === "person:witch") {
      await visitor.use();
      await visitor.until("She talks", ({ talk }) => talk);
      assert.deepEqual(await visitor.listen(), ["Masih ada suluh yang padam. Susuri jalan setapaknya pelan-pelan."]);
    }
    const lit = new Set();
    for (let count = 1; count <= 4; count++) {
      const { target } = await visitor.follow("lanterns");
      lit.add(target);
      await isHinted(visitor, "Suluh ini padam. Tekan E untuk menyalakannya.");
      await visitor.use();
      await visitor.until("It is lit, and lit once", (seen) => seen.target !== target);
      if (count < 4) {
        await hears(visitor, `${count} dari 4 suluh.`);
        const seen = await expectStory(visitor, "lanterns", "active", count, `${count} dari 4 suluh`);
        assert.ok(seen.goal, "The arrow moves on to the next one");
      }
    }
    assert.equal(lit.size, 4);
    await hears(visitor, "4 dari 4 suluh. Kembali ke Nyai Lumut.");
    await expectStory(visitor, "lanterns", "ready", 4, "Kembali ke Nyai Lumut");
    assert.equal((await visitor.handIn("witch"))[0], "Nah, sekarang kabutnya tahu diri.");
    await hears(visitor, "Cerita selesai");
    await expectStory(visitor, "lanterns", "done", 4);
    await visitor.meet("witch");
    await visitor.use();
    await visitor.until("She talks", ({ talk }) => talk);
    assert.deepEqual(await visitor.listen(), ["Suluhnya masih menyala semua. Kerjamu rapi."]);
    await keep(visitor, { id: "lanterns", goal: 4, keepsake: "Cerita dari altar", section: "Tentang" });
  },

  async wisps(stage, options) {
    const visitor = await Visitor.arrive(stage, options);
    await visitor.accept("wraith");
    await expectStory(visitor, "wisps", "active", 0, "Antar arwah kecil pulang ke altar");
    await visitor.walk(({ goal }) => goal, { until: ({ notices }) => notices.some((text) => text.includes("Arwah kecil ini mengikutimu")) });
    // A shortcut carries the visitor off; whoever follows him comes along.
    await visitor.menu("Kontak").click();
    await visitor.until("A shortcut works with someone at his heels", ({ section }) => section === "Kontak");
    await visitor.press("Escape");
    await visitor.until("Back in the game", ({ section, playing }) => !section && playing);
    await visitor.walk({ x: 1.6, z: 2.6 }, { until: ({ quests }) => quests.wisps.found });
    await expectStory(visitor, "wisps", "active", 1, "1 dari 3 arwah");
    await visitor.walk(({ goal }) => goal ?? { x: 0, z: 2.6 }, { until: ({ quests }) => quests.wisps.status === "ready", timeout: 60000 });
    await hears(visitor, "3 dari 3 arwah. Kembali ke Sela.");
    await expectStory(visitor, "wisps", "ready", 3, "Kembali ke Sela");
    assert.equal((await visitor.handIn("wraith"))[0], "Dengar? Sunyi.");
    await expectStory(visitor, "wisps", "done", 3);
    await keep(visitor, { id: "wisps", goal: 3, keepsake: "Bekal pengembara", section: "Keahlian" });
  },

  async fishing(stage, options) {
    const visitor = await Visitor.arrive(stage, options);
    await visitor.accept("fisherman");
    await expectStory(visitor, "fishing", "active", 0, "Tarik joran saat pelampung tenggelam");
    await isHinted(visitor, "Tekan E untuk melempar kail.");
    await visitor.use();
    await visitor.until("The line is out", ({ bobber, notices }) => bobber === "waiting" && !notices.length);
    await isHinted(visitor, "Tunggu sampai pelampungnya tenggelam...");
    await visitor.use();
    await isHinted(visitor, "Terlalu cepat. Tunggu pelampungnya tenggelam dulu.");
    await visitor.until("Something bites", ({ bobber, hint }) => bobber === "bite" && hint === "Sekarang! Tekan E!");
    await visitor.until("Too late: it goes on waiting", ({ bobber }) => bobber === "waiting");
    await isHinted(visitor, "Yah, lepas. Umpannya masih ada, coba lagi.");
    // Nothing happens behind a paused game: the bite waits for him.
    await visitor.until("Something bites again", ({ bobber }) => bobber === "bite");
    await visitor.press("Escape");
    await visitor.until("The game is paused", ({ paused }) => paused);
    await sleep(2500);
    assert.equal((await visitor.look()).bobber, "bite", "A pause stops the clock of a bite");
    await visitor.press("Escape");
    await visitor.use();
    await visitor.until("The first catch is on land", ({ quests }) => quests.fishing.found === 1);
    await hears(visitor, "Sepatu bot tua. Bukan ukuranku.");
    // Walking away only stops it.
    await isHinted(visitor, "Tekan E untuk melempar kail.");
    await visitor.use();
    await visitor.until("The line is out", ({ bobber }) => bobber === "waiting");
    const { x, z } = await visitor.look();
    await visitor.walk({ x: x + 3, z: z - 1 }, { until: ({ bobber }) => bobber === "idle" });
    // Still beside him, or back again and he has to be asked first.
    const { target } = await visitor.reach(({ goal }) => goal, (target) => target === "quest:fishing:rod" || target === "person:fisherman");
    if (target === "person:fisherman") {
      await visitor.use();
      await visitor.until("He talks", ({ talk }) => talk);
      assert.deepEqual(await visitor.listen(), ["Jorannya menunggu. Berdiri di sebelahku, lalu lempar kailnya."]);
    } else {
      await isHinted(visitor, "Tekan E untuk melempar kail.");
      await visitor.use();
    }
    await visitor.until("Something bites", ({ bobber }) => bobber === "bite", 12000);
    await visitor.use();
    await visitor.until("Catch 2 is on land", ({ quests }) => quests.fishing.found === 2);
    await catchOne(visitor, 3, "Berat sekali... oh, sebuah botol!");
    await expectStory(visitor, "fishing", "ready", 3, "Bicara dengan Pak Tulang");
    assert.equal((await visitor.handIn("fisherman"))[0], "Botol berisi surat! Tolong bacakan, kacamataku hilang.");
    await expectStory(visitor, "fishing", "done", 3);
    await keep(visitor, { id: "fishing", goal: 3, keepsake: "Surat dalam botol", section: "Proyek" });
  },

  async delivery(stage, options) {
    const visitor = await Visitor.arrive(stage, options);
    await visitor.accept("bakso-seller");
    await expectStory(visitor, "delivery", "active", 0, "Antar bakso selagi panas");
    const pickUp = async (name) => {
      const { target } = await visitor.follow("delivery");
      assert.match(target, /:take:/);
      await isHinted(visitor, `Tekan E untuk mengambil pesanan ${name}.`);
      await visitor.use();
      await hears(visitor, `Selagi panas, antar ke ${name}.`);
      return visitor.until("The tracker tells how hot it still is", ({ gauge, left }) => gauge === "Masih panas" && left > .9);
    };
    const { left: warm } = await pickUp("Sela");
    if (options?.reduced) {
      await visitor.never("Without motion nobody is hurried", ({ left }) => left < warm, 3000);
    } else {
      // Dawdling has a price, but it is only ever the way back to the stall. A pause stops the clock.
      await visitor.until("It gets colder", ({ left }) => left < warm);
      await visitor.press("Escape");
      const { left } = await visitor.until("The game is paused", ({ paused }) => paused);
      await sleep(2500);
      assert.equal((await visitor.look()).left, left, "Behind a paused game the soup stays hot");
      await visitor.press("Escape");
      await visitor.until("He is told to hurry", ({ gauge, notices }) => gauge === "Mulai dingin" && notices.some((text) => text.includes("Buruan")), 30000);
      await visitor.until("Too late", ({ gauge, notices }) => gauge === "Sudah dingin" && notices.some((text) => text.includes("Tukar dulu")), 20000);
      const { target } = await visitor.follow("delivery");
      assert.equal(target, "quest:delivery:swap");
      await isHinted(visitor, "Tekan E untuk menukar dengan yang panas.");
      await visitor.use();
      await visitor.until("A fresh one", ({ gauge }) => gauge === "Masih panas");
    }
    const thanks = ["Hangat. Aku hampir lupa rasanya.", "Resep manjur. Diminum tiga kali sehari.", "Enak... Mangkuknya juga enak."];
    for (const [index, name] of ["Sela", "Tabib Gagak", "Si Gempal"].entries()) {
      if (index) await pickUp(name);
      const { target } = await visitor.follow("delivery");
      assert.equal(target, `quest:delivery:give:${index}`, "The arrow leads to whoever ordered");
      await isHinted(visitor, `Tekan E untuk memberikan bakso ke ${name}.`);
      await visitor.use();
      // A notice goes by itself, so it is looked for before the long thanks.
      await hears(visitor, `${index + 1} dari 3 pesanan.`);
      await visitor.until(`${name} says thank you`, ({ spoken, notices }) => [...spoken, ...notices].some((text) => text.includes(thanks[index])));
      await visitor.until("His hands are free again", ({ gauge }) => !gauge);
      if (index < 2) await expectStory(visitor, "delivery", "active", index + 1, `${index + 1} dari 3 pesanan`);
    }
    await expectStory(visitor, "delivery", "ready", 3, "Kembali ke Kang Ujang");
    assert.equal((await visitor.handIn("bakso-seller"))[0], "Habis semua? Hebat! Tapi... kok mangkuknya kurang satu?");
    await expectStory(visitor, "delivery", "done", 3);
    await keep(visitor, { id: "delivery", goal: 3, keepsake: "Kartu kurir", section: "Proyek" });
  },

  async wreath(stage, options) {
    const visitor = await Visitor.arrive(stage, { map: "meadow", ...options });
    await visitor.accept("paladin");
    await expectStory(visitor, "wreath", "active", 0, "Petik bunga yang berkilau");
    for (let count = 1; count <= 5; count++) {
      const { target } = await visitor.follow("wreath");
      await isHinted(visitor, "Bunga ini berkilau. Tekan E untuk memetiknya.");
      await visitor.use();
      await visitor.until("It is picked, and picked once", (seen) => seen.target !== target);
      await hears(visitor, `${count} dari 5 bunga.`);
      await expectStory(visitor, "wreath", "active", count, count < 5 ? `${count} dari 5 bunga` : "Letakkan bunga di dekat sang ksatria");
    }
    // Laying them down comes before his own section, and only once.
    const { target } = await visitor.follow("wreath");
    assert.equal(target, "quest:wreath:place");
    await isHinted(visitor, "Tekan E untuk meletakkan bunga di dekat sang ksatria.");
    await visitor.use();
    await expectStory(visitor, "wreath", "ready", 5, "Kembali ke Ayunda");
    await visitor.reach({ x: 0, z: 0 }, (target) => target === "station:0");
    await visitor.use();
    await visitor.until("E opens his section again", ({ section }) => section === "Tentang");
    await visitor.press("Escape");
    await visitor.until("Back in the game", ({ section, playing }) => !section && playing);
    assert.equal((await visitor.handIn("paladin"))[0], "Lihat, kupu-kupunya ikut datang.");
    await expectStory(visitor, "wreath", "done", 5);
    await keep(visitor, { id: "wreath", goal: 5, keepsake: "Perhatian pada detail", section: "Tentang" });
  },

  async horse(stage, options) {
    const visitor = await Visitor.arrive(stage, { map: "meadow", ...options });
    await visitor.accept("knight");
    await expectStory(visitor, "horse", "active", 0, "Cari kuda putih di dekat kincir");
    await visitor.follow("horse");
    await isHinted(visitor, "Ini Angin. Tekan E untuk menuntunnya.");
    await visitor.use();
    await hears(visitor, "Angin mengikutimu. Jalan ke perkemahan.");
    await expectStory(visitor, "horse", "active", 1, "Tuntun Angin ke perkemahan");
    const beside = ({ x, z, fauna }) => Math.min(...fauna.slice(0, 3).map(([hx, , hz]) => Math.hypot(hx - x, hz - z)));
    await visitor.until("Angin stays at his heels", (seen) => beside(seen) < 3.2);
    // Being put somewhere else, or leaving for the other map and back, does not lose him.
    await visitor.button("Kembali ke titik awal").click();
    await visitor.until("Angin follows a jump across the map", (seen) => Math.hypot(seen.x - 3.5, seen.z - 2.5) < 1 && beside(seen) < 3.2);
    await visitor.button("Pindah ke map Hutan Rawa").click();
    await visitor.settle("swamp");
    await visitor.button("Pindah ke map Padang Ksatria").click();
    await visitor.settle("meadow");
    await visitor.until("Angin waited", (seen) => beside(seen) < 3.2);
    await expectStory(visitor, "horse", "active", 1, "Tuntun Angin ke perkemahan");
    await visitor.walk(({ goal }) => goal, { until: ({ goal, x, z }) => goal && Math.hypot(goal.x - x, goal.z - z) < 7 });
    // The last steps lead right to where Angin wants to stand. Whoever waits there is not shut in between him and the rail.
    const arrive = async () => {
      await visitor.walk({ x: 7.8, z: 13.8 }, { within: .25 });
      await visitor.hold(["d"]);
      // Without motion Angin stands there before he does.
      await visitor.until("He walks up to the rail", ({ x, quests }) => options?.reduced ? quests.horse.status === "ready" : x > 11).finally(() => visitor.hold([]));
    };
    // Word that Angin is home may come at any of these steps, and it does not stay for long.
    await Promise.all([arrive(), hears(visitor, "Angin sudah sampai di perkemahan.", 20000)]);
    await expectStory(visitor, "horse", "ready", 1, "Kembali ke Raka");
    await sleep(3000);
    // He still makes room: whoever goes on gets past him. Without motion nobody stands in his place.
    if (!options?.reduced) {
      const { x } = await visitor.look();
      await visitor.hold(["d"]);
      await visitor.until("Angin lets him through", (seen) => seen.x > x + .3).finally(() => visitor.hold([]));
    }
    assert.equal((await visitor.handIn("knight"))[0], "Angin! Dasar tukang keluyuran.");
    await expectStory(visitor, "horse", "done", 1);
    await keep(visitor, { id: "horse", goal: 1, keepsake: "Pulang dengan selamat", section: "Proyek" });
  },

  async song(stage, options) {
    const visitor = await Visitor.arrive(stage, { map: "meadow", ...options });
    await visitor.accept("bard");
    await expectStory(visitor, "song", "active", 0, "Ulangi nada yang dimainkan Damar");
    await isHinted(visitor, "Tekan E untuk mendengarkan nada.");
    const listen = async () => { await visitor.use(); await visitor.until("The strings come out", ({ melody, talking }) => melody?.phase === "listen" && talking === "bard"); };
    await listen();
    await visitor.press("ArrowUp");
    assert.equal((await visitor.look()).melody.phase, "listen", "Playing along while he shows the verse is not a mistake");
    // A wrong note plays the same verse again.
    await visitor.until("His turn", ({ melody }) => melody?.phase === "repeat", 12000);
    await visitor.press("ArrowDown");
    await visitor.until("A wrong note is answered kindly", ({ melody }) => melody?.phase === "wrong" && melody.text === "Hampir. Dengarkan sekali lagi, ya.");
    assert.deepEqual(await repeatVerse(visitor), [0, 3, 0]);
    await expectStory(visitor, "song", "active", 1, "1 dari 3 bait");
    // Escape stops it without pausing the game, and what was found stays.
    await visitor.until("The second verse starts by itself", ({ melody }) => melody?.phase === "listen");
    await visitor.press("Escape");
    await visitor.until("Escape stops the melody only", ({ melody, paused, playing }) => !melody && !paused && playing);
    await listen();
    // The portfolio comes first, even in the middle of a melody.
    await visitor.menu("Kontak").click();
    await visitor.until("A shortcut ends the melody and opens its section", ({ melody, section }) => !melody && section === "Kontak");
    await visitor.press("Escape");
    await visitor.until("Back in the game", ({ section, playing }) => !section && playing);
    await visitor.meet("bard");
    if (!(await visitor.look()).target.startsWith("quest:")) {
      await visitor.use();
      await visitor.until("He talks", ({ talk }) => talk);
      await visitor.listen();
    } else await visitor.use();
    assert.equal((await repeatVerse(visitor)).length, 4);
    await expectStory(visitor, "song", "active", 2, "2 dari 3 bait");
    assert.equal((await repeatVerse(visitor)).length, 5);
    await expectStory(visitor, "song", "ready", 3, "Bicara dengan Damar");
    await visitor.until("The strings are put away", ({ melody, playing }) => !melody && playing);
    assert.equal((await visitor.handIn("bard"))[0], "Utuh! Laguku utuh lagi!");
    await expectStory(visitor, "song", "done", 3);
    await keep(visitor, { id: "song", goal: 3, keepsake: "Nada pembuka", section: "Kontak" });
  },

  async hens(stage, options) {
    const visitor = await Visitor.arrive(stage, { map: "meadow", ...options });
    await visitor.accept("cook");
    await expectStory(visitor, "hens", "active", 0, "Tangkap ayam, bawa pulang ke kandang");
    // The arrow points at whichever is nearer, the next hen or the coop, so he may bring them home one by one or all together.
    const caught = new Set();
    while (caught.size < 3) {
      const { target } = await visitor.follow("hens");
      // She may be off again before he bends down.
      const near = await visitor.until("The hint tells how, or she is gone", (seen) => seen.hint === "Tekan E untuk menangkap ayam ini." || seen.target !== target);
      if (near.target !== target) continue;
      await visitor.use();
      const { notices } = await visitor.until("She is on his head, or gone", (seen) => seen.target !== target);
      if (notices.some((text) => /kepala|bertumpuk/.test(text))) caught.add(target);
    }
    await visitor.walk(({ goal, x, z }) => goal ?? { x, z }, { until: ({ quests }) => quests.hens.status === "ready" });
    await hears(visitor, "3 dari 3 ayam. Kembali ke Bu Sari.");
    await expectStory(visitor, "hens", "ready", 3, "Kembali ke Bu Sari");
    assert.equal((await visitor.handIn("cook"))[0], "Nah, lengkap! Yang hitam mau juga diajak pulang?");
    await expectStory(visitor, "hens", "done", 3);
    await keep(visitor, { id: "hens", goal: 3, keepsake: "Telur pertama", section: "Proyek" });
  },
};
