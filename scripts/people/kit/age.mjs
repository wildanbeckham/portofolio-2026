import { clamp, hump, noise, smooth } from "./sdf.mjs";

/**
 * What years do to a face, in the head's millimetres. `sag` changes its shape: hollows, bags, folds and jowls. `lines`
 * is the fine relief on top, real grooves with a soft roll of skin beside them. Both answer with millimetres to
 * take away. y is the height on an average face, so the lines follow wherever a long or a short face puts its features.
 */

/** A groove along a line of points, in front view: deepest in the middle of its width, thin at both ends. */
function groove(points, wide, { head = .15, tail = .3 } = {}) {
  const marks = [0]; for (let i = 1; i < points.length; i++) marks.push(marks[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const long = marks.at(-1), low = [0, 1].map((k) => Math.min(...points.map((p) => p[k])) - wide * 4), high = [0, 1].map((k) => Math.max(...points.map((p) => p[k])) + wide * 4);
  /** [how deep 0..1, which side of the line and how far] */
  return (x, y) => {
    if (x < low[0] || x > high[0] || y < low[1] || y > high[1]) return null;
    let best = 1e9, at = 0, side = 1;
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1], ex = points[i][0] - ax, ey = points[i][1] - ay, l = ex * ex + ey * ey, t = clamp(((x - ax) * ex + (y - ay) * ey) / l, 0, 1), px = x - ax - ex * t, py = y - ay - ey * t, q = px * px + py * py;
      if (q < best) { best = q; at = (marks[i - 1] + Math.sqrt(l) * t) / long; side = Math.sign(ex * py - ey * px) || 1; }
    }
    return [smooth(0, head, at) * smooth(1, 1 - tail, at), Math.sqrt(best) * side];
  };
}
/** A crease with a sharp bottom and the skin rolling up beside it. */
const crease = (d, wide) => { const q = Math.abs(d) / wide; return q > 4 ? 0 : Math.exp(-q * 1.35) - .38 * hump(q, 2, 1.7); };

// From the wing of the nose around the mouth, and from the corner of the mouth down to the jaw.
const laugh = [[15.5, 30], [20, 23], [25.5, 13], [30.5, 2], [33.5, -9], [33.5, -18]], marionette = [[27, -9], [29.5, -17], [30.5, -27], [29, -35]];
const bag = [[14, 57], [21, 50.5], [30, 48], [39, 50.5], [46, 57]], trough = [[13, 61], [18, 52], [25, 44.5], [34, 41], [43, 43]];
const cheekLines = [[[57, 34], [55, 16], [50, -2], [46, -16]], [[47, 30], [43.5, 17], [41, 5]]];

