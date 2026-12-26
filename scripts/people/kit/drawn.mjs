import { clamp, dice, mix, noise, smooth } from "./sdf.mjs";
import { chain, fade, rigid } from "./weigh.mjs";
import { combed, cross, curve, groundOf, hairOf, hairline, lock, massOf, normalOf, onto, scalp, sub, unit } from "./hair.mjs";
import { tress } from "./groom.mjs";

/**
 * Long hair drawn back from the face into a tie, and what becomes of it behind the tie: a loose bun or a tail (a plait is
 * `braid` in hair.mjs). A thin sheet of strands covers the head, combed tresses lie on it, short hairs escape at the
 * brow and the temples. Millimetres of the head.
 *   tie, leave: where it is tied and which way it leaves; radius: how thick the tie is
 *   part: x of a parting on the brow, or null; volume: how loosely it lies (1 combed tight, 2 soft)
 *   wisps: strands left out in front of the ears, wisp their length, full how broad they are, beside: between which
 *   angles from the front they leave, lie: 1 when they are flat on the temple; strays: short hairs along the line;
 *   down: how many fine ones grow in front of it, soft: millimetres its shade fades out there
 *   bun: { size: 30, away: 20, turns: 9 } | null
 *   line: { high, ear, nape } see hairline; under: (x, y, z) => millimetres free below a hat
 */
