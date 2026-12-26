import { clamp, color, hump, mix, noise, shade, smooth, tint } from "./sdf.mjs";
import { grain } from "./cloth.mjs";
import { rigid } from "./weigh.mjs";

/** Widths of the upper teeth from the middle outwards, and how much shorter than the first each of them is. */
const row = [[8.4, 0], [6.6, .7], [7.4, .1], [6.8, .9], [6.6, 1.2]];

/**
 * The upper teeth: an arch that waits behind closed lips and shows as soon as the jaw drops. Drawn one by one, a little
 * uneven, darker towards the cheeks. `age` makes them longer and more yellow, `gap` opens a space between the first two.
 */
export function teethLayer(figure, body, { age = 0, gap = 0, tone = "#d9cdb8" } = {}) {
  const { head, headScale: k, headY } = body, { mouth } = head.region, size = clamp(mouth.half / 24.5, .85, 1.1);
  const enamel = tint(color(tone), [.72, .58, .36], .45 * clamp(age, 0, 1)), gum = color("#8a4038");
  // Each lies as far behind the lips as they are thick there.
  const front = (x) => { let z = 122; for (let i = 0; i < 24; i++) z -= head.skin(x, mouth.line(x), z, false); return z; };
  const first = front(0), arch = (x) => first - 7.4 - .017 * x * x - .0000125 * x ** 4;
  const marks = [0]; for (const [wide] of row) marks.push(marks.at(-1) + wide * size);
  // From the middle along the arch to a place across the face.
  const table = [[0, 0]]; for (let x = 0; x < 26; x += .5) table.push([table.at(-1)[0] + Math.hypot(.5, arch(x + .5) - arch(x)), x + .5]);
  const acrossAt = (s) => { const i = table.findIndex(([l]) => l >= s); if (i < 1) return i ? 26 : 0; const [l0, x0] = table[i - 1], [l1, x1] = table[i]; return mix(x0, x1, (s - l0) / (l1 - l0)); };
  const alongAt = (x) => { const i = Math.min(Math.floor(x * 2), table.length - 2); return mix(table[i][0], table[i + 1][0], x * 2 - i); };
  const tooth = (s) => { const n = Math.max(marks.findIndex((m) => m > s), 1) - 1, m = Math.min(n, row.length - 1); return { n: m, t: clamp((s - marks[m]) / (marks[m + 1] - marks[m]), 0, 1) }; };
  const low = (s) => { const { n, t } = tooth(s); return mouth.line(0) - 3.9 - .5 * age + row[n][1] + .55 * Math.abs(t * 2 - 1) ** 3 + .4 * noise(n * 3.7, 1.3, 0) + .012 * s * s * .35; };
  const long = Array.from({ length: row.length * 2 }, (_, i) => mix(marks[i >> 1], marks[(i >> 1) + 1], i & 1 ? .5 : 0)).concat(marks.at(-1)), across = [...long.slice(1).reverse().map((s) => -s), ...long];
  return {
    name: "teeth", surface: "skin", open: true, boxed: true, cell: .001, triangles: across.length * 4, weigh: rigid(figure, { head: 1 }),
    bounds: [[-.03, headY - .02, .05], [.03, headY + .01, .11]],
    mesh() {
      const positions = [], indices = [];
      for (const s of across) { const a = Math.abs(s), x = acrossAt(a), y = low(a), z = arch(x); for (const [py, pz] of [[y + .5, z - 1.6], [y, z], [y + 9, z + .3]]) positions.push(Math.sign(s) * x * k, headY + py * k, pz * k); }
      for (let i = 0; i + 1 < across.length; i++) for (let r = 0; r < 2; r++) { const a = i * 3 + r, b = a + 3; indices.push(a, b, b + 1, a, b + 1, a + 1); }
      return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
    },
    field(x, y, z) {
      const ax = Math.abs(x) / k, s = alongAt(Math.min(ax, 25)), { t } = tooth(s);
      return (z / k - arch(ax) - .5 * (1 - Math.abs(t * 2 - 1) ** 3) - .3 * hump((y - headY) / k - low(s), 3, 5)) * k;
    },
    paint(x, y) {
      const s = alongAt(Math.min(Math.abs(x) / k, 25)), { n, t } = tooth(s), up = (y - headY) / k - low(s), split = n === 0 && gap > 0 ? smooth(gap / row[0][0] + .04, gap / row[0][0] - .02, t) : 0;
      const c = shade([...enamel], (1 + .05 * noise(n * 5.1 + (x > 0 ? 9 : 0), up * .3, 2)) * mix(1, .7, smooth(12, 30, s)));
      tint(c, [.62, .6, .56], .25 * smooth(1.6, 0, up)); // the cutting edge lets some of the dark through
      tint(c, [.2, .1, .07], .75 * smooth(.1, .02, Math.min(t, 1 - t)) + .9 * split);
      return tint(c, gum, smooth(5.2, 6.4, up + 1.8 * Math.abs(t * 2 - 1) ** 2));
    },
    lit: (x) => mix(.7, .2, smooth(8, 22, Math.abs(x) / k)),
    eps: .0004, reach: .002, density: () => grain(.8),
  };
}
