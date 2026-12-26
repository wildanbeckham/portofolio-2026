import * as THREE from "three";
import { cells, clamp, color, dice, fbm, hump, mix, noise, shade, smax, smooth, tint } from "./sdf.mjs";
import { grain } from "./cloth.mjs";

/**
 * A body of boulders. Each one is a rounded stone with a few flat faces where it split long ago, rigid on one bone. They
 * are laid like muscles: whoever comes later in a list is worn away where an earlier one lies, so a dark seam of even
 * width runs between them, as in a dry stone wall. All in metres, in the frame of the bone, sized by hand.
 *
 *   const body = stones(figure, [
 *     { bone: "chest", at: [.12, .13, .1], size: [.14, .12, .11], turn: [0, .3, 0], pair: true, moss: .4 },
 *     { bone: "upperArm*", at: [0, -.2, 0], size: [.08, .13, .08], pair: true },
 *   ]);
 *   figure.wear(stoneLayer("trunk", body, { triangles: 3000, paint: boulderPaint(body) }), mossLayer("moss", [body], { triangles: 900 }));
 */

/**
 * One boulder: `size` are half its measures, `cuts` how many flat faces, `bite` how deep they go (share of the size),
 * `soft` how rounded the edges between them are in metres, `flats` faces of your own: [nx, ny, nz, how far out from 0 to 1].
 */
export function boulder({ at, size, turn = [0, 0, 0], cuts = 9, bite = .27, soft = .015, lump = .004, seed = 1, flats = [] }) {
  const [cx, cy, cz] = at, [rx, ry, rz] = size, e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).elements, roll = dice(Math.round(seed * 977) + 13);
  const least = Math.min(rx, ry, rz), most = Math.max(rx, ry, rz), planes = [], spin = roll() * 6.28, tilt = roll() * 3;
  for (let i = 0; i < cuts; i++) {
    const y = 1 - (i + .5) / cuts * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996 + spin, n = new THREE.Vector3(Math.cos(a) * r + (roll() - .5) * .5, y + (roll() - .5) * .5, Math.sin(a) * r + (roll() - .5) * .5).applyEuler(new THREE.Euler(tilt, spin, 0)).normalize();
    planes.push([n.x, n.y, n.z, Math.hypot(n.x * rx, n.y * ry, n.z * rz) * (1 - bite * mix(.3, 1.4, roll()))]);
  }
  for (const [x, y, z, share] of flats) { const l = Math.hypot(x, y, z), n = [x / l, y / l, z / l]; planes.push([...n, Math.hypot(n[0] * rx, n[1] * ry, n[2] * rz) * share]); }
  const count = planes.length, P = Float64Array.from(planes.flat()), s = seed * 3.7;
  return (x, y, z) => {
    const dx = x - cx, dy = y - cy, dz = z - cz, far = Math.sqrt(dx * dx + dy * dy + dz * dz) - most; if (far > .05) return far;
    const px = e[0] * dx + e[1] * dy + e[2] * dz, py = e[4] * dx + e[5] * dy + e[6] * dz, pz = e[8] * dx + e[9] * dy + e[10] * dz;
    const a = px / rx, b = py / ry, c = pz / rz, k = Math.sqrt(a * a + b * b + c * c), g = Math.sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2);
    let d = k < .02 ? -least : k * (k - 1) / g; if (d > .035) return d;
    for (let i = 0; i < count; i++) { const h = P[i * 4] * px + P[i * 4 + 1] * py + P[i * 4 + 2] * pz - P[i * 4 + 3]; if (h > d - soft) d = smax(d, h, soft); }
    return Math.abs(d) < .03 ? d + lump * (noise(x * 9 + s, y * 9, z * 9) + .4 * noise(x * 23, y * 23 + s, z * 23)) : d;
  };
}

/**
 * Lays boulders on their bones. A star in the name of a bone stands for the side; `pair` lays a second one on the other
 * side, cut differently, `right` holds what is different about it. `field` instead of a size takes any shape of your own
 * with `at` and `far` around it. `gap` is the width of the seams, `soft` how far their edges are worn round, both may
 * stand in a single boulder too. `over: ["name"]` lets one lie over another without a seam. Two that name the same
 * `meet` share the seam evenly, a flat joint halfway between them: for a wrist or an ankle, where one worn hollow by
 * the other would look like a cup. What lies buried between boulders is never built, except on one with `whole`: that is for
 * elbows, knees and their neighbours, which turn out of their beds when a limb bends.
 */
