import { clamp, color, hump, mix, noise, shade, smax, smin, smooth, tint } from "./sdf.mjs";
import { hide } from "./cloth.mjs";
import { around, assembly, lathe, lathed, moved, polygon, ring, rod, rodMesh, skinned, slab, together } from "./parts.mjs";
import { bark, forged, held, piece, timber, wound } from "./props.mjs";

/** Lanterns, and whatever else brings light. A flame is a surface of its own that glows; the world adds the light around it. */
const SIXTH = Math.PI / 3, corner = (r) => r / Math.cos(SIXTH / 2);
/** The angle from the middle of the nearest of six sides. */
const within = (a) => a - SIXTH * Math.round(a / SIXTH);

/**
 * The parts of a six-sided lantern that hangs down from a handle at the origin, 26 cm high: iron and glowing panes.
 * Without `bail` it hangs from a small ring instead, with the origin in the ring.
 */
function sixSided({ bail = true } = {}) {
  const up = bail ? 0 : .046, hex = (r) => polygon(6, r), plate = hex(.0535), foot = hex(.0585), eave = hex(.066), glass = hex(.0468), lid = hex(.0545);
  const slope = [[-.1315, .066], [-.114, .0455], [-.099, .0285], [-.086, .0175]], roofAt = (y) => { let i = 0; while (i < 2 && y > slope[i + 1][0]) i++; return mix(slope[i][1], slope[i + 1][1], (y - slope[i][0]) / (slope[i + 1][0] - slope[i][0])); };
  const roof = (x, y, z) => smax(hex(clamp(roofAt(y), .01, .08))(x, z) * .72 - .0007 * hump(Math.abs(within(Math.atan2(x, z))), SIXTH / 2, .16), Math.max(y + .086, -.1315 - y), .0012); // a seam runs down every ridge
  const chimney = [[-.09, .0165], [-.074, .0165], [-.074, .0225], [-.0705, .0225], [-.062, .009], [-.0565, .006], [-.053, 0]], stack = lathe(chimney);
  const holes = (x, y, z) => Math.hypot(within(Math.atan2(x, z)) * .0165, y + .08) - .0034;
  const post = (x, y, z) => { const turn = within(Math.atan2(x, z) - SIXTH / 2), l = Math.hypot(x, z); return smax(Math.max(Math.abs(l * Math.cos(turn) - .0565), Math.abs(l * Math.sin(turn))) - .0034, Math.max(y + .128, -.243 - y), .001); };
  const hoop = (x, y, z) => Math.max(Math.abs(hex(.0535)(x, z)), Math.abs(y + .186)) - .0017;
  const cage = (x, y, z) => Math.min(roof(x, y, z), smax(stack(x, y, z), -holes(x, y, z), .001), slab(eave(x, z), y + .1315, .0021, .0012), slab(lid(x, z), y + .137, .0045, .001), post(x, y, z), hoop(x, y, z), slab(plate(x, z), y + .2415, .0045, .001), slab(foot(x, z), y + .2525, .0075, .0016));
  const box = [[-.08, -.264, -.078], [.08, -.05, .078]], six = (rows) => skinned(rows.map(([y, r]) => ring(y, corner(r), undefined, 6, .5)));
  const meshes = [
    six([[-.1415, .0545], [-.1336, .0545], [-.1336, .066], [-.1294, .066], ...slope.slice(1)]), lathed(chimney, 8), six([[-.26, .057], [-.2585, .0585], [-.246, .0585], [-.2455, .0535], [-.237, .0535]]),
    ...Array.from({ length: 6 }, (_, i) => { const a = (i + .5) * SIXTH, u = [Math.sin(a), Math.cos(a)], v = [u[1], -u[0]]; return skinned([-.24, -.14].map((y) => [[.0034, .0034], [.0034, -.0034], [-.0034, -.0034], [-.0034, .0034]].map(([p, q]) => [u[0] * (.0565 + p) + v[0] * q, y, u[1] * (.0565 + p) + v[1] * q])), { caps: false }); }),
    skinned([[-.1877, .0552], [-.1843, .0552], [-.186, .0505]].map(([y, r]) => ring(y, corner(r), undefined, 6, .5)).concat([ring(-.1877, corner(.0552), undefined, 6, .5)]), { caps: false }),
  ];
  const parts = [[cage, box]];
  const hoist = (f) => (up ? (x, y, z) => f(x, y - up, z) : f), lift = (b) => b.map(([x, y, z]) => [x, y + up, z]);
  if (bail) {
    const wire = rod([[.063, -.133, 0, .0026], [.0665, -.1, 0, .0026], [.0635, -.04, 0, .0026], [.053, -.006, 0, .003], [.043, 0, 0, .0052], [.02, 0, 0, .0085], [-.02, 0, 0, .0085], [-.043, 0, 0, .0052], [-.053, -.006, 0, .003], [-.0635, -.04, 0, .0026], [-.0665, -.1, 0, .0026], [-.063, -.133, 0, .0026]], { steps: 44 });
    parts.push([wire, wire.box(.006)]); meshes.push(rodMesh(wire, 5, [0, .1, .2, .27, .32, .37, .44, .56, .63, .68, .73, .8, .9, 1]));
  } else { const loop = rod(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI * 2; return [Math.sin(a) * .0135, -.0405 - Math.cos(a) * .0135, 0, .0021]; }), { steps: 24 }); parts.push([loop, loop.box(.006)]); meshes.push(rodMesh(loop, 4, 10)); }
  return {
    iron: hoist(assembly(...parts)), box: lift(around(...parts.map(([, b]) => b))), mesh: moved(together(...meshes), (x, y, z) => [x, y + up, z]), up,
    panes: hoist((x, y, z) => smax(glass(x, z), Math.abs(y + .19) - .0485, .0006)), paneBox: lift([[-.056, -.242, -.056], [.056, -.138, .056]]), paneMesh: skinned([-.2385, -.1405].map((y) => ring(y + up, corner(.0468), undefined, 6, .5)), { caps: false }),
  };
}
/** Glass with a candle behind it: a white heart, an amber halo, dim and sooty in the corners. */
function candlelight({ core = "#fff6d2", halo = "#ffb347", rim = "#a8480f" } = {}, up = 0) {
  const heart = color(core), warm = color(halo), dim = color(rim);
  return (x, y, z) => {
    const u = Math.hypot(x, z) * Math.sin(within(Math.atan2(x, z))), v = y - up + .213; // from the wick
    const wide = .0095 * Math.sqrt(Math.max(smooth(-.006, .006, v), 0)) * smooth(.052, .002, v), flame = smooth(1.25, .55, Math.abs(u) / Math.max(wide, .0004)) * smooth(-.007, .001, v) * smooth(.054, .04, v);
    const glow = Math.exp(-((u / .021) ** 2) - ((v - .02) / .034) ** 2), c = tint([...dim], warm, clamp(glow * 1.25 + .16, 0, 1));
    tint(c, [.96, .8, .5], .75 * smooth(.0125, .0105, Math.abs(u)) * smooth(-.006, -.01, v)); // the candle itself
    shade(c, 1 - .45 * smooth(.045, .075, v) - .3 * smooth(.018, .027, Math.abs(u)) + .1 * noise(x * 60, y * 25, z * 60));
    return tint(c, heart, flame);
  };
}
/** The two layers of one lantern on a bone. */
const lamp = (room, shape, { name = "lantern", bone, size, hex, rust, flame }) => [
  piece(room, { name, bone, size, surface: "iron", field: shape.iron, mesh: shape.mesh, bounds: shape.box, paint: forged(hex, { rust }), mm: 1.4 }),
  piece(room, { name: `${name} light`, bone, size, surface: "glow", field: shape.panes, mesh: shape.paneMesh, bounds: shape.paneBox, paint: candlelight(flame, shape.up), mm: 1 }),
];

