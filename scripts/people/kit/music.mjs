import { clamp, color, fbm, mix, noise, shade, smax, smooth, tint } from "./sdf.mjs";
import { strap } from "./gear.mjs";
import { beam, join, outline, part, placed, skinned } from "./parts.mjs";
import { piece, timber } from "./props.mjs";
import { curve } from "./hair.mjs";

/** The bard's lute. */

const NUT = .44, BRIDGE = -.152;
/** Where the n-th fret is tied: every one a twelfth of an octave further. */
const fret = (n) => NUT - (NUT - BRIDGE) * (1 - 2 ** (-n / 12));

/**
 * A lute with a ribbed bowl, a carved rose, tied frets, a pegbox bent back and five courses of strings. The game hangs
 * it in front of the chest by itself: its bone has to be called `lute`. Origin is the rose, the neck runs along +y, the
 * strings face +z. `rib` and `rib2` are the two woods of the bowl, `top` the sound board, `neck` neck and pegbox.
 * `luteStrap(room)` is the strap it hangs on. For the bard.
 */
export function lute({ rib = "#7a4524", rib2 = "#a8703c", top = "#d9b377", neck = "#33211a", inlay = "#e8d9b0", size = 1 } = {}) {
  const at = curve([[-.234, .004, 0, 0], [-.222, .058, 0, 0], [-.186, .104, 0, 0], [-.12, .136, 0, 0], [-.04, .1415, 0, 0], [.035, .122, 0, 0], [.095, .083, 0, 0], [.136, .042, 0, 0], [.158, .022, 0, 0]]);
  const side = Array.from({ length: 33 }, (_, i) => { const [y, w] = at(i / 32); return [w, y]; }), deep = .7, pear = outline([...side, ...side.map(([w, y]) => [-w, y]).reverse()]);
  const width = (y) => { let lo = 0, hi = 1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (at(m)[0] < y) lo = m; else hi = m; } return at(lo)[1]; };
  const ribOf = (x, z) => Math.atan2(-z / deep, x) / Math.PI * 9; // which rib of the bowl, 0 to 9
  const bowl = (x, y, z) => { const r = Math.hypot(x, z / deep), f = ribOf(x, z); return smax(pear(r, y) * .8 + .0009 * smooth(.42, .5, Math.abs(((f % 1) + 1) % 1 - .5)), z, .0022); };
  const shell = part(bowl, skinned([0, .035, .1, .19, .29, .4, .5, .6, .7, .8, .9, 1].map((t) => { const [y, w] = at(t); return [[-w, y, 0], [0, y, .0004], [w, y, 0], ...[.18, .36, .5, .64, .82].map((a) => [Math.cos(a * Math.PI) * w * 1.03, y, -Math.sin(a * Math.PI) * w * deep * 1.03])]; })));
  const bar = beam([[-.058, .0065, .0022, BRIDGE, .0022], [-.05, .008, .0052, BRIDGE, .004], [.05, .008, .0052, BRIDGE, .004], [.058, .0065, .0022, BRIDGE, .0022]].map(([s, a, b, y, z]) => [s, b, a, z, y]), { axis: "x", round: .0015 });
  const stick = beam([[.112, .0245, .0165, 0, -.0142], [.17, .0215, .0125, 0, -.0095], [NUT + .004, .0172, .0092, 0, -.0062]], { axis: "y", round: .004 });
  const lean = { at: [0, NUT + .001, -.006], turn: [-1.3, 0, 0] }, box = placed(beam([[-.004, .0168, .0095], [.1, .0145, .0085], [.152, .0118, .007], [.168, .013, .0105, 0, .004]], { axis: "y", round: .002 }), lean);
  const pegs = Array.from({ length: 8 }, (_, i) => { const s = i % 2 ? 1 : -1, y = .022 + .034 * (i >> 1); return placed(beam([[s * .011, .003, .003], [s * .029, .0062, .0026], [s * .046, .0078, .0016]].sort((p, q) => p[0] - q[0]), { axis: "x", round: .001 }), { at: [0, lean.at[1] + Math.cos(1.3) * y, lean.at[2] - Math.sin(1.3) * y], turn: lean.turn }); });
  const strings = [-2, -1, 0, 1, 2].map((i) => { const a = [i * .0115, BRIDGE - .002, .0085], b = [i * .0066, NUT, .0042], r = .00085; const thread = (p) => [0, 1, 2].map((k) => { const t = k / 3 * Math.PI * 2; return [p[0] + Math.sin(t) * r, p[1], p[2] + Math.cos(t) * r]; }); return part((x, y, z) => { const t = clamp((y - a[1]) / (b[1] - a[1]), 0, 1); return Math.max(Math.hypot(x - mix(a[0], b[0], t), z - mix(a[2], b[2], t)) - r, a[1] - y, y - b[1]); }, skinned([thread(a), thread(b)], { caps: false }), .001); });
  const woods = [rib, rib2].map((hex, i) => timber(hex, { run: (x, y, z) => [y, x * 9 + z * 5], wear: .3, seed: i * 5 + 2 })), dark = timber(neck, { run: (x, y, z) => [y, x * 20 + z * 9], wear: .5, seed: 11 }), pale = color(top), bone = color(inlay), ink = color("#2a1a10");
  const wood = join(shell, bar, stick, box, ...pegs);
  return {
    bone: "lute", bones: [{ name: "lute", parent: "chest", at: [0, -.13, .7] }], style: {},
    layers: (room, on = "lute") => [
      piece(room, {
        name: "lute", bone: on, size, surface: "boots", part: wood, mm: 1.5,
        paint(x, y, z, n, info) {
          if (bar.field(x, y, z) < .0012) return dark(x, y, z, n, info);
          if (Math.min(stick.field(x, y, z), box.field(x, y, z)) < .0012 && y > .118) {
            const c = dark(x, y, z, n, info); if (z > -.004 && n[2] > .4 && y < NUT + .006) { for (let i = 1; i < 9; i++) tint(c, bone, .75 * smooth(.0019, .0009, Math.abs(y - fret(i)))); tint(c, bone, smooth(.0034, .0026, Math.abs(y - NUT))); }
            return c;
          }
          if (y > NUT) return shade([...ink], 1.4 + .8 * info.edge);
          if (n[2] > .55 && z > -.006) { // the sound board: straight grain, a rose, two dark lines around the edge, wear where the hand plays
            const c = shade([...pale], 1 + .09 * Math.sin(x * 1500 + 3 * noise(x * 60, y * 4, 1)) + .1 * fbm(x * 14, y * 5, 3, 2)), r = Math.hypot(x, y), a = Math.atan2(x, y), d = width(y) - Math.abs(x);
            tint(c, color("#8a5a2c"), .35 * smooth(.09, .02, Math.hypot(x - .03, (y + .07) * .8)) + .2 * smooth(.03, .005, d));
            tint(c, ink, .85 * (smooth(.0022, .0012, Math.abs(d - .0075)) + smooth(.0014, .0007, Math.abs(d - .012)) + smooth(.0022, .0012, Math.abs(r - .0405)) + smooth(.0014, .0007, Math.abs(r - .0365))));
            if (r < .0345) { const petals = Math.abs(Math.sin(a * 4) * .5 + Math.sin(r * 330) * .5), knot = Math.abs(Math.cos(a * 4 + r * 160) * .6 + Math.cos(a * 4 - r * 160) * .6); tint(c, ink, .95 * smooth(.42, .22, Math.min(petals + .18, knot))); }
            return c;
          }
          const f = ribOf(x, z), seam = Math.abs(((f % 1) + 1) % 1 - .5), c = woods[Math.floor(clamp(f, 0, 8.99)) % 2](x, y, z, n, info); return tint(c, bone, .8 * smooth(.47, .492, seam));
        },
      }),
      piece(room, { name: "lute strings", bone: on, size, surface: "linen", part: join(...strings), mm: 4, paint: () => color("#e9dcc0") }),
    ],
  };
}
/** The strap the lute hangs on, over the left shoulder and down to the right hip. Takes the options of `strap` in gear.mjs. */
export const luteStrap = (room, o = {}) => strap(room, { from: [.108, 1.46], to: [-.168, .985], hex: "#5a2f22", ...o });
