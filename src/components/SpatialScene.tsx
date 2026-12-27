"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowsClockwise, Compass, MapTrifold, Pause, Play, X } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { navLinks, profile } from "@/data/content";
import { mapInfo, mapOrder, type MapId } from "@/data/maps";
import { ActionButton } from "@/components/hud/ActionButton";
import { Conversation } from "@/components/hud/Conversation";
import { Journal } from "@/components/hud/Journal";
import { JournalButton } from "@/components/hud/JournalButton";
import { pressesControl, useGameKeys } from "@/components/hud/keys";
import { useLabelRoom } from "@/components/hud/label-room";
import { MelodyPad } from "@/components/hud/MelodyPad";
import { Modal } from "@/components/hud/Modal";
import { Notices } from "@/components/hud/Notices";
import { Objective } from "@/components/hud/Objective";
import { useOtherHand } from "@/components/hud/other-hand";
import { QuestTracker } from "@/components/hud/QuestTracker";
import { SoundToggle } from "@/components/hud/SoundToggle";
import { Stick } from "@/components/hud/Stick";
import { setMap, useMap } from "@/components/map-store";
import { clearMoment, leaveConversation, leaveMelody, useConversation, useMelody } from "@/components/quest-store";
import { sound } from "@/components/sound";
import { ThemeToggle } from "@/components/ThemeToggle";
import { isTouch } from "@/components/touch";
import type { GameWorld } from "@/components/game-world";

const directions = [
  { key: "arrowup", label: "Gerak maju", icon: ArrowUp },
  { key: "arrowleft", label: "Gerak kiri", icon: ArrowLeft },
  { key: "arrowdown", label: "Gerak mundur", icon: ArrowDown },
  { key: "arrowright", label: "Gerak kanan", icon: ArrowRight },
];

function portraitFor(index: number, map: MapId) {
  if (index === 0) return { name: mapInfo[map].statue.name, description: "Cerita di balik pembuat dunia ini.", kind: "altar" };
  if (index === 1) return { name: "Gerbang Keahlian", description: "Teknologi yang menjadi bekal setiap proyek.", kind: "portal" };
  if (index === 2) return { name: "Gerbang Proyek", description: "Jelajahi karya yang sudah dibangun.", kind: "portal" };
  return { ...mapInfo[map].guide, kind: "npc" };
}

type Status = "loading" | "ready" | "error";
// The biggest part is on its way before the page has come to life. Whoever asks again while it comes gets the same one.
if (typeof window !== "undefined") import("@/components/game-world").catch(() => {});

