import { clamp, color, fbm, hump, mix, noise, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { alongLimb } from "./body.mjs";
import { bodyWeights, fade } from "./weigh.mjs";

/**
 * The dressing room: body fields and limb coordinates in the space of an average adult, so a garment
 * is written once and fits every build. `layer()` turns such a garment into something the baker cuts.
 */
export function dressingRoom(figure, body) {
  const { unit, tall, height, average: plain } = figure;
  const avg = (field) => (plain ? field : (x, y, z) => field(x * unit, tall(y), z * unit) / unit);
  const bind = (field) => (plain ? field : figure.inTrunk(field));
  /** Numbers that are not distances only need the right place looked up: from average space, or from the bind pose. */
  const placed = (f) => (plain ? f : (x, y, z) => f(x * unit, tall(y), z * unit)), fromBind = (f) => (plain ? f : (x, y, z) => f(x / unit, height(y), z / unit));
  const joint = (name) => { const p = figure.at[name]; return [p.x / unit, height(p.y), p.z / unit]; };
  const frame = (bone) => {
    const m = figure.inverse(bone), long = unit * figure.along(bone);
    return (x, y, z) => {
      const a = Math.abs(x) * unit, b = tall(y), c = z * unit;
      return [(m[0] * a + m[4] * b + m[8] * c + m[12]) / unit, (m[1] * a + m[5] * b + m[9] * c + m[13]) / long, (m[2] * a + m[6] * b + m[10] * c + m[14]) / unit];
    };
  };
  const parts = Object.fromEntries(["torso", "calmTorso", "arm", "armUpper", "armLower", "forearm", "hand", "leg", "legUpper", "legLower", "foot", "bare", "skull"].map((name) => [name, avg(body[name])]));
  const weigh = bodyWeights(figure, body);
  return {
    ...parts, figure, body, unit, joint, bind, fromBind, avg, weigh, stiff: spanned(parts.torso),
    /** Metres down the arm or leg from its joint, for both sides at once. */
    downArm: placed(alongLimb(figure, "upperArmL")), downLeg: placed(alongLimb(figure, "upperLegL")), downFore: placed(alongLimb(figure, "lowerArmL")),
    /** The place in the frame of a left-hand bone, as if the limb had the usual length; the right side reads mirrored. */
    inArm: frame("upperArmL"), inFore: frame("lowerArmL"), inHand: frame("handL"), inThigh: frame("upperLegL"), inShin: frame("lowerLegL"), inFoot: frame("footL"),
    /**
     * outer: distance to the outside of the cloth. cut: positive where the garment ends.
     * thick: a sheet instead of a solid, with edges about half this deep. The game draws its back too, so it has no
     * lining: a thin one always ends up poking through. Without it the garment is solid and sits snugly at its ends.
     * swell: how much deeper the sheet is cut away from its edges, so the mesher never meets both faces at once.
     * hides: how far from its edges the garment starts to spare what is under it, in metres or as a function of the place.
     * under: garments worn over this one. They press it flat, so it never shows through them; with `shape.air`, a function
     * of the place, they keep it further away where an arm moves under them.
     * follows: garments among those that this one moves with wherever they cover it. loosen: how many metres past their
     * edge it moves all its own way again; more where an arm swings right beside a stiff plate, or the cloth folds over.
     * extra: small solid parts sewn on, such as laces and buttons.
     * trim: { hex, wide, lace, at } draws edging in the game: a metal rim, a woven band or a row of diamonds.
     * `at` is the distance to the edge it follows, -cut unless told otherwise; `every` repeats the trim after so many
     * metres, for plates and frills that lie in steps. `even` measures along the surface, so that a rim stays equally
     * wide where the cut meets it at a slant.
     */
    layer({ name, surface, bounds, outer: loose, cut, thick = 0, swell = 0, round = .003, paint, hides = .014, naked = false, under = [], follows = [], loosen = .014, extra = null, weigh: own = weigh, press = .0055, still = .4, trim = null, ...rest }) {
      const tops = [], outer = (x, y, z) => {
        let d = loose(x, y, z);
        for (const list of [under, tops]) for (const top of list) { const c = top.shape.cut(x, y, z); if (c < .02) d = smax(d, Math.min(top.shape.outer(x, y, z) + press + (top.shape.air?.(x, y, z) ?? 0), -c), .004); }
        return d;
      };
      const deep = (c) => thick + swell * smooth(.006, .035, -c);
      const shell = (x, y, z) => {
        const o = outer(x, y, z), c = cut(x, y, z);
        let d = smax(o, c, round);
        if (thick) d = smax(d, -(o + deep(c)), Math.min(round, thick * .45));
        return extra ? Math.min(d, extra(x, y, z)) : d;
      };
      const along = trim?.at ?? ((x, y, z) => -cut(x, y, z)), slant = (x, y, z) => {
        const rise = (f) => [f(x + .002, y, z) - f(x - .002, y, z), f(x, y + .002, z) - f(x, y - .002, z), f(x, y, z + .002) - f(x, y, z - .002)].map((v) => v / .004);
        const n = rise(loose), g = rise(along), lean = (n[0] * g[0] + n[1] * g[1] + n[2] * g[2]) / (n[0] ** 2 + n[1] ** 2 + n[2] ** 2 || 1);
        return clamp(Math.hypot(g[0] - n[0] * lean, g[1] - n[1] * lean, g[2] - n[2] * lean), .45, 2.4);
      };
      const depth = bind(outer), end = bind(cut), spare = typeof hides === "number" ? () => hides : fromBind(hides), whole = (x, y, z) => { const d = smax(outer(x, y, z), cut(x, y, z), round); return extra ? Math.min(d, extra(x, y, z)) : d; };
      return {
        name, surface, open: thick > 0, cell: .003 * unit,
        weigh: follows.reduce((all, top) => { const past = bind(top.shape.cut); return fade(all, top.weigh, (x, y, z) => smooth(loosen * unit, 0, past(x, y, z))); }, own), tops, reach: .012, field: bind(shell), sculpt: bind(calm(shell, still)), shape: { outer, cut, loose },
        paint: plain ? paint : (x, y, z, n, info) => paint(x / unit, height(y), z / unit, n, info),
        bounds: bounds.map(([x, y, z]) => [x * unit, tall(y), z * unit]),
        cover: naked ? undefined : calm((x, y, z) => depth(x, y, z) < -.0045 * unit && end(x, y, z) < -spare(x, y, z) * unit, still),
        trim: trim && { ...trim, edge: fromBind((x, y, z) => along(x, y, z) / (trim.even ? slant(x, y, z) : 1) / trim.wide) },
        hull: thick ? bind(whole) : undefined,
        inside: thick ? calm((x, y, z) => { const d = depth(x, y, z); return d < -thick * .55 * unit && d > -(deep(end(x, y, z) / unit) + thick * .6) * unit; }, still) : undefined,
        ...rest,
        ...(rest.fine ? { fine: bind(rest.fine) } : {}),
        ...(rest.lenses ? { lenses: rest.lenses.map(([x, y, z, r, p, m]) => [x * unit, tall(y), z * unit, r * unit, p, m]) } : {}),
      };
    },
  };
}
/**
 * What stiff leather lies on: the trunk with the hollow between chest and belt spanned in front, instead of leather
 * clinging to it like a shirt. Measured on the body itself, so it holds for thin and stout people alike.
 */
function spanned(torso, low = 1, high = 1.33, rows = 16, turns = 40) {
  const measure = () => {
    const lift = Array.from({ length: turns }, (_, i) => {
      const a = i / turns * TAU, front = smooth(-.2, .35, Math.sin(a));
      const out = Array.from({ length: rows + 1 }, (_, j) => { let near = 0, far = .4; for (let k = 0; k < 20; k++) { const r = (near + far) / 2; if (torso(Math.cos(a) * r, mix(low, high, j / rows), Math.sin(a) * r) < 0) near = r; else far = r; } return near; });
      return out.map((r, j) => { let most = r; for (let b = 0; b < j; b++) for (let t = j + 1; t <= rows; t++) most = Math.max(most, mix(out[b], out[t], (j - b) / (t - b))); return (most - r) * front; });
    });
    return lift.map((line, i) => line.map((v, j) => (j === 0 || j === rows ? 0 : (4 * v + line[j - 1] + line[j + 1] + lift[(i + 1) % turns][j] + lift[(i + turns - 1) % turns][j]) / 8)));
  };
  let lift = null;
  return (x, y, z) => {
    const d = torso(x, y, z); if (y <= low || y >= high || d > .09) return d;
    lift ??= measure();
    const u = (Math.atan2(z, x) / TAU + 1) % 1 * turns, v = (y - low) / (high - low) * rows, i = Math.floor(u) % turns, j = Math.min(Math.floor(v), rows - 1), f = u - Math.floor(u), next = lift[(i + 1) % turns];
    return d - mix(mix(lift[i][j], next[j], f), mix(lift[i][j + 1], next[j + 1], f), v - j);
  };
}
/** An upright tube around the neck for collars to stand on; the body itself is too lumpy there. */
export const neckTube = (room, grow = 0) => { const k = Math.max(room.body.face.neck, .88), rx = .059 * k + grow, rz = .077 * k + grow; return (x, z) => (Math.hypot(x / rx, (z + .0195) / rz) - 1) * rx; };
/** Positive inside the hole the neck comes through: an upright tube, so the edge follows the shoulders. */
export const neckHole = (radius, { center = -.012, front = 1, side = 1 } = {}) => (x, y, z) => (y < 1.37 ? -.05 : radius - Math.hypot(x * side, (z - center) * (z > center ? front : 1)));

/**
 * The mesh is cut from calmer cloth than the texture is painted from: a few triangles spent on a smooth
 * outline look better than the same few chasing every crease.
 */
let ripple = 1;
export const calm = (field, amount = .4) => (x, y, z) => { ripple = amount; const d = field(x, y, z); ripple = 1; return d; };

/** Steep folds make a field grow faster than a distance would. Slowed down again, a sheet stays as thick there as elsewhere. */
export const even = (field, e = .002) => (x, y, z) => {
  const d = field(x, y, z), near = smooth(.06, .04, Math.abs(d)); if (near === 0) return d;
  return d / mix(1, Math.max(Math.hypot(field(x + e, y, z) - d, field(x, y + e, z) - d, field(x, y, z + e) - d) / e, 1), near);
};

/**
 * A field remembered on a grid and smoothed on the way, for cloth that lies over many things: quick to ask, and free of the
 * ledges below it. box: [low, high] in metres; cell: distance of the places it remembers; blur: how many of them are mixed
 * to each side along x, y and z. Slopes stay where they are, only bends get rounder.
 */
export function softened(field, [low, high], { cell = .012, blur = [1, 3, 1] } = {}) {
  const [nx, ny, nz] = low.map((v, c) => Math.ceil((high[c] - v) / cell) + 3); let grid = null;
  const fill = () => {
    let now = new Float32Array(nx * ny * nz), next = new Float32Array(now.length);
    for (let k = 0, n = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) now[n++] = field(low[0] + (i - 1) * cell, low[1] + (j - 1) * cell, low[2] + (k - 1) * cell);
    for (const [r, step, size] of [[blur[0], 1, nx], [blur[1], nx, ny], [blur[2], nx * ny, nz]]) {
      for (let n = 0; n < now.length; n++) { const at = Math.floor(n / step) % size; let sum = 0; for (let o = -r; o <= r; o++) sum += (r + 1 - Math.abs(o)) * now[n + (clamp(at + o, 0, size - 1) - at) * step]; next[n] = sum / (r + 1) ** 2; }
      [now, next] = [next, now];
    }
    return now;
  };
  // A quadratic spline: even the shading of the cloth has no corners.
  const share = (f) => [.5 * (.5 - f) ** 2, .75 - f * f, .5 * (.5 + f) ** 2], place = (v, c, n) => clamp((v - low[c]) / cell + 1, 1, n - 2);
  return (x, y, z) => {
    grid ??= fill();
    const u = place(x, 0, nx), v = place(y, 1, ny), w = place(z, 2, nz), i = Math.round(u), j = Math.round(v), k = Math.round(w), a = share(u - i), b = share(v - j), c = share(w - k); let d = 0;
    for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) { const n = nx * (clamp(j + q - 1, 0, ny - 1) + ny * clamp(k + r - 1, 0, nz - 1)) + i, s = b[q] * c[r]; d += s * (a[0] * grid[n - 1] + a[1] * grid[n] + a[2] * grid[n + 1]); }
    return d + Math.hypot(x - clamp(x, low[0], high[0]), y - clamp(y, low[1], high[1]), z - clamp(z, low[2], high[2]));
  };
}

