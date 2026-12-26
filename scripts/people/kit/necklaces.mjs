import { clamp, color, dice, fbm, mix, noise, shade, smooth, tint } from "./sdf.mjs";
import { bent, join, placed, refined, turned } from "./parts.mjs";
import { frameOf, piece } from "./props.mjs";

/** Beads, bones and claws around a neck, keys and small tools at a belt. */

/**
 * Lays points on the chest: `front` comes from ahead at a given x and y and stops at whatever is in `on`. Around the
 * neck a string lies on the skin, under any collar: `behind` comes from the back, `above` comes down at an x and a z.
 * All of them stop `lift` metres above it. Adult metres in, bind pose out; `ahead` is `front` for a place in the bind
 * pose, `into` and `out` lead to the frame of the chest and back.
 */
function chestOf(room, under) {
  const { figure } = room, u = figure.unit, fields = [room.bind(room.torso), ...under.flat(3).filter(Boolean).map((layer) => layer.hull ?? layer.field)];
  const skin = (p) => fields[0](...p), all = (p) => { let d = 1e9; for (const f of fields) d = Math.min(d, f(...p)); return d; };
  const march = (p, axis, s, on, lift) => { for (let i = 0, gone = 0; i < 90 && gone < .42 * u; i++) { const d = on(p) - lift * u, step = Math.max(d * .8, .0004); if (d < .0003) break; p[axis] -= s * step; gone += step; } return p; };
  const { into, out } = frameOf(figure, "chest"), ahead = (x, y, lift) => march([x, y, .3 * u], 2, 1, all, lift);
  return {
    u, ahead, into, out, front: (x, y, lift) => ahead(x * u, figure.tall(y), lift),
    behind: (x, y, lift) => march([x * u, figure.tall(y), -.3 * u], 2, -1, skin, lift), above: (x, z, lift) => march([x * u, figure.tall(1.56), z * u], 1, 1, skin, lift),
  };
}
/** One string around the neck, hanging down to `low` in front: a closed ring of points that begins at the back. */
function stringOf(chest, { low, lift, w = .068, top = 1.474, back = 1.508, deep = 1.8 }) {
  const drop = (x) => low + (top - low) * (Math.cosh(deep * x / w) - 1) / (Math.cosh(deep) - 1), fine = Array.from({ length: 121 }, (_, i) => [i / 120 * w, drop(i / 120 * w)]);
  const run = fine.map((_, i) => i).reduce((all, i) => [...all, i ? all[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]) : 0], []), count = 9;
  const even = Array.from({ length: count }, (_, i) => fine[run.findIndex((l) => l >= run.at(-1) * i / (count - 1) - 1e-9)]);
  const half = (s) => [...even.slice(s > 0 ? 0 : 1).map(([x, y]) => chest.front(s * x, y, lift)), ...[[.004, .012], [.003, -.012], [-.002, -.034]].map(([x, z]) => chest.above(s * (w + x), z, lift)), chest.behind(s * w * .5, back - .004, lift)];
  const list = [chest.behind(0, back, lift), ...half(-1).reverse(), ...half(1)], n = list.length;
  // Taut over hollows: a string never dips between two points it rests on.
  for (let k = 0; k < 3; k++) list.forEach((p, i) => { if (Math.abs(p[0]) > w * .9 * chest.u) return; const q = list[(i + n - 1) % n], r = list[(i + 1) % n], m = [0, 1, 2].map((j) => (q[j] + r[j]) / 2), z = p[2] > 0 ? 1 : -1; if ((m[2] - p[2]) * z > 0) p[2] = mix(p[2], m[2], .7); });
  return [...list, list[0]].map((p) => chest.into(...p));
}
/** Beads threaded on a rod: rounded lumps in its field, `pitch` metres each. */
const beaded = (rope, r, pitch) => refined(rope, (d, x, y, z) => { if (d > .01) return d; const { s } = rope.rod.near(x, y, z), p = ((s / pitch) % 1 + 1) % 1 * 2 - 1; return d + r * .55 * (1 - Math.sqrt(Math.max(1 - p * p, 0))); });

/**
 * The shaman's necklaces: a short string of dark wooden beads, a longer one of bone with claws, and a round carved
 * amulet, all lying on the chest or on whatever is in `on`. `low` are the lowest points of the two strings, `claws`
 * their number. They ride on the chest. For the shaman; `beads` and `bone` change it for others.
 */