/** A click on a button leaves the focus with the world: losing it lets go of every key, and the space bar would press that button again instead of jumping. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

function InteractionPortrait({ index, map, world, status }: { index: number; map: MapId; world: RefObject<GameWorld | null>; status: Status }) {
  const host = useRef<HTMLDivElement>(null);
  const portrait = portraitFor(index, map);
  useEffect(() => {
    if (!host.current || !world.current || status !== "ready") return;
    const element = host.current;
    try { return world.current.preview(element, index); }
    catch { element.dataset.preview = "error"; }
  }, [index, world, status]);
  return <aside className="interaction-portrait" aria-label={`Aset interaksi: ${portrait.name}`} data-asset={portrait.kind}>
    <div ref={host} className="interaction-portrait-stage" data-preview={status === "error" ? "error" : "loading"}>
      <p className="portrait-loading">Menyiapkan aset...</p>
      <p className="portrait-fallback">Pratinjau 3D tidak tersedia.</p>
    </div>
    <div className="interaction-portrait-caption"><h3>{portrait.name}</h3><p>{portrait.description}</p></div>
  </aside>;
}

/** The game and everything around it. */
export function SpatialScene({ children }: { children: ReactNode[] }) {
  const viewport = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const bubbles = useRef<HTMLDivElement>(null);
  const hint = useRef<HTMLParagraphElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const notebook = useRef<HTMLDialogElement>(null);
  const game = useRef<GameWorld | null>(null);
  const otherHand = useOtherHand();
  const [status, setStatus] = useState<Status>("loading");
  const [paused, setPaused] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [journal, setJournal] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const map = useMap();
  const info = mapInfo[map];
  const otherMap = mapOrder[(mapOrder.indexOf(map) + 1) % mapOrder.length];
  const talking = useConversation() !== null;
  const playing = useMelody() !== null;
  /** Someone has the visitor's attention, so the walking controls step aside. */
  const engaged = talking || playing;
  const covered = active !== null || journal;
  const halted = paused || covered;

  const focusGame = useCallback(() => viewport.current?.focus({ preventScroll: true }), []);
  useLabelRoom(labels);

  function travel(to: MapId) {
    setStatus("loading");
    setPaused(false);
    setJournal(false);
    setMap(to);
    focusGame();
  }

  const openPortal = useCallback((index: number) => {
    game.current?.pause(true);
    // A section that was closed leaves its step in the history behind. The next one takes that place, or going back would lead nowhere once for each.
    if (window.location.hash !== navLinks[index].href) window.history[window.history.state?.section ? "replaceState" : "pushState"]({ section: true }, "", navLinks[index].href);
    setJournal(false);
    setActive(index);
  }, []);

  useEffect(() => {
    function syncHash() {
      const index = navLinks.findIndex((link) => link.href === window.location.hash);
      if (index >= 0) setJournal(false);
      setActive(index < 0 ? null : index);
    }
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  useEffect(() => {
    let disposed = false;
    let world: GameWorld | undefined;
    import("@/components/game-world").then(({ createGameWorld }) => {
      if (disposed || !viewport.current || !hint.current || !labels.current || !bubbles.current) return;
      world = createGameWorld(map, { host: viewport.current, hint: hint.current, labels: labels.current, bubbles: bubbles.current }, openPortal, () => { clearMoment(); setStatus("error"); });
      game.current = world;
      world.pause(!!dialog.current?.open || !!notebook.current?.open);
      return world.ready().then(() => { if (!disposed) setStatus((now) => now === "loading" ? "ready" : now); });
    }).catch(() => { if (!disposed) setStatus("error"); });
    // The world goes first: it knows that a talk it ends has not been heard to the end.
    return () => { disposed = true; world?.dispose(); clearMoment(); game.current = null; };
  }, [attempt, map, openPortal]);

  useEffect(() => {
    if (!covered) return;
    sound.play("open");
    return () => sound.play("close");
  }, [covered]);
  useEffect(() => {
    game.current?.pause(halted);
    sound.pause(halted);
  }, [halted]);
  // The portfolio comes first: opening a section ends whatever was going on.
  useEffect(() => {
    if (active !== null) { leaveConversation(); leaveMelody(); }
  }, [active]);
  useEffect(() => {
    if (!engaged) return;
    game.current?.clearInput();
    // The panel takes the focus with it when it goes, unless the visitor has already moved on.
    return () => { if (document.activeElement === document.body) focusGame(); };
  }, [engaged, focusGame]);

  useGameKeys(!covered, (key, event) => {
    if (key === "escape" && paused) { if (!event.repeat) setPaused(false); return true; }
    // A conversation and a melody listen for their own keys.
    if (engaged) return false;
    if (key === "j") { if (!event.repeat) setJournal(true); return true; }
    if (status !== "ready" || paused || (key === " " && pressesControl(event))) return false;
    if (key === "escape") { if (!event.repeat) { game.current?.clearInput(); setPaused(true); } }
    else if (key === "e") { if (!event.repeat) game.current?.interact(); }
    else return game.current?.setKey(key, true) ?? false;
    return true;
  });
  useEffect(() => {
    function keyUp(event: KeyboardEvent) {
      // A Mac reports no other key that is let go while Cmd is held, and Option changes its name.
      if (event.key === "Meta" || event.key === "Alt") game.current?.clearInput();
      // A form that the browser fills in by itself lets go of a key without a name.
      else if (event.key) game.current?.setKey(event.key.toLowerCase(), false);
    }
    window.addEventListener("keyup", keyUp);
    return () => window.removeEventListener("keyup", keyUp);
  }, []);

  function returnToGame() {
    // Word of the closing comes late: quick steps back and forward may have opened a section again by now.
    if (dialog.current?.open) return;
    game.current?.leavePortal();
    // Closed by going back? Then the address is right already.
    if (active !== null && navLinks.some((link) => link.href === window.location.hash)) window.history.replaceState({ section: window.history.state?.section }, "", window.location.pathname + window.location.search);
    setActive(null);
    game.current?.pause(paused);
    focusGame();
  }

  return (
    <div className="game-exhibit game-fullscreen" data-status={status} data-map={map} data-paused={halted} {...otherHand}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) game.current?.clearInput(); }}>
      <div ref={viewport} className="game-viewport" tabIndex={status === "ready" ? 0 : -1} role="group" aria-label="Dunia 3D, kendalikan pengembara" aria-describedby="game-instructions"
        onPointerDown={focusGame}
        onBlur={() => game.current?.clearInput()} />

      <header className="world-header">
        <div><h1 className="wordmark">{profile.shortName}<span>.</span></h1><p>Portfolio world</p></div>
        <div className="world-tools" onMouseDown={keepFocus}>
          <JournalButton onOpen={() => setJournal(true)} />
          <button type="button" className="icon-button map-switch" disabled={status === "loading"} aria-label={`Pindah ke map ${mapInfo[otherMap].name}`} onClick={() => travel(otherMap)}><MapTrifold size={18} /><span>{mapInfo[otherMap].name}</span></button>
          <SoundToggle />
          <ThemeToggle />
          <button type="button" className="icon-button" disabled={status !== "ready"} aria-label={paused ? "Lanjutkan game" : "Jeda game"} onClick={() => setPaused(!paused)}>{paused ? <Play size={18} /> : <Pause size={18} />}</button>
          <button type="button" className="icon-button" disabled={status !== "ready"} aria-label="Kembali ke titik awal" onClick={() => game.current?.reset()}><ArrowsClockwise size={18} /></button>
        </div>
      </header>
      <Notices held={halted} busy={engaged} onJournal={() => setJournal(true)} />

      <div ref={labels} className="world-portal-labels" role="group" aria-label="Tempat interaksi di dunia" inert={engaged || paused || status !== "ready"}>
        {navLinks.map((link, index) => <button type="button" key={link.href} aria-label={index === 0 ? `${info.statue.label} ${link.label}, baca cerita Wildan` : index === 3 ? `${info.guide.label} ${link.label}, bicara dengan ${info.guide.name}` : `Masuk portal ${link.label}`} onClick={() => { game.current?.visit(index); openPortal(index); }}><span>{index === 0 ? info.statue.label : index === 3 ? info.guide.label : "PORTAL"}</span>{link.label}<span aria-hidden="true">↗</span></button>)}
      </div>

      <div ref={bubbles} className="world-bubbles" aria-hidden="true"><p /><p /><p /></div>

      {status !== "ready" && <div className="world-loading" role="status">
        {status === "loading" ? <><div className="game-loading-island" /><p>Menyiapkan {info.name}...</p></> : <><p>Dunia 3D belum bisa dimuat.<br />Buka konten lewat menu di bawah.</p><button type="button" className="button button-quiet" onClick={() => { setStatus("loading"); setPaused(false); setAttempt(attempt + 1); }}>Coba lagi</button></>}
      </div>}
      {paused && !covered && <div className="game-pause-label" role="status">Game dijeda<span>{isTouch() ? "Ketuk tombol putar untuk lanjut" : <>Tekan <kbd>Esc</kbd> untuk lanjut</>}</span></div>}

      <div className="world-guide">
        <aside className="world-objective"><Compass size={20} /><div><strong>{info.title}</strong><Objective map={map} /></div></aside>
        <QuestTracker map={map} />
      </div>
      <div className="world-bottom" data-away={engaged}>
        <p ref={hint} className="game-hint" role="status">{info.hint}</p>
        <div className="game-control-bar" onMouseDown={keepFocus}>
          {/* A touch screen shows the stick, everything else the arrows. */}
          <div className="game-pad">
            <Stick disabled={status !== "ready" || paused} onLean={(x, y) => game.current?.steer(x, y)} />
            <div className="game-dpad" role="group" aria-label="Kontrol gerakan">
              {directions.map(({ key, label, icon: Icon }) => <button type="button" key={key} aria-label={label} disabled={status !== "ready" || paused}
                onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); game.current?.setKey(key, true); }}
                onPointerUp={(event) => { game.current?.setKey(key, false); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
                onPointerCancel={() => game.current?.setKey(key, false)} onLostPointerCapture={() => game.current?.setKey(key, false)}
                onKeyDown={(event) => { if (event.key === " " || event.key === "Enter") { event.preventDefault(); game.current?.setKey(key, true); } }}
                onKeyUp={() => game.current?.setKey(key, false)} onBlur={() => game.current?.setKey(key, false)}><Icon size={18} /></button>)}
            </div>
          </div>
          <p id="game-instructions" className="game-instructions">Langsung gunakan keyboard untuk bermain<br /><kbd>WASD / ↑ ↓ ← →</kbd> berjalan&ensp;·&ensp;<kbd>Space</kbd> lompat<br /><kbd>E</kbd> interaksi&ensp;·&ensp;<kbd>J</kbd> jurnal&ensp;·&ensp;<kbd>Esc</kbd> jeda</p>
          <div className="game-action-buttons">
            <ActionButton disabled={status !== "ready" || paused} onAct={() => game.current?.jump()}>Lompat <kbd>Space</kbd></ActionButton>
            <ActionButton disabled={status !== "ready" || paused} onAct={() => game.current?.interact()}>Interaksi <kbd>E</kbd></ActionButton>
          </div>
        </div>
        <nav className="world-shortcuts" aria-label="Akses cepat portfolio">
          {/* Links, so that a tap on a slow line counts even before the page is awake: the address opens the section then. */}
          {navLinks.map((link, index) => <a key={link.href} href={link.href} onClick={(event) => { event.preventDefault(); game.current?.visit(index); openPortal(index); }}>{link.label}</a>)}
        </nav>
      </div>
      <Conversation paused={halted} />
      <MelodyPad paused={halted} />

      <Modal ref={dialog} open={active !== null} className="portal-modal" aria-labelledby="portal-title" onClose={returnToGame}>
        <div className="portal-modal-header"><div><span className="mono-label">{active === 0 ? info.statue.name : active === 3 ? info.guide.name : "Portal portfolio"}</span><h2 id="portal-title">{active === null ? "Portfolio" : navLinks[active].label}</h2></div><button type="button" className="icon-button" aria-label="Tutup modal dan kembali bermain" onClick={() => dialog.current?.close()} autoFocus><X size={22} /></button></div>
        {/* A new body for every section, so each one begins at its top, whichever of the two boxes scrolls. */}
        <div className="portal-modal-body" key={active}>
          <div className="portal-modal-content">{active !== null && children[active]}</div>
          {active !== null && <InteractionPortrait index={active} map={map} world={game} status={status} />}
        </div>
        <div className="portal-modal-footer"><span>Game dijeda selama kamu menjelajah.</span><button type="button" className="text-link" onClick={() => dialog.current?.close()}>Kembali bermain <kbd>Esc</kbd></button></div>
      </Modal>
      <Journal ref={notebook} open={journal} map={map} onClose={() => { setJournal(false); focusGame(); }} onSection={openPortal} onTravel={travel} />
    </div>
  );
}
