import { clamp, color, fbm, hump, mix, noise, shade, smax, smooth, tint } from "./sdf.mjs";
import { cordOf, headLayer, onHead, tipped } from "./headspace.mjs";
import { fade, rigid } from "./weigh.mjs";

/** Hats with a brim. Each function takes the dressing room and a few choices and returns the layers to wear. */

/** A repeatable random number from two whole ones. */
export const luck = (i, j, seed = 0) => { const s = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
const TAU = Math.PI * 2, wrap = (v, n) => ((v % n) + n) % n;

/** A chin cord lies on cheeks and jaw and gives way when the mouth opens. */
export const withJaw = (room) => fade(rigid(room.figure, { head: 1 }), rigid(room.figure, { jaw: .75, head: .25 }), onHead(room).fromBind((x, y, z) => smooth(18, -40, y - .35 * (40 - z))));

/**
 * Split bamboo plaited in rings and spokes. Tells which strip lies on top at a place on the cone: how high it is, 0 in
 * the gaps to 1, and which one it is. Spokes double when they get too wide, just as a weaver adds new ones.
 */
function weave(r, a, wide) {
  const ring = Math.floor(r / wide), rung = Math.max(Math.floor(Math.log2(Math.max(r, wide) / (wide * 2.4))), -1), spokes = 16 * 2 ** (rung + 1);
  const at = a / TAU * spokes, spoke = Math.floor(at), across = (r / wide - ring) * 2 - 1, along = (at - spoke) * 2 - 1, over = (ring + spoke) & 1;
  const side = over ? along : across, run = over ? across : along;
  return { ring, spoke: wrap(spoke, spokes), spokes, over, high: Math.sqrt(Math.max(1 - side * side * .92, 0)) * (1 - .42 * run * run), strip: over ? 100 + wrap(spoke, spokes) : ring };
}

/**
 * The caping of Indonesian farmers and ferrymen: a wide cone plaited from split bamboo, bound at rim and tip, resting on
 * a plaited ring, with a cord under the chin. Returns [hat, cord].
 * radius, rise: half its width and its height; top: where the tip is, in head millimetres; tilt: degrees tipped back,
 * less than 14 hides the eyes from the steep camera of the swamp; aside: degrees to one side; worn 0 to 1: loose
 * splints at the rim, missing strips, bleached and stained, .15 is well kept and 1 falling apart; moss 0 to 1;
 * hex: the bamboo; cord: its colour, or null; skull: true for a bare skull, where the ring sits tighter and the cord
 * hangs free.
 */
export function caping(room, o = {}) {
  const { hex = "#a88a55", radius = 220, rise = 106, top = 222, tilt = 18, aside = 0, worn = .15, moss = 0, cord = "#2e2118", triangles = 1150, seed = 1, skull = false } = o;
  const w = room.body.face.width, tip = tipped(tilt, aside), wide = 11, lean = 1 / Math.hypot(1, rise / radius), low = 130;
  /** Where strips are missing: a few spots on the way out, and bites from the rim. */
  const sores = worn < .4 ? [] : [[2.1, 172, .24, 40], [-.75, 205, .2, 46], [-2.5, 226, .2, 42], [.5, 238, .13, 34], [3.0, 128, .16, 24], [1.35, 232, .1, 30]].slice(0, Math.round(worn * 6));
  const missing = (ring, spoke, spokes) => {
    const r = (ring + .5) * wide, a = (spoke + .5) / spokes * TAU; let odds = 0;
    for (const [at, far, da, dr] of sores) { const turn = Math.abs(wrap(a - at + Math.PI, TAU) - Math.PI); odds = Math.max(odds, 1.35 - Math.hypot(turn / da, (r - far) / dr)); }
    return odds > .3 + .62 * luck(ring >> 1, spoke, seed) * luck(ring, spoke >> 1, seed + 1);
  };
  /** Positive where the plait is gone, along the edges of whole strips. */
  const gap = (r, a) => {
    if (!sores.length || r < 80) return -20;
    const { ring, spoke, spokes } = weave(r, a, wide), arc = r / spokes * TAU; let d = 20;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      if (!missing(ring + i, wrap(spoke + j, spokes), spokes)) continue;
      const u = Math.abs(r / wide - ring - i - .5) * wide - wide / 2, v = Math.abs(wrap(a / TAU * spokes, spokes) - spoke - j - .5) * arc - arc / 2;
      d = Math.min(d, Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - .9); // a little wider, so that no thread is left between two gaps
    }
    return -d;
  };
  const edge = (a) => radius + 3.5 * noise(Math.cos(a) * 1.7 + seed, Math.sin(a) * 1.7, 2) - worn * 9 * Math.max(noise(a * 3, seed, 4), 0);
  /** Height of the outside: a cone that sags a little between tip and rim and has seen some rain. */
  const above = (r, a) => top - rise * (r / radius) ** 1.06 + 4 * Math.exp(-((r / 15) ** 2)) - (2 + 7 * worn) * (r / radius) ** 2 * noise(Math.cos(a) * 1.3 + 4, Math.sin(a) * 1.3, seed);
  const thick = 4, splints = Math.round(22 + 30 * worn), rx = 76 * w + (skull ? 0 : 3), rz = skull ? 92 : 97;
  const far = (x, z) => Math.hypot(x, z + 8), turnOf = (x, z) => Math.atan2(x, z + 8), ring = (x, z) => (Math.hypot(x / rx, (z + 4) / rz) - 1) * Math.min(rx, rz);
  const cone = tip((x, y, z) => { const r = far(x, z); return r > radius + 40 ? 30 : (y - above(r, turnOf(x, z))) * lean; });
  const cut = tip((x, y, z) => { const r = far(x, z), a = turnOf(x, z); return Math.max(r - edge(a), gap(r, a)); });
  const sewn = tip((x, y, z) => {
    const r = far(x, z), a = turnOf(x, z), s = (y - above(r, a)) * lean; if (s > 40 || s < -100) return 20;
    // The ring that sits on the head, tied up under the cone.
    let d = smax(Math.abs(ring(x, z) - 1.5) - 1.9, Math.max(low - y, y - above(r, a) + thick), 1.2);
    // The rim is bound round a hoop, which is gone where the plait is broken away.
    const R = edge(a); if (r < R - 24) return d;
    d = Math.min(d, smax(Math.hypot(r - R + 2, s + 2) - 4.4, gap(R - wide / 2, a) + 5, 2));
    // Ends of strips that came loose from the binding, never two alike.
    const turn = a / TAU * splints + .35 * Math.sin(a * 5 + seed), n = Math.floor(turn), odd = (k) => luck(n, k, seed);
    if (r > R - 8 && odd(3) < .22 + .5 * worn && gap(R - wide / 2, a) < -7) {
      const long = 4 + 24 * worn * odd(5) ** 2 + 4 * odd(6), side = (turn - n - .5) * TAU / splints * r - (r - R) * 1.4 * (odd(8) - .5);
      d = Math.min(d, smax(smax(Math.abs(side) - mix(2.2, 3.4, odd(9)), Math.abs(s + 2 + (r - R) * (.5 * odd(4) - .1)) - 1.4, 1), r - R - long, 1));
    }
    return d;
  });
  const straw = color(hex), old = color("#6f6a5c"), dark = color("#33261a"), green = [color("#3f4a31"), color("#626b40")];
  const mossy = (x, y, z) => (moss ? moss * smooth(-.02, .3, fbm(x * .015 + seed, y * .02, z * .015, 4) + .07 * moss) : 0);
  const relief = tip((x, y, z) => {
    const r = far(x, z), a = turnOf(x, z), s = (y - above(r, a)) * lean; if (s > 9 || s < -14) return 0;
    if (r > edge(a) - 9) return 1.1 * Math.abs(Math.sin(a * radius / 7)) + .5 * noise(a * 90, r * .3, 1); // lashed
    if (r < 17) return 1.5 * Math.abs(Math.sin(r * .75 + a)); // the tip is wound
    const { high, strip } = weave(r, a, wide), hoop = Math.min(Math.abs(r - radius * .47), Math.abs(r - radius * .76)), damp = s > -2 ? mossy(x, y, z) : 0;
    return mix(1.7 * high + .5 * worn * noise(strip * 3.7, r * .05, a * 3) + 1.6 * hump(hoop, 0, 2.6), 2.2 + 1.8 * fbm(x * .09, y * .09, z * .09, 3), clamp(damp * 1.4, 0, 1));
  });
  const paint = tip((x, y, z, n, info) => {
    const r = far(x, z), a = turnOf(x, z), s = (y - above(r, a)) * lean, below = s < -thick - 1, rim = r > edge(a) - 9;
    const { high, strip, over } = weave(r, a, wide), tone = luck(strip, over, seed), c = shade([...straw], .86 + .3 * tone + .07 * noise(x * .5, y * .5, z * .5));
    tint(c, color("#8b8a55"), .22 * smooth(.6, .95, luck(strip, 9, seed))); // a strip cut green
    tint(c, old, clamp((.16 + .5 * worn) * (.6 + .9 * fbm(x * .02, y * .02, z * .02 + seed, 3)) + .3 * worn * (tone - .4), 0, .8));
    if (rim) { shade(c, .72 + .2 * Math.abs(Math.sin(a * radius / 7))); tint(c, dark, .3 + .25 * worn); } else if (r < 17) { shade(c, .62); tint(c, dark, .3); } else shade(c, mix(.4, 1.06, smooth(.18, .8, high)));
    if (!rim) for (const hoop of [.47, .76]) tint(c, dark, .62 * hump(Math.abs(r - radius * hoop), 0, 2.6)); // two hoops hold it together
    // Rain and sweat darken it from the tip down, smoke and hands from below.
    tint(c, dark, .3 * smooth(75, 20, r) + (.12 + .2 * worn) * smooth(.12, .5, fbm(Math.sin(a) * 2.2, r * .008, Math.cos(a) * 2.2 + seed, 3)));
    if (below) tint(c, [.32, .22, .12], .4);
    const damp = below ? 0 : mossy(x, y, z); if (damp > 0) tint(c, tint([...green[0]], green[1], clamp(.5 + fbm(x * .06, y * .06, z * .06, 2) * 1.3, 0, 1)), clamp(damp * 1.5, 0, .94));
    return shade(c, 1 - .3 * info.hollow);
  });
  const hat = headLayer(room, {
    name: "hat", surface: "linen", triangles, cell: 2.4, round: 1.6, thick, swell: 4, reach: 7, fineness: (x, y, z) => (Math.hypot(x, z) < 95 && y < 150 ? 3 : 1.9), bounds: [[-radius - 24, 50, -radius - 34], [radius + 24, top + 14, radius + 24]], outer: cone, cut, extra: sewn, relief, paint,
    hides: tip((x, y, z) => y > low + 16 && ring(x, z) < -3 && y < above(far(x, z), 0) - 8),
  });
  hat.lining = tip((x, y, z) => Math.max((y - above(far(x, z), 0) + thick) * lean + 2, ring(x, z) + 1 - Math.max(low - 6 - y, 0) * .5));
  hat.conceals = tip((x, y) => y > low + 14);
  if (!cord) return [hat];
  const side = 75 * w, line = cordOf(room.body, [[side + 5, 142, 10, skull ? undefined : 1], [side, 104, 18, skull ? undefined : .6], [side - 2, 66, 27, skull ? undefined : .6], [side - 8, 20, 34, skull ? undefined : .6], [side - 22, -22, 42, skull ? undefined : .8], [26, -52, 46], [9, -60, 48], [0, -61, 49]], 1.9);
  const knot = (x, y, z) => Math.min(Math.hypot(x - 9, (y + 62) * .9, z - 49) - 5, Math.hypot(Math.max(Math.abs(x - 12 - (-62 - y) * .16) - 1, 0), Math.max(Math.abs(y + 78) - 15, 0), z - 50) - 1.8);
  const twine = color(cord);
  return [hat, headLayer(room, {
    name: "chin cord", surface: "linen", triangles: 210, cell: 1.3, round: .4, reach: 3, bend: 1.2, fineness: 2.2, bounds: [[-side - 12, -98, 0], [side + 12, 150, 62]], outer: (x, y, z) => Math.min(line(Math.abs(x), y, z), knot(x, y, z)),
    paint: (x, y, z, n, info) => shade([...twine], .8 + .5 * Math.abs(Math.sin(y * 1.3 + x)) - .3 * info.hollow), weigh: withJaw(room),
  })];
}