export function boneNecklaces(room, { bone = "#d8c9a4", beads = "#6b2f22", cord = "#2f2119", low = [1.345, 1.235], claws = 7, amulet = true, stations = [30, 34], on = [], under = on } = {}) {
  const chest = chestOf(room, under), roll = dice(5), short = stringOf(chest, { low: low[0], lift: .0055, deep: 1.7 }), long = stringOf(chest, { low: low[1], lift: .0048, w: .072, back: 1.5, deep: 2.3 });
  const one = bent(short.map((p) => [...p, .0052]), { sides: 4, stations: stations[0], steps: 80, grow: .004 }), two = bent(long.map((p) => [...p, .0044]), { sides: 4, stations: stations[1], steps: 96, grow: .004 });
  const middle = two.rod.near(...chest.into(...chest.front(0, low[1], .0048))).t, fangs = Array.from({ length: claws }, (_, i) => {
    const k = i - (claws - 1) / 2, root = two.rod.at(middle + k * .0205 / two.rod.long), size = mix(1, .74, Math.abs(k) / (claws / 2)) * (.92 + .16 * roll()), fan = (k || .3) * .0022;
    const spots = [[0, -.002, .0055], [fan, -.027 * size, .0072], [fan * 3.2, -.052 * size, .0078]].map(([a, b, lift]) => { const [x, y] = chest.out(root[0] + a, root[1] + b, root[2]); return chest.into(...chest.ahead(x, y, lift)); });
    return bent([[...spots[0], .0055 * size], [...spots[1], .0058 * size], [...spots[2], .0011]], { sides: 4, stations: 4, steps: 8 });
  });
  const ends = fangs.map((f) => f.rod.at(0)), disc = amulet && (() => { const [c, up] = [.03, .012].map((below) => chest.into(...chest.front(0, low[0] - below, .004))), lean = Math.atan2(up[2] - c[2], up[1] - c[1]); return { at: c, part: placed(turned([[-.003, .0205], [.0012, .0215], [.0034, .019], [.0026, .0085], [.0052, .0055], [.0062, 0]], { axis: "z", sides: 11 }), { at: c, turn: [lean, 0, 0] }) }; })();
  const ivory = color(bone), wood = color(beads), old = color("#6d5231"), string = color(cord), whole = join(beaded(one, .0052, .0098), beaded(two, .0044, .0125), ...fangs, disc && disc.part);
  return [piece(room, {
    name: "necklaces", bone: "chest", surface: "horn", part: whole, mm: 1.35, reach: .005, weigh: (x, y) => { const n = .45 * smooth(.2, .28, y); return { chest: 1 - n, neck: n }; },
    paint(x, y, z, n, info) {
      const a = one.field(x, y, z), b = two.field(x, y, z), f = Math.min(...fangs.map((fang) => fang.field(x, y, z))), d = disc ? disc.part.field(x, y, z) : 1, near = Math.min(a, b, f, d);
      if (near === d) { const u = x - disc.at[0], v = y - disc.at[1], r = Math.hypot(u, v), c = shade([...ivory], 1.02 + .14 * fbm(x * 90, y * 90, z * 90)), t = Math.atan2(u, v); tint(c, old, .85 * Math.max(smooth(.0011, .0005, Math.abs(r - .0155)), smooth(.12, .04, Math.abs(((t / Math.PI * 6) % 1 + 1) % 1 - .5) * (r > .0085 && r < .0155 ? 1 : 9))) + .4 * info.hollow); return c; }
      if (near === f) { const root = Math.min(...ends.map((p) => Math.hypot(x - p[0], y - p[1], z - p[2]))), c = shade([...ivory], 1 + .12 * noise(x * 120, y * 40, z * 120)); tint(c, old, .65 * smooth(.022, .006, root)); tint(c, string, smooth(.0085, .007, root)); return tint(c, old, .5 * info.hollow); }
      const first = near === a, { s } = (first ? one : two).rod.near(x, y, z), i = Math.floor(s / (first ? .0098 : .0125)), pick = noise(i * 7.3, first ? 2 : 9, 1);
      const c = [...(first ? (pick > .22 ? ivory : wood) : pick > .1 ? wood : ivory)]; shade(c, 1 + .16 * noise(i * 3.1, 4, 4) + .12 * noise(x * 160, y * 160, z * 160)); tint(c, old, .3 * smooth(0, .4, noise(x * 60, y * 60, z * 60))); return tint(c, string, .9 * clamp(info.hollow * 1.5 - .25, 0, 1));
    },
  })];
}

