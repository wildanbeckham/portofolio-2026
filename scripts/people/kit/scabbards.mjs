import { clamp, color, mix, noise, shade, smooth, tint } from "./sdf.mjs";
import { hide } from "./cloth.mjs";
import { polish } from "./gear.mjs";
import { join, part, ribbon, ring, skinned, turned } from "./parts.mjs";
import { frameOf, piece, settled } from "./props.mjs";
import { hiltOf } from "./weapons.mjs";

/** Swords that are not drawn: in a scabbard at the hip, swinging a little with every step. */

/** The bone a scabbard swings on, at the left hip or the right one. Add it to `extras`. */
export const scabbardBones = (side = "left") => [{ name: "scabbard", parent: "hips", at: [side === "left" ? .17 : -.17, .05, .02], spring: { length: .45, stiffness: .3, drag: .55 } }];

/** A sheath of leather over wood from y = 0 (its mouth) down to -long: a flat oval that narrows to a metal tip. */
function sheath(long, wide = .0285, thick = .0092) {
  const at = (y) => { const t = clamp(-y / long, 0, 1); return [mix(1, .62, t) - .45 * smooth(.93, 1, t), mix(1, .8, t)]; };
  const field = (x, y, z) => { const [w, h] = at(y), a = wide * w, b = thick * h, l = Math.hypot(x / b, z / a); return Math.max((l - 1) * Math.min(a, b) * .9, y, -long - y); };
  const leather = part(field, skinned([0, .3, .62, .88].map((t) => { const [w, h] = at(-t * long); return ring(-t * long, thick * h * 1.06, wide * w * 1.03, 8); })));
  const band = (y0, y1, grow) => part((x, y, z) => Math.max(field(x, Math.min(y, -.0001), z) - grow, y - y0, y1 - y), skinned([y0, y1].map((y) => { const [w, h] = at(y); return ring(y, (thick * h + grow) * 1.06, (wide * w + grow) * 1.03, 8); })));
  const chape = part((x, y, z) => Math.max(field(x, Math.max(y, -long + .001), z) - .0016, y + long * .87, -long - .004 - y), skinned([.868, .93, .975, 1.004].map((t, i) => { const [w, h] = at(-t * long), k = [1, 1, .72, .16][i]; return ring(-t * long, (thick * h + .0016) * 1.06 * (i > 2 ? .4 : 1), (wide * w + .0016) * 1.03 * k, 8); })));
  return { leather, metal: join(band(.004, -.034, .0022), band(-.115, -.128, .0019), band(-.225, -.236, .0017), chape, turned([[-long - .012, 0], [-long - .009, .0042], [-long - .002, .0052]], { sides: 6 })), rings: [-.0215, -.23], mouth: (x, z) => field(x, -.02, z) };
}
/**
 * The hanger: two straps from the bands of the sheath up to the belt, one ahead of the hilt and one behind it, each laid
 * around the belt. Their upper ends stay with the hips while the scabbard swings.
 */
function hanger(room, place, { side, size, belt, under, rings, wide = .0085 }) {
  const { figure } = room, u = figure.unit, frame = frameOf(figure, "scabbard", size, place), fields = [room.bind(room.torso), room.bind(room.leg), ...under.flat(3).filter(Boolean).map((layer) => layer.hull ?? layer.field)];
  const far = (p) => { let d = 1e9; for (const f of fields) d = Math.min(d, f(...p)); return d; };
  /** The place `lift` metres outside the clothes at this height and depth of the bind pose. */
  const lay = (y, z, lift, from = .34) => { const p = [side * from * u, y, z]; for (let i = 0; i < 80; i++) { const d = far(p) - lift * u; if (d < .0002 || p[0] * side < .02) break; p[0] -= side * Math.max(d * .8, .0003); } return p; };
  const strap = (y, ahead) => {
    const start = frame.out(side * .005, y, 0), z = frame.out(0, rings[0], 0)[2] + ahead * u, high = figure.tall(belt), up = [.3, .62].map((t) => { const p = [0, 1, 2].map((k) => mix(start[k], [0, high - .02 * u, z][k], t)); return lay(p[1], p[2], .0042); });
    const loop = [[-.021, .0024], [0, .0026], [.0195, .0022]].map(([h, lift]) => lay(high + h * u, z, lift)), over = [...loop[2]]; over[0] -= side * .006 * u; over[1] += .0035 * u;
    return ribbon([start, ...up, ...loop, over].map((p) => frame.into(...p)), { wide, thick: .0013, across: [0, 0, 1], stations: 8, steps: 28 });
  };
  const straps = [strap(rings[0], .03), strap(rings[1], -.06)];
  return { part: join(...straps), weigh: (x, y, z) => { const { d, t } = straps.map((s) => s.line.near(x, y, z)).reduce((a, b) => (b.d < a.d ? b : a)), w = smooth(.75, .1, d > 1 ? 1 : t); return { scabbard: w, hips: 1 - w }; } };
}

