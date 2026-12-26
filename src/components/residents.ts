import * as THREE from "three";
import { createPaths } from "@/components/paths";
import type { Person } from "@/components/people/cast";
import type { Action } from "@/components/people/motion";
import { flat, smooth } from "@/components/quests/stage";
import { angleTo, courtesy, createSpacing, eyeLevel, type Chat, type Creature, type Point, type Resident, type Toolkit } from "@/components/world-kit";

/** Something to sit on: where, which way to look, and where to stand before sitting down. */
export type Seat = Point & { facing: number; from: Point; /** What whoever sits there is served. */ meal?: Meal };
export type Meal = { root: THREE.Object3D; /** Right before somebody takes it. */ serve: () => void; clear: () => void };
/** Walk to a place, and do something there that has to do with it. */
export type Errand = {
  act: Action;
  /** Asked again all the time, because it may be somebody who walks about. */
  to: () => Point;
  /** How near he goes, and from how far away he still bothers. */
  within: number; reach: number;
  seconds?: number;
  /** Whoever he wants to have a word with there. */
  with?: () => Neighbour;
  seat?: Seat;
};
/** What a day is made of: a stroll, something to do on the spot, or an errand. */
export type Activity = "walk" | Action | Errand;

/** Someone with a name, as the map itself sees them. */
export type Neighbour = Resident & {
  /** What they are up to, in one word. */
  doing: () => string;
  /** `wish` is where the visitor is trying to go, one unit long, or zero when he stands. */
  update: (dt: number, player: THREE.Vector3, wish: Point) => void;
  /** Take on the current state at once, for reduced motion. */
  settle: (player: THREE.Vector3) => void;
  /** With `instant` they are there at once: at rest nobody is seen walking over. */
  setNight: (night: boolean, instant?: boolean) => void;
  /** Somebody else has something to say. False when they have no time. */
  meet: (chat: Chat | null) => boolean;
};

type Traits = {
  id: string;
  person: Person;
  /** How high above the ground a marker or a speech bubble floats. */
  top: number;
  /** How they greet a visitor from afar, the first time. */
  greets?: Action;
};
export type Habits = Traits & {
  home: Point; heading?: number;
  day: readonly Activity[];
  /** Where and how they spend the hours after dark, if not the same way. */
  evening?: { home: Point; heading?: number; day: readonly Activity[] };
  /** Which part of the day the map opens with. */
  start?: number;
  /** Units per second. */
  speed: number;
  /** Room they take up. */
  radius: number;
};

const cheerTime = 1.9;
const hailTime = 2.6;
/** An errand that does not say how long it takes. */
const errandTime = 6;
/** From here on people notice the visitor and follow him with their eyes. */
const notice = 5;
const visitorEyes = 1.55;
/** How long things take, in seconds. Errands bring their own time. */
const lengths: Partial<Record<Action, number>> = { lute: 14, train: 10, aim: 10, haunt: 6, crumble: 6, warm: 9, pick: 3.1 };
/** What is meant for the visitor, and so is done facing him when he is around. */
const outgoing = new Set<string>(["beckon", "stare"]);
/** What can be put aside for somebody who wants to talk. */
const leisure = new Set<string>(["walk", "idle", "look", "errand", "train", "aim", "lute", "sit"]);
/** How far somebody turns to get around what stands in his way, the smallest turn first. */
const detours = [.5, 1, 1.5, 2.1, 2.7];
/** Whoever is being visited already waits while the other one walks up. */
const expected = 3.4;

/** Turn like someone with a body: eased, and never faster than feet can follow. */
const pivot = (from: number, to: number, dt: number, quick: number) => from + THREE.MathUtils.clamp(angleTo(from, to) * Math.min(1, dt * quick), -dt * 3.4, dt * 3.4);
const bearing = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);
/** Eyes and neck go further than the body. */
const glance = (body: number, wanted: number) => body + THREE.MathUtils.clamp(angleTo(body, wanted), -.8, .8);

