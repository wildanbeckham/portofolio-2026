import { clamp, dice, mix, noise, smooth } from "./sdf.mjs";
import { chain, fade, rigid } from "./weigh.mjs";
import { STRAND, combed, curve, groundOf, hairOf, hairline, massOf, normalOf, onto, scalp, sub, unit } from "./hair.mjs";
import { tress } from "./groom.mjs";

/**
 * Hair that hangs in still water: very long, parted, and lifting at its ends. Made for the ghost. Every tress is hung
 * up like a thread: it weighs a little, bends in a curve and lies on whatever is in its way, so it finds its way over
 * a shoulder by itself. Millimetres of the head, like hair.mjs.
 */

/** Where the four hanging parts have their bones: angles around the head, 0 in front, a left and a right one each. */
const sides = [["driftFL", 1.2], ["driftBL", 2.5], ["driftBR", -2.5], ["driftFR", -1.2]];
/** Spring bones for `driftHair`: four strands of three, soft enough to trail behind somebody who floats. `length` in metres from the ears down. */
export const driftBones = (length = .54) => sides.flatMap(([name, a]) => [1, 2, 3].map((n) => ({
  name: `${name}${n}`, parent: n === 1 ? "head" : `${name}${n - 1}`, at: n === 1 ? [Math.sin(a) * .076, .02, Math.cos(a) * .074 - .012] : [0, -length / 3, 0], spring: { length: length / 3, stiffness: [.3, .23, .16][n - 1], drag: .85 },
})));

/** A field remembered on a lattice and read between its points: threads ask the same places again and again. */
function remembered(field, cell = 8) {
  const known = new Map(), at = (i, j, m) => { const key = ((i + 256) * 512 + j + 256) * 512 + m + 256; let v = known.get(key); if (v === undefined) known.set(key, v = field(i * cell, j * cell, m * cell)); return v; };
  return (x, y, z) => {
    const i = Math.floor(x / cell), j = Math.floor(y / cell), m = Math.floor(z / cell), u = x / cell - i, v = y / cell - j, w = z / cell - m;
    return mix(mix(mix(at(i, j, m), at(i + 1, j, m), u), mix(at(i, j + 1, m), at(i + 1, j + 1, m), u), v), mix(mix(at(i, j, m + 1), at(i + 1, j, m + 1), u), mix(at(i, j + 1, m + 1), at(i + 1, j + 1, m + 1), u), v), w);
  };
}

/**
 * Needs `driftBones()` among the figure's extras. Returns the scalp for skinLayers.
 *   part: x of the parting; front, back: millimetres the hair is long below the ears, before and behind the shoulders
 *   volume: how far it stands off the skull; over(x, y, z): distance in metres to what it falls on; room: millimetres of air above that
 *   open: angle at which the curtain beside the face begins; before: [left, right] angle up to which it falls in front of the shoulder
 *   arch: millimetres it rises beside the parting before it falls; curtain: millimetres it comes forward there, so that it opens over the brow; drift: where the water carries the ends; wave: how wavy, bend: how long a wave is, grows: millimetres down the hair between which waves set in
 *   count, wide: tresses and half their width; thin: over how many millimetres a tress runs out into single hairs; strays: single hairs; wisps: fine locks that fall over temple and cheek
 *   covers: true when the ears lie below the hair: they are left out then and cannot look through it
 *   bones: false for hair to the collar that stays with the head and needs no driftBones(); rest: how firmly the front hair lies on the breast, 0 to 1
 */
