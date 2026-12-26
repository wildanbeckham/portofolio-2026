import { couters, cuirass, cuisses, fauld, gauntlets, gorget, legHarness, pauldrons, shoulderBones, vambraces } from "../kit/armour.mjs";
import { sculptBody } from "../kit/body.mjs";
import { boulder } from "../kit/boulders.mjs";
import { dressingRoom, dye, grain } from "../kit/cloth.mjs";
import { draped, unfolded } from "../kit/drapery.mjs";
import { createFigure } from "../kit/figure.mjs";
import { gambeson, trousers } from "../kit/garments.mjs";
import { belt } from "../kit/gear.mjs";
import { closedHelm } from "../kit/helmets.mjs";
import { color, fbm, hump, noise, shade, smin, smooth, tint } from "../kit/sdf.mjs";
import { weathered } from "../kit/stone.mjs";
import { rigid } from "../kit/weigh.mjs";
import { greatSword } from "../kit/weapons.mjs";
import { cloak, hood } from "./resting-knight-cloak.mjs";

/** Heavy and tired: the back round, both forearms laid over the knees, one foot on a step of the stone he sits on. */
export const stance = {
  hips: [-.1, .04, 0], at: [0, -.42, -.05], spine: [.46, .02, .03], chest: [.42, .03, .03], neck: [.1, .1, .02], head: [-.33, .28, .06], shoulderL: [0, 0, -.05], shoulderR: [0, 0, .08],
  upperLegL: [-1.77, -.016, .227], lowerLegL: [2.011, 0, 0], footL: [-.142, -.066, .05], upperLegR: [-1.351, -.123, -.206], lowerLegR: [.895, 0, 0], footR: [.526, -.07, -.091],
  upperArmL: [-1.83, -.729, -.277], lowerArmL: [-.09, .175, 0], handL: [.567, .036, -.47], fingersL: [0, 0, -.27], upperArmR: [-1.696, 1.093, .222], lowerArmR: [-.09, -.319, 0], handR: [.517, -.181, .525], fingersR: [0, 0, .36],
};
/* From here on places are metres in the room of the seated man: x to his left, z ahead. */
/** The rise he sits on, as in mound.ts: level, then falling away. */
export const ground = (x, z) => (.395 * (1 - smooth(1.1, 2, Math.hypot(x, z) * 1.28)) - .38) / 1.28;
/** A boulder with a flat top to sit on, a lower one that carries his left foot, and a splinter of it on the other side. */
const stones = [
  boulder({ at: [.01, .1, -.13], size: [.41, .35, .34], turn: [0, .3, 0], cuts: 10, bite: .24, soft: .022, lump: .007, seed: 4, flats: [[.04, 1, .05, .845]] }),
  boulder({ at: [.225, .01, .35], size: [.225, .16, .25], turn: [0, -.5, 0], cuts: 9, bite: .24, soft: .016, lump: .005, seed: 9, flats: [[.02, 1, -.03, .75]] }),
  boulder({ at: [-.36, -.01, .13], size: [.15, .13, .13], turn: [.2, .8, .15], cuts: 8, bite: .3, soft: .012, lump: .004, seed: 13 }),
];
export const rock = (x, y, z) => { let d = 1; for (const stone of stones) d = smin(d, stone(x, y, z), .012); return d; };

/** The man in his steel, before cloak and hood are laid over him. */
export function dressed(pose = stance) {
  const figure = createFigure({ name: "resting-knight", extras: [...shoulderBones(), ...greatSword().bones], still: true, budget: 150, stance: pose });
  const body = sculptBody(figure, { weight: .5, muscle: .75 }, {}), room = dressingRoom(figure, body), look = { steel: "#66757f", gold: "#a98246", worn: .85 };
  const breast = cuirass(room, { collar: true, rivets: true, triangles: 560, look }), collar = gorget(room, { triangles: 200, look }), hoops = fauld(room, { lames: 4, low: .915, triangles: 400, look }), shoulders = pauldrons(room, { lames: 4, studs: true, over: [breast], triangles: 135, look });
  const elbows = couters(room, { triangles: 560, look }), arms = vambraces(room, { triangles: 340, look }), thighs = cuisses(room, { triangles: 380, look }), legs = legHarness(room, { triangles: [680, 380, 560], look, layer: { hides: .06 } }), [girdle] = belt(room, { y0: 1.062, ease: .026, tail: 0, hex: "#3f2a1c", metal: "#a98246", triangles: 140 });
  const coat = gambeson(room, { under: [breast, collar, ...shoulders, elbows, arms], plate: shoulders, triangles: 420, hex: "#3c3730" });
  figure.wear(closedHelm(room, { triangles: [420, 1000], holes: .75 }), coat, breast, collar, hoops, girdle, shoulders, elbows, arms, gauntlets(room, { triangles: 700, plates: 420, look }), trousers(room, { hex: "#2d2a2c", top: .95, end: .165, ease: .007, folds: .3, tuck: -1, triangles: 360, under: [...legs, thighs] }), thighs, legs);
  // What cloak, hood and stone hide for good need not be built. Places as he stands on the bench.
  const { x: hx, y: hy, z: hz } = figure.at.head;
  figure.covers.push(
    { owner: "cloak", posed: false, test: (x, y, z) => y > .9 && y < 1.4 && Math.abs(x) < .2 && z < -.055 + .05 * smooth(.02, -.12, x) && x < .055 },
    { owner: "hood", posed: false, test: (x, y, z) => Math.abs(x) < .125 && Math.hypot(x - hx, y - hy, z - hz) < .24 && (z - hz < .012 && y - hy > -.09 || y - hy > .128) },
    { owner: "hood", posed: false, test: (x, y) => x < -.1 && y > 1.27 },
  );
  return { figure, room };
}

