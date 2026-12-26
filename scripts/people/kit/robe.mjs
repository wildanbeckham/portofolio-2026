import { clamp, hump, mix, noise, smax, smin, smooth } from "./sdf.mjs";
import { dye, even, grain, neckTube, torn } from "./cloth.mjs";
import { belt } from "./gear.mjs";
import { armedWeights, sleeves, sleeveTube } from "./setin.mjs";

/**
 * Loose clothes: coat, robe, gown, tunic, long skirt. Cloth hangs from the shoulders or from a belt, bridges every
 * hollow and falls straight from the fullest point. Below the waist it is carried by bones of its own, eight lines of
 * cloth around the body, which the game keeps clear of the legs (src/components/people/motion/robe.ts).
 */
const TAU = Math.PI * 2;
/** Around the body, on the left: in front, before the leg, beside it, behind it, behind. As angles of an oval. */
const lines = [["F", 0], ["FL", .64], ["L", Math.PI / 2], ["BL", Math.PI - .62], ["B", Math.PI]];
/** Where the cloth hangs on an average person: height, half width, front, back. */
const usual = [[1.0, .172, .114, -.126], [.855, .2, .142, -.162], [.475, .238, .172, -.196], [.2, .262, .19, -.214]];

/**
 * The bones a long garment hangs on. Put them into `extras` of createFigure when somebody wears a robe, coat, gown,
 * tunic or long skirt; one set carries everything that hangs from the waist, such as an apron over a skirt.
 * hem: height of the longest hem in metres of an average adult; shorter clothes get fewer bones.
 * girth: 1 for an average body, 1.15 for a stout one. air: metres it keeps from the legs beyond their usual size, .015 over
 * plate or big boots.
 */
export function robeBones({ hem = .2, girth = 1, air = 0 } = {}) {
  const at = (row, a) => [row[1] * Math.sin(a) * girth, row[0] - .95, (Math.cos(a) > 0 ? row[2] : -row[3]) * Math.cos(a) * girth];
  const rows = usual.slice(0, hem > .74 ? 1 : hem > .43 ? 2 : 3), last = rows.at(-1), bones = [];
  for (const [name, a] of lines) for (const side of name.length > 1 || name === "L" ? [1, -1] : [1]) rows.forEach((row, k) => {
    const [x, y, z] = at(row, a), below = row === last ? Math.max(row[0] - hem, .05) : 0;
    bones.push({ name: `robe${side < 0 ? name.replace("L", "R") : name}${k + 1}`, parent: "hips", at: [x * side, y, z], ...below && { reach: { below, above: air } } });
  });
  return bones;
}

/**
 * How everything that hangs from the waist moves, as a function of the place, so an apron, a sash end and the skirt
 * under them swing as one. Above the waist it hands over to `above`, by default cloth with sleeves.
 * split: { front, side, back }: heights below which the cloth is slit there; the two edges then part.
 */
export function robeWeights(room, { split = {}, above = armedWeights(room) } = {}) {
  const { figure } = room, { at, order, height } = figure, count = [1, 2, 3].filter((k) => order.includes(`robeF${k}`)).length;
  if (!count) throw new Error(`${figure.name} wears something long but has no robeBones() in its extras`);
  const own = (name, side) => (side < 0 ? name.replace("L", "R") : name);
  const ring = [1, -1].map((side) => lines.map(([name]) => { const p = at[`robe${own(name, side)}1`]; return { angle: Math.atan2(Math.abs(p.x), p.z), bones: Array.from({ length: count }, (_, k) => order.indexOf(`robe${own(name, side)}${k + 1}`)) }; }));
  const heights = Array.from({ length: count }, (_, k) => height(at[`robeF${k + 1}`].y)), soft = [.04, .05, .06];
  const slits = [[0, split.front, 1, 1, 1], [2, split.side, 1, 3, .55], [4, split.back, 3, 3, 1]].filter(([, top]) => top !== undefined);
  return (x, y, z, out = new Map()) => {
    const h = height(y), level = heights.map((top, k) => smooth(top + soft[k], top - soft[k], h));
    if (level[0] < 1) for (const [id, w] of above(x, y, z)) out.set(id, (out.get(id) ?? 0) + w * (1 - level[0]));
    if (level[0] <= 0) return out;
    const around = ring[x >= 0 ? 0 : 1], a = Math.atan2(Math.abs(x), z), share = [0, 0, 0, 0, 0];
    let i = 0; while (i < 3 && a > around[i + 1].angle) i++;
    share[i + 1] = smooth(around[i].angle, around[i + 1].angle, a); share[i] = 1 - share[i + 1];
    // Beside a slit each edge belongs to the leg on its own side. At the hip both still feel the side, so they droop over a lifted thigh.
    for (const [line, top, near, far, much] of slits) { const free = much * share[line] * smooth(top + .05, top - .03, h); share[line] -= free; share[a < around[line].angle ? near : far] += free; }
    share.forEach((s, line) => { if (s > .0005) level.forEach((l, k) => { const w = s * (l - (level[k + 1] ?? 0)); if (w > .0005) { const id = around[line].bones[k]; out.set(id, (out.get(id) ?? 0) + w); } }); });
    return out;
  };
}

