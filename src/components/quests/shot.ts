import * as THREE from "three";
import type { Creature, Land, Obstacle, Point, Resident } from "@/components/world-kit";
import { createSight, type Blind } from "@/components/quests/sight";
import { approach, clamp01, flat, smooth } from "@/components/quests/stage";

export type Shot = ReturnType<typeof createShot>;
export type Framing = {
  /** How high the picture has to reach above the two points. */
  height?: number;
  /** How steeply the camera looks down, in radians. */
  rise?: number;
  /** Space left and right of the two points together. */
  room?: number;
  /** Never step closer than this. */
  back?: number;
  /** Where that height lands in the picture: 0 at its middle, .5 at its upper edge. */
  lift?: number;
  /** The same for upright screens, where a notice reaches right across the top. */
  upright?: number;
  /** The same for low, wide screens, where the panel fills the lower half. */
  low?: number;
  /** A direction somebody has already looked through, instead of searching for one. */
  way?: number;
  /** Which way the second one looks, and how high above the ground his eyes are. Without it the two look at each other. */
  facing?: number;
  eyes?: number;
};

/** What may stand between the lens and a face. The lists stay live, so they can still grow. */
type Scenery = Pick<Land, "screens" | "posts" | "curtains"> & { scene: THREE.Scene; visitor: THREE.Object3D; obstacles: readonly Obstacle[]; crowd: readonly Creature[]; people: readonly Resident[]; blinds: readonly Blind[] };

/** How wide a lane wanderers leave between the lens and the people in a close-up. */
const lane = 1.25;
/** Anybody closer than this to the sight of the two, or in the middle of it, covers a part of them. */
const veil = .7;
/** A lens may stand close to a trunk, but not in anything wider than this: a tent, a mill, or the skirt of a fir. */
const bulky = .85;
/** Nearer to each other than this in the picture, one person covers the other. */
const abreast = .5;
const turns = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8, -8].map((step) => step * .225);

/** How badly a reed or a post is in the picture: 0 beside a person, close to 1 when it covers them right before the lens. */
function cover(eye: Point, person: Point, plant: Point) {
  const x = person.x - eye.x;
  const z = person.z - eye.z;
  const far = Math.hypot(x, z) || 1;
  const along = ((plant.x - eye.x) * x + (plant.z - eye.z) * z) / far;
  if (along < .15 || along > far - .4) return 0;
  // Its distance from the line of sight, as wide as it looks next to the person.
  const aside = Math.abs((plant.x - eye.x) * z - (plant.z - eye.z) * x) / along;
  return aside < .55 ? 1 - .7 * along / far : 0;
}

