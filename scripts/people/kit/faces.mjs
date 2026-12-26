import { sculptBody } from "./body.mjs";
import { dressingRoom } from "./cloth.mjs";
import { eyebrows, facialHair } from "./beard.mjs";
import { driftBones, driftHair } from "./drift.mjs";
import { bowl, shortHair } from "./groom.mjs";
import { drawnHair, tail, tailBones } from "./drawn.mjs";
import { braidBones } from "./hair.mjs";
import { mix, noise, smooth, tint } from "./sdf.mjs";
import { eyeLayer, lashLayer, skinLayers } from "./skin.mjs";

/** Stripes of white clay and soot across the face, put on with two fingers and a little worn off. */
function warPaint(c, x, y, z) {
  if (z < 20 || y < -48 || y > 134) return;
  const ax = Math.abs(x), worn = .5 + .5 * noise(x * .16, y * .3, z * .16), rough = 1.1 * noise(x * .22, y * .22, 5);
  const band = (at, half, from, to) => smooth(half + .8, half - .8, Math.abs(y - at + rough)) * smooth(from - 1.5, from + 1.5, ax) * smooth(to + 3, to - 3, ax);
  const droop = .0045 * ax * ax, white = Math.max(band(52 - droop, 2.5, 7, 58), band(42.5 - droop, 2.5, 13, 54), band(33 - droop, 2.2, 19, 48), smooth(2.8, 1.6, ax + rough * .5) * smooth(-46, -40, y) * smooth(-17, -21, y), smooth(3, 1.8, Math.hypot(ax - (y > 112 ? 0 : 0), y - 112) - 1.2) * smooth(60, 80, z));
  const dots = Math.max(...[[0, 104], [9, 106.5], [18, 108], [27, 108]].map(([dx, dy]) => smooth(2.9, 1.7, Math.hypot(ax - dx, y - dy))));
  tint(c, [.09, .07, .06], .62 * smooth(11, 7, Math.abs(y - 66)) * smooth(62, 50, ax) * worn); // soot around the eyes
  tint(c, [.72, .67, .56], Math.max(white, dots) * (.5 + .42 * worn));
}

/**
 * Everybody with a face. `build` goes to createFigure (see buildOf), `shape` to sculptBody; `face` are the bones and
 * soft parts (averageFace in head.mjs), `skin` the paint (averageLook in skin.mjs), `eyes` the iris, `tones` darkest
 * and lightest strand of hair, `brows` and `lashes` their hairs.
 */
