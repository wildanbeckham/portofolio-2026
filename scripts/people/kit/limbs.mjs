import { ellipsoid, hump, loft, mix, roundCone, smax, smin, smooth } from "./sdf.mjs";

/** Hands and feet, in millimetres of their own bone. */

/** Kinds of hands: how thick and long the fingers are, how broad the palm, and how much knuckles, tendons and veins show. */
export const handKinds = {
  average: { thick: 1, long: 1, palm: 1, knuckle: 1, tendon: .62, vein: .2, nail: 1 },
  elegant: { thick: .91, long: 1.05, palm: .95, knuckle: .5, tendon: .45, vein: 0, nail: 1.12 },
  coarse: { thick: 1.16, long: .98, palm: 1.07, knuckle: 1.5, tendon: .5, vein: .7, nail: .95 },
  old: { thick: .92, long: 1, palm: .97, knuckle: 2.1, tendon: 1.35, vein: 1, nail: 1 },
  child: { thick: .92, long: .93, palm: .93, knuckle: .2, tendon: .1, vein: 0, nail: .92 },
};
/** Veins on the back of the hand, as lines from wrist to knuckles: [y, z] pairs. Returns 1 on top of one. */
const veinLines = [[-6, -11, -30, -15, -53, -5, -76, -1], [-30, -15, -55, -22, -80, -20], [-6, 12, -34, 9, -58, 17, -80, 18], [-34, 9, -53, -5]];
function vein(y, z) {
  let d = 99;
  for (const line of veinLines) for (let i = 0; i + 3 < line.length; i += 2) { const [ay, az, by, bz] = [line[i], line[i + 1], line[i + 2], line[i + 3]], uy = by - ay, uz = bz - az, t = Math.min(Math.max(((y - ay) * uy + (z - az) * uz) / (uy * uy + uz * uz), 0), 1); d = Math.min(d, Math.hypot(y - ay - uy * t, z - az - uz * t)); }
  return Math.exp(-((d / 2.2) ** 2)) * smooth(2, -10, y) * smooth(-86, -74, y);
}

/**
 * A left hand in millimetres of its own frame: fingers down -y, thumb towards +z, palm facing -x.
 * The fingers hang a little curled and spread, the way a relaxed hand does.
 */
