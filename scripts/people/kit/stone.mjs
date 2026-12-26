import { cells, clamp, color, dice, fbm, hump, mix, noise, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { grain } from "./cloth.mjs";
import { nearest } from "./stance.mjs";

/**
 * Weathered stone as a paint: a pale block with darker veins, soot where no rain gets, runs of water below edges,
 * moss where it stays damp, lichen in the open, and edges rubbed pale.
 *   hex, dark         the stone, and what darkens it. Default "#b4bfae", "#464c40"
 *   moss, mossHex     how much of it, 0 to 1 (.5), and its colour ("#525f30")
 *   lichen            pale and ochre rosettes, 0 to 1 (.4)
 *   stain             soot and water marks, 0 to 1 (.6)
 *   spare(x, y, z)    0 to 1: where moss and lichen keep away, such as a face. Default nowhere
 *   ground            up to this height in metres stone is damp from below (.35)
 */
export function weathered({ hex = "#b4bfae", dark = "#464c40", moss = .5, mossHex = "#525f30", lichen = .4, stain = .6, spare = () => 0, ground = .35, seed = 1 } = {}) {
  const base = color(hex), soot = color(dark), warm = tint([...base], [.66, .56, .4], .4), pale = tint(shade([...base], 1.14), [1, 1, .96], .25), green = color(mossHex), deep = shade(tint([...green], [.12, .17, .08], .5), .8), fresh = tint(shade([...green], 1.2), [.6, .62, .28], .3), s = seed * 7.3;
  return (x, y, z, n, info) => {
    const up = n[1], open = info.light, large = fbm(x * 4.3 + s, y * 3.4, z * 4.3), middle = fbm(x * 27, y * 27, z * 27 + s), away = 1 - spare(x, y, z), c = [...base];
    shade(c, 1 + .18 * large + .16 * middle + .08 * noise(x * 96, y * 96, z * 96));
    tint(c, warm, .5 * smooth(-.05, .4, fbm(x * 7.5, y * 5, z * 7.5 + s + 9)));
    tint(c, pale, clamp(.55 * info.edge * smooth(-.3, .3, middle), 0, 1));
    const run = (smooth(0, .4, noise(x * 40 + s, y * 1.9, z * 40)) + .6 * smooth(.05, .4, noise(x * 95, y * 3.6, z * 95 + s))) * smooth(.45, -.15, up);
    tint(c, soot, stain * clamp(.75 * smooth(.7, .16, open) + .45 * smooth(.93, .62, open) + .5 * run * smooth(-.35, .25, noise(x * 5, y * 4 + s, z * 5)) + .4 * info.hollow, 0, .92));
    // Moss needs damp: ledges that catch rain, folds that keep it, and the foot of the stone.
    const damp = 1.05 * smooth(.2, .85, up) * smooth(.12, .4, open) + .8 * smooth(.72, .3, open) * smooth(-.55, .15, up) + .45 * smooth(ground, ground * .15, y) + .8 * fbm(x * 9 + s, y * 9, z * 9) + .95 * fbm(x * 40, y * 40, z * 40 + s) + .25 * noise(x * 105, y * 105, z * 105);
    const grown = smooth(0, .3, damp - 1.38 + moss * 1.1) * away;
    if (grown > 0) { const tuft = noise(x * 100, y * 100, z * 100 + s), tone = tint([...deep], fresh, clamp(.42 + .5 * tuft + .45 * smooth(.3, .9, up) + .5 * middle, 0, 1)); tint(c, shade(tone, .78 + .3 * open), grown * clamp(.9 + .3 * tuft, 0, 1)); }
    // Lichen grows in rosettes with a paler rim.
    const d = cells(x * 17 + s, y * 17, z * 17) + .16 * noise(x * 90, y * 90, z * 90), patch = smooth(.35, .27, d) * smooth(.02, .16, noise(x * 5 + s, y * 5, z * 5 - s) + lichen * .4 - .14) * smooth(.45, .8, open) * (1 - grown) * away * Math.min(lichen * 2.4, 1);
    if (patch > 0) tint(c, noise(x * 6, y * 6 + s, z * 6) > .24 ? [.62, .54, .33] : [.8, .83, .72], patch * (.45 + .5 * hump(d, .27, .07)));
    return c;
  };
}

/**
 * Turns a dressed figure into a statue carved from one block. Call it last, when everything is worn.
 *   petrify(figure, { hex: "#b4bfae", moss: .5 })
 * Takes everything `weathered` takes, and
 *   chips       how many edges have broken off (3), or places of your own: [[x, y, z, radius], ...] in metres
 *   rough       how far weather has pitted the surface, 0 to 1 (.5)
 *   hair        triangles for hair and beard together (2600)
 *   keep        names of layers that stay what they are, such as a crystal ([])
 * Eyes go blank, lashes go away, brows are cut into the face, hair becomes one mass of carved locks, and trims are cut
 * as raised borders. It moves like the living one unless createFigure says `still: true` with a `stance`.
 */
export function petrify(figure, { chips = 3, rough = .5, hair = 2600, keep = [], ...look } = {}) {
  const { unit, at } = figure, face = [0, at.head.y + .05 * unit, at.head.z + .08 * unit], bites = broken(figure, chips, look.seed ?? 1);
  const paint = weathered({ spare: (x, y, z) => .75 * smooth(.13 * unit, .08 * unit, Math.hypot(x - face[0], y - face[1], z - face[2])), ...look }), split = shade(tint(color(look.hex ?? "#b4bfae"), [1, 1, .97], .3), 1.1);
  const stone = (x, y, z, n, info) => { const bare = smooth(-.003, 0, bites(x, y, z)), c = paint(x, y, z, n, info); return bare > 0 ? tint(c, shade([...split], .92 + .2 * noise(x * 100, y * 100, z * 100)), bare * .85) : c; };
  /** Bites are found in the bind pose, so what is sculpted in the posed world has none. */
  const bitten = (field, posed) => posed ? field : (x, y, z) => { const b = bites(x, y, z), d = field(x, y, z); return b > -.004 ? smax(d, b, .0015) : d; };
  const carve = (layer) => {
    const { trim } = layer, skin = layer.hull ?? layer.fine ?? layer.field, border = trim && raised(trim);
    layer[layer.hull ? "hull" : "fine"] = bitten((x, y, z) => { const d = skin(x, y, z); return !border || Math.abs(d) > .01 ? d : d - border(x, y, z); }, layer.posed);
    layer.field = bitten(layer.field, layer.posed); if (layer.sculpt) layer.sculpt = bitten(layer.sculpt, layer.posed);
    layer.surface = "stone"; layer.strength = rough; layer.paint = layer.posed ? paint : stone; delete layer.trim; // the game's shader adds the pits
    return layer;
  };
  const eyes = figure.models.find(({ surface }) => surface === "eye"), locks = figure.models.filter(({ surface, name }) => surface === "hair" && figure.masses.some((mass) => mass.name === name)), total = locks.reduce((sum, { name, indices }) => sum + (name === "brows" ? 0 : indices.length), 0);
  const head = figure.layers.find(({ name }) => name === "head"), brows = locks.find(({ name }) => name === "brows"), massOf = (model) => figure.masses.find(({ name }) => name === model.name);
  if (brows && head) { const skin = head.fine ?? head.field, mass = massOf(brows).field, strands = combing(brows); head.fine = (x, y, z) => { const d = skin(x, y, z), b = mass(x, y, z); return b > .004 ? d : smin(d, b - .0004 + strands(x, y, z, .0007), .0012); }; }
  const layers = figure.layers.filter(({ name }) => name !== "teeth").map((layer) => (keep.includes(layer.name) ? layer : carve(layer)));
  for (const model of locks) {
    if (model === brows) continue;
    const mass = massOf(model), bounds = mass.bounds.map((p, side) => p.map((v) => v + (side ? .006 : -.006))), bone = head?.sculpt ?? head?.field ?? (() => 1), strands = combing(model);
    // Between the locks the chisel stops a few millimetres down, so there are no cracks to look through.
    const block = (x, y, z) => { const d = mass.field(x, y, z); return d > .012 ? d : smin(d, Math.max(bone(x, y, z) - .0035 * unit, d - .008 * unit), .0035); };
    layers.push(carve({ name: model.name, cell: .0019 * unit, triangles: Math.round(hair * model.indices.length / total), bounds, field: block, fine: (x, y, z) => block(x, y, z) + strands(x, y, z, .001), weigh: model.weigh, density: () => grain(1.9), reach: .004, eps: .0006, over: ["head"] }));
  }
  if (eyes) {
    const middles = ["eyeL", "eyeR"].map((name) => at[name].toArray()), far = (x, y, z) => Math.min(...middles.map((m) => Math.hypot(x - m[0], y - m[1], z - m[2]))), r = far(...eyes.positions.slice(-3)), wide = r + .004;
    layers.push(carve({ name: "eyes", mesh: () => ({ positions: Float32Array.from(eyes.positions), indices: Uint32Array.from(eyes.indices) }), cell: .001, triangles: eyes.indices.length / 3, boxed: true, bounds: [[middles[1][0] - wide, middles[0][1] - wide, middles[0][2] - wide], [middles[0][0] + wide, middles[0][1] + wide, middles[0][2] + wide]], field: (x, y, z) => far(x, y, z) - r, weigh: eyes.weigh, density: () => grain(1.4), eps: .0004, reach: .002 }));
  }
  const rest = figure.masses.filter((mass) => !figure.layers.includes(mass) && !locks.some(({ name }) => name === mass.name));
  figure.models.length = 0; figure.layers.splice(0, figure.layers.length, ...layers); figure.masses.splice(0, figure.masses.length, ...rest, ...layers.filter(({ name }) => name !== "lids"));
  return figure;
}

/** A trim cut in stone: a flat raised border with a groove beside it. */
const raised = ({ edge, wide, lace, every }) => (x, y, z) => {
  let e = edge(x, y, z); if (every) e = ((e + .01) % (every / wide) + every / wide) % (every / wide);
  return (lace ? .0007 : .0011) * (smooth(1.08, .94, e) - .7 * hump(e, 1.36, .24));
};

/** Grooves that follow the strands of a hair model: its uv counts millimetres across them. `deep` metres are taken away. */
function combing({ positions, uvs, indices }, size = .008) {
  const boxes = new Map(), key = (i, j, k) => (i + 512) + (j + 512) * 1024 + (k + 512) * 1048576, none = [];
  for (let t = 0; t < indices.length; t += 3) {
    const p = [0, 1, 2].map((e) => [...positions.slice(indices[t + e] * 3, indices[t + e] * 3 + 3)]), [a, b] = [Math.min, Math.max].map((pick, side) => [0, 1, 2].map((k) => Math.floor((pick(p[0][k], p[1][k], p[2][k]) + (side ? .005 : -.005)) / size)));
    const one = { a: p[0], ab: p[1].map((v, k) => v - p[0][k]), ac: p[2].map((v, k) => v - p[0][k]), u: [0, 1, 2].map((e) => uvs[indices[t + e] * 2] * 64) };
    for (let i = a[0]; i <= b[0]; i++) for (let j = a[1]; j <= b[1]; j++) for (let k = a[2]; k <= b[2]; k++) { const id = key(i, j, k); if (!boxes.has(id)) boxes.set(id, []); boxes.get(id).push(one); }
  }
  return (x, y, z, deep) => {
    let best = .005, u = 0;
    for (const { a, ab, ac, u: [ua, ub, uc] } of boxes.get(key(Math.floor(x / size), Math.floor(y / size), Math.floor(z / size))) ?? none) {
      const p = [x - a[0], y - a[1], z - a[2]], [s, t] = nearest(p, ab, ac), d = Math.hypot(p[0] - ab[0] * s - ac[0] * t, p[1] - ab[1] * s - ac[1] * t, p[2] - ab[2] * s - ac[2] * t);
      if (d < best) { best = d; u = ua + (ub - ua) * s + (uc - ua) * t; }
    }
    if (best >= .005) return 0;
    const wave = u / 4.4 + .3 * noise(u * .5, 3, 1); // one cut of the chisel every four millimetres, none quite like the other
    return deep * smooth(.005, .003, best) * (.5 + .5 * Math.cos(wave * Math.PI * 2)) ** 2 * (.7 + .6 * noise(u * .31, 7, 2));
  };
}

/** Where edges broke off: positive inside a bite. Finds the sharpest edges a hammer would meet by itself, away from face and hands, and only where nothing else lies close: behind a broken hem one would look into the hollow between two garments. */
function broken(figure, chips, seed) {
  const { unit, at } = figure, random = dice(seed * 977 + 5), f = (p) => figure.solid(...p), spots = [];
  if (Array.isArray(chips)) spots.push(...chips);
  else if (chips > 0) {
    const found = [];
    for (let i = 0; i < 500; i++) {
      const turn = random() * Math.PI * 2, y = mix(.12, at.neck.y - .06, random()), dir = [-Math.cos(turn), 0, -Math.sin(turn)], p = [Math.cos(turn) * .75, y, Math.sin(turn) * .75 + at.hips.z];
      let d = 1, went = 0; while (went < .75 && (d = f(p)) > .001) { const step = Math.max(d * .9, .002); went += step; for (let k = 0; k < 3; k++) p[k] += dir[k] * step; }
      if (d > .001 || ["handL", "handR"].some((hand) => Math.hypot(p[0] - at[hand].x, p[1] - at[hand].y + .08, p[2] - at[hand].z) < .2 * unit)) continue;
      const e = .003, n = [0, 1, 2].map((k) => f(p.map((v, c) => v + (c === k ? e : 0))) - f(p.map((v, c) => v - (c === k ? e : 0)))), l = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) n[k] /= l;
      // On a flat place all points beside it lie on the surface as well. On an edge most of them hang in the air.
      const side = Math.abs(n[1]) < .9 ? [n[2], 0, -n[0]] : [1, 0, 0], sl = Math.hypot(...side), s = side.map((v) => v / sl), t = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]];
      let sharp = 0; for (let a = 0; a < 6; a++) sharp += f(p.map((v, k) => v + .014 * (s[k] * Math.cos(a * 1.0472) + t[k] * Math.sin(a * 1.0472)))) / 6;
      found.push({ p, n, sharp });
    }
    for (const { p, n } of found.sort((a, b) => b.sharp - a.sharp)) { if (spots.length >= chips) break; const r = mix(.022, .038, random()) * unit, c = p.map((v, k) => v + n[k] * r * .5); if (figure.masses.filter(({ bounds: [a, b], field }) => c.every((v, k) => v > a[k] - r && v < b[k] + r) && field(...c) < r * 1.3).length === 1 && spots.every((o) => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) > .28)) spots.push([...c, r]); }
  }
  // Every bite is two rough hollows side by side.
  const hollows = spots.flatMap(([x, y, z, r]) => [[x, y, z, r], [x + (random() - .5) * r * 1.8, y + (random() - .5) * r * 1.8, z + (random() - .5) * r * 1.8, r * .7]]);
  return (x, y, z) => {
    let bite = -1;
    for (const [a, b, c, r] of hollows) { const d = Math.hypot(x - a, y - b, z - c); if (d < r * 1.5) bite = Math.max(bite, r - d + r * .22 * noise(x / r * 2.1, y / r * 2.1, z / r * 2.1)); }
    return bite;
  };
}