export function stones(figure, plan, { gap = .008, soft = .014 } = {}) {
  const list = [];
  plan.forEach((spec, i) => {
    for (const side of spec.pair ? [1, -1] : [spec.side ?? 1]) {
      const bone = spec.bone.replace("*", side > 0 ? "L" : "R"), seed = (spec.seed ?? i + 1) + (side < 0 ? 41 : 0), own = side < 0 && spec.right ? { ...spec, ...spec.right } : spec, shape = own.field ?? boulder({ ...own, seed });
      const world = figure.person.bone(bone).matrixWorld, w = world.elements, mid = new THREE.Vector3(side * own.at[0], own.at[1], own.at[2]).applyMatrix4(world).toArray(), [a, b, c, , d, e, f, , g, h, k, , o, p, q] = figure.inverse(bone), roll = dice(seed * 131 + 7);
      const turn = () => { const v = new THREE.Vector3(roll() - .5, roll() - .5, roll() - .5); return v.normalize().toArray(); };
      list.push({
        name: own.name ?? `${spec.bone} ${i}`, bone: figure.order.indexOf(bone), side, seed, mid, far: own.far ?? Math.max(...own.size) * 1.02, gap: own.gap ?? gap, soft: own.edge ?? soft, over: own.over, meet: own.meet, whole: own.whole, moss: own.moss, family: own.family, up: [w[4], w[5], w[6]],
        splits: Array.from({ length: own.cracks ?? (roll() < .55 ? 1 : 0) }, () => ({ n: turn(), u: turn(), at: (roll() - .5) * .8, from: (roll() - .5) * 1.1 })),
        field: (x, y, z) => shape(side * (a * x + d * y + g * z + o), b * x + e * y + h * z + p, c * x + f * y + k * z + q),
      });
    }
  });
  const close = (one, other) => Math.hypot(...one.mid.map((v, c) => v - other.mid[c])) < one.far + other.far + one.gap + one.soft, meets = (one, other) => one !== other && one.meet && one.meet === other.meet;
  const near = list.map((one, i) => list.slice(0, i).filter((other) => close(one, other) && !meets(one, other) && !one.over?.includes(other.name))), joint = list.map((one) => list.filter((other) => meets(one, other) && close(one, other)));
  const alone = (i, x, y, z, limit = 1e9) => {
    const { field, mid, far, gap, soft } = list[i], away = Math.sqrt((x - mid[0]) ** 2 + (y - mid[1]) ** 2 + (z - mid[2]) ** 2) - far; if (away > limit || away > .06) return away;
    const raw = field(x, y, z); let d = raw; if (d > limit || d > .04) return d;
    for (const other of joint[i]) d = smax(d, (raw - other.field(x, y, z)) * .7 + gap / 2, soft);
    for (const other of near[i]) { const e = gap - other.field(x, y, z); if (e > d - soft) d = smax(d, e, soft); }
    return d;
  };
  let hit = 0;
  const field = (x, y, z) => { let d = 1e9; for (let i = 0; i < list.length; i++) { const e = alone(i, x, y, z, d); if (e < d) { d = e; hit = i; } } return d; };
  const which = (x, y, z) => { field(x, y, z); return list[hit]; };
  const low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
  for (const { mid, far } of list) for (let c = 0; c < 3; c++) { low[c] = Math.min(low[c], mid[c] - far - .01); high[c] = Math.max(high[c], mid[c] + far + .01); }
  /** How deep a place lies in the raw boulders, before they made room for each other: nobody ever looks far down a seam. Those of another joint open up when it bends. */
  const buried = (x, y, z, own = .022, other = .075) => { const { bone, family } = which(x, y, z); for (const one of list) { if (Math.hypot(x - one.mid[0], y - one.mid[1], z - one.mid[2]) > one.far) continue; if (one.field(x, y, z) < -(one.bone === bone || family && one.family === family ? own : other)) return true; } return false; };
  return { list, field, which, alone, buried, bounds: [low, high], weigh: (x, y, z, out = new Map()) => { const { bone } = which(x, y, z); return out.set(bone, (out.get(bone) ?? 0) + 1); } };
}