/** The lines of a face `f` with an age: folds beside the mouth, bags, lines on the brow, crow's feet. Fields that carve them, for sculptHead. */
export function growOld(f) {
  const { age } = f, old = clamp(age, 0, 1.4), folds = clamp(f.folds ?? .16 + age * .9 + .35 * f.joy, 0, 1.6), bags = clamp(f.bags ?? age * .75, 0, 1.4), brow = clamp(f.browLines ?? age * .9 - .12, 0, 1.4), feet = clamp(f.crowsFeet ?? age * .95 - .1 + .3 * f.joy, 0, 1.4), frown = clamp(f.frown ?? age * .5 - .1, 0, 1.4);
  const fold = groove(laugh, 3, { head: .1, tail: .4 }), mari = groove(marionette, 2.4), pouch = groove(bag, 3.2, { head: .25, tail: .25 }), dip = groove(trough, 3, { head: .2, tail: .3 }), deep = cheekLines.map((line) => groove(line, 1.5, { head: .3, tail: .4 }));

  /** Shape, in millimetres to take away. */
  function sag(x, y, z) {
    if (z < 5) return 0;
    let d = 0;
    const near = (cx, cy, cz, rx, ry, rz) => { const q = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2; return q < 1 ? (1 - q) ** 2 : 0; };
    if (old > 0) {
      d += old * (2.6 * near(60, 94, 50, 20, 24, 28) + 4.2 * near(55, 14, 54, 22, 28, 32) * (1 - clamp(f.fat, 0, 1)) + 1.7 * near(31, 78, 90, 22, 13, 18));
      d -= old * (2.6 + 2 * f.fat) * near(43, -27, 62, 17, 15, 26); // jowls
      d += old * 1.6 * near(33, -36, 78, 10, 12, 16);
    }
    // Cheeks that smile are full and ride up.
    d -= f.joy * (3.4 * near(41, 36, 80, 19, 15, 24) - 1.2 * near(44, 6, 72, 14, 16, 22));
    let g = fold(x, y); if (g) d += folds * g[0] * (1.5 * Math.exp(-((g[1] / 2.6) ** 2)) - 1.5 * hump(g[1], 7, 7)); // the cheek hangs over it
    if (old > .2) {
      g = mari(x, y); if (g) d += (old - .2) * g[0] * 1.5 * Math.exp(-((g[1] / 2.4) ** 2));
      g = pouch(x, y); if (g) d -= bags * g[0] * 1.5 * hump(g[1], 1.5, 5.5);
      g = dip(x, y); if (g) d += bags * g[0] * 1.3 * Math.exp(-((g[1] / 2.2) ** 2));
    }
    return d;
  }

  /** Fine relief, in millimetres to take away. `sx` keeps its sign: no two halves wrinkle alike. */
  function lines(sx, y, z) {
    const x = Math.abs(sx), side = sx > 0 ? 3.1 : 7.7;
    let d = 0;
    if (z < 0) return neckLines(sx, y);
    if (brow > 0 && y > 96 && y < 134 && x < 58) {
      const p = (y - 101 - 2.2 * noise(sx * .035, 1.7, 4) - 3 * hump(x, 26, 26) + 1.4 * hump(x, 0, 16)) / 7.4, k = Math.round(p);
      if (k >= 0 && k < 5) d += brow * .85 * crease((p - k) * 7.4, 1.05) * smooth(54, 34, x) * smooth(.1, .45, .5 + .9 * noise(sx * .06 + k * 9, k * 3.3, 1)) * [1, 1, .85, .6, .35][k];
    }
    if (frown > 0 && y > 78 && y < 104 && x < 13) { const c = 4.6 + .12 * (y - 88) + .7 * noise(y * .1, side, 0); d += frown * .8 * crease(x - c, .95) * hump(y, 90, 13); }
    if (feet > 0 && z > 28 && z < 92 && x > 40) {
      // They fan out from the outer corner of the eye, round to the temple.
      const u = Math.hypot(x - 45.5, Math.min(z - 79, 0)), v = y - 66, r = Math.hypot(u, v), a = Math.atan2(v, u);
      if (r > 2 && r < 30) { const p = (a + .2 + .1 * noise(r * .16, side, 2)) / .34, k = Math.round(p); if (Math.abs(k) < 4) d += feet * .75 * crease((p - k) * .34 * r, .5 + r * .035) * smooth(2, 7, r) * smooth(29 - Math.abs(k) * 3, 12, r); }
    }
    if (z > 55 && x > 11 && x < 40) {
      let g = fold(x + .6 * noise(y * .12, side, 5), y); if (g) d += .75 * folds * g[0] * crease(g[1], .85);
      if (old > .35) { g = mari(x, y + noise(x * .2, side, 1)); if (g) d += .8 * (old - .3) * g[0] * crease(g[1], .8); }
    }
    if (bags > .15 && z > 60 && y > 38 && y < 60 && x < 52) {
      const g = pouch(x, y); if (g) d += bags * g[0] * (.5 * crease(g[1] + 3, .7) + .3 * crease(g[1] + .5, .5));
      d += .16 * bags * noise(sx * .55 + y * .3, y * 1.1, side) * hump(y, 52, 9) * smooth(52, 40, x);
    }
    if (old > .55 && z > 20) for (let i = 0; i < 2; i++) { const g = deep[i](x + 1.2 * noise(y * .09, side + i, 5), y); if (g) d += (old - .5) * .8 * g[0] * crease(g[1], 1.3); }
    // Short lines run into the lips from above and below.
    if (old > .5 && z > 78 && x < 25 && y > -24 && y < 17) { const p = sx / 3.5 + .5 * noise(sx * .2, y * .08, 7), k = Math.round(p); d += (old - .45) * .55 * crease((p - k) * 3.5, .5) * Math.max(hump(y, 6, 9), .7 * hump(y, -15, 8)) * smooth(.1, .5, .5 + noise(k * 5.1, y > -4 ? 1 : 6, 2)); }
    // Thin skin goes soft like crumpled paper.
    if (old > .3) d += (old - .3) * .3 * (Math.abs(noise(sx * .22, y * .3, z * .22 + side)) + .6 * Math.abs(noise(sx * .5, y * .62, z * .5))) * smooth(-60, -20, y);
    return y < -44 ? d + neckLines(sx, y) : d;
  }
  function neckLines(sx, y) {
    if (y > -46 || old < .15) return 0;
    const ring = (at, deep) => deep * crease(y - at - 5 * Math.cos(sx * .035) - 2.4 * noise(sx * .05, at, 3), 1.5) * smooth(.15, .6, .5 + noise(sx * .04, at, 8));
    return .7 * old * (ring(-61, .8) + ring(-72, .6)) * smooth(46, 26, Math.abs(sx)) * smooth(-86, -76, y);
  }
  /** Cords and loose skin under the chin of the old: the neck's shape, to take away. */
  function throat(x, y, z) {
    if (old < .35 || z < 0) return 0;
    const k = (old - .3) * smooth(-52, -64, y) * smooth(-135, -110, y);
    return -k * (3.4 * hump(x, 9 + .06 * (-60 - y), 6) - 1.6 * hump(x, 0, 6)) * smooth(0, 14, z);
  }
  return { sag, lines, throat, old, any: old > .15 || folds > .3 || brow > 0 };
}
