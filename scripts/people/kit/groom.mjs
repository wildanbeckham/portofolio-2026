import { dice, ellipsoid, mix, noise, smin, smooth } from "./sdf.mjs";
import { STRAND, clayOf, combed, cross, curve, groundOf, grow, hairOf, hairline, massOf, normalOf, onto, scalp, unit } from "./hair.mjs";

/**
 * Short hair of every kind, grown over the skull along the way it is combed. Nothing here is a leaf: a tress is a thin
 * sheet of strands that frays along both sides and thins out over its last centimetres, so neighbours melt into each
 * other and only the ends show single hairs. Millimetres of the head, like hair.mjs.
 */

/**
 * One tress. `points` is its path, `width(t)` half its width, `out(p)` where its broad side faces. `arch` lifts the
 * middle over the sides. `thin`: over how many millimetres it runs out into single hairs. `side`: how ragged the sides
 * are (0 single hairs to 12 closed). `open`: it starts in plain sight, on the hairline or a parting.
 */
export function tress({ points, width, out, arch = 1.6, thin = 26, side = 5, open = false, rows = [0, .3, .56, .8, 1], columns = 3, id = 0 }) {
  const at = curve(points), positions = [], uvs = [], indices = [], ends = [], long = points.reduce((sum, p, i) => sum + (i ? Math.hypot(...p.map((v, c) => v - points[i - 1][c])) : 0), 0);
  const wide = Math.max(...[0, .3, .6, .9].map(width)), start = ((id * 13.7) % (STRAND - wide * 2.2) + STRAND) % (STRAND - wide * 2.2);
  const steps = open && rows.length > 3 ? [0, Math.min(9 / long, .2), ...rows.slice(1)] : rows;
  for (const t of steps) {
    const p = at(t), along = unit(at(Math.min(t + .03, 1)).map((v, c) => v - at(Math.max(t - .03, 0))[c])), o = unit(out(p, t)), s = unit(cross(o, along)), up = unit(cross(along, s)), w = width(t);
    for (let c = 0; c < columns; c++) {
      const u = columns > 1 ? c / (columns - 1) * 2 - 1 : 0, h = arch * (1 - u * u) * smooth(0, .2, t + (open ? 0 : .2)) - w * w * u * u / 170; // the sides follow the round of the head
      for (let k = 0; k < 3; k++) positions.push(p[k] + s[k] * u * w + up[k] * h);
      uvs.push((start + (u + 1) * wide) / STRAND, 1);
      ends.push(Math.min((1 - t) * long * 11 / thin, columns > 2 && Math.abs(u) < .5 ? 15.5 : side, open ? 1 + t * long * 1.2 : 99));
    }
  }
  for (let r = 0; r + 1 < steps.length; r++) for (let c = 0; c + 1 < columns; c++) { const a = r * columns + c, b = a + 1; indices.push(a, a + columns, b, b, a + columns, b + columns); }
  return { positions, uvs, indices, ends, clay: columns > 2 ? clayOf(at, (t) => width(t) * .8, unit(out(at(.5), .5)), .16, 3) : [] };
}

/** The skull with room for the ears, for hair that falls over them. */
const overEars = (bone) => { const ear = ellipsoid([75, 52, -5], [11, 33, 21]); return (x, y, z) => smin(bone(x, y, z), ear(Math.abs(x), y, z), 16); };

/**
 * Ways to comb. Each answers where hair at a place wants to go; `top` is 1 on the crown and 0 at the sides, `front` 1 over the brow.
 * away: out from the whorl, as it grows. part: to both sides of a parting. back: from the brow to the nape.
 */