/**
 * A sword in its scabbard at the hip, with its hanger: two leather straps around the belt, whose middle is `belt` metres
 * high (1.004 for the belt of gear.mjs). `scabbardBones()` must be in the figure's extras. It rests against whatever is
 * in `on` (skirt, plates, belt). `rich` gives the gold hilt of the longsword, otherwise it is the arming sword's.
 * `slant` is how far the tip points backwards, in radians. `empty` leaves the sword out, for somebody who has it in the
 * hand. For the paladin.
 */
export function sheathedSword(room, { side = "left", hex = "#3a2a22", grip = "#4a2d1c", metal = "#c69a48", rich = false, empty = false, slant = .5, splay = .12, long = .8, at = [0, .012, .035], belt = 1.004, on = [], under = on, size = 1, strap = "#4a3020" } = {}) {
  const s = side === "left" ? 1 : -1, made = sheath(long), hilt = hiltOf(rich), points = [0, .2, .45, .7, 1].flatMap((t) => [-.024, 0, .024].map((z) => [-s * .011, -t * long, z]));
  const place = settled(room, { bone: "scabbard", at, turn: [slant, 0, s * splay], way: [-s, 0, 0], points, under, size, far: .16, deep: .05 });
  // The game has to know how far it reaches, or its tip would go into the ground when somebody kneels.
  const { figure } = room, joint = figure.at.scabbard, tip = frameOf(figure, "scabbard", size, place).out(0, -long - .012, 0);
  figure.extras.find(({ name }) => name === "scabbard").spring.end = tip.map((value, i) => +((value - [joint.x, joint.y, joint.z][i]) / figure.unit).toFixed(4));
  const leather = hide(hex, { scuff: .35, seed: 14 }), stitched = color("#8d7450"), gold = polish(metal, { dirty: .9, bright: 1.3 }), slot = color("#120d0a");
  const { part: straps, weigh } = hanger(room, place, { side: s, size, belt, under, rings: made.rings });
  return [
    piece(room, { name: "scabbard", bone: "scabbard", place, size, surface: "leather", part: made.leather, mm: 2.1, paint: (x, y, z, n, info) => tint(shade(leather(x, y, z, n, info), 1 - .1 * noise(x * 30, y * 9, z * 30)), stitched, .6 * smooth(.0022, .0008, Math.abs(z)) * (x * s < 0 ? 1 : 0)) }),
    piece(room, { name: "scabbard metal", bone: "scabbard", place, size, surface: rich ? "gold" : "brass", part: made.metal, mm: 1.7, paint: (x, y, z, n, info) => (empty && y > .0025 ? tint(gold(x, y, z, n, info), slot, smooth(-.0004, -.0016, made.mouth(x, z))) : gold(x, y, z, n, info)) }),
    !empty && piece(room, { name: "sheathed hilt", bone: "scabbard", place, size, surface: rich ? "gold" : "steel", part: hilt.metal, mm: 1.6, paint: polish(rich ? "#b98e45" : "#8d8f92", { dirty: .8, bright: 1.35 }) }),
    !empty && piece(room, { name: "sheathed grip", bone: "scabbard", place, size, surface: "leather", part: hilt.grip, mm: 1.6, paint: hide(grip, { scuff: .22, seed: 3 }) }),
    piece(room, { name: "hanger", bone: "scabbard", place, size, surface: "leather", part: straps, weigh, mm: 2.4, paint: hide(strap, { scuff: .5, seed: 6 }) }),
  ].filter(Boolean);
}
