import { clamp, color, mix, noise, shade, smax, smooth, tint } from "./sdf.mjs";
import { hide } from "./cloth.mjs";
import { polish } from "./gear.mjs";
import { beam, bent, join, part, placed, ring, skinned, turned } from "./parts.mjs";
import { held, piece, settled, timber, wound } from "./props.mjs";

/** Bow, arrows and quiver. */

/** One arrow along +z, from its nock at the origin to a tip at `long`: { shaft, head, vanes }. The vanes are thin sheets. */
function arrow({ long = .74, r = .0034, vane = .105, high = .0135, whole = true } = {}) {
  const shaft = beam([[0, r * .95, r * .95], [long * .5, r, r], [long - .02, r * .92, r * .92]], { axis: "z", round: r * .8 });
  const head = whole && turned([[long - .034, .0042], [long - .03, .0052], [long - .012, .0044], [long + .018, 0]], { axis: "z", sides: 4 });
  const vanes = [0, 1, 2].map((i) => {
    const a = i / 3 * Math.PI * 2 + .4, u = [Math.sin(a), Math.cos(a)], at = (h, z) => [u[0] * h, u[1] * h, z], row = [[.012, .55], [.03, 1], [vane * .72, .82], [vane, .08]];
    return part((x, y, z) => { const h = x * u[0] + y * u[1], w = Math.abs(x * u[1] - y * u[0]); return smax(w - .0009, Math.max(-h, h - r - high * smooth(.004, .03, z) * smooth(vane + .004, vane * .55, z), .008 - z, z - vane), .0004); },
      { positions: row.flatMap(([z, h]) => [at(r * .5, z), at(r + high * h, z)]), indices: [0, 1, 2].flatMap((k) => { const n = k * 2; return [n, n + 1, n + 3, n, n + 3, n + 2]; }) }, .002);
  });
  return { shaft, head, vanes: join(...vanes) };
}
/** Barbs of a feather: fine lines that run out and back from the quill, a dark bar across. */
const barbs = (hex, bar = "#4b3a2a") => { const light = color(hex), dark = color(bar); return (x, y, z, n, info, h = Math.hypot(x, y)) => tint(shade([...light], .86 + .14 * Math.sin((z - h * 1.4) * 2600) + .12 * noise(x * 80, y * 80, z * 30)), dark, .55 * smooth(.3, .6, noise(z * 60 - h * 50, 3, 1))); };

/**
 * A bow 1.38 m high with bent tips and a leather grip, for the left hand. It brings two more bones: `nock`, which the
 * motion pulls back while `aim` runs, so that both halves of the string follow the hand, and `arrow`, which it hides
 * at all other times. `hex` is the wood, `feather` the fletching. For the ranger.
 */
export function bow({ hand = "left", hex = "#6e4627", wrap = "#3b2a1e", string = "#d8cfb8", feather = "#e6e0d2", size = 1 } = {}) {
  const grip = held(hand, "bow", { below: .7 * size, above: .7 * size }, [{ name: "nock", at: [0, 0, -.2 * size] }, { name: "arrow", parent: "nock", at: [0, 0, 0] }]);
  const limb = [[.705, -.158, .0052], [.692, -.19, .0058], [.66, -.196, .007], [.59, -.158, .0088], [.46, -.072, .0108], [.28, -.008, .0126], [.11, .012, .0142]];
  const stave = bent([...limb.map(([y, z, r]) => [0, y, z, r]), ...[...limb].reverse().map(([y, z, r]) => [0, -y, z, r])], { sides: 6, stations: [0, .035, .08, .15, .24, .34, .44, .56, .66, .76, .85, .92, .965, 1], steps: 52 });
  const wood = timber(hex, { run: (x, y, z) => { const { s, a } = stave.rod.near(x, y, z); return [s, a]; }, wear: .6, seed: 4 }), leather = hide(wrap, { scuff: .35, seed: 8 }), horn = color("#cbb893"), thread = color("#8c2f28");
  const grasp = part((x, y, z) => smax(stave.field(x, y, z) - .0022 - .0009 * wound(y, Math.atan2(z, x), .0088), Math.abs(y) - .062, .001), skinned([-.062, 0, .062].map((y) => ring(y, .0168, undefined, 8).map(([x, , z]) => [x, y, z + stave.rod.at(.5)[2] + (y ? -.001 : 0)]))));
  const halves = [1, -1].map((s) => bent([[0, s * .688, -.1975, .0015], [0, s * .34, -.1988, .0014], [0, 0, -.2, .0017]], { sides: 3, stations: 4, steps: 4 })), one = arrow();
  return {
    ...grip, layers: (room, bone = grip.bone) => [
      piece(room, {
        name: "bow", bone, size, surface: "wood", part: join(stave, grasp), mm: 1.9, reach: .008,
        paint(x, y, z, n, info) {
          const h = Math.abs(y); if (h < .0625) return leather(x, y, z, n, info);
          const c = wood(x, y, z, n, info); tint(c, horn, smooth(.648, .652, h)); // horn tips, and thread where the limbs are bound
          return tint(c, shade([...thread], .8 + .25 * Math.sin(y * 2400)), smooth(.0125, .0115, Math.abs(h - .43)) + smooth(.0085, .0075, Math.abs(h - .1)));
        },
      }),
      piece(room, { name: "bow string", bone, size, surface: "linen", part: join(...halves), mm: 4, paint: () => color(string), weigh: (x, y) => { const pull = clamp(1 - Math.abs(y) / .688, 0, 1); return { nock: pull, [bone]: 1 - pull }; } }),
      ...arrowLayers(room, { bone: "arrow", size, feather, list: [{ made: one }], name: "arrow" }),
    ],
  };
}
/** Wood, points and feathers of a bundle of arrows. */
function arrowLayers(room, { bone, place, size, feather, list, name, bar }) {
  const all = (pick) => list.map(({ made, at, turn }) => { const p = pick(made); return p && (at ? placed(p, { at, turn }) : p); }).filter(Boolean), heads = all((made) => made.head);
  const paint = barbs(feather, bar), wood = color("#b8925f"), steel = polish("#aeb4b8", { dirty: .8 });
  const sheet = join(...all((made) => made.vanes)), stick = join(...all((made) => made.shaft), ...heads);
  return [
    piece(room, { name, bone, place, size, surface: "wood", part: stick, mm: 3, paint: (x, y, z, n, info) => (heads.length && z > .7 ? steel(x, y, z, n, info) : shade([...wood], .92 + .16 * noise(x * 200, y * 200, z * 9) - .4 * info.hollow)) }),
    piece(room, { name: `${name} feathers`, bone, place, size, surface: "linen", part: sheet, open: true, mm: 2.2, paint }),
  ];
}