/** What everybody has in common: being talked to, celebrating, and noticing who comes by. */
function createManners({ id, person, top, greets = "wave" }: Traits) {
  const eyes = new THREE.Vector3();
  const state = { talking: false, words: 0, joy: 0, hail: 0, met: false, told: null as Action | null, chat: null as Chat | null, hand: null as "left" | "right" | null, expecting: false };
  const resident = {
    id, root: person.root, top,
    awaited: () => person.awaited,
    converse(active: boolean, seconds = Infinity) { state.talking = active; state.words = seconds; state.met = true; state.hail = 0; if (active && state.chat) state.chat.left = 0; },
    cheer() { state.joy = cheerTime; },
    perform(action: Action | null) { state.told = action; },
    expect(company: boolean) { state.expecting = company; },
    hold(thing: THREE.Object3D | null) {
      const motion = person.figure?.motion;
      if (!motion) return false;
      if (state.hand) motion.style[state.hand] = null;
      state.hand = null;
      motion.style.eats = thing !== null;
      if (!thing) return true;
      const hand = motion.style.left ? motion.style.right ? null : "right" : "left";
      if (!hand) return false;
      motion.style[state.hand = hand] = "bowl";
      motion.grip(hand, thing);
      return true;
    },
  };
  /** The other one of a chat. */
  const partner = () => state.chat && state.chat.who[state.chat.who[0].id === id ? 1 : 0];
  return {
    state, resident, partner,
    tick(dt: number, away: number) {
      state.words -= dt;
      state.joy = Math.max(0, state.joy - dt);
      state.hail = Math.max(0, state.hail - dt);
      if (!state.met && !state.chat && away < notice - .4) { state.met = true; state.hail = hailTime; }
    },
    /** At rest no time passes that could end a cheer. */
    calm() { state.joy = state.hail = 0; },
    speaks: () => state.talking ? state.words > 0 : !!state.chat?.near && state.chat.who[state.chat.speaker].id === id,
    /** What the body shows, whatever else was planned. */
    act: (planned: Action): Action => state.joy > 0 ? "cheer" : state.told ?? (state.talking ? state.words > 0 ? "talk" : "listen" : state.hail > 0 ? greets
      : state.chat ? !state.chat.near ? "idle" : state.chat.who[state.chat.speaker].id === id ? "talk" : "listen" : planned),
    look(player: THREE.Vector3, away: number) {
      const other = state.talking ? null : partner();
      if (other) return eyes.set(other.root.position.x, other.root.position.y + eyeLevel(other), other.root.position.z);
      return state.talking || state.told || away < notice ? eyes.set(player.x, player.y + visitorEyes, player.z) : null;
    },
  };
}

