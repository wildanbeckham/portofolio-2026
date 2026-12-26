import { clamp, color, fbm, mix, noise, shade, smax, smooth, tint } from "./sdf.mjs";
import { hide } from "./cloth.mjs";
import { polish } from "./gear.mjs";
import { beam, join, outline, part, placed, skinned, tidy, turned } from "./parts.mjs";
import { held, piece, timber, wound } from "./props.mjs";
import { shaft, spearhead } from "./weapons.mjs";

/** The captain's standard: a tall pole, a crossbar, and cloth that hangs, sways and streams on spring bones. */

/**
 * A standard of about 2.85 m, so that the cloth ends above its bearer's face: gold spear tip, crossbar with knobs, a swallow-tailed cloth with gold edging and the
 * order's sun. `hex` is the cloth, `metal` the gold. The cloth hangs in front of the pole and moves on six bones.
 * `below` and `above` are how far the pole reaches under and over the hand. For the captain.
 */
export function standard({ hand = "right", hex = "#35608a", metal = "#c79a45", wood = "#5d422b", below = 1.12, above = 1.72, wide = .225, long = .74, size = 1 } = {}) {
  const top = above - .3, bar = top - .035, drop = long / 3, front = .034, names = ["flagL", "flagM", "flagR"];
  // Three strands of two bones. The middle one hardly moves, because the pole is behind it: the wings stream back on both sides.
  const bones = [-1, 0, 1].flatMap((s, i) => [0, 1].map((n) => ({
    name: `${names[i]}${n + 1}`, ...n ? { parent: `${names[i]}1`, at: [0, -drop * size, 0] } : { at: [s * wide * .74 * size, (bar - .03 - drop * .6) * size, front * size] },
    spring: { length: drop * 1.1, ...(i === 1 ? { stiffness: .8, drag: .9, weight: 1.6 } : { stiffness: .05, drag: .5, weight: 1.6 }) },
  })));
  const grip = held(hand, "banner", { below: below * size, above: above * size }, bones);
  const pole = shaft(-below + .03, top + .05, .0165, { sides: 8, crook: .002 }), gold = polish(metal, { dirty: .7, bright: 1.3 });
  const knob = (s) => turned([[-.012, .006], [-.004, .0128], [.005, .0128], [.014, .0068], [.03, 0]].map(([a, r]) => [a * s, r]), { axis: "x", at: [s * (wide + .035), bar, front], sides: 6 });
  const metalwork = join(
    placed(spearhead({ long: .27, wide: .034, wings: false }), { at: [0, top + .03, 0], turn: [0, Math.PI / 2, 0] }), turned([[top - .012, .0178], [top - .004, .0258], [top + .006, .0258], [top + .015, .0178]], { sides: 8 }), knob(1), knob(-1),
    turned([[-below, .0016], [-below + .035, .0105], [-below + .1, .0188], [-below + .105, .0188]], { sides: 8 }), ...[-1, 1].map((s) => beam([[-.004, .0235, .0235], [.02, .0235, .0235], [.024, .017, .017]].map(([a, p, q]) => [a * 1.2 + front * .32 + s * 0, p, q, 0, bar]), { axis: "z" })).slice(0, 1),
  );
  const yard = beam([[-wide - .03, .0098, .0098], [0, .0118, .0118], [wide + .03, .0098, .0098]].map(([s, a, b]) => [s, a, b, front, bar]), { axis: "x", round: .004 });
  const cloth = flag({ wide, long, top: bar - .014, front });
  const grain = timber(wood, { grip: [-.2, .2], wear: .4, seed: 7 }), leather = hide("#3f2a1c", { scuff: .3, seed: 5 });
  const band = part((x, y, z) => smax(Math.hypot(x, z) - .0182 - .0009 * wound(y, Math.atan2(z, x), .009), Math.abs(y) - .085, .001), skinned([-.085, .085].map((y) => Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2; return [Math.sin(a) * .019, y, Math.cos(a) * .019]; }))));
  return {
    ...grip, layers: (room, bone = grip.bone) => [
      piece(room, { name: "standard pole", bone, size, surface: "wood", part: join(pole, yard, band), mm: 2.6, paint: (x, y, z, n, info) => (Math.abs(y) < .0855 ? leather : grain)(x, y, z, n, info) }),
      piece(room, { name: "standard metal", bone, size, surface: "gold", part: metalwork, mm: 1.8, paint: gold }),
      piece(room, { name: "standard cloth", bone, size, surface: "wool", part: cloth, mm: 1.9, reach: .011, paint: heraldry({ hex, metal, ...cloth }), weigh: (x, y) => cloth.weigh(x, y, bone, names, drop) }),
    ],
  };
}
/** The cloth itself: a slab 3 mm thick with soft vertical folds and two tails. */
function flag({ wide, long, top, front }) {
  const cut = (x) => { const t = Math.abs(x) / wide; return top - long * mix(.76, 1, clamp(t / .62, 0, 1)) + long * .13 * clamp((t - .62) / .38, 0, 1); }; // where the cloth ends below
  const wave = (x, y) => { const d = clamp((top - y) / long, 0, 1); return front + .006 + smooth(0, .25, d) * (.011 * Math.sin(x * 23 + .6) + .006 * Math.sin(x * 41 + 2 + d * 3)) + .012 * smooth(.3, 1, d) * Math.sin(d * 6 + x * 6); };
  const columns = 11, rows = [0, .08, .24, .42, .6, .8, 1], half = .0016;
  const spot = (i, r, w) => { const x = (i / (columns - 1) * 2 - 1) * wide, y = mix(top, cut(x), rows[r]); return [x, y, wave(x, y) + w * half]; };
  const positions = [1, -1].flatMap((w) => rows.flatMap((_, r) => Array.from({ length: columns }, (_, i) => spot(i, r, w)))), indices = [], n = columns * rows.length, at = (r, i) => r * columns + i;
  for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i + 1 < columns; i++) { const a = at(r, i), b = at(r, i + 1), c = at(r + 1, i + 1), d = at(r + 1, i), flip = i < columns / 2 - .5; indices.push(...flip ? [a, d, b, b, d, c] : [a, d, c, a, c, b]); indices.push(...(flip ? [a, b, d, b, c, d] : [a, c, d, a, b, c]).map((v) => v + n)); }
  const rimmed = [...Array.from({ length: columns }, (_, i) => at(0, i)), ...rows.slice(1).map((_, r) => at(r + 1, columns - 1)), ...Array.from({ length: columns - 1 }, (_, i) => at(rows.length - 1, columns - 2 - i)), ...rows.slice(1, -1).map((_, r) => at(rows.length - 2 - r, 0))];
  rimmed.forEach((a, i) => { const b = rimmed[(i + 1) % rimmed.length]; indices.push(a, b, b + n, a, b + n, a + n); });
  const edge = outline([...Array.from({ length: 41 }, (_, i) => { const x = (i / 20 - 1) * wide; return [x, cut(x)]; }), [wide, top], [-wide, top]]);
  const share = (y, drop) => { const s = (top - y) / drop; return [clamp(1.35 - s, 0, 1), clamp(s - 1.35, 0, 1)]; };
  return {
    ...part((x, y, z) => smax(edge(x, y), (Math.abs(z - wave(x, y)) - half) * .8, .0008), tidy({ positions, indices }), .004), edge,
    // Read from a thicker cloth: a few triangles leave the true folds by more than 3 mm, and would find the wrong side.
    fine: (x, y, z) => smax(edge(x, y), (Math.abs(z - wave(x, y)) - .0065) * .8, .0008), middle: [0, top - long * .36],
    /** Shares of the pole and the six bones at a place on the cloth. */
    weigh(x, y, pole, names, drop) {
      const u = clamp(x / wide / .74, -1, 1), side = [Math.max(-u, 0), 1 - Math.abs(u), Math.max(u, 0)], held = smooth(drop * .62, .01, top - y), [, low] = share(y, drop), out = { [pole]: held };
      names.forEach((name, i) => { if (side[i] < .001) return; const w = side[i] * (1 - held); out[`${name}1`] = w * (1 - low); out[`${name}2`] = w * low; });
      return out;
    },
  };
}
/** Azure cloth with a woven gold border and a golden sun in the middle. */
function heraldry({ hex, metal, edge, middle }) {
  const base = color(hex), deep = shade([...base], .5), thread = color(metal), glint = shade([...thread], 1.35), sun = outline(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2, k = i % 2 ? .05 : .118; return [Math.sin(a) * k + middle[0], Math.cos(a) * k + middle[1]]; }));
  return (x, y, z, n, info) => {
    const c = shade([...base], 1 + .13 * fbm(x * 9, y * 7, 4, 3)), d = -edge(x, y), s = Math.min(sun(x, y), Math.abs(Math.hypot(x - middle[0], y - middle[1]) - .142) - .004), stitch = .82 + .18 * Math.sin((x + y) * 900);
    tint(c, deep, .55 * info.hollow + .22 * smooth(.12, .4, noise(x * 18, y * 6, 2)));
    const gold = Math.max(smooth(.0012, -.0006, s), smooth(.007, .009, d) * smooth(.0235, .0215, d), smooth(.0275, .0285, d) * smooth(.0315, .0305, d));
    tint(c, shade([...tint([...thread], glint, .5 * info.edge)], stitch), gold);
    return tint(c, color("#5b4a35"), .35 * smooth(.16, -.02, d - .1 * noise(x * 24, y * 24, 5)) * smooth(-.2, -.55, y - middle[1]));
  };
}