/** A smooth surface through a grid of numbers: angle around by height. Cubic, so even its shading has no corners. */
function surfaceOf(table, turns, rows, low, step) {
  const wu = [0, 0, 0, 0], wv = [0, 0, 0, 0], spline = (w, f) => { const g = 1 - f; w[0] = g * g * g / 6; w[1] = (3 * f * f * f - 6 * f * f + 4) / 6; w[2] = (3 * g * g * g - 6 * g * g + 4) / 6; w[3] = f * f * f / 6; };
  return (a, y) => {
    const u = ((a / TAU) % 1 + 1) % 1 * turns, v = clamp((y - low) / step, 0, rows - 1.001), i = Math.floor(u), j = Math.floor(v);
    spline(wu, u - i); spline(wv, v - j);
    let sum = 0;
    for (let m = 0; m < 4; m++) { const row = clamp(j + m - 1, 0, rows - 1) * turns; let line = 0; for (let n = 0; n < 4; n++) line += wu[n] * table[row + (i + n - 1 + turns) % turns]; sum += wv[m] * line; }
    return sum;
  };
}

/**
 * Measures the body from all sides and lets cloth down over it. Returns the distance to the calm cloth, without its
 * folds and sleeves, and `radius(angle, height)`. Angles start in front and run over the person's left.
 */