/** Everybody on a map who has a name: they know the way, keep out of each other's way, and stop for a word. */
export function createSociety(crowd: Creature[], kit: Pick<Toolkit, "isFree" | "landings" | "intrudes" | "wayOut">) {
  const spacing = createSpacing(crowd, kit);
  const { canRoam, giveWay } = spacing;
  // The same rules as for a single step: nobody walks through the places the visitor is put down at.
  const paths = createPaths((x, z) => kit.isFree(x, z) && !kit.landings.some((spot) => (x - spot.x) ** 2 + (z - spot.z) ** 2 < (.3 + (spot.r ?? .6)) ** 2));
  const chats: Chat[] = [];
  const everybody: Neighbour[] = [];
  let surveyed = false;
  function part(chat: Chat) {
    chats.splice(chats.indexOf(chat), 1);
    for (const who of chat.who as [Neighbour, Neighbour]) who.meet(null);
  }

  /** Somebody who spends the day walking about, with one thing to do after another. */
  function createWanderer({ home, heading = 0, day, evening, start = 0, speed, radius, ...traits }: Habits): Neighbour {
    const manners = createManners(traits);
    const { state, resident, tick, calm, act, look, partner, speaks } = manners;
    const { person } = traits;
    const { root } = person;
    const npc = { root, get talking() { return state.talking || sunk > 0; }, action: "walk", age: 0, duration: 3 + start * .3, heading };
    let habits: { home: Point; day: readonly Activity[] } = { home, day };
    let dark: boolean | null = null;
    let step = start;
    let errand: Errand | null = null;
    let way: Point[] = [];
    let held = 0;
    let talked = false;
    let pace = 0;
    let shoved = 0;
    /** Around whatever stood in the way a moment ago: which way, for how long, and on which side he passes things. */
    const detour = { heading: 0, left: 0, side: 1 };
    /** How far he has sat down, from 0 to 1, and where he stood when he began to. */
    let sunk = 0;
    let foot = home;
    let meal: Meal | null = null;
    root.position.set(home.x, 0, home.z);
    root.rotation.y = heading;

    const self: Neighbour = {
      ...resident,
      /** On a seat everybody is about as tall: that is where others look, and where a sign floats. */
      get top() { return THREE.MathUtils.lerp(resident.top, Math.min(resident.top, 1.6), smooth(sunk)); },
      doing: () => state.chat?.near ? "talk" : npc.action === "errand" ? "walk" : npc.action,
      faces: (point) => glance(sunk > 0 && errand?.seat ? errand.seat.facing : bearing(root.position, point), bearing(root.position, point)),
      meet(chat) {
        if (chat && (state.talking || state.told || state.joy > 0 || state.chat || !leisure.has(npc.action) || sunk > 0 && sunk < 1)) return false;
        const mine = state.chat && state.chat.who[0].id === resident.id;
        state.chat = chat;
        if (!chat && mine && sunk === 0) moveOn();
        return true;
      },
      setNight(night, instant) {
        if (night === dark) return;
        const first = dark === null;
        dark = night;
        const next = night && evening ? evening : { home, heading, day };
        if (first) { const { x, z } = paths.nearest(home); root.position.set(x, 0, z); }
        if (next.day === habits.day) return;
        habits = next;
        if (state.chat) state.chat.left = 0;
        // Whoever the visitor is talking to stays with him.
        if (first || instant && !state.talking) {
          sunk = 0;
          const { x, z } = paths.nearest(next.home);
          root.position.set(x, 0, z);
          root.rotation.y = npc.heading = next.heading ?? 0;
          step = 0;
          const now = next.day[0];
          // They have been here for a while already.
          if (typeof now === "object" && now.seat) {
            const { seat } = now;
            errand = now;
            npc.action = now.act;
            npc.age = 0;
            npc.duration = now.seconds ?? errandTime;
            sunk = 1;
            foot = seat.from;
            root.position.set(seat.x, 0, seat.z);
            root.rotation.y = npc.heading = seat.facing;
          } else begin(now);
        } else {
          step = -1;
          if (sunk > 0) npc.age = npc.duration;
          else begin({ act: "look", to: () => habits.home, within: 1.2, reach: 99, seconds: 1.5 });
        }
      },
      update(dt, player, wish) {
        const away = flat(root.position, player);
        tick(dt, away);
        converse(dt);
        const busy = state.talking || state.told !== null || state.joy > 0 || !!state.chat?.near;
        const visiting = npc.action === "errand" && !!errand;
        if (!busy) npc.age += dt;
        const aside = sunk === 0 && !state.talking && makeRoom(dt, player, wish, away);
        const leaving = aside || giveWay(npc, radius, player, dt);
        if (leaving && !aside && state.chat) state.chat.left = 0;
        // Nobody gets up into the visitor: with him right in front of the seat they stay a little longer.
        const cramped = sunk > 0 && !!errand?.seat && flat(errand.seat.from, player) < radius + .35;
        if (npc.age >= npc.duration && !state.chat && !cramped) moveOn();
        if (visiting && errand) approach(errand, dt);
        // Whoever is wanted at home turns back halfway.
        if (state.expecting && visiting && errand?.reach !== 99 && sunk === 0) { if (state.chat) state.chat.left = 0; npc.age = npc.duration; }
        const { seat } = errand ?? {};
        const sits = !!seat && npc.action === errand!.act;
        // Down onto the seat and up again, in one movement with the body.
        if (seat && (sits || sunk > 0)) {
          const wants = sits && (sunk > 0 || Math.abs(angleTo(root.rotation.y, seat.facing)) < .3) ? 1 : 0;
          sunk = THREE.MathUtils.clamp(sunk + (wants ? dt : -dt) / .95, 0, 1);
          root.position.x = THREE.MathUtils.lerp(foot.x, seat.x, smooth(sunk));
          root.position.z = THREE.MathUtils.lerp(foot.z, seat.z, smooth(sunk));
          if (sunk === 1 && errand?.with && !talked && npc.age > 1.8) { talked = true; address(errand.with(), true); }
        }
        const roaming = npc.action === "walk" || npc.action === "errand";
        const other = partner();
        // Whoever is being visited waits; the visitor of the map is let through first.
        const waits = !!other && (state.chat!.near || state.chat!.who[0].id !== resident.id);
        const polite = aside || roaming && !leaving && away < courtesy && !waits;
        const facing = seat && (sits || sunk > 0) ? seat.facing
          : state.talking || state.told || state.joy > 0 || state.hail > 0 && !other ? bearing(root.position, player)
          : waits ? bearing(root.position, other!.root.position)
          : polite || outgoing.has(npc.action) && away < 7 ? bearing(root.position, player) : npc.heading;
        root.rotation.y = pivot(root.rotation.y, facing, dt, busy ? 6 : 4);
        const ready = 1 - Math.abs(angleTo(root.rotation.y, npc.heading)) / 1.1;
        const walks = roaming && !busy && !polite && !leaving && !waits && state.hail <= 0;
        const wanted = walks ? speed * THREE.MathUtils.clamp(ready * 1.6, 0, 1) : 0;
        pace += THREE.MathUtils.clamp(wanted - pace, -dt * 3, dt * 1.8);
        const walked = leaving ? 1.2 : pace > .06 && stride(dt, player) ? pace : 0;
        dine();
        const seated = sits && sunk > .12;
        const planned = seated ? errand!.act : roaming || sits ? "idle" : npc.action as Action;
        // Whoever sits stays seated, with a word and a glance.
        person.update({ dt, speed: walked, action: seated ? planned : act(planned), talking: seated && speaks(), look: look(player, away) });
      },
      settle(visitor) {
        calm();
        // Whoever sits stays seated, and nobody is carried to a seat.
        const first = sunk > 0 ? errand! : habits.day.find((next) => next !== "walk" && typeof next !== "object");
        const seat = typeof first === "object" ? first.seat : undefined;
        if (seat) { sunk = 1; root.position.set(seat.x, 0, seat.z); root.rotation.y = seat.facing; }
        else if (state.talking || state.told) root.rotation.y = bearing(root.position, visitor);
        const planned = typeof first === "object" ? first.act : first as Action | undefined;
        dine();
        person.settle(seat ? planned! : act(planned ?? "idle"), look(visitor, flat(root.position, visitor)));
      },
    };
    // Errands wait until the whole map stands and the way can be found.
    const opening = day[start % day.length];
    if (typeof opening === "string") begin(opening);
    everybody.push(self);

    function begin(next: Activity) {
      errand = null;
      way = [];
      held = detour.left = 0;
      talked = false;
      if (typeof next === "object") {
        const goal = next.seat?.from ?? next.to();
        // Nobody crosses the whole map for it, and nobody sets out without knowing the way.
        const found = flat(root.position, goal) > next.reach ? null : flat(root.position, goal) <= next.within ? [] : paths.find(root.position, goal, next.seat ? .85 : next.within);
        if (found) { errand = next; way = found; } else next = "walk";
      }
      npc.action = typeof next === "object" ? "errand" : next;
      npc.age = 0;
      const long = way.reduce((sum, corner, index) => sum + flat(index ? way[index - 1] : root.position, corner), 0);
      npc.duration = errand ? 8 + long / speed * 1.7 : (lengths[npc.action as Action] ?? 3.4) * (.85 + Math.random() * .5);
    }
    function moveOn() {
      // Up from the seat first: the place itself is left with the next step.
      if (sunk > 0) { npc.action = "idle"; npc.age = 0; npc.duration = 1; return; }
      const visited = errand && npc.action !== "errand" ? errand.to() : null;
      const { day: now, home: base } = habits;
      const next = now[++step % now.length];
      begin(state.expecting && typeof next === "object" ? "walk" : next);
      if (npc.action !== "walk") return;
      // Nobody strays far from home, so a visitor can find them again.
      if (flat(root.position, base) > 6) { begin({ act: "look", to: () => base, within: 1.5, reach: 99, seconds: 2 }); if (errand) return; }
      npc.heading = visited ? bearing(visited, root.position) : flat(root.position, base) > 4 ? bearing(root.position, base) : Math.random() * Math.PI * 2;
    }
    /** Whoever sits down where food is served gets some, unless he is waiting for something better. */
    function dine() {
      const served = sunk === 1 && npc.action === errand?.act && !state.expecting && errand.seat?.meal || null;
      if (served === meal) return;
      if (meal) { resident.hold(null); meal.clear(); meal = null; }
      if (!served || state.hand || !person.figure) return;
      served.serve();
      if (resident.hold(served.root)) meal = served; else served.clear();
    }
    /** On the way to something: from corner to corner, until it is near enough. */
    function approach(plan: Errand, dt: number) {
      const goal = plan.seat?.from ?? plan.to();
      const far = flat(root.position, goal);
      if (plan.with && !plan.seat && !state.chat && far < expected && !address(plan.with(), false)) { npc.age = npc.duration; return; }
      if (far <= (plan.seat ? .16 : plan.within)) {
        if (state.chat) { if (!state.chat.near) Object.assign(state.chat, { near: true, left: 8 }); return; }
        if (plan.seat) foot = { x: root.position.x, z: root.position.z };
        npc.action = plan.act;
        npc.age = 0;
        npc.duration = plan.seconds ?? errandTime;
        npc.heading = plan.seat ? plan.seat.facing : bearing(root.position, plan.to());
        return;
      }
      if (way.length > 1 && flat(root.position, way[0]) < .45) way.shift();
      detour.left -= dt;
      npc.heading = detour.left > 0 ? detour.heading : bearing(root.position, way.length > 1 ? way[0] : goal);
      // Somebody stands in the way. They usually move on; if not, there may be another way by now.
      held = pace < .06 && state.hail <= 0 ? held + dt : 0;
      if (held > 2.5) { held = 0; const again = paths.find(root.position, goal, plan.seat ? .85 : plan.within); if (again) way = again; else npc.age = npc.duration; }
    }
    /** Turn to somebody for a word. False when they have no time for it. */
    function address(other: Neighbour, near: boolean) {
      const chat: Chat = { who: [self, other], speaker: 0, left: near ? 8 : 12, near, told: false };
      if (!other.meet(chat)) return false;
      state.chat = chat;
      chats.push(chat);
      return true;
    }
    /** Two people who have something to say to each other. The one who came keeps the time. */
    function converse(dt: number) {
      const { chat } = state;
      if (!chat || chat.who[0].id !== resident.id) return;
      const before = chat.left;
      chat.left -= dt;
      // With nobody around to tell their lines they still take turns.
      if (chat.near && !chat.told && Math.floor(before / 2.6) !== Math.floor(chat.left / 2.6)) chat.speaker = chat.speaker ? 0 : 1;
      if (chat.left <= 0) part(chat);
    }
    /** The visitor wants to pass where somebody stands: two steps to the side, whatever they were doing. True while they take them. */
    function makeRoom(dt: number, player: THREE.Vector3, wish: Point, away: number) {
      const x = root.position.x - player.x;
      const z = root.position.z - player.z;
      const pressed = away < radius + .85 && x * wish.x + z * wish.z > away * .5;
      shoved = THREE.MathUtils.clamp(shoved + (pressed ? dt : -dt * 1.5), 0, .45);
      if (shoved < .14) return false;
      const side = Math.sign(x * wish.z - z * wish.x) || 1;
      for (const turn of [side, -side]) {
        const nextX = root.position.x + (wish.z * turn + wish.x * .4) * dt * 1.7;
        const nextZ = root.position.z + (-wish.x * turn + wish.z * .4) * dt * 1.7;
        if (!canRoam(nextX, nextZ, root, radius, player)) continue;
        root.position.x = nextX;
        root.position.z = nextZ;
        return true;
      }
      return false;
    }
    /** Take one step ahead, as far as his body already faces the right way. */
    function stride(dt: number, player: THREE.Vector3) {
      const ahead = root.rotation.y;
      const x = root.position.x + Math.sin(ahead) * pace * dt;
      const z = root.position.z + Math.cos(ahead) * pace * dt;
      // The last step to a seat leads closer to it than anybody would walk past.
      const last = errand?.seat && npc.action === "errand" && flat(root.position, errand.seat.from) < .9 && flat(root.position, player) > radius + .6;
      if (last || canRoam(x, z, root, radius, player)) { root.position.x = x; root.position.z = z; return true; }
      if (npc.action !== "errand") { pace = 0; npc.heading = ahead + Math.PI * (.5 + Math.random()); return false; }
      pace *= .5;
      for (const turn of detours) for (const side of [detour.side, -detour.side]) {
        const heading = ahead + turn * side;
        if (!canRoam(root.position.x + Math.sin(heading) * .2, root.position.z + Math.cos(heading) * .2, root, radius, player)) continue;
        Object.assign(detour, { heading, side, left: .8 });
        return false;
      }
      return false;
    }
    return self;
  }

  type Post = Traits & {
    /** `y` for someone who stands on something. */
    at: Point & { y?: number }; facing: number;
    /** What he does all day. It may change with what happens around him. */
    does: () => Action;
    /** How far he turns his whole body to a visitor, in radians: 0 for someone who sits. */
    turns?: number;
  };

  /** Somebody who stays at his post: fishing, cooking, selling. */
  function createKeeper({ at, facing, does, turns = 0, ...traits }: Post): Neighbour {
    const { state, resident, tick, calm, act, look, partner, speaks } = createManners(traits);
    const { person } = traits;
    const { root } = person;
    root.position.set(at.x, at.y ?? 0, at.z);
    root.rotation.y = facing;
    /** Whoever sits keeps at it, with a word and a glance for the visitor. */
    const shows = () => turns ? act(does()) : does();
    const toward = (point: Point) => facing + THREE.MathUtils.clamp(angleTo(facing, bearing(root.position, point)), -turns, turns);
    function aim(player: THREE.Vector3) {
      const other = state.talking ? null : partner();
      return other || state.talking || state.told || state.hail > 0 ? toward(other?.root.position ?? player) : facing;
    }
    const self: Neighbour = {
      ...resident,
      doing: () => state.chat?.near ? "talk" : does(),
      faces: (point) => glance(toward(point), bearing(root.position, point)),
      setNight() {},
      meet(chat) {
        if (chat && (state.talking || state.told || state.joy > 0 || state.chat)) return false;
        state.chat = chat;
        return true;
      },
      update(dt, player) {
        const away = flat(root.position, player);
        tick(dt, away);
        root.rotation.y = pivot(root.rotation.y, aim(player), dt, 4);
        person.update({ dt, speed: 0, action: shows(), talking: speaks(), look: look(player, away) });
      },
      settle(player) {
        calm();
        root.rotation.y = aim(player);
        person.settle(shows(), look(player, flat(root.position, player)));
      },
    };
    everybody.push(self);
    return self;
  }
  return {
    ...spacing, createWanderer, createKeeper,
    chats: chats as readonly Chat[],
    settle(player: THREE.Vector3) { for (const who of everybody) who.settle(player); },
    setNight(night: boolean, instant?: boolean) {
      if (!surveyed) { surveyed = true; paths.survey(); }
      for (const who of everybody) who.setNight(night, instant);
    },
  };
}