export const people = {
  /** 27, calm and friendly. */
  traveler: {
    shape: {}, tones: ["#090707", "#271d18"], eyes: "#3b2314",
    face: { eyeOpen: .92, eyeTilt: .15, smile: 1.05, noseLength: .95, noseTip: .84, noseBridge: .3, noseOut: -3, cheeks: 1.05, upperLip: 1.05, lowerLip: 1.1 },
    skin: { tone: "#94603d", lips: "#7f4436", stubble: .4 }, brows: { thick: 1.15, arch: .75 }, lashes: { length: .45 },
    hair: { seed: 11, top: 56, side: 34, nape: 26, fringe: 60, volume: [15, 6], mess: .75, wave: .5, count: 128 },
  },
  /** 62, lean, a life outdoors in his face, kind. */
  ferryman: {
    build: { height: 1.7, shoulders: .96 }, shape: { old: .75, weight: .05, muscle: .3 }, tones: ["#4b4844", "#a39d95"], eyes: "#33211a",
    face: { age: .92, joy: .35, width: .96, jaw: .88, cheeks: 1.3, fat: -.45, brow: 1.35, noseLength: 1.08, noseWidth: 1.12, noseBridge: 1.6, hook: .7, chin: 1.05, chinDrop: 3, eyeOpen: .86, mouthWidth: 1.04, smile: .8, neck: .9, ears: 1.06 },
    skin: { tone: "#8a5939", lips: "#7a4a3e", stubble: .25 }, brows: { thick: 1.25, arch: .7, tilt: -.7 }, lashes: { length: .3 },
    beard: { seed: 5, moustache: { length: 13, count: 24 }, beard: { cut: "full", length: 19, chin: 28, count: 116, wide: 5.5, lift: .4 } },
    hair: { seed: 3, comb: "back", top: 44, side: 28, nape: 24, volume: [8, 5], mess: .5, thin: .3, line: { high: 6 } },
  },
  /** A young woman who died too early: pale, cool, sad and kind. */
  wraith: {
    build: { height: 1.66, shoulders: .86, hips: .96, legs: 1.03 }, shape: { woman: 1, weight: .1, taper: 1, muscle: .2, hands: "elegant" }, tones: ["#0c0d13", "#343845"], eyes: "#5b8486",
    face: { width: .92, jaw: .67, chin: .73, chinDrop: -5.5, cheeks: .85, fat: 1, brow: .1, forehead: .5, noseLength: .77, noseWidth: .67, noseTip: .74, noseOut: -4, noseBridge: -.4, nostril: .68, eyeSize: 1.23, eyeOpen: .79, eyeWide: 1.05, eyeTilt: -.1, eyeInner: .3, lashes: 1, mouthWidth: .82, upperLip: 1.25, lowerLip: 1.3, smile: .35, neck: .66, throat: 0, ears: .62 },
    skin: { tone: "#bfaaa1", lips: "#a06d73", blush: .45, shadow: .14 }, brows: { thick: .7, arch: .85, height: 2, tilt: -1.7 }, lashes: { length: .95 },
    hair: { style: "long", open: .95, arch: 8, curtain: 24, covers: true, before: [1.32, 1.22], count: 30, strays: 12, line: { high: -5 } }, bones: driftBones(),
  },
  /** 75, a hundred wrinkles and up to something. */
  witch: {
    build: { height: 1.5, shoulders: .84, hips: 1 }, shape: { woman: 1, old: 1, weight: .1, muscle: .2 }, tones: ["#6d6a66", "#cfcac2"], eyes: "#39301c",
    face: { age: 1.15, joy: .85, width: .95, jaw: .8, chin: 1.42, chinDrop: 1, cheeks: 1.25, fat: -.3, brow: .75, noseLength: 1.17, noseWidth: 1.2, noseBridge: 1.6, hook: 1.8, noseTip: 1.12, noseOut: 2, eyeOpen: .95, eyeSize: 1.02, eyeTilt: .5, mouthWidth: 1.14, smile: 1.75, neck: .82, throat: .4, ears: 1.1 },
    skin: { tone: "#9c6c4a", lips: "#83513f", spots: .8 }, brows: { thick: .8, arch: 1.5, height: 2, tilt: 1 }, lashes: { length: .3 },
    hair: { style: "drawn", seed: 31, tie: [0, 100, -99], leave: [0, .3, -1], radius: 9, part: 0, volume: 1.5, mess: 1.2, wisps: 3, wisp: 92, strays: 30, bun: { size: 37, away: 25, turns: 10 }, line: { high: 3 } },
  },
  /** 50, sinewy and stern, with painted stripes. */
  shaman: {
    build: { height: 1.82, shoulders: 1.04 }, shape: { weight: .1, muscle: 1, hands: "coarse" }, tones: ["#0e0b0a", "#40362f"], eyes: "#20130c",
    face: { age: .5, width: .95, jaw: 1.02, cheeks: 1.55, fat: -.75, brow: 1.6, forehead: -2, noseLength: 1.08, noseWidth: 1.22, noseBridge: 2.4, hook: 1, chin: 1.2, chinDrop: 4, eyeOpen: .82, eyeHood: .2, mouthWidth: 1.08, upperLip: 1, smile: -.35, frown: .85, browLines: .4, neck: .98 },
    skin: { tone: "#774629", lips: "#693a2f", shadow: .1, marks: warPaint }, brows: { thick: 1.3, arch: .55, height: -2, tilt: 1.6 }, lashes: { length: .4 },
    hair: { style: "drawn", seed: 6, tie: [0, 50, -92], leave: [0, -.5, -1], radius: 10, volume: .8, mess: .5, wisps: 0, strays: 14, line: { high: 4 } },
    tail: { path: [[0, 50, -92], [0, 40, -112], [0, 8, -122], [0, -50, -118], [0, -120, -122], [0, -200, -128], [0, -265, -126]], half: 21 }, bones: tailBones([0, 44, -104], .3),
  },
  /** Hidden behind his beak: a thin, tired man. */
  "plague-doctor": {
    build: { height: 1.88, shoulders: .96, hips: .95 }, shape: { weight: 0, muscle: .2 }, tones: ["#15110f", "#3a302a"], eyes: "#2d2420",
    face: { age: .35, width: .92, jaw: .86, cheeks: 1, fat: -.6, brow: 1.1, noseLength: 1.14, noseWidth: .86, noseBridge: 2, chin: .95, chinDrop: 3, eyeOpen: .84, mouthWidth: .92, upperLip: .7, lowerLip: .8, neck: .88 },
    skin: { tone: "#9a7a60", lips: "#7d5148", stubble: .5, shadow: .32 }, brows: { thick: .9, arch: .9 }, lashes: { length: .4 },
    hair: { seed: 8, comb: "back", top: 46, side: 30, volume: [6, 4], mess: .3, thin: .35, line: { high: 5 } },
  },
  /** Kang Ujang, 40, round and good company. */
  "bakso-seller": {
    build: { height: 1.68, shoulders: 1.04, hips: 1.06 }, shape: { weight: 1, muscle: .4 }, tones: ["#0a0807", "#2a201a"], eyes: "#2f1b10",
    face: { age: .22, joy: .75, width: 1.07, jaw: 1.13, fat: 1, cheeks: 1, brow: .75, noseLength: .88, noseWidth: 1.34, noseTip: 1.12, noseBridge: -1.4, noseOut: -2, chin: .8, chinDrop: -2.5, eyeOpen: .8, eyeSize: .98, eyeTilt: .35, eyeHood: .25, eyeCrease: .7, mouthWidth: 1.08, upperLip: 1.1, lowerLip: 1.15, smile: 1.5, neck: 1.1, throat: .4 },
    skin: { tone: "#9a6743", lips: "#8a4c40", blush: 1.3, stubble: .25 }, brows: { thick: 1.15, arch: 1.1, height: .8 }, lashes: { length: .35 },
    beard: { seed: 8, moustache: { length: 13, wide: .96, thick: 1.1, count: 28, droop: .35 } },
    hair: { seed: 21, comb: "part", part: 24, top: 66, side: 26, nape: 18, fringe: 72, volume: [12, 4], mess: .22, count: 118, strays: 12 },
  },
  /** 48, broad, a scar through one brow and laughing eyes. */
  captain: {
    build: { height: 1.81, shoulders: 1.08, hips: 1.06, legs: .98 }, shape: { weight: .85, muscle: .5, hands: "coarse" }, tones: ["#131010", "#5a5049"], eyes: "#33200f",
    face: { age: .48, joy: .55, crowsFeet: 1, width: 1.05, jaw: 1.22, chin: 1.2, chinWide: 5, fat: .35, brow: 1.45, cheeks: 1.05, noseLength: 1.1, noseWidth: 1.22, noseTip: 1.16, noseBridge: 2, hook: .4, eyeOpen: .84, eyeSize: .98, mouthWidth: 1.1, smile: 1.1, neck: 1.2 },
    skin: { tone: "#94603c", lips: "#83483a", stubble: .5, scar: [[42, 106], [37, 92], [35, 80], [39, 70], [42, 50]] }, brows: { thick: 1.7, arch: .8, height: -.5, tilt: -.4, gap: { side: 1, at: .72, wide: .09 } }, lashes: { length: .35 },
    beard: { seed: 2, moustache: { length: 18, wide: 1.1, thick: 1.4, count: 30 }, beard: { cut: "full", length: 30, chin: 46, lift: .45, count: 124, thick: 5, wide: 7 } },
    hair: { seed: 6, top: 24, side: 17, nape: 15, fringe: 24, volume: [3.6, 2.4], mess: .6, wide: 7.5, count: 130, sweep: .2, strays: 5, line: { high: 3 } },
  },
  /** Raka, 26, sure of himself. */
  knight: {
    build: { height: 1.8, shoulders: 1.03 }, shape: { weight: .25, muscle: .7 }, tones: ["#0b0808", "#33241c"], eyes: "#3a2212",
    face: { width: .98, jaw: 1.1, chin: 1.18, chinWide: 3, cheeks: 1.05, brow: 1.15, noseLength: 1, noseBridge: 2, noseWidth: .9, noseTip: .9, eyeOpen: .95, eyeTilt: .45, mouthWidth: 1.1, smile: 1.9, joy: .3, upperLip: .9, lowerLip: 1.05, neck: 1.1 },
    skin: { tone: "#a87149", lips: "#8c4c42", stubble: .22 }, brows: { thick: 1.25, arch: 1.1, tilt: -.1, height: .6 }, lashes: { length: .45 },
    hair: { seed: 17, top: 66, side: 44, nape: 44, fringe: 76, sweep: .75, volume: [18, 8], mess: .9, wave: 1.4, count: 128 },
  },
  /** Ayunda, 28, calm and warm. */
  paladin: {
    build: { height: 1.74, shoulders: .91, hips: .95, legs: 1.02, arms: .98, head: .98 }, shape: { woman: 1, weight: .12, muscle: .5 }, tones: ["#0a0807", "#2a1f1a"], eyes: "#33200f",
    face: { width: .95, jaw: .74, chin: .84, chinDrop: -2.5, cheeks: 1, fat: .5, brow: .12, forehead: 1, noseLength: .84, noseWidth: .74, noseTip: .8, noseOut: -3, noseBridge: -.6, nostril: .84, eyeSize: 1.09, eyeWide: 1.03, eyeTilt: .55, eyeCrease: .9, lashes: 1, mouthWidth: .9, upperLip: 1.3, lowerLip: 1.3, smile: 1, neck: .82, throat: 0, ears: .86 },
    skin: { tone: "#925d3b", lips: "#8e413b", blush: 1.1 }, brows: { thick: .85, height: 1.5, arch: 1.15, tilt: -.4 }, lashes: { length: 1 },
    hair: { style: "drawn", seed: 4, part: 16, volume: 1.45, mess: .55, even: .5, wisps: 4, wisp: 27, full: .42, lie: 1, strays: 12, down: 34, soft: 5, line: { rough: 4.4 }, count: 24, tresses: 34, wide: 7.2 }, bones: braidBones,
  },
  /** Laras, 24, slim and wide awake. */
  ranger: {
    build: { height: 1.66, shoulders: .9, hips: .97, legs: 1.02, arms: .98 }, shape: { woman: 1, weight: .12, muscle: .4 }, tones: ["#1c100a", "#5c3a22"], eyes: "#4a2c14",
    face: { width: .91, jaw: .7, chin: .94, chinDrop: 0, cheeks: 1.25, fat: .12, brow: .3, noseLength: .92, noseWidth: .72, noseTip: .74, noseBridge: .8, noseOut: -2.5, nostril: .85, eyeSize: 1.05, eyeWide: 1.08, eyeTilt: 1.2, eyePeak: .5, lashes: 1, mouthWidth: .94, upperLip: 1.2, lowerLip: 1.25, smile: .9, neck: .8, throat: 0, ears: .92 },
    skin: { tone: "#b07a50", lips: "#9c5044", freckles: .4 }, brows: { thick: .75, height: 2, arch: 1.25, tilt: -.5 }, lashes: { length: .95 },
    hair: { style: "drawn", seed: 15, part: -12, volume: 1.4, mess: .7, wisps: 4, wisp: 128, strays: 20, bun: { size: 19, away: 9, turns: 6 } },
  },
  /** Damar, 34, slender, always about to tell a story. */
  bard: {
    build: { height: 1.76, shoulders: .93, hips: .96, legs: 1.02 }, shape: { weight: .08, muscle: .25, taper: 1, hands: "elegant" }, tones: ["#120c0a", "#3f2c20"], eyes: "#432a15",
    face: { age: .15, joy: .2, width: .93, jaw: .86, chin: 1, chinDrop: 3, cheeks: 1, fat: -.2, brow: .8, noseLength: 1.12, noseWidth: .84, noseBridge: 2.6, noseTip: .84, noseOut: 1, eyeOpen: .88, eyeHood: .35, eyeSize: 1.02, mouthWidth: .98, upperLip: .85, smile: 1.35, neck: .92 },
    skin: { tone: "#aa7650", lips: "#8f5145", stubble: .3 }, brows: { thick: .95, arch: 1.4, height: 1.8 }, lashes: { length: .5 },
    beard: { seed: 9, moustache: { length: 16, wide: 1.06, curl: .8, count: 26, droop: .1 }, beard: { cut: "chin", length: 13, chin: 20, lift: .42, count: 30, thick: 3, wide: 5 } },
    hair: { style: "long", seed: 9, bones: false, room: 15, part: 14, front: 88, back: 122, open: 1.33, before: [1.56, 1.56], volume: 9, arch: 6, wave: 8, bend: 19, grows: [90, 210], drift: [0, .25, -.35], thin: 40, count: 26, wide: 13, strays: 4, wisps: 0 },
  },
  /** Bima, 13, all ears. */
  squire: {
    build: { height: 1.48, shoulders: .93, hips: .94, head: 1.1 }, shape: { young: 1, weight: .1, muscle: .2 }, tones: ["#080606", "#241a15"], eyes: "#34200f",
    face: { width: .98, jaw: .82, chin: .64, chinDrop: -7.5, cheeks: .6, fat: 1, brow: 0, forehead: 4.5, crown: 4, muzzle: -.8, noseLength: .74, noseWidth: .92, noseTip: .84, noseOut: -6.5, noseBridge: -3, nostril: .56, eyeSize: 1.23, eyeOpen: 1, eyeCrease: .7, mouthWidth: .84, upperLip: 1.1, lowerLip: 1.1, smile: 1.45, neck: .72, throat: 0, ears: 1.08 },
    skin: { tone: "#9d6841", lips: "#8f5145", blush: 1.25 }, brows: { thick: .75, arch: .9, height: 3, tilt: -.6 }, lashes: { length: .65 },
    hair: { seed: 14, sweep: 0, top: 104, side: 84, nape: 66, fringe: 108, volume: [14, 11], mess: .14, cut: bowl(), over: true, count: 128 },
  },
  /** Pak Banyu, 65, sun and salt water. */
  angler: {
    build: { height: 1.69, shoulders: 1, hips: 1.02 }, shape: { old: .5, weight: .45, muscle: .4, hands: "coarse" }, tones: ["#8d8a86", "#e4e0da"], eyes: "#2e2016",
    face: { age: .9, joy: .5, bags: 1, width: 1.05, jaw: 1.04, fat: .3, cheeks: 1.1, brow: 1.1, noseLength: 1.02, noseWidth: 1.38, noseTip: 1.28, noseBridge: .2, chin: .9, chinWide: 2, eyeOpen: .78, mouthWidth: 1.06, smile: 1.15, neck: 1, ears: 1.12 },
    skin: { tone: "#87502f", lips: "#77473a", stubble: .1, spots: .5 }, brows: { thick: 1.4, arch: .9, height: .5, tilt: -.5 }, lashes: { length: .3 },
    beard: { seed: 4, moustache: { length: 22, wide: 1.1, thick: 1.5, count: 30, droop: .7 } },
    hair: { seed: 4, bald: 1, top: 30, side: 32, nape: 28, volume: [5, 4], mess: .7, sweep: 0 },
  },
  /** Bu Sari, 45, warm and round. */
  cook: {
    build: { height: 1.58, shoulders: .95, hips: 1.05 }, shape: { woman: 1, weight: .8, muscle: .2 }, tones: ["#0d0a09", "#2c211b"], eyes: "#301d11",
    face: { age: .26, joy: .9, width: 1.08, jaw: .93, fat: 1.7, cheeks: .8, brow: .08, forehead: 1, noseLength: .8, noseWidth: 1, noseTip: .92, noseBridge: -2, noseOut: -4, nostril: .78, chin: .68, chinDrop: -4, eyeSize: 1.09, eyeOpen: .9, eyeTilt: .25, eyeCrease: .8, lashes: .9, mouthWidth: .98, upperLip: 1.3, lowerLip: 1.35, smile: 1.7, neck: .92, throat: 0, ears: .95 },
    skin: { tone: "#a5714b", lips: "#964c43", blush: 1.3 }, brows: { thick: .65, arch: 1.25, height: 2.4, tilt: -.7 }, lashes: { length: .85 },
  },
};

