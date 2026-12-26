import { cells, clamp, color, fbm, hump, mix, noise, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { grain } from "./cloth.mjs";
import { lidLayer } from "./eyes.mjs";
import { teethLayer } from "./mouth.mjs";

export { eyeLayer, lashLayer } from "./eyes.mjs";

/** Colours and small marks of a person's skin. */
export const averageLook = { tone: "#a87552", lips: "#8a4b40", hair: "#15100d", eyes: "#3b2314", blush: 1, stubble: 0, freckles: 0, spots: 0, shadow: 0, scar: null, brows: 1, triangles: 2350 };

/** Distance in front view to a line of points: a scar. */
const ways = (points, x, y) => { let best = 99; for (let i = 1; i < points.length; i++) { const [ax, ay] = points[i - 1], ex = points[i][0] - ax, ey = points[i][1] - ay, t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey), 0, 1); best = Math.min(best, Math.hypot(x - ax - ex * t, y - ay - ey * t)); } return best; };

/** The bare parts of a person: head with neck and collar, forearms with hands, and the eyes. */
export function skinLayers(figure, body, options = {}) {
  const look = { ...averageLook, ...options }, { unit } = figure;
  const { head, toHead, headScale, headY } = body, { region, ball: eye } = head;
  const tone = color(look.tone), lips = color(look.lips), hair = color(look.hair);
  const flush = tint(shade([...tone], .96), [.66, .22, .16], .34), deep = shade(tint([...tone], [.35, .14, .1], .25), .72), pale = tint(shade([...tone], 1.1), [.95, .75, .55], .12);
  const closed = toHead(head.shown), open = toHead(head.sculpt);
  const joinNeck = (field) => (x, y, z) => { const t = body.torso(x, y, z); return t > .1 && y > 1.52 * unit ? field(x, y, z) : smin(field(x, y, z), t, .03 * unit); };
  const mass = look.scalp?.mass ? toHead(look.scalp.mass) : () => 9;
  const inHead = (move) => (p) => { const q = move([p[0] / headScale, (p[1] - headY) / headScale, p[2] / headScale]); return [q[0] * headScale, q[1] * headScale + headY, q[2] * headScale]; };
  const floor = (y) => figure.tall(1.36) - y;

  function paintFace(x, y, z, n, info) {
    const mx = x / headScale, mz = z / headScale, my = head.shut(mx, (y - headY) / headScale, mz), ax = Math.abs(mx);
    const c = [...tone];
    const mottle = fbm(mx * .06, my * .06, mz * .06, 3);
    shade(c, 1 + mottle * .1);
    // Blood sits close under cheeks, nose, ears and chin; bone and brow stay paler.
    const b = look.blush;
    tint(c, flush, clamp(b * (.42 * hump(Math.hypot((ax - 40) / 24, (my - 34) / 20), 0, 1) + .5 * hump(Math.hypot(ax / 17, (my - 27) / 13), 0, 1) * smooth(96, 112, mz) + .55 * smooth(70, 80, ax) * smooth(100, 84, my) * smooth(10, 18, my) + .2 * hump(Math.hypot(ax / 16, (my + 36) / 12), 0, 1)), 0, 1));
    tint(c, pale, .3 * hump(Math.hypot(ax / 34, (my - 112) / 26), 0, 1) * smooth(60, 85, mz) + .25 * hump(Math.hypot(ax / 6, (my - 56) / 22), 0, 1) * smooth(88, 98, mz));
    // Creases are darker and redder than the skin around them, and years leave their spots.
    if (head.years.any) { const cut = head.years.lines(mx, my, mz); if (cut > 0) tint(c, deep, clamp(cut * .62, 0, .72)); else shade(c, 1 - cut * .16); }
    const { old } = head.years, spots = look.spots || (old > .45 ? (old - .45) * 1.1 : 0);
    if (spots > 0) { const at = cells(mx * .085, my * .085 + 3, mz * .085), some = noise(mx * .05 + 9, my * .05, mz * .05); tint(c, shade(tint([...tone], [.24, .12, .07], .5), .72), .42 * spots * smooth(.3 + .12 * noise(mx * .3, my * .3, 2) + .2 * some, .1, at) * smooth(0, .35, some)); }
    // Thin skin around the eyes.
    const ex = ax - eye.x, ey = my - eye.y, lids = hump(Math.hypot(ex / 22, (ey + 1) / 15), 0, 1) * smooth(66, 74, mz);
    tint(c, deep, (.16 + .22 * Math.min(old, 1) + look.shadow) * lids);
    const edge = region.eyeEdge(mx, my, mz);
    if (edge < 4 && mz > 70) {
      tint(c, [.45, .2, .17], .5 * smooth(1.4, 0, edge));
      // The lashes themselves hang on the lids (eyes.mjs). Here is only the shade below the fold, and a breath of lower lashes.
      const up = ey > region.lid.middle(region.lid.span(ex));
      tint(c, shade([...hair], .8), (up ? .5 : .3 + .3 * head.face.lashes) * smooth(up ? 1.2 : .8, .1, Math.abs(edge - .1)));
    }
    if (look.stubble > 0) {
      const beard = smooth(22, -2, my - 17 * smooth(30, 62, ax)) * smooth(-74, -46, my) * smooth(12, 36, mz + ax * .2) * (1 - region.lips(mx, my, mz)) * (1 - .55 * hump(Math.hypot((ax - 17) / 12, (my + 22) / 10), 0, 1));
      const patch = .82 + .3 * noise(mx * .09, my * .09, mz * .09), dots = smooth(.62, .2, cells(mx * .8, my * .8, mz * .8));
      tint(c, look.greys ? [.36, .34, .32] : [.2, .17, .16], clamp(look.stubble * beard * patch * (.3 + .55 * dots), 0, .85));
    }
    if (look.beard) tint(c, hair, look.beard.ink(mx, my, mz) * (1 - region.lips(mx, my, mz)));
    if (look.freckles > 0) tint(c, deep, look.freckles * smooth(.35, .1, cells(mx * .3, my * .3, mz * .3)) * hump(Math.hypot(ax / 50, (my - 38) / 26), 0, 1) * smooth(50, 80, mz));
    if (look.marks) look.marks(c, mx, my, mz);
    const lip = region.lips(mx, my, mz);
    if (lip > 0) {
      const v = my - region.mouth.line(mx), l = shade([...lips], v > 0 ? .9 : 1.06);
      shade(l, 1 + .08 * noise(mx * 1.4, my * .25, 3));
      tint(c, l, lip * .92);
      tint(c, [.17, .05, .045], .85 * smooth(1.3, .15, Math.abs(v)));
    }
    // Dark inside the mouth. What looks forward counts as inside only deep down, or the crease under the lip would go dark as well.
    if (mz < 101 - 12.5 * (ax / region.half) ** 2 - (n[2] > .3 ? 14 : 5) && ax < region.half && Math.abs(my - region.mouth.line(mx)) < 11 && mz > 45) { c[0] = .17; c[1] = .055; c[2] = .05; }
    if (mz > 80 && ax < 20 && my < 40) tint(c, [.12, .045, .035], .9 * region.nostril(mx, my, mz) * smooth(.6, .22, info.light));
    tint(c, hair, region.brow(mx, my, mz) * .95 * look.brows);
    if (look.scar && mz > 40 && mx * look.scar[0][0] > 0) { const d = ways(look.scar, mx, my), ends = look.scar.map((p) => p[1]), thin = smooth(0, 9, Math.min(my - Math.min(...ends), Math.max(...ends) - my)); if (d < 4) { tint(c, shade(tint([...tone], [.84, .56, .48], .5), 1.14), .85 * thin * smooth(1.8 + .5 * noise(my * .3, 4, 1), .5, d)); tint(c, deep, .22 * thin * hump(d, 2, .9)); } }
    // Hair darkens the scalp, but neither the ears nor the strip behind them: laid flat, that strip touches the rim of the ear.
    if (look.scalp) tint(c, hair, .93 * (1 - .75 * (look.scalp.thin ?? 0)) * smooth(1 + (look.scalp.soft ?? 0), -6, look.scalp.line(mx, my, mz) + 5 * noise(mx * .5, my * .12, mz * .5)) * (1 - smooth(-39, -33, mz) * smooth(22, 14, mz) * smooth(50, 58, ax) * smooth(86, 78, my)));
    return c;
  }

  const wristDown = figure.inverse("handL"), alongHand = (x, y, z) => (wristDown[1] * Math.abs(x) + wristDown[5] * y + wristDown[9] * z + wristDown[13]) * 1000 / unit / body.hand2;
  const layers = [{
    name: "head", surface: "skin", boxed: true, open: true, cell: .0009 * unit, triangles: look.triangles, // open, so a corner of the mouth shows darkness and not the sky behind
    bounds: [[-.125 * unit, figure.tall(1.35), -.13 * unit], [.125 * unit, figure.tall(1.77), .135 * unit]],
    field: (x, y, z) => smin(smax(joinNeck(closed)(x, y, z), floor(y), .002), mass(x, y, z), .002),
    sculpt: (x, y, z) => smin(smax(joinNeck(open)(x, y, z), floor(y), .002), mass(x, y, z), .002),
    // The mouth is cut slightly open. The game gets it closed, and the texture is laid out with it wide open.
    settle: inHead(head.settle), spread: inHead(head.yawn),
    fine(x, y, z) {
      const mx = x / headScale, mz = z / headScale, my = head.shut(mx, (y - headY) / headScale, mz);
      let d = smin(joinNeck(closed)(x, y, z), mass(x, y, z), .002);
      if (mz > 0 && my > -50) {
        const lip = region.lips(mx, my, mz);
        if (lip > 0) d += headScale * lip * .16 * Math.abs(noise(mx * .95, my * .12, 1.7));
        d -= headScale * .35 * region.brow(mx, my, mz) * look.brows;
      }
      if (look.scar && mz > 40 && mx * look.scar[0][0] > 0) d += headScale * .55 * Math.exp(-((ways(look.scar, mx, my) / 1.1) ** 2)) * smooth(-2, 7, my - look.scar.at(-1)[1]);
      if (head.years.any && mz > -10) d += headScale * head.years.lines(mx, my, mz);
      return d;
    },
    paint: paintFace, eps: .0004, reach: .0035,
    // The whole face unfolds as one piece, so no seam ever crosses it. The inner sides of the lips stay out.
    charts: [{ at: [0, 30 * headScale + headY, 110 * headScale], facing: [0, 0, 1], cone: .1, pull: 1.5, reach: .125 * unit, skip([x, y, z], n) { const mx = x / headScale, up = (y - headY) / headScale - region.mouth.line(mx); return Math.abs(mx) < region.half + 1 && Math.abs(up) < 12 && (z / headScale < 80 || n[2] < .3 || (Math.abs(up) < 7 && n[1] * Math.sign(up) < -.6)); } }],
    inside(x, y, z) { // behind eyeballs and lids, and under hair
      const mx = x / headScale, my = (y - headY) / headScale, mz = z / headScale, r = Math.hypot(Math.abs(mx) - eye.x, my - eye.y, mz - eye.z);
      return (r < eye.r + 1.3 && mz - eye.z < 3.5) || (r < eye.r + 1 && region.eyeEdge(mx, my, mz) > 1.4) || !!look.scalp?.hides?.(mx, my, mz);
    },
    lenses: [[eye.x, eye.y, 86, 15, 1.5], [0, -5, 100, 25, 1.6], [region.half, -3, 88, 7, 1.1], [10, 24, 104, 15, .9], [74, 52, 0, 24, 1], [47, 75, 82, 9, 1], [0, -5, 74, 13, -.7]].map(([a, b, c, r, p]) => [a * headScale, b * headScale + headY, c * headScale, r * headScale, p]),
    density(x, y, z) { // millimetres per texel: finest around eyes, nose and mouth
      const mx = Math.abs(x) / headScale, my = (y - headY) / headScale, mz = z / headScale;
      if (mx < region.half && Math.abs(my + 5) < 12 && mz > 45 && mz < 92) return grain(4); // inside the mouth
      const front = smooth(30, 74, mz) * smooth(-62, -44, my) * smooth(142, 112, my), ear = smooth(66, 74, mx) * smooth(12, 24, my) * smooth(96, 84, my);
      return grain(mix(mix(my > 100 || mz < -30 ? 4 : 2.2, 1.4, ear), .66, front));
    },
  }, {
    name: "arms", surface: "skin", boxed: true, cell: .0013 * unit, triangles: 1560,
    bounds: [[-body.wrist[0] - .2 * unit, body.wrist[1] - .22 * unit, -.09 * unit], [body.wrist[0] + .2 * unit, figure.tall(1.3), .14 * unit]],
    field: (x, y, z) => smin(body.armUpper(x, y, z), body.forearm(x, y, z), .03 * unit),
    paint(x, y, z) {
      const c = [...tone];
      shade(c, 1 + .1 * fbm(x * 40, y * 40, z * 40, 3));
      const m = figure.inverse("handL"), k = 1000 / unit / body.hand2, ax = Math.abs(x);
      const hx = (m[0] * ax + m[4] * y + m[8] * z + m[12]) * k, hy = (m[1] * ax + m[5] * y + m[9] * z + m[13]) * k;
      if (hy < 30) {
        const palm = smooth(4, -8, hx) * smooth(10, -20, hy);
        tint(c, pale, .55 * palm);
        const knuckles = hump(Math.hypot((hy + 85) / 14, (hx - 12) / 12), 0, 1) + hump(Math.hypot((hy + 126) / 9, (hx - 6) / 12), 0, 1);
        tint(c, deep, .4 * clamp(knuckles, 0, 1) * (1 - palm)); tint(c, flush, .3 * smooth(-120, -165, hy) + .2 * palm);
        const nail = body.nails(x, y, z);
        tint(c, shade(tint([...tone], [.93, .7, .62], .55), 1.06), nail * .85);
      } else {
        // Fine dark hair on the outside of the forearm, more on men.
        const outside = smooth(-.01, .02, hx / 1000) * smooth(30, 60, hy) * (1 - body.shape.woman);
        tint(c, hair, .09 * outside * smooth(.1, .55, noise(x * 420 + y * 260, y * 160, z * 420)));
      }
      return c;
    },
    eps: .0005,
    lenses: [[body.wrist[0] + .075 * unit, body.wrist[1] - .1 * unit, .03 * unit, .07 * unit, .55]],
    // Hands swing free of the clothes they hang beside while all this is made: nothing hides or shades them there.
    bare: (x, y, z) => alongHand(x, y, z) < -30, lit: (x, y, z, seen) => Math.max(seen, .68 * smooth(30, -20, alongHand(x, y, z))),
    density: (x) => grain(Math.abs(x) > body.wrist[0] - .02 * unit ? 1.6 : 2.4),
  }];
  // Lids and teeth are modelled point by point and wait inside the head; they shade nobody, so they are not worn like the rest.
  figure.layers.push(lidLayer(figure, body, look), teethLayer(figure, body, { age: Math.max(head.face.age - .4, 0) }));
  return layers;
}
