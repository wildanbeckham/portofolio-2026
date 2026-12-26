import { color, ellipsoid, hump, loft, mix, noise, roundCone, smax, smin, smooth, tint } from "./sdf.mjs";
import { chinOf, dome, headLayer, onHead, overSkull, weathered } from "./headspace.mjs";
import { fade, rigid } from "./weigh.mjs";
import { mantleWeights } from "./wraps.mjs";

/** Cloth worn around the head: hoods and headscarves. Both flow over the shoulders in one piece and turn with the head. */

/** No ripples where the cloth is stretched over the point of the shoulder. */
const calmSide = (a) => 1 - .85 * Math.exp(-(((Math.abs(a) - 1.62) / .4) ** 2));
const TAU = Math.PI * 2, bump = (v, sharp = 1.5) => (.5 + .5 * Math.cos(v * TAU)) ** sharp;
/**
 * The shoulders as cloth sees them: trunk and upper arms melted together, and whatever is worn there already. Cloth
 * spans the seams and quilting of what lies below instead of sinking into them. `soft`: over how many millimetres it
 * also spans the step from one garment to the next, such as from a vest to the sleeve that comes out of it.
 */
function shouldersOf(room, over = [], soft = 0) {
  const { ofRoom } = onHead(room), torso = ofRoom(room.torso), arm = ofRoom(room.armUpper), bare = (x, y, z) => smin(torso(x, y, z), arm(x, y, z), 50);
  const worn = over.map(({ shape }) => {
    const outer = ofRoom(shape.outer), cut = ofRoom(shape.cut), depths = [];
    // How thick it lies on top of the shoulders, where the collar comes to rest; further down a cloak hangs free.
    for (let i = 0; i < 80; i++) { const a = i * 2.4, r = 95 + i % 5 * 20, x = Math.sin(a) * r, z = Math.cos(a) * r - 12; let y = 10; while (y > -200 && bare(x, y, z) > 0) y -= 3; if (y > -200 && cut(x, y, z) < -5) depths.push(-outer(x, y, z)); }
    return { outer, cut, thick: Math.max(depths.sort((a, b) => a - b)[depths.length >> 1] ?? 0, 0) };
  });
  return (x, y, z) => { if (y > 40) return 60 + y; const skin = bare(x, y, z); let d = skin; for (const { outer, cut, thick } of worn) { const lies = smax(smin(outer(x, y, z), skin - thick, 4), cut(x, y, z), 6); d = soft ? smin(d, lies, soft) : Math.min(d, lies); } return d; };
}
/**
 * Cloth around the head turns with it; under the jaw the neck takes over, and from the collar down it lies on the
 * shoulders. There it takes the weights of the skin right below, or it would hover when the arms come down. With
 * mantleBones() in the extras it slides off a raised arm like the cape below it.
 */
export const turning = (room, high = -40, low = -84) => {
  const { fromBind } = onHead(room), level = (x, y, z) => y + .25 * z - 1.1 * Math.max(Math.hypot(x, Math.min(z, 40) + 12) - 95, 0), { body, weigh } = room, e = .002;
  const skin = (x, y, z) => smin(body.torso(x, y, z), body.armUpper(x, y, z), .05);
  const below = room.figure.order.includes("mantleL") ? mantleWeights(room) : (x, y, z, out) => {
    for (let i = 0; i < 3; i++) { const d = skin(x, y, z), g = [skin(x + e, y, z) - skin(x - e, y, z), skin(x, y + e, z) - skin(x, y - e, z), skin(x, y, z + e) - skin(x, y, z - e)], l = Math.hypot(...g) || 1; x -= g[0] / l * d; y -= g[1] / l * d; z -= g[2] / l * d; }
    return weigh(x, y, z, out);
  };
  return fade(rigid(room.figure, { head: 1 }), fade(rigid(room.figure, { neck: 1 }), below, fromBind((x, y, z) => smooth(low + 12, low - 32, level(x, y, z)))), fromBind((x, y, z) => smooth(high, low, level(x, y, z))));
};