export function hangOn(room, { hem = .2, waist = 1.045, belted = true, cinch = .013, ease = .02, full = 1, taper = .05, blouse = .014 } = {}) {
  const turns = 48, step = .02, low = hem - .06, high = 1.42, rows = Math.ceil((high - low) / step) + 1, center = -.008;
  const chest = (x, y, z) => Math.min(room.torso(x, y, z) + .007, room.calmTorso(x, y, z)), body = (x, y, z) => (y < 1.03 ? Math.min(room.torso(x, y, z), room.leg(x, y, z)) : chest(x, y, z));
  const measure = () => {
    const bare = new Float64Array(turns * rows), cloth = new Float64Array(turns * rows), at = (i, j) => j * turns + (i + turns) % turns;
    for (let j = 0; j < rows; j++) for (let i = 0; i <= turns / 2; i++) {
      const a = i / turns * TAU, sx = Math.sin(a), sz = Math.cos(a), y = low + j * step; let r = .46;
      for (let n = 0; n < 60 && r > 0; n++) { const d = body(sx * r, y, center + sz * r); if (d < .0008) break; r -= Math.max(d * .85, .001); }
      bare[at(i, j)] = bare[at(-i, j)] = Math.max(r, .02);
    }
    // Round the body the cloth is a drum skin: it goes straight from one high place to the next.
    for (let j = 0; j < rows; j++) {
      const ring = Array.from({ length: turns }, (_, i) => bare[at(i, j)]);
      for (let i = 0; i < turns; i++) {
        let most = ring[i];
        for (let m = 1; m <= 9; m++) for (let n = 1; n <= 9; n++) { const p = ring[(i - m + turns) % turns], q = ring[(i + n) % turns], A = m / turns * TAU, B = n / turns * TAU; most = Math.max(most, p * q * Math.sin(A + B) / (p * Math.sin(A) + q * Math.sin(B))); }
        cloth[at(i, j)] = mix(ring[i], most, low + j * step < 1 ? .97 : .85) + ease;
      }
    }
    // Down each line it falls from the last thing it touched; at a belt it starts anew, and flares from there.
    for (let i = 0; i < turns; i++) {
      const side = Math.abs(Math.sin(i / turns * TAU));
      let hang = 0, tied = false;
      for (let j = rows - 1; j >= 0; j--) {
        const y = low + j * step, k = at(i, j), on = cloth[k];
        if (belted && y < waist && !tied) { tied = true; hang = cloth[k] = on - ease + cinch; }
        const below = tied || (!belted && y < 1.0);
        const flare = below ? full * mix(.1, .125, side) * smooth(0, .12, (belted ? waist : 1.0) - y) : -taper;
        hang = Math.max(on - (tied ? ease * .5 * smooth(.1, 0, waist - y) : 0), hang + flare * step);
        cloth[k] = hang;
      }
      // Above the belt it puffs out a little before it goes in.
      if (belted) { const tie = cloth[at(i, Math.floor((waist - low) / step))]; for (let j = 0; j < rows; j++) { const y = low + j * step, up = y - waist; if (up > -.001 && up < .13) cloth[at(i, j)] = mix(tie, cloth[at(i, j)] + blouse * hump(up, .045, .07), smooth(.002, .055, up)); } }
    }
    for (let round = 0; round < 2; round++) { const was = cloth.slice(); for (let j = 0; j < rows; j++) for (let i = 0; i < turns; i++) cloth[at(i, j)] = Math.max(was[at(i, j)] * .5 + .25 * (was[at(i - 1, j)] + was[at(i + 1, j)]), bare[at(i, j)] + .006); }
    const lean = new Float64Array(turns * rows), lift = new Float64Array(turns * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < turns; i++) {
      const r = cloth[at(i, j)], up = (cloth[at(i, Math.min(j + 1, rows - 1))] - cloth[at(i, Math.max(j - 1, 0))]) / (2 * step), round = (cloth[at(i + 1, j)] - cloth[at(i - 1, j)]) / (2 * TAU / turns * r);
      lean[at(i, j)] = 1 / Math.sqrt(1 + up * up + round * round); lift[at(i, j)] = clamp((r - bare[at(i, j)]) * lean[at(i, j)], .008, .05);
    }
    return { radius: surfaceOf(cloth, turns, rows, low, step), lean: surfaceOf(lean, turns, rows, low, step), lift: surfaceOf(lift, turns, rows, low, step) };
  };
  let sheet = null; const get = () => (sheet ??= measure());
  return {
    center, radius: (a, y) => get().radius(a, y),
    field(x, y, z) {
      // From the armpits up the body itself says where the cloth lies; seen from the axis there would be arms in the way.
      const upper = smooth(1.2, 1.35, y), a = Math.atan2(x, z - center);
      const drop = upper < 1 ? (Math.hypot(x, z - center) - get().radius(a, y)) * get().lean(a, y) : 0; if (upper === 0) return drop;
      // Round the neck it lies close, or one would look in between cloth and skin.
      return mix(drop, chest(x, y, z) - mix(mix(get().lift(a, Math.min(y, 1.4)), .015, smooth(1.28, 1.45, y)), .009, smooth(.14, .075, Math.hypot(x, z + .014)) * smooth(1.36, 1.42, y)), upper);
    },
  };
}

/**
 * Hanging folds as height in metres: narrow gathers at the seam that join into fewer and deeper folds on the way down.
 * They run around the body without a seam. count: folds at the hem. soft 0 is thin cloth with tight valleys, 1 heavy wool.
 */
export function pleats({ count = 11, deep = .028, top = 1.03, hem = .2, soft = .5, seed = 1, gather = .35 }) {
  const valley = mix(.02, .3, soft), full = Math.sqrt(1 + valley), least = Math.sqrt(valley);
  const ridge = (p) => (Math.sqrt(Math.sin(p * Math.PI) ** 2 + valley) - least) / (full - least);
  return (a, y) => {
    const fall = clamp((top - y) / (top - hem), 0, 1.1); if (fall <= 0) return 0;
    const c = Math.cos(a), s = Math.sin(a);
    const drift = .95 * noise(c * 1.25 + seed * 3.1, s * 1.25, fall * .55 + seed) + .3 * noise(c * 2.7, s * 2.7 + seed * 1.7, fall * 1.1);
    const p = a / TAU * count + drift, own = clamp(.72 + .75 * noise(c * 1.9 + 7, s * 1.9 + seed * 2.3, fall * .6), .25, 1.25);
    const main = (ridge(p) - .42) * own * smooth(0, .75, fall) ** .8;
    const fine = (ridge(p * 2 + .3 + .4 * noise(c * 4, s * 4 + seed, 2)) - .45) * smooth(0, .03, fall) * smooth(.42, .08, fall) * gather;
    return deep * (main + fine);
  };
}