/**
 * A quiver across the back with `count` arrows, their feathers above the right shoulder (`side: "left"`: the left one).
 * It lies on whatever is in `on` and rides on the chest; a cape under it needs `pinnedCape`. Carry it with a `strap`
 * from gear.mjs. `slant` is its lean in radians. For the ranger.
 */
export function quiver(room, { hex = "#5a3a23", trim = "#3a2517", metal = "#b58a48", feather = "#e6e0d2", bar = "#50683a", count = 7, side = "right", slant = .52, at = [.012, .04, -.2], on = [], under = on, size = 1 } = {}) {
  const s = side === "right" ? 1 : -1, low = -.27, high = .205, round = (y) => mix(.036, .0475, smooth(low, high, y)), oval = .84;
  const wall = (x, y, z, r) => (Math.hypot(x, z / oval) - r) * .92, tube = (x, y, z) => smax(wall(x, y, z, round(y)), Math.max(low - y, y - high), .003);
  const inside = (x, y, z) => smax(wall(x, y, z, round(y) - .0045), high - .05 - y, .002), rings = [[low, .9], [low + .012, 1.02], [-.03, 1.02], [high - .002, 1.02], [high, .98], [high, .87], [high - .045, .86]];
  const sleeve = part((x, y, z) => smax(tube(x, y, z), -inside(x, y, z), .0015), skinned(rings.map(([y, k]) => ring(y, round(y) * k * 1.03, round(y) * k * oval * 1.03, 10))), .004);
  const band = (y, half) => part((x, py, z) => smax(wall(x, py, z, round(py) + .0024), Math.abs(py - y) - half, .0012), skinned([[y - half, .99], [y - half, 1.075], [y + half, 1.075], [y + half, .99]].map(([h, k]) => ring(h, round(h) * k * 1.02, round(h) * k * oval * 1.02, 10)), { caps: false }));
  const place = settled(room, { bone: "chest", at, turn: [.06, 0, s * slant], way: [0, 0, 1], points: [low, low * .5, 0, high * .6, high].flatMap((y) => [-.6, 0, .6].map((a) => [Math.sin(a) * round(y) * 1.05, y, Math.cos(a) * round(y) * oval * 1.05])), under, size });
  const made = arrow({ long: .3, whole: false, vane: .098 }), list = Array.from({ length: count }, (_, i) => { const a = i * 2.4, r = i ? .0265 * Math.sqrt(i / count) : 0, lift = .115 + .034 * Math.sin(i * 5.1); return { made, at: [Math.sin(a) * r * 1.25, high + lift, Math.cos(a) * r * oval * 1.1], turn: [Math.PI / 2 + Math.cos(a) * -.05, 0, 0] }; });
  const leather = hide(hex, { scuff: .7, seed: 19 }), dark = hide(trim, { scuff: .5, seed: 23 });
  return [
    piece(room, {
      name: "quiver", bone: "chest", place, size, surface: "leather", part: join(sleeve, band(high - .012, .013), band(low + .02, .017), band(-.045, .0075)), mm: 2.2, reach: .006,
      paint(x, y, z, n, info) {
        if (inside(x, y, z) < .001 && y > high - .055) return shade([...color(trim)], .35);
        const edge = Math.min(Math.abs(y - high + .012) - .013, Math.abs(y - low - .02) - .017, Math.abs(y + .045) - .0075), c = (edge < .0006 ? dark : leather)(x, y, z, n, info), a = Math.atan2(x, -z);
        const tool = Math.abs(((a * 3.2 + y * 26) % 1 + 1) % 1 - .5), cross = Math.abs(((a * 3.2 - y * 26) % 1 + 1) % 1 - .5); // a tooled lattice
        return edge < .0006 ? tint(c, color(metal), .8 * smooth(.0034, .0024, Math.hypot(((a * .045 + 1) % .02) - .01, edge + .0075))) : shade(c, 1 - .4 * smooth(.06, .02, Math.min(tool, cross)) * smooth(.004, .012, edge));
      },
    }),
    ...arrowLayers(room, { bone: "chest", place, size, feather, bar, list, name: "quiver arrows" }),
  ];
}