const combs = {
  away: ({ whorl, sweep }) => (p, top, front) => { const d = unit([p[0] - whorl[0], (p[1] - whorl[1]) * .6 - 30 * (1 - top), p[2] - whorl[2]]); return [d[0] + sweep * front * top, d[1], d[2]]; },
  part: ({ whorl, part }) => (p, top, front) => {
    const a = combs.away({ whorl, sweep: 0 })(p, top, front), line = mix(whorl[0], part, smooth(whorl[2], 60, p[2])), on = top * smooth(whorl[2] - 14, whorl[2] + 26, p[2]), side = Math.tanh((p[0] - line) / 5);
    const over = [side, -.2 * Math.abs(p[0] - line) / 40, mix(-.3, side * Math.sign(part) > 0 ? -.5 : -.1, front)], down = [a[0] * .3, -1, -.42 * smooth(-30, 40, p[2])];
    return over.map((v, c) => mix(mix(a[c], down[c], (1 - top) * smooth(-60, -20, p[2])), v, on));
  },
  back: () => (p, top) => { const rear = smooth(-20, -80, p[2]); return [p[0] * .004 * (1 + top), mix(mix(-.75, -.1, top), -1, rear), mix(-1, -.25, rear)]; },
};

/**
 * Short and half-long hair. Lengths and heights are millimetres.
 *   comb: "away" | "part" | "back"; part: where the parting starts at the brow (above 0 the person's own left)
 *   top, side, nape, fringe: how long hair is there; volume: [on top, at the sides] how far it stands off
 *   mess: how much every tress goes its own way; wave: curls sideways, millimetres; sweep: pushes the fringe sideways
 *   cut: (a) => height where scissors went round, a = 0 in front to pi behind; over: falls over the ears
 *   line: { high, ear, nape, sideburn } see hairline; bald: 0..1 crown without hair; thin: 0..1 how sparse
 *   under: (x, y, z) => millimetres free below a hat there; hair that is hidden altogether is not grown
 *   count, wide: how many tresses, and half their width; strays: single hairs that got away
 *   eye: radius of the bare spot in the middle of the whorl, for somebody seen from above
 *   steps: into how many pieces a long tress bends; 3 is enough for narrow ones and leaves triangles for more of them
 */