/**
 * A hood pulled up, with a shoulder piece of its own that lies over a cape or a cloak made with \`hood: false\`.
 * Returns [hood].
 * hex, surface: the cloth; roomy: extra millimetres around the head; deep: how far it reaches over the face, 0 for a
 * face in full light, 1 for one lost in the shade; show: millimetres it sits back from the hairline, so that hair frames
 * the face; peak: length of the tip behind, in mm; reach: how far the shoulder piece goes, in metres from the neck;
 * ragged 0 to 1: torn edges and holes; trim: colour of a woven band, or null;
 * over: layers it lies on, such as a cape, a helm or a coat; ease: millimetres between cloth and shoulders.
 * Pass the result to tuckHair() so that hair shows around the face only.
 */
export function hood(room, o = {}) {
  const { hex = "#50682f", surface = "wool", roomy = 0, deep = .25, show = deep > .5 ? 0 : 30, peak = 34, reach = .165, ragged = 0, trim = null, over = [], ease = 13, triangles = 1250, seed = 1 } = o;
  const { body } = room, w = body.face.width, { ofRoom, size } = onHead(room), shoulders = shouldersOf(room, over.filter((l) => !l.lining), 9), worn = over.filter((l) => l.lining).map((l) => ofRoom(l.shape.outer));
  const rx = 95 * w + roomy, front = 112 + roomy * .8 + 26 * deep - .5 * show, back = -118 - roomy * .8, limp = 10 * deep;
  const walls = loft([
    [150, rx, front, back, 2.1], [92, rx, front, back, 2.15], [50, rx - 2, front - 3, back - 5, 2.15], [10, rx - 8, front - 10, back - 3, 2.15], [-28, rx - 17, front - 21, back + 8, 2.15], [-62, rx - 22, front - 27, back + 14, 2.15], [-92, rx - 14, front - 26, back + 8, 2.2], [-130, rx + 14, front - 6, back - 6, 2.3], [-220, rx + 40, front + 10, back - 20, 2.3],
  ], { cap: 6 });
  const bag = dome({ y0: 92, high: 106 + roomy, oval: [rx, front, back], walls }), tail = roundCone([0, 146, -58 - roomy], [0, 128 - peak * .35, back - peak], 50 + roomy, 9), chin = chinOf(body);
  /**
   * The opening, positive inside: its edge is a line in profile, from the front of the crown past the cheeks to below
   * the chin. Cut that way it crosses the cloth squarely everywhere; an oval seen from the front would only graze the sides.
   */
  const top = 132 + roomy * .5 - 12 * deep + .6 * show, bottom = chin.y - 7 - roomy * .5, far_ = roomy * .9 + 24 * deep - show;
  const open = (x, y, z) => { if (z < 0) return -60; const side = z - 60 - far_ - 14 * smooth(70, 130, y) - 6 * smooth(10, -40, y), high = top - .0035 * x * x - y, low_ = y - bottom - .003 * x * x; return Math.max(smin(smin(high, low_, 24) * .9, side, 34), -60); };
  const round = (x, z) => Math.hypot(x, z + 12), turn = (x, z) => Math.atan2(x, z + 12);
  const outer = (x, y, z) => {
    const away = bag(x, y, z), s = shoulders(x, y, z); if (Math.min(away, s) > 60) return Math.min(away, s) - 24;
    let d = smin(away, tail(x, y, z), 34);
    for (const helm of worn) d = smin(d, helm(x, y, z) - 8 + 50 * smooth(-10, -60, y) * smooth(-60, 0, z), 30); // not along its throat, where its plates lie in steps
    const a = turn(x, z), r = round(x, z);
    // Around the neck the cloth sags in folds that hang from the back of the head and gather under the chin.
    const level = (y + .52 * z) / 27 + .45 * noise(Math.cos(a) * 1.4 + seed, y * .012, Math.sin(a) * 1.4) + .22 * Math.sin(a * 2 + seed);
    const slack = smooth(44, -4, y + .3 * z) * smooth(-128, -86, y), folds = 8.5 * slack * bump(level, 1.3) * (.55 + .6 * noise(a * 1.1 + 5, y * .02, seed));
    // The shoulder piece ripples towards its edge.
    const flute = 6 * smooth(105, 170, r) * bump(a * 1.75 + .35 * noise(a * 1.3, r * .012, seed + 3), 1.2) * calmSide(a);
    // From the crown two soft creases run down to the nape, where the hood is sewn.
    const seam = -2.2 * Math.exp(-((x / 3) ** 2)) * smooth(20, -40, z) * smooth(-90, -30, y), hollow = z < 44 ? 4.5 * smooth(44, 8, z) * bump((a * 2.2 + y * .006 + .3 * noise(y * .02, a, seed + 6)) , 2) * smooth(150, 60, y) * smooth(-40, 30, y) : 0;
    d -= folds + hollow + seam;
    d = smin(d, s - mix(8, mix(ease, 9, smooth(100, 170, Math.abs(x))), smooth(0, 75, -hem(x, y, z))) - flute, 40); // its edge stands a little off the sleeves, which move below it
    // The rim is turned in and sewn, so it is thicker than the rest.
    const rim = -open(x, y, z); return z > 0 && y > -78 ? d - 3.4 * hump(rim, 5, 7) - limp * smooth(60, 0, rim) * smooth(20, 120, y) * .4 : d;
  };
  const far = reach / size, torn = (x, y, z) => (ragged ? ragged * (13 * noise(x * .045, z * .045, seed) + 8 * noise(x * .1, z * .1 + y * .06, seed + 1)) : 0);
  const hem = (x, y, z) => { if (y > 20) return -60; const a = turn(x, z), r = round(x, z), side = Math.exp(-(((Math.abs(a) - 1.62) / .5) ** 2)), limit = far * (1 + .5 * side), low = mix(-250, -138, smooth(.04, .4, side)); // it ends above the armpits: down there the cloth hangs into the gap, and the edge would follow it
    return Math.max(smax((r + .6 * Math.max(-112 - y, 0) - limit) * .86, (low - y) * .9, 16) + torn(x, y, z) - 1.5 * Math.max(y + 84, 0) * smooth(168, 138, r), -60); };
  /** Moths and thorns. */
  const holes = (x, y, z) => { if (!ragged) return -60; let d = -60; for (const [u, v, q, r] of [[88, 96, -52, 9], [-96, 20, -66, 12], [40, 150, -96, 8], [-130, -118, -20, 11], [96, -128, 62, 10], [-30, -40, -128, 9], [70, -112, -120, 13]]) d = Math.max(d, r * ragged * (1 + .3 * noise(x * .1, y * .1, z * .1)) - Math.hypot(x - u, (y - v) * .8, z - q)); return d; };
  const cut = (x, y, z) => smax(smax(open(x, y, z) + (ragged ? .4 * torn(x * .7, y * 1.3, z * .7 + y * .8) : 0), hem(x, y, z), 6), holes(x, y, z), 2);
  const cloth = weathered(hex, { wear: .1 + .25 * ragged, vary: .13 + .06 * ragged, seed: 4, fade: .1 + .2 * ragged, stain: .16 + .4 * ragged });
  const layer = headLayer(room, {
    name: "hood", surface, triangles, cell: 2.8, thick: 5, swell: 9, round: 2, bend: 7, bounds: [[-240, -260, -230], [240, 222 + roomy, 160 + roomy]], outer: overSkull(room, outer), cut, fineness: (x, y, z) => (z > 30 && y > -90 ? 2.1 : 2.9), paint: cloth, weigh: turning(room), lenses: [[190, -130, -8, 70, .8]], // the hem bends over the arm here
    trim: trim && { hex: trim, wide: 13, lace: true, at: (x, y, z) => Math.min(-hem(x, y, z), 90) },
    // One can look a little way into the opening, but not under the shoulder piece.
    hides: (x, y, z) => (y > -84 && bag(x, y, z) < 5 ? open(x, y, z) < -34 : y < -20 && outer(x, y, z) < -7 && hem(x, y, z) < -mix(16, 42, smooth(105, 180, Math.abs(x)))), // the arm slides to and fro below the edge
  });
  // Hair may fill the opening, further in it lies flat.
  layer.lining = (x, y, z) => bag(x, y, z) + 8 + 6 * smooth(0, -30, open(x, y, z)); layer.conceals = (x, y, z) => open(x, y, z) < -34;
  layer.presses = true; layer.tuck = { least: 0, fringe: true };
  return [layer];
}

