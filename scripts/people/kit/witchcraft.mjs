import { clamp, color, dice, fbm, mix, noise, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { bent, join, part, placed, ring, skinned, turned } from "./parts.mjs";
import { bark, held, piece, timber } from "./props.mjs";

/** What an old woman of the swamp carries: a root with a stone in it, a basket, mushrooms. */

/** A six-sided crystal along y with a pointed head and foot. `r` is its radius, `lean` skews it. */
export function crystal(from, to, r, { at = [0, 0, 0], turn = [0, 0, 0], twist = 0 } = {}) {
  const long = to - from, rows = [[0, 0], [.2, .82], [.62, 1], [1, 0]], k = Math.PI / 6;
  const radius = (y) => { const t = clamp((y - from) / long, 0, 1); let i = 0; while (i < 2 && t > rows[i + 1][0]) i++; return r * mix(rows[i][1], rows[i + 1][1], (t - rows[i][0]) / (rows[i + 1][0] - rows[i][0])); };
  const field = (x, y, z) => { const a = Math.atan2(x, z) + twist, b = a - 2 * k * Math.round(a / (2 * k)); return Math.max((Math.hypot(x, z) * Math.cos(b) - radius(y)) * .85, from - y, y - to); };
  return placed(part(field, skinned(rows.map(([t, w]) => ring(from + t * long, w * r / Math.cos(k), undefined, 6, .5 - twist / (2 * k))))), { at, turn });
}
/** Light inside a stone: bright where it is thick, dark along flaws, white along the edges. */
export function innerLight({ hex = "#3fd07c", core = "#d4ffe0", deep = "#0f5a34", seed = 0 } = {}) {
  const body = color(hex), heart = color(core), dark = color(deep);
  return (x, y, z, n, info) => {
    const cloud = fbm(x * 46 + seed, y * 30, z * 46, 3), c = tint([...body], dark, .65 * smooth(.02, .5, cloud)); tint(c, heart, .75 * smooth(.02, .45, -cloud));
    const flaw = smooth(.035, .005, Math.abs(noise(x * 34 + 5, y * 26 + seed, z * 34))); tint(c, heart, .5 * flaw);
    return tint(c, [.95, 1, .96], .7 * clamp(info.edge * 1.3 - .25, 0, 1));
  };
}

/**
 * A gnarled cane: two roots grown round each other whose ends hold a glowing crystal like fingers. 1.35 m for an adult,
 * it shrinks with the person. `hex` is the wood, `glow` the colours of the stone { hex, core, deep }, `moss` its moss.
 * For the witch.
 */
export function rootCane({ hand = "right", hex = "#5d4a37", glow = {}, moss = "#5a6b35", size = 1 } = {}) {
  const grip = held(hand, "staff", { below: .96 * size, above: .42 * size });
  const main = bent([[.01, -.96, .008, .0105], [-.016, -.8, .002, .0135], [.018, -.6, -.01, .0148], [-.008, -.42, .012, .0162], [.012, -.24, -.008, .0165], [0, -.04, 0, .0158], [-.012, .1, .01, .0175], [.004, .2, 0, .0225]], { sides: 6, stations: 13, steps: 40, grow: .008 });
  const vine = bent(Array.from({ length: 10 }, (_, i) => { const t = i / 9, a = t * 8.4 + 1, r = mix(.013, .021, t), p = main.rod.at(mix(.32, .985, t)); return [p[0] + Math.sin(a) * r, p[1], p[2] + Math.cos(a) * r, mix(.0042, .0085, t)]; }), { sides: 4, stations: 18, steps: 36, grow: .008 });
  const claws = [0, 1, 2, 3, 4].map((i) => { const a = i / 5 * Math.PI * 2 + .35, u = Math.sin(a), w = Math.cos(a), h = [.004, -.01, .012, -.004, .016][i], q = (r, y, k, s = 0) => [u * r + w * s, y + h, w * r - u * s, k]; return bent([q(.006, .175, .0125), q(.028, .222, .0105, .003), q(.0405, .27, .0082, -.002), q(.0375, .318, .0062, .004), q(.024, .35, .0042, .009), q(.0165, .345, .0022, .014)], { sides: 4, stations: 6, steps: 18, grow: .008 }); });
  const knots = [[.02, -.52, .004, .014], [-.02, -.3, .01, .013], [.018, .02, -.008, .0115]], parts = [main, vine, ...claws];
  const solid = (x, y, z) => { let d = main.field(x, y, z); if (d < .05) { d = smin(d, vine.field(x, y, z), .006); if (y > .1) for (const claw of claws) d = smin(d, claw.field(x, y, z), .008); if (d < .03) for (const [a, b, c, r] of knots) d = smin(d, Math.hypot(x - a, (y - b) * .75, z - c) - r, .012); return d; } for (const p of parts) d = Math.min(d, p.field(x, y, z)); return d; };
  const wood = timber(hex, { run: (x, y, z) => { const { s, a } = main.rod.near(x, y, z); return [s, a]; }, grip: [.84, 1.02], wear: .45, seed: 9, coarse: .8 }), green = color(moss), shape = join(...parts), stones = [crystal(.232, .392, .0265, { twist: .3 }), crystal(-.012, .082, .0125, { at: [.014, .236, .012], turn: [.3, 0, -.34] }), crystal(-.012, .06, .0095, { at: [-.015, .236, -.008], turn: [-.33, 0, .38], twist: .6 })];
  const light = innerLight(glow), shine = color(glow.hex ?? "#3fd07c");
  return {
    ...grip, layers: (room, bone = grip.bone) => [
      piece(room, {
        name: "cane", bone, size, surface: "wood", part: { ...shape, field: bark(solid, main.rod, { deep: .0016, seed: 4, coarse: .7 }) }, mm: 1.9, reach: .009,
        paint(x, y, z, n, info) {
          const c = wood(x, y, z, n, info); tint(c, shade([...green], .8 + .5 * noise(x * 200, y * 200, z * 200)), .8 * smooth(.08, .34, noise(x * 30, y * 11, z * 30) + .35 * n[1] + .2 * info.hollow) * smooth(.02, .09, Math.abs(y)) * smooth(-.95, -.4, y));
          return tint(c, shine, .55 * smooth(.055, .02, Math.hypot(x, (y - .3) * .6, z)) * smooth(.3, -.5, (n[0] * x + n[2] * z) / (Math.hypot(x, z) + .001))); // the stone shines on the fingers that hold it
        },
      }),
      piece(room, { name: "crystal", bone, size, surface: "glow", part: join(...stones), mm: 1.1, paint: light }),
    ],
  };
}

/** One mushroom standing at the origin: { cap, stalk }. `r` is the radius of its cap, `high` its height, `bell` how pointed it is. */
export function mushroom({ r = .026, high = .045, bell = .5, sides = 8 } = {}) {
  const top = high, rim = high - r * mix(.55, 1.1, bell);
  return {
    cap: turned([[rim + r * .2, r * .2], [rim, r * .96], [rim + r * .12, r], [mix(rim, top, .6), r * mix(.78, .5, bell)], [top, 0]], { sides, round: .0004 }),
    stalk: turned([[-.002, r * .28], [rim + r * .24, r * .2]], { sides: 4 }),
  };
}
/** Several mushrooms as two parts, `{ caps, stalks }`. `list` holds { at, turn, r, high, bell }. */
export const mushrooms = (list) => { const all = list.map(({ at, turn, ...rest }) => { const { cap, stalk } = mushroom(rest); return { cap: placed(cap, { at, turn }), stalk: placed(stalk, { at, turn }) }; }); return { caps: join(...all.map(({ cap }) => cap)), stalks: join(...all.map(({ stalk }) => stalk)), all: join(...all.flatMap(({ cap, stalk }) => [cap, stalk])), tops: list }; };
/** Paint for a group of mushrooms: every cap in its own colour with pale spots, gills and stalks cream. */
export function mushroomPaint(list, { colors = ["#8c4a33", "#7d5a3a", "#a98458", "#6a5560"], cream = "#e2d3b4" } = {}) {
  const tones = colors.map(color), pale = color(cream);
  return (x, y, z, n, info) => {
    let near = 1e9, best = 0; list.forEach(({ at, high = .045 }, i) => { const d = Math.hypot(x - at[0], (y - at[1] - high * .7) * .8, z - at[2]); if (d < near) { near = d; best = i; } });
    const { at, high = .045, r = .026 } = list[best], h = y - at[1], cap = n[1] > -.25 && h > high - r * 1.15 ? 1 : 0, c = [...(cap ? tones[best % tones.length] : pale)];
    shade(c, 1 + .16 * noise(x * 90, y * 90, z * 90)); if (!cap) return shade(c, 1 - .45 * info.hollow - .12 * Math.abs(Math.sin(Math.atan2(x - at[0], z - at[2]) * 11)) * (n[1] < -.3 ? 1 : .3));
    tint(c, pale, .85 * smooth(.42, .5, noise(x * 130 + best, y * 130, z * 130)) * (best % 2 ? .25 : 1)); return shade(c, 1.12 - .3 * smooth(.1, -.3, n[1]) - .4 * info.hollow);
  };
}

/** Wicker and crop of a basket whose rim lies at y = 0, with the top of its handle at y = `HANDLE`. */
const HANDLE = .152;
function wicker({ hex, r, high, colors, seed, count }) {
  const share = (y) => clamp((y + high) / high, 0, 1), wide = (y) => r * mix(.74, 1.06, share(y)) + .006 * Math.sin(share(y) * Math.PI), oval = .86;
  const wall = (x, y, z, k = 0) => (Math.hypot(x, z * oval) - wide(y) - k) * .9, turnOf = (x, z) => Math.atan2(x, z * oval) / Math.PI * 14;
  const weave = (x, y, z) => { const row = y / .0085, over = Math.cos(turnOf(x, z) * Math.PI + (Math.floor(row) % 2 ? Math.PI : 0)); return .0024 * Math.sqrt(Math.max(1 - (((row % 1) + 1) % 1 * 2 - 1) ** 2, 0)) * (.35 + .65 * smooth(-.6, .6, over)); };
  const shell = (x, y, z) => { const out = smax(wall(x, y, z) - weave(x, y, z), Math.max(-high - y, y), .003), hollow = Math.max(wall(x, y, z, -.007), -high + .012 - y); return smax(out, -hollow, .002); };
  const body = part(shell, skinned([[-high, .3], [-high, 1.02], [-high * .55, 1.035], [0, 1.04], [0, .92], [-high * .45, .9], [-high * .5, .2]].map(([y, k]) => ring(y, wide(y) * k, wide(y) * k / oval, 14))), .006);
  const brim = bent(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI * 2; return [Math.sin(a) * wide(0), .001, Math.cos(a) * wide(0) / oval, .0062]; }), { sides: 4, stations: 14, steps: 32, grow: .004 });
  const arch = bent(Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - .5) * Math.PI * .98; return [0, -.012 + Math.cos(a) * (HANDLE + .012), Math.sin(a) * wide(0) / oval * 1.02, .0056]; }), { sides: 5, stations: 10, steps: 24, grow: .004 });
  const roll = dice(seed), list = Array.from({ length: count }, (_, i) => { const a = i * 2.4 + .4, q = i ? r * .62 * Math.sqrt((i + .3) / count) : 0, k = mix(.024, .036, roll()); return { at: [Math.sin(a) * q, -.026 + .01 * roll() - .012 * (i > 4 ? 1 : 0), Math.cos(a) * q / oval], turn: [(roll() - .5) * .5 + Math.cos(a) * .38, 0, (roll() - .5) * .5 - Math.sin(a) * .38], r: k, high: k * mix(1.35, 1.8, roll()), bell: roll(), sides: 6 }; });
  const straw = color(hex), dark = shade([...straw], .38), light = shade([...straw], 1.45);
  return (room, where) => [
    piece(room, { name: "basket", ...where, surface: "straw", part: join(body, brim, arch), mm: 2, reach: .007, paint: (x, y, z, n, info) => { const c = shade([...straw], 1 + .22 * noise(x * 60, y * 160, z * 60) + .1 * noise(x * 12, y * 12, z * 12)); tint(c, light, .5 * info.edge); return tint(c, dark, clamp(.95 * info.hollow + (wall(x, y, z) < -.004 && y < -.004 ? .5 : 0), 0, .9)); } }),
    piece(room, { name: "basket mushrooms", ...where, surface: "gloves", part: mushrooms(list).all, mm: 1.9, paint: mushroomPaint(list, { colors }) }),
  ];
}
/**
 * A wicker basket with `count` mushrooms, carried by its handle; it hangs plumb and swings like a lantern. `hex` is the
 * straw, `r` the radius, `high` the depth, `colors` the caps. For the witch, whose other hand has the cane.
 */
export function basket({ hand = "left", hex = "#8b6a3f", r = .105, high = .1, colors, count = 7, size = 1, seed = 5 } = {}) {
  const grip = held(hand, "lantern", { below: .27 * size, above: .02 }), made = wicker({ hex, r, high, colors, seed, count });
  return { ...grip, layers: (room, bone = grip.bone) => made(room, { bone, size, place: { at: [0, -HANDLE * size, 0] } }) };
}