export function sculptHand(shape, size = 1) {
  const kind = { ...handKinds.average, ...(typeof shape.hands === "string" ? handKinds[shape.hands] : shape.hands) };
  const curl = shape.curl, slim = kind.thick * mix(1, .96, shape.woman);
  const palm = loft([
    [22, 21, 14, -14], [6, 23.5, 15.5, -16], [-14, 27.5, 16.5, -17.5], [-42, 35, 15.5, -16.5], [-66, 39, 13.5, -13.5], [-84, 40, 12, -11.5], [-97, 38, 9, -9.5],
  ].map(([y, w, back, front]) => [y, w * kind.palm * mix(1, .97, shape.woman), back, front, 2.5]), { cap: 9 });
  const thenar = ellipsoid([-9, -46, 21], [12.5, 31, 16]), heel = ellipsoid([-8, -50, -23], [11.5, 32, 13]);
  const hollow = ellipsoid([-22, -60, 0], [8.5, 28, 19]);
  const fingers = [ // z, y of the knuckle, bone lengths, radius, extra curl, sideways lean
    [27.5, -85, [42, 24, 19], 9.3, 0, .05], [8.5, -88, [46, 28, 20], 9.5, .02, .012], [-11, -84, [42, 26, 20], 9, .05, -.03], [-29, -76, [33, 19, 17], 7.9, .1, -.085],
  ].map(([z, y, bones, r, more, splay]) => {
    const radius = r * slim, points = [[1, y, z * kind.palm]], swollen = 1 + .13 * (kind.knuckle - 1);
    let bend = curl * .45 + more;
    for (const length of bones.map((b) => b * kind.long)) {
      const [px, py, pz] = points.at(-1);
      points.push([px - Math.sin(bend) * length, py - Math.cos(bend) * length * Math.cos(splay), pz + Math.sin(splay) * length]);
      bend += curl * 1.15 + more * .5;
    }
    const scale = [1, .93, .84, .73];
    return {
      cones: bones.map((_, i) => roundCone(points[i], points[i + 1], radius * scale[i], radius * scale[i + 1])),
      knuckle: ellipsoid([points[0][0] + 6, points[0][1] + 1, points[0][2]], [7.5, 9.5, 8.5]),
      joints: points.slice(1, 3).map(([px, py, pz], i) => ellipsoid([px + .9, py, pz], [radius * (.93 - i * .09) * swollen, 8, radius * (.96 - i * .09) * swollen])),
      nail: nailOn(points[2], points[3], radius * .73 * kind.nail), points,
    };
  });
  const thumbPoints = [[-4, -28, 22], [-12, -61, 43], [-16, -89, 56], [-18, -111, 63]];
  const thumbCones = [roundCone(thumbPoints[0], thumbPoints[1], 13 * slim, 11 * slim), roundCone(thumbPoints[1], thumbPoints[2], 10.6 * slim, 9.6 * slim), roundCone(thumbPoints[2], thumbPoints[3], 9.6 * slim, 7.6 * slim)];
  const thumbNail = nailOn(thumbPoints[2], thumbPoints[3], 7.8 * slim, [.72, -.2, .68]);
  const tendons = fingers.map(({ points }) => roundCone([14.5, -16, points[0][2] * .3], [10.5, points[0][1] + 6, points[0][2]], 2.2, 2.6));
  const field = (x, y, z) => {
    let p = palm(z + 1, y, x);
    if (p > 140) return p - 70;
    p = smin(p, thenar(x, y, z), 12); p = smin(p, heel(x, y, z), 12);
    p = smax(p, -hollow(x, y, z), 18);
    for (const tendon of tendons) p = smin(p, tendon(x, y, z) + 2.4 - 1.5 * kind.tendon, 5);
    if (kind.vein > 0 && x > 3) p -= .95 * kind.vein * smooth(3, 8, x) * vein(y + 3 * Math.sin(z * .35), z + 1.8 * Math.sin(y * .16));
    let d = 1e9;
    for (const finger of fingers) {
      let f = smin(finger.cones[0](x, y, z), finger.cones[1](x, y, z), 3);
      f = smin(f, finger.cones[2](x, y, z), 3);
      f = smin(f, smin(finger.joints[0](x, y, z), finger.joints[1](x, y, z), 1), 5);
      f = finger.nail(x, y, z, f);
      f = smin(f, finger.knuckle(x, y, z) + 3.4 - kind.knuckle, 8);
      p = smin(p, f, 7 * smooth(-122, -90, y) + .01);
      d = smin(d, f, 2.6);
    }
    let t = smin(thumbCones[0](x, y, z), thumbCones[1](x, y, z), 5);
    t = smin(t, thumbCones[2](x, y, z), 3.5);
    t = thumbNail(x, y, z, t);
    d = Math.min(d, p);
    return smin(d, t, 9 * smooth(-88, -56, y) + 1);
  };
  const k = .001 * size;
  const wrapped = (x, y, z) => field(x / k, y / k, z / k) * k;
  wrapped.nails = (x, y, z) => { let best = 0; for (const { nail } of fingers) best = Math.max(best, nail.mask(x / k, y / k, z / k)); return Math.max(best, thumbNail.mask(x / k, y / k, z / k)); };
  wrapped.size = size;
  return wrapped;
}

