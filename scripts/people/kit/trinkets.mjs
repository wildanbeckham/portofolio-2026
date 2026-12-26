import { clamp, color, fbm, noise, shade, smax, smooth, tint } from "./sdf.mjs";
import { beam, bent, cut, join, part, placed, refined, ribbon, ring, skinned, turned } from "./parts.mjs";
import { forged, held, piece, settled } from "./props.mjs";

/** Small things people have on them: a laptop, scrolls, keys. */

/** A rectangle with rounded corners as outline points, 2 or more points per corner. */
export const oblong = (w, h, r, dots = 3) => [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]].flatMap(([sx, sy, q]) => Array.from({ length: dots }, (_, i) => { const a = Math.PI / 2 * (i / (dots - 1)), [c, s] = [[Math.sin(a), Math.cos(a)], [Math.cos(a), -Math.sin(a)], [-Math.sin(a), -Math.cos(a)], [-Math.cos(a), Math.sin(a)]][q]; return [sx * (w - r) + c * r, sy * (h - r) + s * r]; }));
/** Distance to a stroke from a to b, `r` half its width. */
const stroke = ([ax, ay], [bx, by], r) => { const ux = bx - ax, uy = by - ay, l = ux * ux + uy * uy; return (u, v) => { const t = clamp(((u - ax) * ux + (v - ay) * uy) / l, 0, 1); return Math.hypot(u - ax - ux * t, v - ay - uy * t) - r; }; };

/** Weathered stone: pale edges, dark and mossy hollows. */
export const stonePaint = (hex = "#b4bfae", { moss = "#5d6b3c", green = .5 } = {}) => { const base = color(hex), dark = shade([...base], .42), light = shade([...base], 1.25), wet = color(moss); return (x, y, z, n, info) => { const c = shade([...base], 1 + .2 * fbm(x * 22, y * 22, z * 22, 3) + .1 * noise(x * 130, y * 130, z * 130)); tint(c, light, .6 * info.edge); tint(c, dark, .8 * info.hollow); return tint(c, wet, green * smooth(.1, .45, fbm(x * 15 + 3, y * 15, z * 15, 3) + .5 * info.hollow + .25 * n[1] - .1)); }; };

/**
 * An open laptop that lies on one forearm like a book: 32 cm wide, keys and touch pad in front, the screen leaning
 * back, lines of code on it and `</>` on its lid, so that it is known from both sides, in stone too. +z points away from
 * the reader. `surface` and `paint` come from whoever wears it (`stonePaint` by default); `relief` is how deep it is
 * carved, in metres. `soot(x, y, z)` in what comes back is 1 in the strokes of the sign, told in the frame of the hand's bone.
 * For the statue.
 */
