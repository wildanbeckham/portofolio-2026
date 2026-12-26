import { clamp, color, mix, noise, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { polish } from "./gear.mjs";
import { bent, join, part, refined, ring, skinned, turned } from "./parts.mjs";
import { held, piece, timber } from "./props.mjs";

/** What the cook and the bakso seller have in their hands. */

/**
 * A ladle that hangs from the fist: a round cup at the lower end, open towards the handle, and a hook at the top.
 * Wood and long by default, for a pot over an open fire; `metal: "#a9adb0"` makes it tin and short. `below` is the
 * length under the hand (.62 in wood, .3 in tin); the actions `stir` and `serve` find its lower end by it. For the cook
 * and the bakso seller.
 */
export function ladle({ hand = "right", hex = "#8a5f38", metal = null, below = metal ? .3 : .62, r = metal ? .036 : .042, size = 1 } = {}) {
  const grip = held(hand, "ladle", { below: below * size, above: .13 * size }), low = -below, thin = metal ? .0042 : .0072, deep = r * .72;
  const handle = bent([[0, .128, .001, thin * .9], [0, .06, -.002, thin * 1.15], [0, -.02, 0, thin * 1.1], [0, low * .6, .003, thin * .95], [0, low + deep + .012, 0, thin * .95], [0, low + deep * .75, .004, thin * 1.1]], { sides: 6, stations: 8, steps: 24 });
  const hook = metal ? bent([[0, .128, .001, .0036], [0, .146, -.004, .0034], [0, .15, -.016, .0032], [0, .136, -.023, .0028]], { sides: 4, stations: 4 }) : turned([[.118, .0052], [.126, .0098], [.134, .0098], [.14, .0045]], { sides: 7 });
  const at = [0, low, r * .93], cup = (x, y, z) => { const px = x - at[0], pz = z - at[2], py = y - low - deep, d = Math.hypot(px, py * r / deep, pz) - r; return smax(smax(d, py, .0012), -(d + (metal ? .0022 : .005)), .001) * .85; };
  const bowl = part(cup, skinned([[deep, 1], [deep * .45, .86], [deep * .1, .5], [0, .16]].map(([h, k]) => ring(low + h, r * k * 1.03, undefined, 10)).reverse().concat([[deep, .93], [deep * .42, .72], [deep * .18, .2]].map(([h, k]) => ring(low + h, r * k, undefined, 10))).map((row) => row.map(([x, y, z]) => [x, y, z + at[2]]))));
  const wood = timber(hex, { run: (x, y, z) => (y > low + deep ? [y, Math.atan2(z, x)] : [x + y, z * 30]), grip: [-.12, .1], wear: .55, seed: 13 }), tin = metal && polish(metal, { dirty: .7, bright: 1.25 }), wet = color("#3d2415");
  return {
    ...grip, layers: (room, bone = grip.bone) => [piece(room, {
      name: "ladle", bone, size, surface: metal ? "steel" : "wood", part: { ...join(handle, hook, bowl), field: (x, y, z) => Math.min(smin(handle.field(x, y, z), cup(x, y, z), .008), hook.field(x, y, z)) }, mm: 1.7,
      paint(x, y, z, n, info) { const c = (tin || wood)(x, y, z, n, info); return tint(c, wet, (metal ? .25 : .55) * smooth(low + .11, low + .02, y + .02 * noise(x * 50, y * 20, z * 50))); }, // dark from years of soup
    })],
  };
}

/** One flat colour field of the painted rooster: [distance(u, v), colour]. All in metres on the outside of the bowl. */
function rooster() {
  const oval = (cx, cy, a, b, turn = 0) => { const c = Math.cos(turn), s = Math.sin(turn), k = Math.min(a, b); return (u, v) => { const x = (u - cx) * c + (v - cy) * s, y = (v - cy) * c - (u - cx) * s; return (Math.hypot(x / a, y / b) - 1) * k; }; };
  const line = (ax, ay, bx, by, r) => { const ux = bx - ax, uy = by - ay, l = ux * ux + uy * uy; return (u, v) => { const t = clamp(((u - ax) * ux + (v - ay) * uy) / l, 0, 1); return Math.hypot(u - ax - ux * t, v - ay - uy * t) - r * (1.25 - t * .7); }; };
  const black = "#23282a", green = "#2f6a4a", red = "#c23a26", orange = "#dd8a35", yellow = "#d9b23c";
  return [
    [line(-.026, .004, -.034, -.0125, .0016), yellow], [line(-.004, -.006, -.006, -.0165, .0011), yellow], [line(.004, -.006, .005, -.0165, .0011), yellow],
    [line(-.008, .002, -.025, .013, .0034), green], [line(-.008, .001, -.029, .006, .0032), black], [line(-.008, 0, -.028, -.002, .003), green], [line(-.007, .004, -.018, .018, .003), black],
    [oval(0, 0, .0125, .0082, .25), black], [oval(-.002, .0015, .0076, .0042, .3), green], [line(.007, .002, .0125, .0125, .0052), orange], [oval(.0135, .0145, .0042, .0038), orange], [oval(.0128, .0192, .0042, .0019, .3), red], [oval(.0165, .0108, .0016, .0026), red], [line(.0168, .0146, .0208, .0136, .0012), yellow],
    [(u, v) => Math.hypot(u - .0142, v - .0153) - .0006, black],
    [oval(.031, -.004, .0072, .0022, .9), green], [oval(.0365, -.006, .0068, .0021, -.1), green], [oval(.029, -.01, .0062, .002, -.8), green], [oval(.035, .003, .0052, .005), "#c9566a"], [oval(.035, .003, .0021, .002), yellow],
  ].map(([f, hex]) => [f, color(hex)]);
}
/**
 * A bowl of bakso on an open palm, always level: the white bowl with a rooster that every Indonesian knows, a red
 * ring (`line`), broth, noodles, meatballs and spring onion. `full: false` leaves it empty. For the bakso seller.
 */
export function baksoBowl({ hand = "left", glaze = "#ece7da", line = "#b23a2c", full = true, size = 1 } = {}) {
  const grip = held(hand, "bowl", { below: .02, above: .08 * size }), R = .076, foot = .009;
  const outer = [[foot, .031], [foot, .036], [foot + .008, .0355], [foot + .012, .043], [foot + .028, .062], [foot + .05, .0735], [foot + .062, R]], wall = (y) => { let i = 3; while (i < outer.length - 2 && y > outer[i + 1][0]) i++; return mix(outer[i][1], outer[i + 1][1], clamp((y - outer[i][0]) / (outer[i + 1][0] - outer[i][0]), 0, 1)); };
  const rim = foot + .062, soup = foot + .049, dish = turned([...outer, [rim + .001, R - .001], [rim, R - .0035], [soup - (full ? 0 : .03), wall(soup - (full ? 0 : .03)) - .0045], [soup - (full ? .001 : .038), 0]], { sides: 14, round: .0004 });
  const balls = full ? [[-.026, .012, .0175], [.018, .026, .0165], [.024, -.018, .018], [-.014, -.03, .016]] : [], meat = balls.map(([x, z, r]) => turned([[-.4, .92], [.15, .99], [.62, .78], [.92, .38], [1, 0]].map(([y, k]) => [soup - r * .12 + y * r * .86, k * r]), { at: [x, 0, z], sides: 8, round: .0002 }));
  // Noodles: two heaps of strands that cross, the upper one where the noise is high. Returns how high above the broth, 0 to 1.
  const strand = (x, z, turn, seed) => { const u = x * Math.cos(turn) + z * Math.sin(turn), v = z * Math.cos(turn) - x * Math.sin(turn), w = u + .011 * Math.sin(v * 62 + seed) + .006 * Math.sin(v * 140 + seed * 2 + u * 60); return 1 - Math.abs(((w / .0052) % 1 + 1) % 1 * 2 - 1); };
  const noodles = (x, z) => { const heap = smooth(.034, .012, Math.hypot(x + .012, z - .004) - .02 * noise(x * 26, z * 26, 5)), over = smooth(-.12, .12, noise(x * 34, z * 34, 8)); return heap * mix(strand(x, z, .5, 1), strand(x, z, -.75, 4), over); };
  const afloat = (x, z) => full && Math.hypot(x, z) < wall(soup) - .005 && !balls.some(([a, b, r]) => Math.hypot(x - a, z - b) < r), food = refined(join(dish, ...meat), (d, x, y, z) => (y > soup - .004 && afloat(x, z) ? d - .0014 * noodles(x, z) : d));
  const white = color(glaze), blue = color(line), broth = color("#9a6429"), pasta = color("#e8cf86"), ball = color("#9c7f66"), onion = color("#6f9a35"), fried = color("#6b3614"), oil = color("#d29a4a"), figures = rooster();
  return {
    ...grip, layers: (room, bone = grip.bone) => [piece(room, {
      name: "bowl", bone, size, surface: "gloves", part: food, mm: 1.05, reach: .003,
      paint(x, y, z, n, info) {
        const q = Math.hypot(x, z), inside = y > soup - .003 && q < wall(Math.min(y, rim)) - .0025;
        if (full && inside && y < soup + .02 && q < wall(soup) - .003) {
          const b = balls.find(([a, c, r]) => Math.hypot(x - a, z - c) < r + .0004), bit = noise(x * 190, 2, z * 190), other = noise(x * 150 + 9, 3, z * 150), n = noodles(x, z);
          if (b) return tint(shade([...ball], 1.05 + .16 * noise(x * 140, y * 140, z * 140) - .5 * info.hollow), onion, .9 * smooth(.42, .5, bit));
          const c = tint([...broth], oil, .55 * smooth(.25, .4, noise(x * 85, z * 85, 1))); tint(c, pasta, smooth(.18, .42, n)); shade(c, mix(1, .62 + .5 * n, smooth(.12, .3, n)));
          tint(c, onion, .95 * smooth(.3, .38, bit)); return tint(c, fried, .9 * smooth(.4, .47, other));
        }
        const c = shade([...white], 1 + .03 * noise(x * 60, y * 60, z * 60) - .25 * info.hollow);
        if (y > rim - .0045) return tint(c, blue, .85); if (inside) return c;
        const a = Math.atan2(x, z), turn = a - Math.PI * Math.round(a / Math.PI), u = turn * q, v = y - foot - .034; // twice around the bowl
        for (const [f, tone] of figures) tint(c, tone, smooth(.0005, -.0004, f(u, v)));
        return tint(c, blue, .7 * smooth(.0011, .0005, Math.abs(y - foot - .0095)));
      },
    })],
  };
}