/** A nail: a shallow plate set into the back of the fingertip with a rim of skin around it. */
function nailOn(a, b, r, out = null) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
  const v = d.map((n) => n / l);
  let n = out ?? [1, 0, 0];
  const along = n[0] * v[0] + n[1] * v[1] + n[2] * v[2];
  n = n.map((c, i) => c - v[i] * along);
  const nl = Math.hypot(...n); n = n.map((c) => c / nl);
  const u = [v[1] * n[2] - v[2] * n[1], v[2] * n[0] - v[0] * n[2], v[0] * n[1] - v[1] * n[0]];
  const c = [a[0] + d[0] * .82, a[1] + d[1] * .82, a[2] + d[2] * .82];
  const local = (x, y, z) => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    return [px * u[0] + py * u[1] + pz * u[2], px * v[0] + py * v[1] + pz * v[2], px * n[0] + py * n[1] + pz * n[2]];
  };
  const edge = (s, t) => Math.pow(Math.abs(s) / (r * .74), 3) + Math.pow(Math.abs(t + (t < 0 ? 0 : -.5)) / (r * .92), 3);
  const carve = (x, y, z, f) => {
    const [s, t, h] = local(x, y, z);
    if (h < r * .2 || Math.abs(s) > r * 1.3 || Math.abs(t) > r * 1.6) return f;
    const e = edge(s, t);
    return f + .55 * smooth(1.25, .8, e) - .3 * hump(e, 1.35, .5);
  };
  carve.mask = (x, y, z) => { const [s, t, h] = local(x, y, z); return h < r * .2 ? 0 : smooth(1.1, .8, edge(s, t)); };
  return carve;
}

/**
 * A bare left foot around the ankle joint, in metres of its bone: heel at -z, toes at +z, the inner side at -x.
 * The sole lies 85.5 mm below the joint. `nails(x, y, z)` is 1 on a toenail.
 */
export function sculptFoot(size = 1) {
  const ground = -85.5;
  const heel = ellipsoid([1, -52, -36], [30, 35, 38]), instep = roundCone([-2, -14, 2], [-6, -58, 92], 35, 23), ball = ellipsoid([-1, -66, 112], [41, 20, 32]);
  const outer = roundCone([17, -66, -22], [27, -70, 98], 19.5, 15), arch = ellipsoid([-41, -88, 34], [25, 21, 46]), hollow = ellipsoid([-3, -96, 38], [30, 15, 52]);
  // Each toe: base, middle joint, tip, thickness there. The four small ones arch up and grip the ground with their pads.
  const toes = [[[-25, -68, 122], [-27, -68, 148], [-28, -72, 168], 16, 14.2, 13], [[-3, -66, 124], [-4, -63, 150], [-4, -75, 168], 11, 9.6, 9.8], [[13, -67, 119], [12, -64, 142], [11, -76, 159], 10.4, 8.9, 9.2], [[27, -69, 111], [26, -66, 131], [24, -77, 147], 9.8, 8.4, 8.7], [[38, -72, 101], [38, -69, 117], [35, -78, 132], 9.2, 8, 8.3]].map(([a, b, c, ra, rb, rc], i) => {
    const near = roundCone(a, b, ra, rb), far = roundCone(b, c, rb, rc), pad = ellipsoid([c[0], c[1] - 1.5, c[2] - 1], [rc * (i ? 1.02 : 1.16), rc * .86, rc * 1.12]);
    return { field: (x, y, z) => smin(smin(near(x, y, z), far(x, y, z), 4), pad(x, y, z), 4), nail: nailOn(b, [c[0], c[1] + (i ? 4 : 1), c[2] + 1], rc * (i ? .86 : .95), [0, 1, .28]) };
  });
  const field = (x, y, z) => {
    let d = smin(smin(heel(x, y, z), instep(x, y, z), 28), smin(ball(x, y, z), outer(x, y, z), 18), 24);
    if (d > 60) return d - 20;
    d = smax(smax(d, -arch(x, y, z), 20), -hollow(x, y, z), 14);
    let t = 1e9;
    for (const toe of toes) t = smin(t, toe.nail(x, y, z, toe.field(x, y, z)), 2.2);
    // The creases above the toes.
    d = smin(d, t, 9) + .5 * hump(z - .12 * x, 116, 5) * smooth(-62, -52, y);
    return smax(d, ground - y, 5);
  };
  const k = .001 * size, wrapped = (x, y, z) => field(x / k, y / .001, z / k) * (size < 1 ? size : 1) * .001;
  wrapped.nails = (x, y, z) => Math.max(...toes.map((toe) => toe.nail.mask(x / k, y / .001, z / k)));
  return wrapped;
}
