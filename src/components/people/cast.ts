import * as THREE from "three";
import type { Action, MotionInput } from "./motion";
import { breathe, createPerson, fetchPerson, preparePerson, rehearse, type Figure } from "./sculpt";

/** Somebody with a place in the world. The spot exists at once, the body comes when it has been loaded. */
export type Person = {
  /** Place, turn and scale this. It stays empty until the body is there, and for good when that cannot be loaded. */
  readonly root: THREE.Group;
  /** The body itself, for hands, props and style. Null until it is there. */
  readonly figure: Figure | null;
  /** Whether the body is still on its way. */
  readonly awaited: boolean;
  /** Runs as soon as the body is there: the moment to put something into its hands. */
  onArrival: (run: (figure: Figure) => void) => void;
  /** Once per frame, after the root has been moved. See MotionInput. */
  update: (input: MotionInput) => void;
  /** Take on a composed pose at once. A body that is still on its way takes it on when it comes. */
  settle: (action: Action, look?: THREE.Vector3 | null) => void;
};
export type Cast = ReturnType<typeof createCast>;

type Stage = {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera;
  /** A body has appeared, and has to be drawn even if nothing moves. */
  onArrival: () => void;
  /** Nothing moves by itself right now. */
  still: () => boolean;
  /** Nobody can see the stage yet, so nobody minds when the page is busy for a moment. */
  hidden?: () => boolean;
};
type Guest = {
  urgent: boolean;
  /** Done as soon as there is somebody to set up, or nobody to wait for any more. */
  fetch: () => Promise<Guest>;
  /** Done as soon as somebody else can be set up. He comes in by himself once his shaders have been built. */
  arrive: () => Promise<void>;
};
/** How long it takes a body to appear, in seconds. */
const entrance = .45;

/** So many are downloaded and decoded while somebody else is being set up. */
const ahead = 3;
/** Small screens belong to devices with little memory, and show no more detail than half the picture has. */
const isModest = () => window.matchMedia("(pointer: coarse), (max-width: 760px), (max-height: 480px)").matches;

/** Everyone on a map, the urgent ones first. Bodies are set up one after the other, and once the stage can be seen, in steps so short that nobody sees the world stop. */
export function createCast({ renderer, scene, camera, onArrival, still, hidden = () => false }: Stage) {
  const guests: Guest[] = [];
  const figures: Figure[] = [];
  let night = false;
  let disposed = false;
  let working: Promise<void> | undefined;
  let dismiss: (() => void) | undefined;
  /** Everyone urgent, until he is there or cannot come. */
  const awaiting: Promise<void>[] = [];
  const pause = () => hidden() ? new Promise<void>((go) => setTimeout(go)) : breathe();

  async function work() {
    while (guests.length) {
      // Nobody else shares the line while the visitor still waits for the urgent ones. Whoever is here first comes in first, so a download that hangs holds nobody up.
      const urgent = guests.some((guest) => guest.urgent);
      const next = await Promise.race(guests.filter((guest) => guest.urgent === urgent).slice(0, ahead).map((guest) => guest.fetch()));
      if (disposed) return;
      guests.splice(guests.indexOf(next), 1);
      await next.arrive();
      if (disposed) return;
      await pause(); await pause();
    }
    working = undefined;
  }

  return {
    /** `name` is a file in public/people, without its ending. The spot is added to the scene; move it elsewhere if it belongs to something. */
    invite(name: string, urgent = false): Person {
      const root = new THREE.Group();
      root.name = name;
      scene.add(root);
      const waiting: ((figure: Figure) => void)[] = [];
      let figure: Figure | null = null;
      let awaited = true;
      let here = 1;
      const small = !urgent && isModest();
      let parcel: ReturnType<typeof fetchPerson> | undefined;
      let pose: Parameters<Person["settle"]> = ["idle"];
      let settled = () => {};
      function missing(error: unknown) {
        // The world goes on without him. Everything he says and does still works.
        console.warn(`${name} could not come`, error);
        awaited = false;
        settled();
      }
      async function enter(made: Figure) {
        await preparePerson(renderer, made, scene, camera, pause);
        if (disposed) return;
        figure = made;
        // Whoever is moved every frame comes into view little by little.
        if (!made.still && !still() && !hidden()) made.appear(here = 0);
        root.add(made.root);
        waiting.forEach((run) => run(made));
        // Whatever has been put into the hands takes its place too.
        made.motion.settle(...pose);
        onArrival();
        awaited = false;
        settled();
      }
      const guest: Guest = {
        urgent,
        /** Whether it worked shows when he arrives. */
        fetch: () => (parcel ??= fetchPerson(name, small)).then(() => guest, () => guest),
        async arrive() {
          try {
            const made = await createPerson(renderer, name, { small, parcel, pause });
            if (disposed) { made.dispose(); return; }
            figures.push(made);
            made.setNight(night);
            made.motion.settle(...pose);
            enter(made).catch(missing);
          } catch (error) { missing(error); }
        },
      };
      guests.push(guest);
      if (urgent) {
        awaiting.push(new Promise((done) => { settled = done; }));
        // The line is free while the page still builds the land.
        void guest.fetch();
      }
      working ??= Promise.resolve().then(work);
      return {
        root,
        get figure() { return figure; },
        get awaited() { return awaited; },
        onArrival(run) { if (figure) run(figure); else waiting.push(run); },
        update(input) {
          if (here < 1) figure?.appear(here = Math.min(1, here + input.dt / entrance));
          figure?.motion.update(input);
        },
        settle(action, look = null) {
          pose = [action, look];
          figure?.appear(here = 1);
          figure?.motion.settle(action, look);
        },
      };
    },
    /** Settles when everyone urgent who has been invited so far is there, or cannot come. */
    ready: () => Promise.all(awaiting),
    /** Has the shaders built that everybody needs in a world with so many lamps, before anybody is there. */
    rehearse(lamps: number) { dismiss = rehearse(renderer, camera, lamps); },
    setNight(on: boolean) { night = on; figures.forEach((figure) => figure.setNight(on)); },
    dispose() { disposed = true; dismiss?.(); figures.forEach((figure) => figure.dispose()); figures.length = 0; },
  };
}