/* ---------- folds: 0 where the cloth lies on the body, 1 where it stands off furthest ---------- */
const TAU = Math.PI * 2;
/** Round pillows between pinched creases. */
const pillow = (p) => { const c = Math.sqrt(Math.sin(p * Math.PI) ** 2 + .025) / 1.0124; return c * (2 - c); };
/**
 * A squeezed tube of cloth buckles into diamonds: creases wind round the limb both ways and meet.
 * s: metres along, a: angle around, pitch: distance between creases.
 */
export function crumple(s, a, pitch, seed) {
  const c = Math.cos(a), w = Math.sin(a), q = s / pitch;
  const warp = 1.1 * noise(c * .8 + seed, w * .8, q * .3) + .35 * noise(c * 2.1, w * 2.1 + seed, q * .8);
  const h = a / TAU, near = noise(c * 1.2 + seed * 2.3, w * 1.2, q * .42), far = noise(c * 1.2, w * 1.2 + seed * 1.7, q * .42 + 9);
  const one = mix(1, pillow(q + warp + h), smooth(-.28, .18, near)), two = mix(1, pillow(q * .93 + warp - h + .43), smooth(-.18, .28, far));
  return mix(.82, smin(one, two, .22), ripple);
}
/** Long folds hanging from a seam: `u` counts folds along the hem, `fall` runs 0 at the seam to 1 at the hem. */
export function flutes(u, fall, seed) {
  const p = u + .55 * noise(u * .45 + seed, fall * 1.4, seed) + .18 * noise(u * 1.3, fall * 2.6, seed + 4);
  const deep = .62 + .55 * noise(u * .8 + 3, fall * .9, seed * 1.9);
  const wave = .5 + .5 * Math.cos(p * TAU);
  return clamp(deep, .15, 1.1) * (wave * (1.35 - .35 * wave)) * smooth(0, 1, fall * .8 + .25 + .5 * noise(u * 1.1, 0, seed + 8));
}
/** Straight pulls that fan out from a point under tension: a button, an armpit, a crotch. */
export function pull(dx, dy, spokes, seed, reach) {
  const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
  if (r > reach) return 0;
  return pillow(a * spokes / Math.PI + .3 * noise(r * 14, seed, a)) * smooth(reach, reach * .2, r) * smooth(.004, .035, r) * ripple;
}