/** The closer camera: finds a clear angle on two points, eases there, and eases back when let go. */
export function createShot(camera: THREE.PerspectiveCamera, home: { side: number; back: number }, { scene, visitor, obstacles, crowd, people, blinds, screens = [], posts = [], curtains = [] }: Scenery) {
  const sight = createSight(scene, visitor, people, blinds);
  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const eyeGoal = new THREE.Vector3();
  const aimGoal = new THREE.Vector3();
  const spot = { x: 0, z: 0 };
  const point = new THREE.Vector3();
  const forward = Math.atan2(home.side, home.back);
  let owner = "";
  let blend = 0;
  let isLow = false;
  let framed: { a: Point; b: Point; framing: Framing } | null = null;
  /** The picture on the ground: which way the lens looks, how far the two people are, and half the room they take there. */
  const wedge = { x: 0, z: 1, far: 1, half: 0 };

  function frame() {
    if (!framed) return;
    const { a, b, framing: { height = 1.85, rise = .24, room = 1.7, back = 4.4, lift = .3, upright = .25, low = .41, way: chosen, facing, eyes = height - .35 } } = framed;
    const level = isLow ? low : camera.aspect < 1 ? upright : lift;
    const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const apart = Math.hypot(b.x - a.x, b.z - a.z);
    const line = Math.atan2(b.x - a.x, b.z - a.z);
    const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const looks = facing ?? line + Math.PI;
    const solid = [...obstacles.filter(({ r, low }) => r > .28 && !low), ...curtains, ...[...crowd, ...people].map(({ root: { position: { x, z } } }) => ({ x, z, r: .9 }))]
      .filter((thing) => flat(thing, a) > .4 && flat(thing, b) > .4);
    const views = (chosen === undefined ? turns : [0]).map((turn) => {
      const way = chosen ?? forward + turn;
      const across = Math.abs(Math.sin(way - line));
      const beside = apart * across;
      // Upright phones see little to the sides, so they stand further back.
      const distance = Math.max((beside + room) / (2 * tall * camera.aspect), height * 2.15 / (2 * tall), back);
      spot.x = middle.x + Math.sin(way) * distance;
      spot.z = middle.z + Math.cos(way) * distance;
      // Two people side by side, and the face of the speaker: rather look past a tree, or from further around, than at the
      // back of a head, whether it is his own or that of the visitor right before him.
      const face = Math.cos(way - looks);
      let cost = Math.abs(turn) * .55 + Math.max(0, 1.15 - beside) * 7 + (1 - face) * 1.5 + Math.max(0, -.2 - face) * 24;
      if (Math.cos(way - line) < 0) cost += Math.max(0, 1 - beside / abreast) * 40;
      for (const thing of solid) if (flat(thing, spot) < thing.r + .4) cost += thing.r > bulky ? 18 : 6;
      const covered = (things: readonly Point[]) => things.reduce((sum, thing) => sum + cover(spot, a, thing) + cover(spot, b, thing), 0);
      cost += Math.min(6, covered(screens)) + covered(posts) * 5;
      const aimed = height - 2 * tall * distance * level;
      return { cost, distance, aimed, eye: new THREE.Vector3(spot.x, aimed + distance * Math.tan(rise), spot.z) };
    }).sort((one, other) => one.cost - other.cost);
    // Then look, from the most promising place on, until none of the others could still be better.
    sight.survey();
    const seen = (from: THREE.Vector3, person: Point, high: number, aside: number) => sight.clear(from, point.set(person.x + Math.sin(looks) * .1 + Math.cos(looks) * aside, high, person.z + Math.cos(looks) * .1 - Math.sin(looks) * aside));
    let best = Infinity;
    for (const view of views) {
      if (view.cost >= best) break;
      const hidden = [[eyes, .07], [eyes, -.07], [eyes - .45, 0]].filter(([high, aside]) => !seen(view.eye, b, high, aside)).length;
      const missing = [1.55, 1.15].filter((high) => !seen(view.eye, a, high, 0)).length;
      const cost = view.cost + hidden * 12 + missing * 4.5;
      if (cost >= best) continue;
      best = cost;
      aimGoal.set(middle.x, view.aimed, middle.z);
      eyeGoal.copy(view.eye);
      wedge.far = view.distance;
    }
    wedge.x = (middle.x - eyeGoal.x) / wedge.far;
    wedge.z = (middle.z - eyeGoal.z) / wedge.far;
    wedge.half = Math.abs(sideways(b.x - a.x, b.z - a.z)) / 2;
  }

  const sideways = (x: number, z: number) => x * wedge.z - z * wedge.x;
  const inward = (x: number, z: number) => (x - eyeGoal.x) * wedge.x + (z - eyeGoal.z) * wedge.z;
  /** How far somebody stays out of the picture. Below zero right in it, so that any step to the side is one on the way out. */
  function aside(x: number, z: number) {
    const deep = inward(x, z);
    const off = Math.abs(sideways(x - eyeGoal.x, z - eyeGoal.z)) - wedge.half * clamp01(deep / wedge.far);
    const past = Math.max(-deep, deep - wedge.far);
    return past > 0 ? Math.hypot(Math.max(0, off), past) : off;
  }

  return {
    /** Nobody walks into the picture while it is open. Whoever is in it already may still walk out. */
    intrudes(x: number, z: number, from: Point) {
      if (!owner) return false;
      const next = aside(x, z);
      return next < lane && next < aside(from.x, from.z);
    },
    /** The shortest way out for somebody who stands before the two and covers them, as a heading. Null for everybody else. */
    wayOut(at: Point) {
      if (!owner || !framed || flat(at, framed.a) < .4 || flat(at, framed.b) < .4) return null;
      const deep = inward(at.x, at.z);
      if (deep < 0 || deep > wedge.far || aside(at.x, at.z) > veil) return null;
      const side = Math.sign(sideways(at.x - eyeGoal.x, at.z - eyeGoal.z)) || 1;
      return Math.atan2(wedge.z * side, -wedge.x * side);
    },
    /** Frame two points on the ground, the visitor and whoever he should look at. The last one to open a shot owns it, and only the owner can close it. */
    open(by: string, a: Point, b: Point, framing: Framing = {}) {
      framed = { a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, framing };
      frame();
      if (blend === 0) { eye.copy(eyeGoal); aim.copy(aimGoal); }
      owner = by;
    },
    close(by: string) { if (owner === by) owner = ""; },
    /** Somebody has something to show in it. */
    taken: () => owner !== "",
    /** Where the second one of the close-up stands. While it opens and closes that is somewhere between the two. */
    second: (visitor: THREE.Vector3, out: THREE.Vector3) => framed ? out.copy(visitor).lerp(point.set(framed.b.x, 0, framed.b.z), smooth(blend)) : out.copy(visitor),
    /** The picture changed its shape: a phone was turned, or a window resized. The HUD calls the same screens low. */
    fit(width: number, height: number) { isLow = height <= 520 && width >= 600; if (owner) frame(); },
    /** Bend the walking camera toward the close-up. Call after it has been placed for this frame. */
    apply(target: THREE.Vector3, dt: number, instant: boolean) {
      blend = instant ? Number(!!owner) : approach(blend, Number(!!owner), dt / (owner ? .9 : .75));
      if (blend === 0) return;
      // From one close-up straight into the next, without going back in between.
      const slide = instant ? 1 : 1 - Math.exp(-4.5 * dt);
      eye.lerp(eyeGoal, slide);
      aim.lerp(aimGoal, slide);
      const amount = smooth(blend);
      camera.position.lerp(eye, amount);
      target.lerp(aim, amount);
    },
  };
}