export function shortHair(figure, body, { seed = 5, comb = "away", part = 26, whorl = [10, 176, -36], sweep = -.55, top = 50, side = 34, nape = 26, fringe = 52, volume = [13, 5], mess = .6, wave = 0, cut = null, over = false, line: edge = {}, bald = 0, thin = 0, under = null, count = 150, wide = 11, strays = 16, eye = 4, steps = 4, sheet = true, ...o } = {}) {
  const random = dice(seed), w = body.face.width, skull = scalp(w), bone = over ? overEars(skull) : skull, tresses = [];
  const plain = hairline(w, edge), crown = (x, y, z) => 1 - Math.hypot(x / (62 * bald + 1), (y - 176) / (74 * bald + 1), (z + 6) / (80 * bald + 1));
  const line = bald ? (x, y, z) => Math.max(plain(x, y, z), 60 * crown(x, y, z) + 4 * noise(x * .1, y * .1, z * .1), 40 * smooth(1.24, 1, Math.atan2(Math.abs(x) / w, z + 6)) * smooth(74, 92, y) - 12 + 5 * noise(x * .12, y * .08, z * .12)) : plain;
  const ground = groundOf(skull, body.head.skin), topOf = (p) => smooth(98, 146, p[1]), frontOf = (p) => smooth(5, 58, p[2]), way = combs[comb]({ whorl, part, sweep });
  const free = under ?? (() => 99), open = comb !== "away", cropped = top < 32; // hair too short to come out from under itself lies on the sheet with both ends in sight
  const stand = (p) => Math.min(mix(volume[1], volume[0], topOf(p)), free(...p));
  const mass = massOf(skull, line, (y) => Math.min(mix(volume[1], volume[0], smooth(98, 146, y)) * .42, 6));
  const pressed = under ? (x, y, z) => Math.max(mass(x, y, z), skull(x, y, z) - Math.max(Math.min(free(x, y, z) - 1.5, 6), -3)) : mass;

  /* The sheet: strands running from the whorl to the hairline, so that between two tresses there is more hair. */
  if (sheet) {
    const base = (x, y, z) => Math.min(pressed(x, y, z), ground(x, y, z)), around = 34, rows = 7;
    const paths = Array.from({ length: around + 1 }, (_, i) => {
      const turn = (i % around) / around * Math.PI * 2, walk = [], stop = 2 + 2.5 * noise(i % around * .9, seed, 0);
      let at = onto(bone, [whorl[0] + Math.cos(turn) * eye, whorl[1], whorl[2] + Math.sin(turn) * eye], 0);
      for (let step = 0; step < 90; step++) { if (line(...at) < stop) walk.push(at); else if (walk.length > 3) break; const n = normalOf(bone, at), dir = combs.away({ whorl, sweep: 0 })(at, topOf(at), 0), up = dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2], to = unit(dir.map((v, c) => v - n[c] * up)); at = onto(bone, at.map((v, c) => v + to[c] * 4), 0); if (at[1] < 4) break; }
      if (walk.length < 4) return null;
      const last = walk.length - 1;
      return Array.from({ length: rows }, (_, r) => {
        const s = r === rows - 1 ? last : last * .9 * r / (rows - 2), k = Math.min(Math.floor(s), last - 1), left = (last - s) * 4;
        return [onto(base, walk[k].map((v, c) => mix(v, walk[k + 1][c], s - k)), mix(.7, cropped ? 2.4 : 1.4, smooth(0, cropped ? 9 : 16, left))), r === rows - 1 ? 0 : Math.min(left, bald && r < 2 ? r * 6 : 99)];
      });
    });
    tresses.push(combed(paths, 12, () => 12));
  }

  /* Tresses, evenly sown from the crown down to the nape. Later ones start further down, below the ends of earlier ones. */
  const heading = (wild, bend) => (p, t) => { const d = unit(way(p, topOf(p), frontOf(p))), s = cross(normalOf(bone, p), d); return d.map((v, c) => v + s[c] * bend * Math.cos(t * 5) + wild[c]); };
  const stops = (points) => { // at the scissors' line, on top of an ear, or where the neck begins
    const at = curve(points), far = (p) => (cut && p[1] < cut(Math.atan2(Math.abs(p[0]) / w, p[2] + 6))) || (!over && ((bone(...p) > 3 && body.head.skin(...p) < .6) || (!cut && p[2] < -6 && line(...p) > 2)));
    for (let t = .24; t <= 1; t += .02) if (far(at(t))) return points.map((_, i) => at(Math.max(t - .02, .2) * i / (points.length - 1)));
    return points;
  };
  const plant = (root, starts, k = 1, loose = 0) => {
    const u = topOf(root), f = frontOf(root), wild = [0, 0, 0].map(() => (random() - .5) * mess * mix(.45, .9, u) * (1 + loose)), bend = (random() - .5) * (.9 * mess + wave * .12 + loose);
    const back = smooth(-20, -70, root[2]), base = mix(mix(side, nape, back), mix(top, fringe, f), u), long = base * mix(.8, 1.18, random()) * (starts || cut ? 1 : mix(.62, 1, smooth(-3, -32, line(...root)))) * k;
    if (long < 9) return;
    const h = stand(root), lift = h * mix(.55, 1.05, random()), kick = (random() - .4) * 5 * mess * u;
    const height = (t, p) => { const room = free(...p); return loose ? Math.min(-2 + h * .7 * t + 5 * t * t, room) : Math.min(mix(cropped ? h * .42 + 2.3 : starts ? .4 : -3, lift + (cropped ? 2.8 : 0), smooth(0, starts ? .3 : .24, t)) + h * .22 * Math.sin(t * Math.PI) - 1.6 * smooth(.7, 1, t) + kick * smooth(.6, 1, t) + wave * .22 * Math.sin(t * 9 + root[0]), Math.max(room, .4)); };
    if (under && free(...root) < 3 && free(...onto(bone, root.map((v, c) => v + way(root, u, f)[c] * long), 0)) < 3) return; // all of it below the hat
    const points = stops(grow(bone, root, long, u > .3 || long > 45 ? 5 : 3, heading(wild, bend), height)), half = loose ? .9 : wide * mix(.78, 1.05, u) * mix(.75, 1.2, random()) * mix(.7, 1, smooth(20, 40, long));
    tresses.push(tress({ id: tresses.length, points, out: (p) => normalOf(bone, p), open: starts || cropped, columns: loose ? 2 : 3, side: loose ? mix(3, 6, random()) : cut ? 7 : 5, thin: cut ? 12 : Math.min(30, long * .8),
      rows: cropped ? [0, .5, 1] : loose ? [0, .4, .75, 1] : steps > 3 && (u > .3 || long > 40) ? [0, .28, .55, .8, 1] : [0, .4, .75, 1], arch: mix(1.1, 2.2, u), width: (t) => half * mix(starts ? .8 : .7, 1, smooth(0, .3, t)) * mix(1, cut ? .62 : .5, smooth(.5, 1, t)) }));
  };
  const sow = (many, turnBy, each) => {
    for (let i = 0; i < many; i++) {
      const v = 1 - (i + .5) / many * 1.8, turn = i * 2.39996 + turnBy, r = Math.sqrt(Math.max(1 - v * v, 0)), root = onto(bone, [Math.cos(turn) * r * 66 * w, 100 + v * 80, Math.sin(turn) * r * 78 - 12], 0);
      if (line(...root) < -2 && (!thin || random() > thin * mix(.35, 1, topOf(root)))) each(root);
    }
  };
  const scaled = (n) => Math.round(n * 1.55); // about a third of all places lie on the face and the neck
  sow(scaled(count * .62), 0, (root) => plant(root, false));
  // A fringe needs hair behind it, or one looks between the ends of one row and the roots of the next.
  const along = (many, reach, depth, each) => {
    for (let i = 0; i <= many; i++) {
      const a = (i / many * 2 - 1) * reach + (random() - .5) * .06, at = (y) => onto(bone, [Math.sin(a) * 60 * w, y, Math.cos(a) * 70 - 6], 0), deep = depth(); let low = 60, high = 172;
      for (let k = 0; k < 16; k++) { const y = (low + high) / 2; if (line(...at(y)) > deep) low = y; else high = y; }
      if (line(...at(high)) < deep + 3) each(at(high), a);
    }
  };
  if (!open && !bald) for (const deep of [-9, -19]) along(Math.round(count * .08), 1, () => (cropped ? -4 - 20 * random() : deep - 5 * random()), (root) => plant(root, false, deep < -10 ? 1 : 1.15));
  // Hair combed away from the brow or a parting starts in plain sight: a row of its own, right on the line.
  if (open) {
    along(Math.round(count * (comb === "back" ? .2 : .13)), comb === "back" ? 1.25 : 1.05, () => -1 - (comb === "back" ? 7 : 3) * random(), (root) => { if (comb === "back" || root[0] < part + 40) plant(root, true, 1.1); });
    along(Math.round(count * .1), 1.05, () => -11 - 4 * random(), (root) => plant(root, false, 1.05));
    if (comb === "part") for (const which of [1, -1]) for (let i = 0; i < 11; i++) { const s = (i + .5) / 11, z = mix(whorl[2] + 6, 94, s), x = mix(whorl[0], part, smooth(whorl[2], 60, z)) + which * 1.2; const root = onto(bone, [x, mix(180, 134, smooth(.62, 1, s)), z], 0); if (line(...root) < 1) plant(root, true); }
  }
  // The top layer: fewer tresses with a mind of their own.
  sow(scaled(count * .38), 1.3, (root) => { if (topOf(root) > .3 || random() < .5) plant(root, false, 1.05); });
  for (let i = 0; i < strays; i++) { const v = mix(.98, -.1, random()), turn = random() * 6.28, r = Math.sqrt(1 - v * v), root = onto(bone, [Math.cos(turn) * r * 66 * w, 100 + v * 80, Math.sin(turn) * r * 78 - 12], 0); if (line(...root) < 0) plant(root, false, 1.1, 1); }
  hairOf(figure, body, { locks: tresses, ...o });
  return { line, mass: pressed, hides: (x, y, z) => !under && !thin && line(x, y, z) < -20, thin };
}

/** Where the scissors went for a bowl cut: over the brows, across the ears and round the back. */
export const bowl = ({ front = 101, sides = 66, back = 38 } = {}) => (a) => a < .75 ? front + 1.5 * Math.cos(a * 4) : mix(mix(front, sides, smooth(.75, 1.15, a)), back, smooth(1.5, 2.4, a));