/** 0 to 1: how deep a place lies in one of the cracks of its boulder. They start at an edge and run out. */
export function crackAt(one, x, y, z) {
  let deep = 0; const px = x - one.mid[0], py = y - one.mid[1], pz = z - one.mid[2], r = one.far;
  for (const { n, u, at, from } of one.splits) {
    const along = (u[0] * px + u[1] * py + u[2] * pz) / r - from; if (along < 0) continue;
    const s = n[0] * px + n[1] * py + n[2] * pz - at * r * .5 + .024 * noise(px * 13 + one.seed, py * 13, pz * 13) + .009 * noise(px * 41, py * 41 + one.seed, pz * 41), wide = .0042 * smooth(0, .5, along);
    deep = Math.max(deep, smooth(wide, wide * .15, Math.abs(s)) * smooth(0, .3, along));
  }
  return deep;
}
/** What rain and frost have done to the boulders of a body: cracks, flakes that came off, a grain. */
export const frosted = (body, { deep = .006, rough = 1 } = {}) => (x, y, z) => {
  const d = body.field(x, y, z); if (Math.abs(d) > .02) return d;
  const one = body.which(x, y, z);
  return d + deep * crackAt(one, x, y, z) + rough * (.003 * fbm(x * 15 + one.seed, y * 15, z * 15, 2) + .0022 * Math.abs(noise(x * 12, y * 12 + one.seed, z * 12))); // the game's shader adds grain and pits
};

/** A layer of boulders for figure.wear. `earth` is the field of what fills the body behind them: what lies deep in that is never built. The bed of a `whole` one is dim, not black. */
export const stoneLayer = (name, body, { triangles, fine = {}, earth = null, ...more }) => ({ name, surface: "stone", strength: .5, triangles, cell: .005, bounds: body.bounds, field: body.field, fine: frosted(body, fine), weigh: body.weigh, density: () => grain(3), inside: (x, y, z) => !body.which(x, y, z).whole && (earth && earth(x, y, z) < -.022 || body.buried(x, y, z)), ...body.list.some((one) => one.whole) && { lit: (x, y, z, seen) => (body.which(x, y, z).whole ? Math.max(seen, .36) : seen) }, ...more });

/**
 * Paint for them: every boulder in its own tone of `hex`, damp and dark in the seams, rubbed pale on the edges, moss
 * where rain stays, lichen in the open. `moss` 0 to 1, `spare(x, y, z)` keeps moss and lichen away from a face.
 */
export function boulderPaint(body, { hex = "#535b4e", dark = "#23271f", mossHex = "#46543a", moss = .5, lichen = .4, spare = () => 0, seed = 0 } = {}) {
  const base = color(hex), deep = color(dark), pale = tint(shade([...base], 1.42), [.8, .79, .7], .28), warm = color("#6b6152"), cool = color("#56626a"), s = seed * 5.3, green = mossTone(mossHex);
  return (x, y, z, n, info) => {
    const one = body.which(x, y, z), roll = (k) => { const v = Math.sin((one.seed + k * 7.7) * 91.7) * 43758.5; return v - Math.floor(v); }, up = n[0] * one.up[0] + n[1] * one.up[1] + n[2] * one.up[2], open = info.light, away = 1 - spare(x, y, z);
    const large = fbm(x * 5 + one.seed, y * 5, z * 5, 3), middle = fbm(x * 18, y * 18 + one.seed, z * 18, 2), fine = noise(x * 70, y * 70 + s, z * 70), c = shade([...base], .84 + .32 * roll(1) + .3 * large + .22 * middle);
    tint(c, roll(2) > .5 ? warm : cool, .1 + .3 * roll(3) * smooth(-.3, .3, large));
    // Beds of the rock it broke out of, faint and never quite straight.
    shade(c, 1 + .1 * noise(3 + roll(5) * 40, (x * (roll(6) - .5) + y + z * (roll(7) - .5) + .012 * middle) * 24, 1));
    tint(c, pale, clamp(.62 * smooth(.35, .95, info.edge) * smooth(-.35, .25, middle) + .18 * smooth(.3, .9, up), 0, .8));
    tint(c, deep, clamp(.8 * smooth(.35, .95, info.hollow) + .8 * smooth(.42, .1, open) + .8 * crackAt(one, x, y, z), 0, .93));
    const run = smooth(.05, .42, noise(x * 38 + s, y * 2.2, z * 38)) * smooth(.4, -.1, up) * smooth(-.3, .2, noise(x * 5, y * 4 + s, z * 5)); shade(c, 1 - .28 * run);
    const damp = 1.1 * smooth(.25, .9, up) * smooth(.15, .45, open) + .55 * smooth(.6, .25, open) * smooth(-.6, .1, up) + .7 * fbm(x * 9 + s, y * 9, z * 9) + .8 * fbm(x * 34, y * 34, z * 34 + s, 2), edge = one.moss ? smooth(.045, -.02, mossEdge(one, x, y, z)) : 0, grown = Math.max(smooth(0, .28, damp - 1.42 + moss * 1.1), smooth(.35, .75, edge * (1 + .8 * noise(x * 44, y * 44, z * 44)))) * away;
    if (grown > 0) tint(c, green(x, y, z, up, open), grown);
    // Lichen: grey green crusts with a ragged edge that let the stone look through. Paler ones look like spots of light from afar.
    const spot = cells(x * 11 + s, y * 11, z * 11) + .2 * noise(x * 36, y * 36, z * 36) + .12 * noise(x * 90, y * 90, z * 90), patch = smooth(.27, .13, spot) * smooth(.3 - lichen, .5 - lichen, noise(x * 4 + s, y * 4, z * 4 - s)) * smooth(.45, .8, open) * (1 - grown) * away;
    return patch > 0 ? tint(c, roll(8) > .75 ? [.4, .35, .2] : [.4, .45, .36], patch * (.4 + .3 * hump(spot, .19, .06) + .2 * fine)) : c;
  };
}
/** Living moss: dark in its depth, yellow green where new tips catch light. */
export function mossTone(hex = "#46543a") {
  const green = color(hex), fresh = tint(shade([...green], 1.5), [.6, .66, .27], .22), low = shade(tint([...green], [.1, .15, .06], .4), .82);
  return (x, y, z, up, open) => { const tuft = noise(x * 48, y * 48, z * 48), patch = fbm(x * 21, y * 21, z * 21, 2); return shade(tint([...low], fresh, clamp(.4 + .26 * tuft + .3 * smooth(.2, .9, up) + .7 * patch, 0, 1)), .72 + .4 * open); };
}