/** Texture detail in millimetres per texel, as the density the atlas works with. */
export const grain = (mm) => (2.5 / mm) ** 2;
/** Finished layers get only this share of their texels. Everybody has one picture: what small and plain things give up goes to the face. */
export const coarser = (share, ...layers) => layers.flat(3).filter(Boolean).map((layer) => { const { density } = layer; if (density) layer.density = (...p) => density(...p) * share; return layer; });

/** Tears in a hem: how much higher it ends at a place on the unit circle or along the cloth, for a depth in metres. */
export const torn = (depth, x, z, seed = 1) => (depth ? depth * (.9 * noise(x * 3 + seed, z * 3, 2) + 1.4 * Math.max(0, noise(x * 9, z * 9 + seed, 5)) + .5 * Math.abs(noise(x * 30, z * 30, seed))) : 0);

/** Lays a garment over layers that already exist: they are pressed flat below it, as if they had named it in `under`. */
export function layOver(on, top) { for (const lower of [on].flat()) lower.tops?.push(top); return top; }

/* ---------- paint ---------- */
/** Dyed cloth: uneven colour, lighter where it rubs, dirtier towards the ground. print(x, y, z, c) draws on the colour first. */
export function dye(hex, { wear = .1, dirt = null, dirtTop = .6, vary = .1, seed = 0, fade = .14, print = null } = {}) {
  const base = color(hex), mud = color(dirt ?? "#4a3c2a"), old = tint(shade([...base], 1.18), [.62, .58, .5], .22);
  return (x, y, z, n, info) => {
    const c = [...base]; print?.(x, y, z, c);
    shade(c, 1 + vary * fbm(x * 9 + seed, y * 9, z * 9, 3) + vary * .4 * noise(x * 70, y * 70, z * 70 + seed));
    tint(c, old, clamp(fade * (info.edge * 1.3 + .8 * smooth(.1, .6, noise(x * 6, y * 5 + seed, z * 6))), 0, 1)); // sun and rubbing
    tint(c, [.9, .86, .76], wear * info.edge * info.edge * .5);
    shade(c, 1 - .24 * info.hollow);
    if (dirt) tint(c, mud, .75 * smooth(dirtTop, dirtTop * .3, y + .07 * fbm(x * 16, y * 8, z * 16, 3)));
    return c;
  };
}
/** Leather: darker in the grain, scuffed pale on every edge. */
export function hide(hex, { scuff = .5, seed = 0, dirt = 0, dirtTop = .3 } = {}) {
  const base = color(hex), pale = tint(shade([...base], 1.5), [.72, .56, .4], .35), mud = color("#5c4a33");
  return (x, y, z, n, info) => {
    const c = shade([...base], 1 + .3 * fbm(x * 14 + seed, y * 14, z * 14, 4));
    const rub = clamp(info.edge * 1.5 * (.55 + .9 * noise(x * 60 + seed, y * 60, z * 60)), 0, 1);
    tint(c, pale, scuff * rub);
    tint(c, pale, scuff * .22 * smooth(.25, .6, noise(x * 24, y * 24 + seed, z * 24)));
    shade(c, 1 - .34 * info.hollow);
    if (dirt) tint(c, mud, dirt * smooth(dirtTop, 0, y + .05 * fbm(x * 20, y * 20, z * 20, 3)));
    return c;
  };
}
/** A row of stitches where `edge` metres from a border; `run` counts along it. */
export const stitches = (edge, run, at = .006, pitch = .0065) => hump(edge, at, .0014) * smooth(-.2, .25, Math.sin(run / pitch * TAU));