export function driftHair(figure, body, { seed = 3, part = -4, front = 540, back = 760, volume = 8, over = null, room = 8, open = .98, before = [1.42, 1.24], arch = 20, curtain = 0, drift = [.08, .5, -.45], wave = 8, bend = 62, grows = [130, 400], count = 34, wide = 15, thin = 150, strays = 6, wisps = 5, bones = true, rest = .7, covers = false, line: edge = {}, ...o } = {}) {
  const random = dice(seed), w = body.face.width, bone = scalp(w), line = hairline(w, { ear: 74, nape: 10, sideburn: 0, ...edge }), { headScale: k, headY } = body, { skin } = body.head, ground = groundOf(bone, skin), locks = [], heart = [0, 92, -10], ears = 62;
  const below = over ?? body.torso, cloth = remembered((x, y, z) => below(x * k, y * k + headY, z * k) / k), stop = remembered((x, y, z) => Math.min(bone(x, y, z) - volume, y < 58 ? Math.min(y < 30 ? cloth(x, y, z) - room : 99, skin(x, y, z) - 9 * smooth(58, 34, y)) : 99));
  const clear = (p, least) => (ground(...p) < least ? onto(ground, p, least) : p), limit = (a) => before[a > 0 ? 0 : 1];
  /** Hangs a thread up at `start`, where it leaves in the direction `go`. */
  const hung = (start, go, length, up, pull) => {
    const n = 26, seg = length / n, p = [start], free = (x, y, z) => stop(x, y, z) - up;
    for (let i = 1, d = go; i <= n; i++) { const g = pull(i / n, p[i - 1]); d = unit(d.map((v, c) => v * 1.4 + g[c])); p.push(p[i - 1].map((v, c) => v + d[c] * seg)); }
    for (let round = 0; round < 16; round++) for (let i = 1; i <= n; i++) {
      const g = pull(i / n, p[i]), before_ = i > 1 ? sub(p[i - 1], p[i - 2]) : go.map((v) => v * seg);
      let q = p[i].map((v, c) => mix(v + g[c] * 5, p[i - 1][c] + before_[c], .3)); // its weight and its stiffness
      const d = free(...q); if (d < 0) { const m = normalOf(free, q); q = q.map((v, c) => v - m[c] * d); }
      const to = unit(sub(q, p[i - 1])); p[i] = p[i - 1].map((v, c) => v + to[c] * seg);
    }
    for (let round = 0; round < 4; round++) for (let i = 1; i < n; i++) {
      let q = p[i].map((v, c) => .5 * v + .25 * (p[i - 1][c] + p[i + 1][c])); const d = free(...q) + 1.5; if (d < 0) { const m = normalOf(free, q); q = q.map((v, c) => v - m[c] * d); }
      p[i] = q;
    }
    return p;
  };
  /** One thread: over the skull from the parting to the ear, then falling. `up`: how far above the others it lies. Points lie evenly along it. */
  const thread = (a, { up = 0, long = 1, phase = 0, astray = 0 } = {}) => {
    const s = Math.sign(a) || 1, turn = Math.abs(a), edge_ = limit(a), ahead = smooth(edge_ + .06, edge_ - .06, turn), rear = smooth(open, Math.PI, turn), own = noise(a * 2.3, seed, 1);
    const root = clear(onto(bone, [part + s * .7, mix(140, 182, smooth(0, .22, rear)), mix(92, -52, rear ** .8)], 1), 1.3), rim = onto(bone, [Math.sin(a) * 82, ears, Math.cos(a) * 84 - 12], volume + up + 2 * ahead);
    const from = sub(root, heart), to = sub(rim, heart), way = [root], near = smooth(open + .9, open, turn);
    for (let i = 1; i <= 6; i++) { const t = i / 6, bow = Math.sin(t * Math.PI), d = unit(from.map((v, c) => v * (1 - t) + to[c] * t + [s * .5 * arch, arch, .3 * arch + curtain][c] * bow * near)); way.push(i === 6 ? rim : clear(onto(bone, heart.map((v, c) => v + d[c] * 95), mix(1.5, volume + up, smooth(0, .45, t))), i < 4 ? 2 + up * .6 : -9)); }
    // From here on it falls, and the water carries its end.
    const length = mix(back, front, ahead) * long, swirl = noise(a * 1.1 + seed, 2, 5);
    way.push(...hung(rim, unit([.12 * s, -1, mix(-.25, .02, ahead)]), length, up, (t, [x, y]) => {
      const end = smooth(.45, 1, t) ** 1.5, neck = smooth(50, 0, y) * smooth(-170, -110, y);
      // Behind the shoulder it goes back and in, so that it lies between the shoulder blades and not on the arm.
      const near_ = smooth(2.3, edge_, turn) * (1 - ahead);
      return [(s * mix(-.3 * near_, -.05, ahead) + ahead * clamp((s * 84 - x) / 40, -1, 1) * .5) * neck + end * (drift[0] + s * .16 + astray) + .14 * swirl * smooth(-40, -220, y), -1 + drift[1] * end, mix(-.5 - .6 * near_, .4, ahead) * neck + end * (mix(drift[2], .1, ahead) + .2 * own)];
    }).slice(1));
    // Waves that grow on the way down, square to the way it falls.
    const marks = [0]; for (let i = 1; i < way.length; i++) marks.push(marks[i - 1] + Math.hypot(...sub(way[i], way[i - 1])));
    const total = marks.at(-1), at = curve(way), side = [Math.cos(a), 0, -Math.sin(a)];
    return { total, points: Array.from({ length: 41 }, (_, n) => {
      const mm = n / 40 * total, i = clamp(marks.findIndex((m) => m >= mm), 1, way.length - 1), q = at((i - 1 + (mm - marks[i - 1]) / Math.max(marks[i] - marks[i - 1], 1e-6)) / (way.length - 1));
      const swell = wave * smooth(...grows, mm) * Math.sin(mm / bend + phase + a * 1.6);
      return q.map((v, c) => v + side[c] * swell);
    }) };
  };
  const out = (p) => { const round = unit([p[0], p[1] > ears ? p[1] - 92 : 0, p[2] + 12]); if (p[1] > -40) return round; const n = normalOf(cloth, p), t = .75 * smooth(-40, -130, p[1]) * smooth(70, 25, cloth(...p)); return unit(round.map((v, c) => mix(v, n[c], t))); };

  /* Four sheets below everything, before and behind each shoulder, so that no light falls between the tresses. They alone
     make the crown, where hair lies smooth. Their lines run against the clock seen from above, or they would show their inside. */
  for (const s of [1, -1]) for (const ahead of [true, false]) {
    const edge_ = limit(s), many = ahead ? 5 : 10, angles = Array.from({ length: many + 1 }, (_, i) => (ahead ? mix(open, edge_ - .02, i / many) : mix(edge_ - .1, Math.PI + .03, i / many))); if (s > 0) angles.reverse();
    const lines = angles.map((a) => {
      const { points, total } = thread(s * a, { long: mix(.8, .92, noise(a * 5, s, seed) * .5 + .5), phase: a }), path = curve(points), edgy = Math.abs(a - open) < .01;
      // Down to the ear all lines have their points at the same place, from there in the same shares, or the strands between them would run in zigzags.
      const at = [0, 16, 34, 54, 76, 100, 126, 154, ...[.09, .19, .3, .42, .55, .69, .85, 1].map((t) => mix(154, total, t))];
      return at.map((mm) => [path(mm / total), edgy && mm < total ? Math.min(8, (total - mm) * 11 / 170) : (total - mm) * 11 / 170]);
    }), broad = ahead ? 13 : 20, parted = 10, groups = ahead ? [[0, many]] : [[0, 3], [3, 7], [7, many]];
    // Further down the sheet parts into locks, each gathering towards its own middle, so it does not end like a cut cloth.
    for (const [from, to] of groups) {
      const some = lines.slice(from, to + 1), rows = some[0].length, middle = Array.from({ length: rows }, (_, r) => [0, 1, 2].map((c) => some.reduce((sum, l) => sum + l[r][0][c], 0) / some.length));
      const lock = some.map((l) => l.slice(parted - 1).map(([p, end], i) => { const r = i + parted - 1; return [p.map((v, c) => mix(v, middle[r][c], .78 * smooth(parted - 1, rows - 1, r) ** .8)), end]; }));
      const sheet = combed(lock, broad, () => 12); for (let i = 0; i < sheet.uvs.length; i += 2) sheet.uvs[i] += from * broad / STRAND; locks.push(sheet);
    }
    locks.push(combed(lines.map((l) => l.slice(0, parted)), broad, () => 12));
  }
  /* The tresses. Some start at the parting, most come out of the smooth hair further down. */
  const place = (t) => { const u = Math.abs(t), s = t < 0 ? -1 : 1, edge_ = limit(s); return s * (u < .34 ? mix(open - .05, edge_ - .03, u / .34) : mix(edge_ + .02, Math.PI + .02, (u - .34) / .66)); };
  for (let i = 0; i < count; i++) {
    const t = (i + .5) / count * 2 - 1, a = place(t + (random() - .5) * .03), full = random(), { points, total } = thread(a, { up: 1.5 + 6 * random(), long: mix(.68, 1.08, full), phase: i * .35 + random(), astray: (random() - .5) * .3 }), broad = wide * mix(.7, 1.25, random());
    const begin = i % 3 === 0 ? 0 : mix(30, 120, random()), path = curve(points), rows = [begin]; while (rows.at(-1) < total - 70) rows.push(rows.at(-1) + (rows.at(-1) < 150 ? 27 : 38 + (rows.at(-1) - 150) * .07)); rows.push(total);
    const own = Array.from({ length: 37 }, (_, n) => { const p = path(mix(begin, total, n / 36) / total); if (!begin) return p; const o = out(p), k = 7 * smooth(.2, 0, n / 36); return p.map((v, c) => v - o[c] * k); }) /* rises out of the smooth hair */, steps = rows.map((mm) => (mm - begin) / (total - begin));
    locks.push(tress({ id: i * 3, points: own, out, open: begin > 0, side: 5, arch: 2.4, thin, rows: steps, width: (u) => broad * mix(begin ? .15 : .62, 1, smooth(0, .22, u)) * mix(1, .16, smooth(.4, 1, u)) }));
  }
  for (let i = 0; i < strays; i++) {
    const { points } = thread(place(random() * 2 - 1), { up: 7 + 6 * random(), long: mix(.7, 1.1, random()), phase: random() * 6, astray: (random() - .5) * 1 });
    locks.push(tress({ id: 200 + i * 3, points, columns: 2, side: mix(3, 6, random()), thin: 90, open: true, rows: [0, .08, .16, .23, .3, .38, .47, .57, .68, .79, .9, 1], out, width: () => 1.1 }));
  }
  // Fine locks beside the face, or the hair would end there like a hood.
  for (let i = 0; i < wisps; i++) {
    const s = i % 2 ? -1 : 1, { points } = thread(s * mix(open - .3, open - .06, random()), { up: 2 + 3 * random(), long: mix(.3, .62, random()), phase: 2 + random() * 3, astray: -.2 * s * random() }), broad = mix(2.2, 4.2, random());
    locks.push(tress({ id: 300 + i * 5, points, side: 4, arch: 1, thin: 80, rows: [0, .07, .14, .21, .28, .36, .45, .56, .7, .84, 1], out, width: (u) => broad * mix(.7, 1, smooth(0, .3, u)) * mix(1, .3, smooth(.5, 1, u)) }));
  }
  const known = { line, mass: massOf(bone, line, () => -2), hides: (x, y, z) => (line(x, y, z) < -20 && z < 40) || (covers && Math.abs(x) > 64 * w && y > 24 && y < 110 && z < 24) };
  if (!bones) { hairOf(figure, body, { locks, ...o }); return known; }
  const parts = sides.map(([name, a]) => [a, chain(figure, [1, 2, 3].map((n) => `${name}${n}`))]), top = figure.at.driftFL1.y, wrap = (d) => Math.abs(Math.atan2(Math.sin(d), Math.cos(d))), breast = figure.order.indexOf("chest"), unit_ = figure.unit, shoulder = figure.at.upperArmL.y;
  const hang = (x, y, z, held = new Map()) => {
    const a = Math.atan2(x, z + .012 * k * 1000), near = parts.map(([at, weigh]) => [wrap(a - at), weigh]).sort((p, q) => p[0] - q[0]).slice(0, 2), t = smooth(.15, .85, near[0][0] / (near[0][0] + near[1][0] + 1e-6));
    // What lies before the shoulder rests on the breast. It follows the head less and less, or it would swing through the arm.
    const lies = rest * smooth(shoulder + .06 * unit_, shoulder - .08 * unit_, y) * smooth(1.45, 1.1, Math.abs(a)); if (lies > .001) held.set(breast, (held.get(breast) ?? 0) + lies);
    for (const [share, weigh] of [[1 - t, near[0][1]], [t, near[1][1]]]) if (share > .001) for (const [id, v] of weigh(x, y, z)) held.set(id, (held.get(id) ?? 0) + v * share * (1 - lies));
    return held;
  };
  hairOf(figure, body, { locks, weigh: fade(rigid(figure, { head: 1 }), hang, (x, y) => smooth(top + .02, top - .07, y)), ...o });
  return known;
}