/** How far a place is from the edge of the moss on its boulder, in metres: negative where it grows. It hangs down in tongues. */
export function mossEdge({ mid, far, up, moss, seed }, x, y, z) {
  const h = (x - mid[0]) * up[0] + (y - mid[1]) * up[1] + (z - mid[2]) * up[2];
  return far * (1 - 2 * moss) - h + far * (.34 * noise(x * 8 + seed, y * 4, z * 8) + .2 * noise(x * 21, y * 11 + seed, z * 21) + .1 * noise(x * 52 + seed, y * 34, z * 52));
}

/**
 * Cushions of moss on every boulder with a `moss`: how far down from its top they reach, as a share of its height.
 * `thick` metres; towards its edge it thins out until the stone looks through.
 */
export function mossLayer(name, bodies, { triangles, thick = .014, hex, cell = .0042, extra = null, ...more }) {
  const bare = (x, y, z) => { let d = 1e9; for (const body of bodies) d = Math.min(d, body.field(x, y, z)); return d; }, pads = bodies.flatMap((body) => body.list.map((one, i) => ({ one, body, i }))).filter(({ one }) => one.moss), low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9], tone = mossTone(hex);
  for (const { one: { mid, far } } of pads) for (let c = 0; c < 3; c++) { low[c] = Math.min(low[c], mid[c] - far - thick * 2); high[c] = Math.max(high[c], mid[c] + far + thick * 2); }
  let hit = null;
  const field = (x, y, z) => {
    let d = 1e9;
    for (const pad of pads) {
      const { one: { mid, far, seed }, body, i } = pad, px = x - mid[0], py = y - mid[1], pz = z - mid[2], away = Math.sqrt(px * px + py * py + pz * pz) - far - thick * 2; if (away > d || away > .06) { if (away < d) { d = away; hit = pad; } continue; }
      const stone = body.alone(i, x, y, z), grown = smooth(.004, -.05, mossEdge(pad.one, x, y, z));
      const pile = thick * grown * clamp(1 + .6 * noise(x * 15 + seed, y * 15, z * 15) + .55 * noise(x * 38, y * 38 + seed, z * 38), .3, 2.1) - .004 * (1 - grown), e = stone - pile;
      if (e < d) { d = e; hit = pad; }
    }
    return extra ? Math.min(d, extra.field(x, y, z)) : d;
  };
  const whose = (x, y, z) => { field(x, y, z); return hit.one; };
  return {
    name, surface: "wool", triangles, cell, bounds: [low, high], field, reach: .01, density: () => grain(3), inside: (x, y, z) => bare(x, y, z) < .0012,
    fine: (x, y, z) => { const d = field(x, y, z); return Math.abs(d) > .02 ? d : d - .0026 * noise(x * 46, y * 46, z * 46); },
    weigh: (x, y, z, out = new Map()) => { const { bone } = whose(x, y, z); return out.set(bone, (out.get(bone) ?? 0) + 1); },
    paint: (x, y, z, n, info) => { const { up } = whose(x, y, z); return tone(x, y, z, n[0] * up[0] + n[1] * up[1] + n[2] * up[2], info.light * (1 - .5 * info.hollow)); }, ...more,
  };
}