/**
 * A headscarf, a hijab: close around the face, a little volume at the back of the head, soft folds crossing under the
 * chin, and falling over shoulders and chest. No hair shows and no ears are needed. Returns [scarf].
 * hex: the cloth; band: colour of the cap that peeps out at the forehead, or null; bun: volume behind, 0 to 1.4;
 * front, back: how low it falls, in metres of an average adult; reach: how far it comes over the shoulders, in metres
 * from the neck; over: layers it lies on, such as a dress; bib: an apron whose upper end it covers and slopes away from, so that
 * its edges do not show through.
 */
export function hijab(room, o = {}) {
  const { hex = "#9f5238", band = "#7a3a28", bun = 1, front: fallsFront = 1.27, back: fallsBack = 1.25, reach = .226, over = [], bib = null, ease = 11, triangles = 1500, surface = "linen", seed = 1 } = o;
  const { body, figure } = room, w = body.face.width, { ofRoom, size } = onHead(room), { skin } = body.head, worn = shouldersOf(room, over), chest = ofRoom(room.stiff);
  const mound = bib && ofRoom((x, y, z) => bib.shape.outer(x, y, z) + .3 * Math.max(bib.shape.cut(x, y, z), 0));
  // Cloth spans the furrow of the breastbone: near the middle it asks a little further out.
  const shoulders = (x, y, z) => { const wide = (x < 0 ? -1 : 1) * Math.hypot(x, 14), d = worn(wide, y, z); return !mound || y > 40 || z < 0 ? d : smin(d, mound(wide, y, z), 12); };
  const rx = 83 * w + 4, front = 104, back = -106;
  const walls = loft([[150, rx, front, back, 2.05], [96, rx, front, back, 2.1], [55, rx + 1, front - 2, back - 2, 2.1], [15, rx - 1, front - 5, back - 6, 2.1], [-25, rx - 3, front - 6, back - 8, 2.1], [-62, rx, front - 5, back - 10, 2.1], [-95, rx + 9, front - 6, back - 18, 2.2], [-130, rx + 30, front, back - 26, 2.3], [-230, rx + 52, front, back - 34, 2.3]], { cap: 6 });
  const chin = chinOf(body), bag = dome({ y0: 96, high: 97, oval: [rx, front, back], walls }), knot = ellipsoid([0, 84, -88], [62 * w, 60, 26 + 28 * bun]);
  /** The oval that leaves the face free: forehead, temples, cheeks, and under the chin. */
  // Along the hair line, down in front of the ear, along the jaw and under the chin.
  const open = (x, y, z) => { if (z < 0) return -60; const side = z - 35 - 17 * smooth(62, 112, y) - .2 * Math.max(22 - y, 0), high = 118 - .0045 * x * x - y, low_ = y - chin.y - 4 - .002 * x * x; return Math.max(smin(smin(high, low_, 24) * .95, side, 26), -60); }, round = (x, z) => Math.hypot(x, z + 12), turn = (x, z) => Math.atan2(x, z + 12);
  const outer = (x, y, z) => {
    const away = bag(x, y, z), s = shoulders(x, y, z); if (Math.min(away, s, knot(x, y, z)) > 60) return Math.min(away, s) - 24;
    const a = turn(x, z), edge = -open(x, y, z), ax = Math.abs(x);
    let d = bun ? smin(away, knot(x, y, z), 30) : away;
    // Around the face it lies on the skin; it was pinned under the chin and drawn over the head.
    if (z > -20 && y > -110 && edge < 46) d = mix(d, skin(x, y, z) - 2.9, smooth(38, 5, edge) * smooth(-20, 20, z) * smooth(chin.y - 26, chin.y - 6, y));
    const sway = .5 * noise(Math.cos(a) * 1.3 + seed, y * .014, Math.sin(a) * 1.3);
    // Folds rise from the pin under the chin to the back of the head,
    const fan = 4.2 * bump((y + .62 * z) / 37 + 1.3 * sway, 1.5) * smooth(6, 40, edge) * smooth(126, 60, y) * smooth(-120, -60, y) * smooth(78, 30, z);
    // cross under the chin in long hanging loops,
    const loop = (y - .42 * (Math.hypot(ax, 20) - 20) + .0012 * ax * ax + (z < 0 ? .5 * z + 30 : 0)) / 25 + .9 * sway, under = 11 * bump(loop, 1.35) * smooth(chin.y + 6, chin.y - 22, y + .25 * Math.min(z, 0)) * smooth(-215, -120, y) * (.62 + .6 * noise(a * 1.4 + 2, y * .02, seed + 4));
    d -= fan + under;
    // and hang free from chest and shoulder blades.
    const r = round(x, z), flute = 8 * smooth(100, 175, r + .5 * Math.max(-130 - y, 0)) * bump(a * 1.7 + .45 * noise(a * 1.2, y * .01, seed + 2), 1.25) * calmSide(a), lie = Math.min(s, y < -120 && z > 0 ? chest(x, y, z) - 2 : 1e3);
    d = smin(d, lie - mix(4, ease, smooth(0, 75, -hem(x, y, z))) - flute, 44);
    // One half was laid over the other: its edge runs from the right temple across the chest.
    const lap = (x + 26 + (y - chin.y) * .52 + 7 * Math.sin(y * .035)) * .88; return z > 0 ? d - 4.4 * smooth(-4, 4, lap) * smooth(chin.y - 4, chin.y - 24, y) * smooth(0, 40, z) * smooth(4, 60, -hem(x, y, z)) : d;
  };
  const level = (y) => (y - figure.height(body.headY)) / size, lowFront = level(fallsFront), lowBack = level(fallsBack);
  /** How far the cloth has come from the neck: out over the shoulder first, then down. */
  const hem = (x, y, z) => { if (y > 0) return -60; const a = Math.abs(turn(x, z)), limit = mix(mix(120 + .75 * (-118 - lowFront), reach * 1e3, smooth(.3, 1.2, a)), 120 + .75 * (-118 - lowBack), smooth(1.75, 2.7, a)); const r = round(x, z); return Math.max((r + .75 * Math.max(-118 - y, 0) - limit) * .84 - 1.5 * Math.max(y + 84, 0) * smooth(168, 138, r), -60); };
  const cut = (x, y, z) => smax(open(x, y, z), hem(x, y, z), 4), under = band && color(band), rimmed = (x, y) => (band ? 11 : 0) * smooth(58, 96, y) * smooth(56, 34, Math.abs(x)); // the cap below shows over the brow only
  const cloth = weathered(hex, { wear: .08, vary: .1, seed: 6, fade: .14, stain: .08 });
  const layer = headLayer(room, {
    name: "headscarf", surface, triangles, cell: 2.7, thick: 4.4, swell: 9, round: 1.6, bend: 7, bounds: [[-215, lowFront - 40, -230], [215, 210, 150]], outer, cut, fineness: (x, y, z) => (z > 0 ? 1.9 : 2.7), weigh: turning(room, -44, -86),
    paint: (x, y, z, n, info) => { const c = cloth(x, y, z, n, info), edge = -open(x, y, z); return under && z > 0 && edge < rimmed(x, y) ? tint(c, under, .9) : c; },
    relief: (x, y, z) => (z > 0 ? 1.8 * smooth(-.8, .8, -open(x, y, z) - rimmed(x, y)) : 1.8),
    // At the shoulders it slides off a raised arm: a hand's breadth of the sleeve stays there, or one would look into a hole.
    hides: (x, y, z) => { if (y > -76 && bag(x, y, z) < 8) return open(x, y, z) < -14; const a = Math.abs(turn(x, z)); return y < -20 && outer(x, y, z) < -6 && hem(x, y, z) < -16 - 50 * smooth(.6, 1.1, a) * smooth(2.5, 2, a); },
  });
  layer.lining = (x, y, z) => bag(x, y, z) + 5; layer.conceals = () => true; layer.presses = true;
  return [layer];
}