/** What cloth does above the waist: long lazy folds from chest and shoulder blades, pulls from the armpits, gathers over a belt. */
function bodice({ waist, belted, amount, seed }) {
  return (a, y) => {
    const c = Math.cos(a), s = Math.sin(a), up = y - waist, side = Math.abs(s);
    const long = noise(c * 2.3 + seed, s * 2.3, y * 1.6 + seed), wide = noise(c * 1.2 + seed * 2, s * 1.2 + 4, y * 2.4);
    const pull = Math.sin((y - 1.36) * 46 + (1 - side) * 9 * Math.sign(c || 1) + seed) * hump(y, 1.27, .1) * smooth(.45, .85, side);
    const gathers = belted ? smooth(.004, .02, up) * smooth(.12, .02, up) * (Math.abs(Math.sin(a * 9 + 1.6 * noise(c * 2, s * 2, y * 5 + seed))) - .6) : 0;
    return amount * ((.012 * smooth(.02, .5, long) - .006 * smooth(.05, .5, wide)) * smooth(1.44, 1.32, y) * (belted ? smooth(0, .06, up) : 1) + .0028 * pull + .009 * gathers);
  };
}

/**
 * The one loose garment: a robe, coat, gown, tunic or dress from the shoulders to any length, or a skirt from the
 * waist. It needs robeBones() with the same hem. Returns [garment, sleeves, collar?, belt...].
 *
 * from "shoulders" | "waist"; hem and waist: heights; belted: gathered at the waist, otherwise it falls from the chest;
 * ease: air over the body; full: how much it widens on the way down; folds, deep, soft: see pleats; drape: folds above the waist;
 * neck: 1 lies close round the neck, 1.4 is a wide neckline; front "closed" | "open" | "buttoned"; split: { front, side, back } heights where slits begin; vee: how low a neckline opens;
 * ragged: depth of the tears in the hem in metres; dirt: hex at the hem or null; trim: hex of a braid along the edges;
 * belt: options of belt() for one that gathers it at the waist; collar: options of collar() or null; sleeves: options of sleeves() or false; drop: where the sleeve is sewn on, metres down the arm;
 * print: a pattern(u, v, c) from patterns.mjs, u round the garment, v up from the hem; draw(x, y, z, c): a picture in space;
 * sides: without sleeves, half its width on the shoulders; under: garments worn over it; over: layers it lies on, such as plates.
 */