const styles = { short: shortHair, drawn: drawnHair, long: driftHair };
/** The spring bones somebody's hair hangs on. They belong into `extras` of createFigure: [...hairBones("wraith"), ...]. */
export const hairBones = (name) => people[name]?.bones ?? [];
/** Height and proportions of somebody, for `build` of createFigure. */
export const buildOf = (name) => people[name]?.build ?? {};

/** Scalp and beard shadow: the dark tone, for grey hair somewhat lighter, or its partings would look like holes. */
const between = ([dark, light]) => { const part = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16), grey = part(dark, 0) > 60 ? .45 : 0; return `#${[0, 1, 2].map((i) => Math.round(mix(part(dark, i), part(light, i), grey)).toString(16).padStart(2, "0")).join("")}`; };
/** What somebody wears, and the trunk below, as one distance field in the figure's own metres, for hair that lies on it. */
const overAll = (figure, body, garments) => {
  const fields = garments.flat(3).filter(Boolean).map((one) => (typeof one === "function" ? figure.inTrunk(one) : one.shape?.outer ? figure.inTrunk((x, y, z) => Math.max(one.shape.outer(x, y, z), one.shape.cut?.(x, y, z) ?? -1)) : one.field));
  return (x, y, z) => { let d = body.torso(x, y, z); for (const field of fields) d = Math.min(d, field(x, y, z)); return d; };
};