export function laptop({ hand = "left", surface = "stone", hex, paint = stonePaint(hex), relief = .0022, open = 1.98, shift = [.035, .004, -.01], thick = 1.5, size = 1 } = {}) {
  const grip = held(hand, "book", { below: .02, above: .25 }), s = grip.side, w = .162, d = .112, t = .0062 * thick, base = [0, t + .001, 0];
  const row = (v) => Math.floor(v / .0185), key = (u, v) => { const r = row(v), off = [0, .006, .011, .003][((r % 4) + 4) % 4], a = (((u + off) / .0192) % 1 + 1) % 1 - .5, b = ((v / .0185) % 1 + 1) % 1 - .5, long = r === -1 && Math.abs(u) < .047; return Math.max(long ? Math.abs(u) - .044 : Math.abs(a) * .0192 - .0078, Math.abs(b) * .0185 - .0074); };
  const deck = refined(cut(oblong(w, d, .012), -t, t, { place: "y", bevel: .002 }), (e, x, y, z) => {
    if (y < 0 || e > .004) return e;
    const keys = Math.max(Math.abs(x) - .1435, Math.abs(z - .0365) - .0465), pad = Math.max(Math.abs(x) - .044, Math.abs(z + .066) - .029), carved = keys < 0 ? relief * smooth(-.0004, .0012, key(x, z - .0365)) : 0;
    return e + Math.max(carved, relief * .75 * smooth(.0012, 0, Math.abs(pad)), relief * .4 * smooth(.001, -.001, pad));
  });
  const lines = [[-.12, .06, .085], [-.105, .036, .06], [-.105, .012, .11], [-.085, -.012, .05], [-.105, -.036, .09], [-.12, -.06, .04]].map(([x, y, long]) => stroke([x, y], [x + long, y], .0042)), more = [[.0, .06, .05], [-.02, .036, .075], [-.01, -.012, .085]].map(([x, y, long]) => stroke([x, y], [x + long, y], .0042));
  const sign = [[[-.048, .042], [-.1, 0]], [[-.1, 0], [-.048, -.042]], [[.019, .056], [-.019, -.056]], [[.048, .042], [.1, 0]], [[.1, 0], [.048, -.042]]].map(([a, b]) => stroke(a, b, .0112)), least = (list, u, v) => list.reduce((a, f) => Math.min(a, f(u, v)), 1e9);
  const lid = refined(cut(oblong(w, .106, .012), -t * .72, t * .72, { place: "z", bevel: .0018 }), (e, x, y, z) => {
    if (e > .004) return e;
    if (z > 0) return e + relief * 1.5 * smooth(.0016, -.0008, least(sign, x, y)); // the lid, seen from the front of the statue
    const glass = Math.max(Math.abs(x) - w + .0105, Math.abs(y - .002) - .0935); return e + relief * smooth(.001, -.001, glass) - relief * 1.2 * smooth(.0012, -.0008, Math.max(glass, least([...lines, ...more], -x, y)));
  });
  const back = open - Math.PI / 2, hinge = [0, base[1] + t * .6, d - .002], middle = [hinge[1] + Math.cos(back) * .11, hinge[2] + Math.sin(back) * .11], screen = placed(lid, { at: [0, ...middle], turn: [back, 0, 0] });
  const soot = (x, y, z) => { const p = y - middle[0], q = z - middle[1]; return q * Math.cos(back) > p * Math.sin(back) ? smooth(.0004, -.0014, least(sign, x, p * Math.cos(back) + q * Math.sin(back))) : 0; };
  const whole = join(placed(deck, { at: base }), screen, turned([[-.13, 0], [-.13, t * .95], [.13, t * .95], [.13, 0]], { axis: "x", at: hinge, sides: 6 }));
  return { ...grip, soot, layers: (room, bone = grip.bone) => [piece(room, { name: "laptop", bone, size, place: { at: [s * shift[0], shift[1], shift[2]] }, surface, part: whole, mm: 1.3, reach: .006, paint })] };
}

/**
 * A rolled sheet that hangs from the belt by a cord: a contract tied with a ribbon, or a letter with a wax seal.
 * `ribbon` and `seal` are colours or null. It rests on whatever is in `on` and moves with the hips. `at` is its
 * upper end: metres from the hip joint, +x to the left. For the ferryman and the captain.
 */