export function robe(room, o = {}) {
  const {
    name = "robe", from = "shoulders", hex = "#2b302d", surface = "wool", triangles = 2700, seed = 1, hem = .2, waist = 1.045, belted = true, cinch, ease = .02, full = 1, blouse,
    folds = 11, deep = .03, soft = .5, drape = 1, neck = 1, vee = null, front = "closed", split = {}, ragged = 0, dirt = "#4d4632", trim = null, print = null, draw = null, sides = null, drop = .035, under = [], over = [],
  } = o;
  const skirt = from === "waist", arms = o.sleeves !== false && !skirt, cloth = hangOn(room, { hem, waist, belted: belted || skirt, cinch, ease, full, blouse }), { center } = cloth;
  const fold = pleats({ count: folds, deep, top: belted || skirt ? waist - .012 : 1.3, hem, soft, seed }), quiet = bodice({ waist, belted, amount: drape, seed }), tube = arms ? sleeveTube(room, o.sleeves) : null;
  const around = (x, z) => Math.atan2(x, z - center), open = front === "open", lap = front === "buttoned" ? o.lap ?? -.022 : null;
  const trunk = cloth.field;
  // The first centimetres of the sleeve belong to the garment, so that arm and side meet in a seam and not in a gap.
  const calm = !arms ? trunk : (x, y, z) => { const d = trunk(x, y, z); if (Math.abs(x) < .08 || y < 1.12) return d; const [s, q] = tube(x, y, z); return smin(d, Math.max(mix(room.armUpper(x, y, z) - .0085, q - .0004, smooth(-.02, .02, s)), s - drop - .05), mix(.016, .03, smooth(1.36, 1.43, y))); };
  const outer = even((x, y, z) => {
    const d = calm(x, y, z); if (d > .1) return d - .04;
    const a = around(x, z), armed = arms && y > 1.15 && Math.abs(x) > .1 ? smooth(-.02, .05, tube(x, y, z)[1]) : 1;
    const own = d - (fold(a, y) + quiet(a, y)) * armed - (lap === null ? 0 : .0035 * smooth(lap - .002, lap + .001, x) * smooth(.24, .1, x) * smooth(0, .03, z) * smooth(1.5, 1.44, y));
    return over.reduce((all, { shape }) => smin(all, shape.outer(x, y, z) - .008, .015), own);
  });
  const lowest = (x, z) => { const a = around(x, z), c = Math.cos(a), s = Math.sin(a); return hem + .006 * Math.cos(a * 2 + seed) + torn(ragged, c, s, seed); };
  /** Metres past the edge of a slit that opens at `y0` and is `wide` at the hem. */
  const slit = (a, r, at, y, y0, wide) => (y > y0 ? -.03 : wide * smooth(y0, hem, y) + .002) - Math.abs(Math.atan2(Math.sin(a - at), Math.cos(a - at))) * r;
  const edge = (x, y, z) => {
    const a = around(x, z), r = Math.hypot(x, z - center); let d = -.2;
    if (open) d = z > 0 ? mix(.012, .03, smooth(waist, hem, y)) + .05 * smooth(1.28, 1.46, y) - Math.abs(x) : -.1;
    else if (split.front) d = Math.max(d, slit(a, r, 0, y, split.front, .02));
    if (split.side) d = Math.max(d, slit(a, r, x > 0 ? TAU / 4 : -TAU / 4, y, split.side, .02));
    if (split.back) d = Math.max(d, slit(a, r, Math.PI, y, split.back, .02));
    if (vee) d = Math.max(d, z > 0 ? Math.min(mix(-.02, .036, smooth(vee - .01, 1.46, y)), .05) - Math.abs(x) : -.05);
    if (sides) d = Math.max(d, Math.abs(x) - sides - .05 * smooth(1.3, .7, y));
    return d;
  };
  const upper = skirt ? (x, y) => y - waist - .012 : (x, y, z) => (y < 1.34 ? -.05 : ringed(x, z, neck));
  const hole = (x, y, z) => { if (!arms || y < 1.12 || Math.abs(x) < .1) return -.05; const [s, q] = tube(x, y, z); return Math.min(s - drop, trunk(x, y, z) - q + .004); };
  const cut = (x, y, z) => smax(edge(x, y, z), Math.max(upper(x, y, z), hole(x, y, z), lowest(x, z) - y, trunk(x, y, z) - .07), .004);
  let ring = 0; const wrapped = () => (ring ||= (cloth.radius(0, hem + .04) + cloth.radius(TAU / 4, hem + .04)) / 2); // a pattern keeps its size at the hem
  const weigh = robeWeights(room, { split: open ? { front: 1.0, ...split } : split, ...o.weights });
  const strap = o.belt ? belt(room, { y0: waist, tail: 0, triangles: 240, round: { shape: { trunk } }, ...o.belt, layer: { weigh, ...o.belt.layer } }) : [];
  const sheet = room.layer({
    name, surface, triangles, thick: .006, swell: .008, cell: .0042, round: .003, bounds: [[-.38, hem - .05, -.36], [.38, skirt ? waist + .04 : 1.56, .34]], outer, cut, under: [...strap.slice(0, 1), ...under], weigh, reach: .011, over: ["sleeves"],
    hides: hem < .3 ? (x, y) => mix(.2, .014, smooth(.5, .7, y)) : .014, // a long hem swings up to the middle of the shin: the boots below stay whole
    trim: trim && { hex: trim, wide: .02, at: (x, y, z) => Math.min(y - lowest(x, z), open || split.front || split.side || split.back || vee ? -edge(x, y, z) : 1) },
    paint: dye(hex, { wear: .1, dirt, dirtTop: hem + .2, vary: .1, seed: seed + 3, fade: .16, print: (print || draw) && ((x, y, z, c) => { print?.(around(x, z) * wrapped(), y - lowest(x, z), c); draw?.(x, y, z, c); }) }), density: () => grain(3.2), ...o.layer,
  });
  Object.assign(sheet.shape, { calm, trunk, fold, around, lowest, radius: cloth.radius, center });
  const parts = [sheet];
  if (arms) parts.push(sleeves(room, { hex, surface, seed, dirt: null, ...o.sleeves, drop }));
  if (o.collar && !skirt) parts.push(collar(room, sheet, { hex, surface, seed, neck, ...o.collar }));
  return [...parts, ...strap];
}