/**
 * Gives a figure its person: head, bare skin, eyes, lashes, brows, hair and beard in one go.
 *   const figure = createFigure({ name: "witch", build: buildOf("witch"), extras: [...hairBones("witch"), ...] });
 *   const { body, room, skin, hang } = faceOf(figure, "witch");
 *   figure.wear(skin(), gown(room), ...);
 * Options change single numbers of the person: `shape` for sculptBody, `face`, `skin`, `brows`, `lashes`, `hair`
 * (`false` for none, under a hood or hijab), `beard` (`false` for none), `under` see shortHair. `skin({ arms: false })` leaves the bare forearms and
 * hands away for somebody in gloves. Long hair and a tail fall over the bare back unless you say what is worn there,
 * before skin() and before a hat: `hang(cape, coat)`, layers or distance fields like room.torso.
 */
export function faceOf(figure, name, { shape = {}, face = {}, skin = {}, brows = {}, lashes = {}, hair = {}, beard: shaved = {}, under = null } = {}) {
  const person = people[name]; if (!person) throw new Error(`Nobody is called ${name}`);
  figure.look.hair ??= person.tones; figure.look.eyes ??= person.eyes;
  const browLook = { ...person.brows, ...brows };
  const body = sculptBody(figure, { ...person.shape, ...shape }, { ...person.face, ...face, browThick: browLook.thick * .92, browArch: browLook.arch, browHeight: browLook.height ?? 0, browTilt: browLook.tilt ?? 0 }), room = dressingRoom(figure, body);
  const grown = person.hair && hair !== false ? { ...person.hair, ...hair, under } : null, { style = "short", ...look } = grown ?? {};
  // What falls down the back waits until it is known what is worn there.
  const falls = style === "long", tailed = Boolean(person.tail && grown && figure.order.includes("tail1")); let scalp = grown && !falls ? styles[style](figure, body, look) : undefined, hung = !grown || !(falls || tailed);
  const hang = (...garments) => {
    if (hung) return; hung = true; const over = overAll(figure, body, garments);
    if (falls) scalp = styles[style](figure, body, { ...look, over });
    if (tailed) tail(figure, body, { ...person.tail, over });
  };
  const beard = person.beard && shaved !== false ? facialHair(figure, body, room, { ...person.beard, ...shaved }) : undefined;
  const wear = ({ arms = true } = {}) => {
    hang(); eyebrows(figure, body, browLook);
    figure.models.push(eyeLayer(figure, body), lashLayer(figure, body, { ...person.lashes, ...lashes }));
    return skinLayers(figure, body, { hair: between(person.tones), brows: .5, ...person.skin, ...skin, scalp, beard }).filter((layer) => arms || layer.name !== "arms").map((layer) => ({ weigh: room.weigh, ...layer }));
  };
  return { person, body, room, scalp, skin: wear, hang };
}