export function drawnHair(figure, body, { seed = 4, tie = [8, 44, -88], leave = [.5, -.8, -.33], radius = 10.5, part = null, volume = 1, count = 26, tresses = 34, wide = 8, wisps = 2, wisp = 74, full = 1, beside = [.86, 1.14], lie = 0, strays = 16, down = 0, soft = 0, bun = null, line: edge = {}, under = null, mess = .4, ...o } = {}) {
  const random = dice(seed), w = body.face.width, bone = scalp(w), line = hairline(w, { high: -4, ear: 79, nape: 12, sideburn: 0, ...edge }), { skin } = body.head, ground = groundOf(bone, skin), locks = [], free = under ?? (() => 99);
  const start = (a, out = 1.5) => { // where the hairline runs at this angle around the head
    const at = (y) => onto(bone, [Math.sin(a) * 60 * w, y, Math.cos(a) * 70 - 6], 0); let low = 0, high = 170;
    for (let i = 0; i < 18; i++) { const y = (low + high) / 2; if (line(...at(y)) > out) low = y; else high = y; }
    return at(high);
  };
  // Everything runs over the skull like a meridian from the face to the back, then sweeps into the tie.
  const heart = [0, 88, -12], knot = unit(sub(tie, heart)), pole = unit([0, mix(.12, .5, smooth(60, 120, tie[1])), -1]), axis = unit(leave);
  const around = (p) => { const v = sub(p, tie), l = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2]; return unit(v.map((c, i) => c - axis[i] * l)); };
  const trail = (root, rise, sag = 0) => {
    const from = unit(sub(root, heart)), angle = Math.acos(clamp(from[0] * pole[0] + from[1] * pole[1] + from[2] * pole[2], -1, 1)), marks = [0], steps = 40;
    const place = (t, height) => {
      const turn = t * .92, a = Math.sin((1 - turn) * angle) / Math.sin(angle), b = Math.sin(turn * angle) / Math.sin(angle), down = smooth(.3, 1, t) ** 1.4;
      const dir = unit(from.map((v, c) => mix(v * a + pole[c] * b, knot[c], down) + sag * Math.sin(Math.min(t * 1.25, 1) * Math.PI) * [Math.sign(root[0] - (part ?? 0)) * .5, -.42, 0][c]));
      return onto(bone, heart.map((v, c) => v + dir[c] * 90), height);
    };
    for (let i = 1, last = place(0, 0); i <= steps; i++) { const p = place(i / steps, 0); marks.push(marks[i - 1] + Math.hypot(...sub(p, last))); last = p; }
    const length = marks[steps];
    return { length, at(mm) {
      const i = clamp(marks.findIndex((m) => m >= mm), 1, steps), t = clamp((i - 1 + (mm - marks[i - 1]) / Math.max(marks[i] - marks[i - 1], 1e-6)) / steps, 0, 1);
      const p = place(t, mix(-.8, rise, smooth(0, 22, mm)) + 4.5 * volume * Math.sin((mm / length) ** .85 * Math.PI)), close = mix(.3, 2.4, smooth(0, 14, mm)), room = free(...p);
      if (room < 12 && bone(...p) > room) return onto(bone, p, Math.max(room, .5));
      return mm === 0 || (mm < 40 && ground(...p) < close) ? onto(ground, p, close) : p;
    } };
  };
  const mass = massOf(bone, line, () => -.5), pressed = under ? (x, y, z) => Math.max(mass(x, y, z), bone(x, y, z) - Math.max(Math.min(free(x, y, z) - 1.5, 0), -3)) : mass;

  /* The sheet. Its paths are spread evenly over the head as well as along the hairline, or the crown would come to a point. */
  const rows = 13, reach = mix(2.45, 3.22, smooth(58, 88, tie[1])), fine = 110, sown = [0], sagOf = (root) => (part === null ? 0 : .55 * smooth(112, 134, root[1]) * smooth(1, 14, Math.abs(root[0] - part)));
  const seen = Array.from({ length: fine + 1 }, (_, j) => { const root = start((j / fine * 2 - 1) * reach), { length, at } = trail(root, 5, sagOf(root)); return [root, at(length * .45)]; });
  for (let j = 1; j <= fine; j++) sown.push(sown[j - 1] + .3 * Math.hypot(...sub(seen[j][0], seen[j - 1][0])) + .7 * Math.hypot(...sub(seen[j][1], seen[j - 1][1])));
  const spread = (s) => { const want = s * sown[fine], j = clamp(sown.findIndex((v) => v >= want), 1, fine); return ((j - 1 + (want - sown[j - 1]) / Math.max(sown[j] - sown[j - 1], 1e-6)) / fine * 2 - 1) * reach; };
  const into = (last, r, along) => { const out = around(last); return tie.map((v, c) => v + out[c] * r + axis[c] * along); };
  locks.push(combed(Array.from({ length: count + 1 }, (_, i) => {
    const root = start(spread(i / count), 4 + 3.5 * noise(i * .9, 2, seed)), { length, at } = trail(root, 4.4 + .5 * noise(i * .6, seed, 0), sagOf(root)), last = at(length * .9);
    return Array.from({ length: rows }, (_, r) => {
      const p = r < 3 ? at(r * 6) : r < rows - 3 ? at(mix(22, length * .74, (r - 3) / (rows - 7))) : r === rows - 3 ? last.map((v, c) => mix(v, into(last, radius * 1.5, -9)[c], .35)) : r === rows - 2 ? into(last, radius * 1.12, -4) : into(last, radius * .8, 3);
      return [p, r < 3 ? r * 6 : 99];
    });
  }), 216 / count, massOf(bone, line, () => 4.6 * volume)));

  /* Combed tresses on top, each starting raggedly on the line. */
  const out = (p) => normalOf(bone, p);
  for (let i = 0; i < tresses; i++) {
    const s = (i + .5 + (random() - .5) * .8) / tresses, from = part !== null && i % 3 === 0 ? onto(bone, [part + (i % 2 ? 2 : -2), 176, mix(66, -10, random())], 0) : start(spread(s), -1 - 4 * random()), way = trail(from, 5.4 + 1.4 * random() + mess, sagOf(from) * mix(.8, 1.25, random())), short = random() < .3 * mess ? mix(.45, .7, random()) : .9;
    if (under && free(...from) < 3 && free(...way.at(way.length * .5)) < 3) continue;
    const last = way.at(way.length * .9), points = [0, .1, .28, .5, .72].map((t) => way.at(way.length * t * short / .9)).concat(short < .9 ? [onto(bone, way.at(way.length * short), 8 + 4 * random())] : [last.map((v, c) => mix(v, into(last, radius * 1.4, -7)[c], .4)), into(last, radius * 1.05, -1)]);
    locks.push(tress({ id: i, points, out, open: true, side: 5, arch: 1.7, rows: [0, .28, .52, .76, 1], thin: short < .9 ? 30 : 1, width: (t) => wide * mix(.8, 1.15, noise(i * 3.1, 1, seed) * .5 + .5) * mix(.75, 1, smooth(0, .25, t)) * mix(1, .5, smooth(.6, 1, t)) }));
  }

  /* What escapes: long wisps before the ears, short hairs all along the line. */
  for (const side of [1, -1]) for (let i = 0; i < wisps; i++) {
    const long = wisp * mix(.75, 1.1, random()), a = side * mix(...beside, (i + random() * .6) / Math.max(wisps, 1)); let at = start(a, -3);
    const points = [onto(ground, at, .4)], swing = mix(7, 14, random()) * (1 - .8 * lie), phase = i * 1.3 + random(), face = (x, y, z) => Math.min(skin(x, y, z), bone(x, y, z));
    for (let s = 1; s <= 5; s++) { const t = s / 5; at = [at[0] + side * (3.4 * (1 - t) - swing * .3 * Math.sin(t * 5)), at[1] - long / 5 * (1 - .15 * Math.sin(t * 5)), at[2] + (4.5 * (1 - lie) * (1 - t) ** 2 - 3 * t - 1.6 * lie + swing * .5 * Math.sin(t * 6 + phase))]; const room = mix(2.4 + 3 * t, .6, lie); if (lie || face(...at) < room) at = onto(face, at, room); points.push(at); }
    locks.push(tress({ id: 50 + i * 7 + side, points, out: (p) => unit([p[0], 0, p[2]]), open: true, side: 4.5, arch: .5, thin: long * .8, rows: [0, .2, .4, .6, .8, 1], width: (t) => full * (i % 2 ? 1.7 : 2.7) * mix(.8, 1, smooth(0, .2, t)) * mix(1, mix(.4, .15, lie), smooth(.3, 1, t)) }));
  }
  for (let i = 0; i < down; i++) {
    const a = mix(-1.3, 1.3, (i + random()) / down), root = start(a, 1 + 4 * random()), way = trail(root, 1.5), long = mix(11, 22, random()), skew = (random() - .5) * 9;
    locks.push(tress({ id: 200 + i * 3, open: true, columns: 2, side: 4, thin: 9, rows: [0, .5, 1], out, width: () => .55, points: [0, .33, .66, 1].map((t) => { const p = way.at(t * long); return [p[0] + skew * t, p[1], p[2]]; }) }));
  }
  for (let i = 0; i < strays; i++) {
    const a = mix(-1.02, 1.02, (i + random()) / strays), root = start(a, -2 - 5 * random()), way = trail(root, 6, sagOf(root)), long = mix(24, 52, random()), skew = (random() - .5) * 12;
    locks.push(tress({ id: 90 + i * 5, open: true, columns: 2, side: mix(3, 6, random()), thin: 20, rows: [0, .4, .75, 1], out, width: () => .9, points: [0, .33, .66, 1].map((t) => { const p = way.at(t * long), n = normalOf(bone, p); return p.map((v, c) => v + n[c] * (1 + 3.4 * t * t) + (c === 1 ? 1 : 0) * skew * t * t * .5 + (c === 0 ? skew * t * t : 0)); }) }));
  }

  /* A bun: strands wound round and round, none quite in the plane of the last. */
  if (bun) {
    const { size = 30, away = 20, turns = 9 } = bun, middle = tie.map((v, c) => v + axis[c] * away), u = unit(cross(axis, [0, 1, .2])), v = unit(cross(axis, u)), ball = unit;
    for (let i = 0; i < turns; i++) {
      const s = i / (turns - 1), tilt = (random() - .5) * .5, lean = random() * 6.28, r = size * mix(.8, .1, s ** .9), up = size * mix(-.35, .5, Math.sin(s * 1.57)), swing = i * 2.4, open = mix(4.8, 6.3, random()); // wound inwards and up
      const points = Array.from({ length: 9 }, (_, k) => { const a = swing + k / 8 * open, x = Math.cos(a) * r, y = Math.sin(a) * r, h = up + Math.sin(a + lean) * r * tilt; return middle.map((m, c) => m + u[c] * x + v[c] * y + axis[c] * h); });
      const thick = size * mix(.27, .36, random());
      locks.push(lock({ id: i * 9, points, out: (p) => ball(sub(p, middle)), flat: .62, columns: 4, wrap: 100, rings: [0, .125, .25, .375, .5, .625, .75, .875], width: (t) => thick * mix(.6, 1, smooth(0, .2, t)) * mix(1, .5, smooth(.75, 1, t)) }));
    }
    for (let i = 0; i < 7; i++) { // ends that found their way out
      const a = random() * 6.28, d = u.map((x, c) => x * Math.cos(a) + v[c] * Math.sin(a) + axis[c] * (random() - .3)), long = mix(24, 52, random());
      locks.push(tress({ id: 140 + i * 3, points: [0, .35, .7, 1].map((t) => middle.map((m, c) => m + d[c] * (size * .7 + long * t * .7) + (c === 1 ? -long * .5 * t * t : 0))), out: (p) => ball(sub(p, middle)), side: 4, thin: 24, rows: [0, .4, .75, 1], columns: 2, width: (t) => mix(1.8, 1, t) }));
    }
  }
  hairOf(figure, body, { locks, ...o });
  return { line, soft, mass: pressed, hides: (x, y, z) => !under && line(x, y, z) < -20 && Math.hypot(x - tie[0], y - tie[1], z - tie[2]) > 58 }; // at the tie one can look below the sheet
}