/**
 * Dark green wool, bleached where the sun lies on it, muddy along the hem, with a sewn-on border that has come off in places.
 * `edge(u, v)`: metres to the edge it was cut with. `patch`: where somebody has mended it.
 */
function wool(edge, seed, { wide = 1, mud = 1, patch } = {}) {
  const cloth = dye("#3f5650", { wear: .3, vary: .18, fade: .26, seed }), thread = color("#a48d50"), earth = color("#37352a"), rag = dye("#4b5238", { wear: .4, vary: .2, fade: .15, seed: 9 }), yarn = color("#b9ab86");
  return (x, y, z, n, info, u, v) => {
    let c = cloth(x, y, z, n, info); const e = edge(u, v), s = wide ? e / wide : 1;
    if (patch) {
      const [pu, pv, turn, a, b] = patch, p = (u - pu) * Math.cos(turn) + (v - pv) * Math.sin(turn), q = (v - pv) * Math.cos(turn) - (u - pu) * Math.sin(turn), d = Math.max(Math.abs(p) - a, Math.abs(q) - b) + .006 * noise(u * 24, v * 24, 7);
      if (d < .012) { if (d < 0) c = rag(x, y, z, n, info); shade(c, 1 - .45 * hump(d, .001, .004)); tint(c, yarn, .8 * hump(d, -.001, .009) * smooth(.45, .8, Math.sin((Math.abs(p) - a > Math.abs(q) - b ? q : p) * 290))); }
    }
    tint(c, earth, .7 * mud * smooth(.15, .01, e + .09 * fbm(u * 8, v * 8, seed, 3)));
    if (!wide) return c;
    const kept = smooth(-.5, -.15, noise(u * 6 + seed, v * 6, 2) + .35 * noise(u * 31, v * 31, 5));
    if (s < .07 && kept) { const line = smooth(.0065, .0035, Math.abs(s - .0145)), band = smooth(.0115, .0085, Math.abs(s - .038)); tint(c, thread, .7 * kept * Math.max(line, .92 * band) * (1 - .4 * info.hollow)); }
    return c;
  };
}

export default function restingKnight() {
  const { figure, room } = dressed(), still = rigid(figure, { hips: 1 }), sword = greatSword({ at: [-.52, 0, .78], turn: [.05, -.12, -.07] });
  // The cloak was cut as four radians of a circle around the neck, longer behind and shorter where it hangs in front of his right side.
  const hem = (u, v) => { const r = Math.hypot(u, v), a = Math.atan2(u, v), below = 1.648 + .32 * Math.cos(-1.2 + 1.65 * (a / 4 + .5)) ** 2 - .4 * smooth(-.72, -1.84, a) - r, beside = (2 - Math.abs(a)) * r; return Math.min(below - .055, beside); };
  figure.wear(
    { name: "rock", posed: true, surface: "stone", cell: .007, triangles: 560, bounds: [[-.55, -.05, -.52], [.5, .43, .64]], field: (x, y, z) => Math.max(rock(x, y, z), -.04 - y), weigh: still, paint: weathered({ hex: "#7d8077", moss: .74, lichen: .14, ground: .26 }), density: () => grain(4.4) },
    draped(figure, unfolded(cloak), { triangles: 3150, mm: 4.3, paint: wool(hem, 3, { wide: 1.7, patch: [.915, .254, .5, .07, .052] }) }),
    draped(figure, unfolded(hood), { name: "hood", triangles: 1600, mm: 3, bend: .009, paint: wool(() => 1, 8, { wide: 0 }) }),
    sword.layers(room).map((layer) => ({ ...layer, posed: true })),
  );
  return figure;
}