/** Metres inside the ring the neck comes through, wider to the sides, where the shoulders begin. */
const ringed = (x, z, size = 1) => .068 * size - Math.hypot(x * .8, z + .014);

/**
 * A collar on a garment: a sheet that climbs the neck and flows out over the shoulders.
 * stand: how far it rises above the ring of the neck. wide: how far it lies over the shoulders, 0 is a standing collar, .05 a
 * turned-down one, .15 a short cape. point: how much longer its front corners are. gap: half the opening in front.
 */
export function collar(room, sheet, o = {}) {
  const { hex = "#2b302d", surface = "wool", neck = 1, stand = .026, wide = .045, point = .02, gap = .008, lift = .008, grow = .011, triangles = wide > .09 ? 700 : 420, seed = 4, trim = null, under = [], name = "collar" } = o;
  const throat = neckTube(room, grow), { calm } = sheet.shape;
  const outer = (x, y, z) => smin(calm(x, y, z) - lift, Math.max(throat(x, z), y - 1.56), .022) - (wide > .09 ? .006 * Math.max(0, noise(Math.atan2(x, z) * 2.4 + seed, y * 2, 1)) * smooth(1.44, 1.36, y) : 0);
  const cut = (x, y, z) => {
    const rim = 1.466 - .32 * (z + .014), out = -ringed(x, z, neck), front = smooth(-.3, .95, z / Math.max(Math.hypot(x, z + .014), .01)), run = Math.hypot(Math.max(out - .004, 0), Math.max(rim - y, 0) * .8);
    return Math.max(y - rim - stand, run - Math.max(wide, .006) - point * (wide > .01 ? front ** 3 : 0), z > 0 ? gap + (wide > .09 ? .1 : .22) * Math.max(1.46 - y, 0) - Math.abs(x) : -.1, -calm(x, y, z) - .012);
  };
  return room.layer({ name, surface, triangles, thick: .006, swell: .003, cell: .0032, round: .0026, bounds: [[-.3, 1.2, -.24], [.3, 1.57, .24]], outer, cut, under, weigh: armedWeights(room), trim: trim && { hex: trim, wide: .016 }, paint: dye(hex, { wear: .2, vary: .08, seed, fade: .12 }), density: () => grain(2.4), ...o.layer });
}

/** A skirt from the waist to any length, gathered under a narrow band. Options as robe(); needs robeBones({ hem }). */
export const longSkirt = (room, o = {}) => robe(room, { name: "skirt", surface: "linen", hem: .12, waist: 1.04, folds: 13, cinch: .012, triangles: 2100, ...o, from: "waist" });

/** A round button row down the front of a garment. from, to: heights; x: beside the middle; size: radius. */
export function buttons(room, sheet, { hex = "#a5803f", surface = "brass", count = 7, from = 1.42, to = .8, x = 0, size = .0105, double = 0, triangles = 36 } = {}) {
  const spots = Array.from({ length: count }, (_, i) => mix(from, to, i / Math.max(count - 1, 1))).flatMap((y) => (double ? [x - double, x + double] : [x]).map((px) => {
    let z = .4; for (let n = 0; n < 80; n++) { const d = sheet.shape.outer(px, y, z); if (d < .0004) break; z -= Math.max(d * .6, .0004); }
    return [px, y, z];
  }));
  const field = (px, y, z) => { let d = 9; for (const [a, b, c] of spots) { if (Math.abs(y - b) > .03) continue; const r = Math.hypot(px - a, y - b), h = Math.abs(z - c - .0015) - .0042 + .0018 * (r / size) ** 2; d = Math.min(d, smax(r - size, h, .0016)); } return d; };
  return room.layer({ name: "buttons", surface, naked: true, triangles: triangles * spots.length, cell: .0016, round: .001, bounds: [[Math.min(...spots.map((s) => s[0])) - .015, to - .02, .02], [Math.max(...spots.map((s) => s[0])) + .015, from + .02, .3]], outer: field, cut: () => -.1, weigh: sheet.weigh, paint: dye(hex, { wear: .3, vary: .1, seed: 5 }), density: () => grain(1.4) });
}