/** Spring bones for hair hanging down the back: `at` where it begins to hang, in head millimetres, `length` in metres. */
export const tailBones = ([x, y, z] = [0, 44, -88], length = .3, name = "tail") => [
  { name: `${name}1`, parent: "head", at: [x / 1000, y / 1000, z / 1000], spring: { length: length / 3, stiffness: .42, drag: .9 } },
  { name: `${name}2`, parent: `${name}1`, at: [0, -length / 3, -.004], spring: { length: length / 3, stiffness: .34, drag: .9 } },
  { name: `${name}3`, parent: `${name}2`, at: [0, -length / 3, 0], spring: { length: length / 3, stiffness: .26, drag: .9 } },
];
/**
 * A loose tail along `path` (head millimetres, from the tie down). `half`: half its width; `over(x, y, z)`: distance in
 * metres to whatever it lies on; `bones`: names from tailBones, which must be among the figure's extras.
 */
export function tail(figure, body, { path, half = 17, seed = 7, count = 16, over = null, bones = ["tail1", "tail2", "tail3"], name = "tail", wave = 2 }) {
  const random = dice(seed), { headScale: k, headY } = body, at = curve(path), locks = [];
  const clear = (p, room) => { if (!over) return p; let q = p; for (let i = 0; i < 4; i++) { const f = (x, y, z) => over(x * k, y * k + headY, z * k) / k, d = f(...q); if (d > room) break; const n = normalOf(f, q); q = q.map((v, c) => v + n[c] * (room - d)); } return q; };
  const long = path.slice(1).reduce((sum, p, i) => sum + Math.hypot(...sub(p, path[i])), 0), facing = (p, t) => { const a = unit(sub(at(Math.min(t + .03, 1)), at(Math.max(t - .03, 0)))), side = unit(cross([0, 0, -1], a)); return [side, unit(cross(a, side))]; };
  for (let i = 0; i < count; i++) {
    const a = i / count * Math.PI * 2 + random() * .4, ring = i % 3 ? 1 : .45, end = mix(.74, 1, random()), phase = random() * 6;
    const spot = (t) => { const s = t * end, [side, back] = facing(at(s), s), full = half * mix(.42, 1, smooth(0, .22, s)) * mix(1, .45, smooth(.5, 1, s)) * ring; return clear(at(s).map((v, c) => v + side[c] * (Math.cos(a) * full + wave * Math.sin(s * 9 + phase) * s) + back[c] * Math.sin(a) * full * .7), 3 + 5 * (1 + Math.sin(a)) * ring); };
    const points = Array.from({ length: 7 }, (_, s) => spot(s / 6));
    locks.push(tress({ id: i * 3, points, out: (p, t) => { const s = clamp(t ?? 0, 0, 1) * end, [side, back] = facing(p, s); return side.map((v, c) => v * Math.cos(a) + back[c] * (Math.sin(a) + .3)); }, side: 6, arch: 2, thin: Math.min(long * .28, 60), rows: [0, .2, .42, .64, .84, 1], width: (t) => half * .62 * mix(.55, 1, smooth(0, .25, t)) * mix(1, .5, smooth(.55, 1, t)) }));
  }
  const hang = chain(figure, bones), top = figure.at[bones[0]].y;
  hairOf(figure, body, { locks, name, weigh: fade(rigid(figure, { head: 1 }), hang, (x, y) => smooth(top + .012, top - .02, y)) });
}