/**
 * A lantern of iron and glass in one hand, hanging plumb from its handle. `hex` is the iron, `flame` the colours of
 * the light: { core, halo, rim }. The world adds the light itself. For the traveler and the plague doctor.
 */
export function lantern({ hand = "left", hex = "#4a4540", rust = .4, flame = {}, size = 1 } = {}) {
  const grip = held(hand, "lantern", { below: .27 * size, above: .02 }), shape = sixSided();
  return { ...grip, layers: (room, bone = grip.bone) => lamp(room, shape, { bone, size, hex, rust, flame }) };
}

/**
 * A tall crooked staff, 2 m of grey driftwood whose bent top reaches forward and carries a lantern on a spring bone.
 * `lamp: false` leaves the lantern out, `wrap` is the colour of the leather where the hand holds it. For the ferryman.
 */
export function crookedStaff({ hand = "right", hex = "#6f6250", wrap = "#4a3222", iron = "#45403b", rust = .5, flame = {}, light = true, lampSize = .86, size = 1 } = {}) {
  const hook = [0, .795, .205], spring = "staffLamp";
  const grip = held(hand, "staff", { below: 1.12 * size, above: .95 * size }, light ? [{ name: spring, at: hook.map((v) => v * size), spring: { length: .2, stiffness: .02, drag: .95, weight: 5 } }] : []);
  const pole = rod([
    [.004, -1.12, .004, .0135], [.014, -.92, -.006, .0155], [-.01, -.62, .008, .0165], [.008, -.3, -.006, .017], [0, -.03, 0, .0155], [-.012, .22, .004, .0165], [.012, .45, -.014, .0175], [.002, .64, -.034, .0175],
    [-.008, .79, -.026, .0165], [.004, .895, .03, .0155], [.004, .925, .11, .0135], [-.002, .885, .18, .0118], [0, .825, .213, .0102], [.004, .79, .196, .0088], [.002, .782, .17, .0066],
  ], { steps: 70 });
  // Knots where branches were cut, and a stump of one that was left.
  const knots = [[-.022, -.44, .012, .013], [.02, .1, -.006, .012], [-.014, .56, -.042, .015], [.012, .83, .012, .013]], stump = rod([[.004, .6, -.03, .012], [.018, .66, -.06, .0085], [.022, .7, -.084, .0066]], { steps: 6 });
  const wood = bark((x, y, z) => { let d = smin(pole(x, y, z), stump(x, y, z), .012); if (d < .02) for (const [a, b, c, r] of knots) d = smin(d, Math.hypot(x - a, (y - b) * .7, z - c) - r, .014); return d; }, pole, { deep: .0011, seed: 3 });
  const shoe = lathe([[-1.126, .0065], [-1.12, .0125], [-1.105, .0155], [-1.052, .0172], [-1.05, .0172]], { x: .006, z: .003 }), band = (x, y, z) => smax(pole(x, y, z) - .0022 - .0011 * wound(pole.near(x, y, z).s, pole.near(x, y, z).a, .011), Math.abs(y - .005) - .075, .0015);
  const eye = rod([[.002, .845, .207, .0024], [.0165, .826, .214, .0024], [0, .795, .206, .0024], [-.0145, .826, .214, .0024], [.002, .845, .207, .0024]], { steps: 16 });
  const grey = timber(hex, { run: (x, y, z) => { const { s, a } = pole.near(x, y, z); return [s, a]; }, grip: [1.0, 1.3], wear: .4, seed: 5, dirt: .7 }), leather = hide(wrap, { scuff: .3, seed: 8 }), metal = forged(iron, { rust: .7 });
  const all = (x, y, z) => { let d = wood(x, y, z); if (y < -1.04) d = Math.min(d, shoe(x, y, z)); if (Math.abs(y) < .09) d = Math.min(d, band(x, y, z)); return light && y > .78 && z > .17 ? Math.min(d, eye(x, y, z)) : d; };
  const mesh = together(rodMesh(pole, 7, [0, .03, .07, .13, .2, .27, .34, .4, .46, .52, .57, .62, .66, .7, .74, .78, .82, .86, .9, .94, .97, 1]), rodMesh(stump, 5, 3), ...light ? [rodMesh(eye, 4, 8)] : []);
  const shape = sixSided({ bail: false });
  return {
    ...grip,
    layers: (room, bone = grip.bone) => [
      piece(room, {
        name: "staff", bone, size, surface: "wood", field: all, mesh, bounds: pole.box(.03), mm: 2.1, reach: .008,
        paint: (x, y, z, n, info) => (y < -1.05 && shoe(x, y, z) < .0012 || light && y > .78 && z > .19 && eye(x, y, z) < .0012 ? metal : Math.abs(y - .005) < .0755 ? leather : grey)(x, y, z, n, info),
      }),
      ...light ? lamp(room, shape, { name: "staff lantern", bone: spring, size: size * lampSize, hex: iron, rust, flame }) : [],
    ],
  };
}