export function scroll(room, { long = .2, r = .0165, hex = "#cdb588", ribbon: tie = "#8c2f28", seal = null, side = "left", at = [.13, .02, .09], slant = .3, on = [], under = on, size = 1, name = "scroll", cord = "#4b301d" } = {}) {
  // The sheet is wound outwards: its free edge runs down the front as a step, and the ends show the turns.
  const s = side === "left" ? 1 : -1, half = long / 2, turnOf = (x, z) => ((Math.atan2(x, z) + .62) / (Math.PI * 2) % 1 + 1) % 1, step = .0026;
  const curl = (x, z) => { const q = Math.hypot(x, z), at = (q / .0034 - turnOf(x, z)) % 1; return Math.abs(((at + 1) % 1) - .5) * 2; }, wavy = (x, z, y) => .0016 * noise(turnOf(x, z) * 7, Math.sign(y) * 3, 1);
  const sheet = (x, y, z) => { const q = Math.hypot(x, z), h = half + wavy(x, z, y); return smax((q - r + step * (1 - turnOf(x, z)) - .0012 * Math.cos(y / half * 2.4)) * .9, Math.abs(y) - h, .0008) - .0006 * smooth(.012, 0, h - Math.abs(y)); };
  const core = (x, y, z) => smax(Math.hypot(x, z) - r * .66, Math.abs(y) - half - .0055 - .001 * curl(x, z), .0008);
  const tube = part((x, y, z) => Math.min(sheet(x, y, z), core(x, y, z)), skinned([[-half - .0055, .66], [-half, .68], [-half, 1.02], [0, 1.02], [half, 1.02], [half, .68], [half + .0055, .66]].map(([y, k]) => ring(y, r * k, undefined, 9))));
  // A bow: a band around the roll, two loops, two ends that hang down.
  const tape = (points, stations) => ribbon(points.map(([x, y, z]) => [x, y, r + z]), { wide: .0045, thick: .0007, across: [.12, 1, 0], stations, steps: 48 }), tail = (points) => ribbon(points.map(([x, y, z]) => [x, y, r + z]), { wide: (t) => .0036 + .0012 * t, thick: .0007, across: [1, .1, 0], stations: 4, steps: 40 }), out = r * .97;
  const band = tie && join(turned([[-.0046, out], [-.0046, r + .0014], [.0046, r + .0014], [.0046, out]], { sides: 9 }), beam([[-.0045, .0042, .0026, 0, r + .003], [.0045, .0042, .0026, 0, r + .003]].map(([x, p, q, y, z]) => [x, q, p, z, y]), { axis: "x", round: .0015 }),
    ...[1, -1].flatMap((k) => [tape([[k * .003, 0, .0032], [k * .012, .003, .0105], [k * .022, .005, .0095], [k * .0235, .0045, .005], [k * .013, .001, .0024], [k * .003, -.001, .002]], 6), tail([[k * .002, -.002, .0026], [k * .0075, -.018, .0042], [k * .0095, -.034, .0016], [k * .014, -.05 - .011 * (k > 0), .0022]])]));
  const wax = seal && turned([[-.001, .0125], [.0028, .0128], [.0042, .0105], [.0034, .0085], [.0034, 0]], { axis: "z", at: [0, 0, r * .95], sides: 9 });
  const string = bent([[0, half - .03, -r * .8, .0018], [0, half + .012, -r * .6, .0018], [s * -.012, half + .05, -.004, .0018]], { sides: 4, stations: 4 });
  const place = settled(room, { bone: "hips", at: [s * at[0], at[1] - half, at[2]], turn: [-.1, s * .5, s * slant], way: [-s * .45, 0, -.9], points: [-half, 0, half].flatMap((y) => [-1.2, 0, 1.2].map((a) => [Math.sin(a) * r, y, -Math.cos(a) * r])), under, size, far: .2 });
  const paper = color(hex), old = color("#8a6a3e"), red = tie && color(tie), blood = seal && color(seal);
  return [
    piece(room, { name, bone: "hips", place, size, surface: "linen", part: join(tube, string), mm: 1.7, paint(x, y, z, n, info) {
      if (string.field(x, y, z) < .0008 && Math.hypot(x, z) > r * .7) return color(cord);
      const c = shade([...paper], 1 + .12 * fbm(x * 40, y * 22, z * 40, 3)); tint(c, old, .5 * smooth(.02, 0, half - Math.abs(y)) + .4 * smooth(.1, .4, noise(x * 30, y * 20, z * 30)));
      if (Math.abs(n[1]) > .6) return shade(c, .5 + .6 * smooth(.2, .6, curl(x, z)));
      const edge = turnOf(x, z) * Math.PI * 2 * r; tint(c, old, .8 * smooth(.0016, .0004, edge) + .3 * smooth(.006, .001, Math.PI * 2 * r - edge)); return shade(c, 1 - .5 * info.hollow);
    } }),
    band && piece(room, { name: `${name} ribbon`, bone: "hips", place, size, surface: "twill", part: band, mm: 1.8, paint: (x, y, z, n, info) => shade([...red], .95 + .12 * noise(x * 120, y * 120, z * 120) + .3 * info.edge - .4 * info.hollow) }),
    wax && piece(room, { name: `${name} seal`, bone: "hips", place, size, surface: "boots", part: wax, mm: 1.1, paint: (x, y, z, n, info) => shade([...blood], 1 + .15 * noise(x * 200, y * 200, z * 200) + .5 * info.edge - .5 * info.hollow - .35 * smooth(.0014, .0004, Math.abs(Math.hypot(x, y) % .0045 - .0022))) }),
  ].filter(Boolean);
}

/** A thin ring in each ear lobe, moving with the head. r: its radius, thick: of the wire, both in millimetres of the head. */
export function earrings(room, { hex = "#b98f45", r = 10, thick = 1.2 } = {}) {
  const { skin } = room.body.head, size = room.body.headScale / room.unit;
  /** Where the skin is, coming from the side. */
  const from = (y) => { let x = 95; for (let i = 0; i < 60; i++) x -= skin(x, y, 5) * .7; return x; };
  let y = 0; while (y < 40 && from(y) < from(0) + 10) y += .5; // from here on the lobe stands out from the neck
  const x = from(y + 3) - 2.4, wire = (side) => bent(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI * 2, wide = Math.sin(a) * r * .7; return [side * (x + wide), y + 4 - r + Math.cos(a) * r, 5 + wide, thick].map((v) => v * size); }), { sides: 4, stations: 9, steps: 24 });
  return [piece(room, { name: "earrings", bone: "head", surface: "gold", part: join(wire(1), wire(-1)), mm: 1.6, paint: forged(hex, { rust: .1, bright: 1.6 }) })];
}
