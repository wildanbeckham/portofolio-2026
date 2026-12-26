import type { PersonSkeleton } from "@/components/people/skeleton";
import { clamp, createDecay, createFollower, follow, hold, hypot, mix, ramp, rotate, setDecay, unrotate } from "./math";
import { ARMS, CHEST, type Rig } from "./rig";

const v = new Float64Array(9);
/** While the cloth was made the arms stood out this far. */
const OUT = .7;
/** How far the hanging side of a sleeve turns back along a lifted forearm before it lies on the elbow. */
const BACK = 2.45;

/**
 * Cloth that hangs on the arms without being tight. What lies on the shoulders (mantles, shawls, short capes) rests on
 * a hanging arm, but it is no sleeve: when the arm goes up it follows only half way and slides towards the neck, so the
 * arm comes out from under its edge. The long lower side of a wide sleeve hangs plumb from the wrist.
 */
export function createMantle(person: PersonSkeleton, rig: Rig) {
  const mantles = person.has("mantleL") && person.has("mantleR") ? [person.index("mantleL"), person.index("mantleR")] : [];
  const bags = person.has("bagL") && person.has("bagR") ? [person.index("bagL"), person.index("bagR")] : [];
  if (!mantles.length && !bags.length) return null;
  const { unit, world, at, nodes, driven } = rig;
  for (const bone of [...mantles, ...bags]) driven[bone] = 0; // set here alone, place and all
  const swings = bags.map(() => ({ back: createFollower(), aside: createFollower() })); const decay = createDecay();
  let ready = false;

  function lay(side: number) {
    const arm = ARMS[side] + 1; const s = side ? -1 : 1; const node = nodes[mantles[side]];
    // The arm as the chest sees it, against the way it stood out in the beginning.
    rotate(v, 0, world, arm * 4, 0, -1, 0);
    unrotate(v, 0, world, CHEST * 4, v[0], v[1], v[2]);
    const fromX = s * Math.sin(OUT); const fromY = -Math.cos(OUT);
    const raised = Math.acos(clamp(-v[1], -1, 1));
    const share = mix(.85, .42, ramp(raised, OUT * .8, 2));
    // Turning part of the way: the axis stays, the angle shrinks.
    const ax = fromY * v[2]; const ay = -fromX * v[2]; const az = fromX * v[1] - fromY * v[0];
    const sin = hypot(ax, ay, az); const angle = Math.atan2(sin, fromX * v[0] + fromY * v[1]) * share;
    const k = sin > 1e-5 ? Math.sin(angle / 2) / sin : 0;
    node.quaternion.set(ax * k, ay * k, az * k, Math.cos(angle / 2));
    const slide = ramp(raised, .85, 2.3) * .062 * unit;
    unrotate(v, 3, world, CHEST * 4, at[arm * 3] - at[CHEST * 3], at[arm * 3 + 1] - at[CHEST * 3 + 1], at[arm * 3 + 2] - at[CHEST * 3 + 2]);
    node.position.set(v[3] - s * slide, v[4] + slide * .35, v[5]);
  }
  function hang(side: number, fresh: boolean) {
    // Where down is, seen from the forearm. The cloth only ever turns to the side it was cut on, behind the arm.
    unrotate(v, 0, world, (ARMS[side] + 2) * 4, 0, -1, 0);
    let back = Math.atan2(-v[2], -v[1]); if (back < -1.6) back += Math.PI * 2;
    const steady = Math.min(hypot(v[1], v[2]) * 1.6, 1); const { back: turn, aside } = swings[side];
    const goal = clamp(back, -.12, BACK) * steady; const lean = clamp(v[0], -.6, .6);
    if (fresh) { hold(turn, goal); hold(aside, lean); } else { follow(turn, goal, decay); follow(aside, lean, decay); }
    const a = clamp(turn.value, -.3, BACK + .15) / 2; const b = clamp(aside.value, -.8, .8) / 2;
    const sa = Math.sin(a); const ca = Math.cos(a); const sb = Math.sin(b); const cb = Math.cos(b);
    nodes[bags[side]].quaternion.set(sa * cb, -sa * sb, ca * sb, ca * cb);
  }

  return {
    forget() { ready = false; },
    update(dt: number, still: boolean) {
      const fresh = !ready || still || dt <= 0; ready = true;
      setDecay(decay, 8.5, .42, dt);
      for (let side = 0; side < 2; side++) { if (mantles.length) lay(side); if (bags.length) hang(side, fresh); }
    },
  };
}
