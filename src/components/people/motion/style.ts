/** What someone can be asked to do. */
export type Action = "idle" | "look" | "wave" | "talk" | "listen" | "kneel" | "bow" | "sit" | "fish" | "reel" | "train" | "aim"
  | "lute" | "worship" | "beckon" | "stare" | "haunt" | "crumble" | "pick" | "place" | "cheer" | "warm"
  | "stir" | "serve" | "read" | "laugh" | "point" | "stretch" | "cast" | "kindle" | "gulp";
/** What a hand is busy with. It shapes how the arm is carried. */
export type Carry = "lantern" | "sword" | "spear" | "staff" | "banner" | "bow" | "shield" | "reins" | "book" | "bouquet" | "ladle" | "bowl" | "rod" | null;

/** Things that stand on the ground beside whoever holds them. */
export const isPole = (kind: Carry) => kind === "staff" || kind === "spear" || kind === "banner";

/** Character. Everything has a sensible value for an ordinary adult. */
export type MotionStyle = {
  /** Liveliness of gestures, 1 is ordinary: .6 for the old and weary, 1.4 for a child. */
  energy: number;
  /** 0 upright, 1 bent double with age. */
  hunch: number;
  /** Swing of the hips, 1 is ordinary. */
  sway: number;
  /** Length of a step, 1 is ordinary. */
  stride: number;
  /** Swing of the arms, 1 is ordinary. */
  armSwing: number;
  /** How heavy someone moves, 1 is ordinary: .8 light on the feet, 1.2 solid, 1.8 a walking boulder. */
  weight: number;
  /** 0 none, 1 drags the right leg. */
  limp: number;
  /** 0 walks, 1 hovers a hand's breadth above the ground with dangling feet. */
  floats: number;
  /** How far the front stands out beyond an ordinary body, in metres: .03 for a breastplate, .1 for a good belly. Hands then lie on it, not in it. */
  belly: number;
  /** How much thicker than ordinary trousers the lap is, in metres: .03 for a heavy robe, -.065 for bare bones. A hand then lies on the knee, not in it and not above it. */
  lap: number;
  /** How much thicker than ordinary the hands are, in metres. A bowl then stands on the palm, not in it. */
  palm: number;
  /** What a helmet or a hood adds in front of the brow, in metres: a hand that shades the eyes then lies against its rim. */
  brow: number;
  /** The pot of "stir" and "serve", in metres for an adult: how far ahead its middle stands and how far toward the ladle, then height and inner radius of its rim. What is left out stays as it was. */
  pot: { ahead?: number; aside?: number; rim?: number; radius?: number } | null;
  /** Whoever holds a bowl eats from it in peace, standing or sitting. Off for those who only bring it to somebody. */
  eats: boolean;
  /** How far the brim of a hat reaches from the middle of the head, in metres for an adult: .22 for a wide straw hat, 0 without one. Hands then go to the brim, never through it. */
  brim: number;
  /** Seat height in world units for "sit", "fish" and "reel". 0 is the bare ground, hip height or more means standing. */
  seat: number;
  /** Seed. People with different numbers never move in step. */
  phase: number;
  left: Carry;
  right: Carry;
};
export type Style = MotionStyle;
/** How fast the clock of a performance runs: the lively are quicker about everything. */
export const tempoOf = (style: Style) => .7 + .3 * style.energy;
/** Weight as an amount: 0 ordinary, 1 a boulder, a little below 0 for the light-footed. */
export const heaviness = (style: Style) => Math.min(Math.max((style.weight - 1) / .8, -.4), 1.3);

let born = 0;
export function resolveStyle(style: Partial<MotionStyle> = {}): Style {
  born++;
  return {
    energy: 1, hunch: 0, sway: 1, stride: 1, armSwing: 1, weight: 1, limp: 0, floats: 0, belly: 0, lap: 0, palm: 0, brow: 0, pot: null, eats: false, brim: 0, seat: .36,
    // Nobody should march in step just because a seed was forgotten.
    phase: born * .618,
    left: null, right: null,
    ...style,
  };
}
