import { skeleton, skull } from "../kit/bones.mjs";
import { sculptBody } from "../kit/body.mjs";
import { capeFor, cloak } from "../kit/cloak.mjs";
import { dressingRoom, grain } from "../kit/cloth.mjs";
import { createFigure } from "../kit/figure.mjs";
import { caping } from "../kit/hats.mjs";
import { noise, smooth, tint } from "../kit/sdf.mjs";
import { mantleBones } from "../kit/wraps.mjs";

/** Pak Tulang: three hundred years on the same crate, and still sure that something will bite. */
export default function fisherman() {
  const figure = createFigure({ name: "fisherman", build: { height: 1.75 }, style: { energy: .7, brim: .22, lap: -.065 }, budget: 134, size: 896, extras: [...capeFor(.62), ...mantleBones()] });
  const { at, unit, order } = figure, room = dressingRoom(figure, sculptBody(figure, { weight: 0, muscle: 0 }, {}));
  // Two lights deep in the sockets that look around, and lids of darkness: they only touch the lights until he blinks or nods over the rod.
  const [ex, ey, ez] = at.eyeL.toArray(), side = (left, right) => (x, y, z, out = new Map()) => out.set(order.indexOf(x > 0 ? left : right), 1), near = [[-ex - .017, ey - .017, ez - .02], [ex + .017, ey + .017, ez + .017]];
  const spark = { name: "lights", surface: "glow", strength: 2.5, triangles: 200, cell: .001, bounds: near, field: (x, y, z) => Math.hypot(Math.abs(x) - ex, y - ey, z - ez + .003 * unit) - .0086 * unit, weigh: side("eyeL", "eyeR"), paint: (x, y) => { const r = Math.hypot(Math.abs(x) - ex, y - ey) / unit; return tint(tint([.86, 1, .86], [.2, .78, .42], smooth(.001, .0054, r)), [.03, .2, .11], smooth(.0054, .0085, r)); }, density: () => grain(1.6) };
  const lids = { name: "lids", surface: "leather", triangles: 130, cell: .001, bounds: near, field: (x, y, z) => { const a = Math.abs(x) - ex, b = y - ey, c = z - ez, r = Math.hypot(a, b, c), turn = Math.atan2(b, c); return Math.max(Math.abs(r - .0126 * unit) - .0012 * unit, (.82 + .1 * a / .01 - turn) * r, (turn - 2.2) * r); }, weigh: side("lidL", "lidR"), paint: () => [.035, .05, .035], density: () => grain(4) };
  // The cloak has hung on him as long as the hat: torn along its edges, and moths have been at it.
  const wear = { hex: "#46543a", trim: null, hem: .62, ragged: .07, hood: false, clasp: "#7a6a44", ease: .02, triangles: 1120 }, whole = cloak(room, wear)[0].shape.ends;
  const holes = [[-.13, .98, .035, .05], [.1, .84, .03, .045], [.03, 1.12, .018, .03], [-.05, .74, .022, .04], [.17, 1.16, .02, .028], [-.16, 1.2, .014, .02]];
  const torn = (x, y, z) => { let d = whole(x, y, z); const rough = .012 * noise(x * 34, y * 34, z * 34) + .006 * noise(x * 90, y * 90, z * 90); if (Math.abs(d) < .06) d += .9 * Math.max(rough, -.004) + .035 * smooth(.25, .6, noise(x * 11 + 3, y * 7, z * 11)); if (z < -.08) for (const [a, b, w, h] of holes) { const k = Math.hypot((x - a) / w, (y - b) / h); if (k < 2.5) d = Math.max(d, (1 - k) * w + rough); } return d; };
  figure.wear(...skeleton(figure, { cloaked: true, triangles: [190, 600, 620, 980] }), ...skull(figure, { triangles: [1750, 600] }), spark, lids, cloak(room, { ...wear, layer: { cut: torn } }), caping(room, { worn: 1, moss: .9, skull: true, seed: 3 }));
  return figure;
}
