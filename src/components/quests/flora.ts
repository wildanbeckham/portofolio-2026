import * as THREE from "three";
import { join, loft, tint } from "@/components/quests/shapes";

/**
 * Flowers built petal by petal. A blossom sits at the origin and opens upward, about .4 wide,
 * so the same shapes can stand in the field, fill a bouquet and be woven into the wreath.
 */
/** How finely a petal is cut: `fine` for a flower to look at, `coarse` where hundreds of petals lie close together. */
type Detail = { rows: number; columns: number };
const fine: Detail = { rows: 6, columns: 4 };
const coarse: Detail = { rows: 3, columns: 2 };
type Petal = Partial<Detail> & { length: number; width: number; rise: number; curl: number; cup: number; blunt?: number; throat: string; tip: string };
type Whorl = Petal & { count: number; turn?: number; y?: number };

/** A curved sheet that starts at the heart, rises by `rise` radians and bends outward by `curl`. */
function petal({ length, width, rise, curl, cup, blunt = 1, throat, tip, rows = fine.rows, columns = fine.columns }: Petal) {
  const geometry = new THREE.PlaneGeometry(1, 1, columns, rows);
  const { position } = geometry.attributes;
  const [inner, outer, tone] = [new THREE.Color(throat), new THREE.Color(tip), new THREE.Color()];
  const colors = new Float32Array(position.count * 3);
  const spine = [{ out: .012, up: 0 }];
  for (let row = 1; row <= rows; row++) {
    const angle = rise - curl * (row / rows) ** 1.3;
    spine.push({ out: spine[row - 1].out + Math.cos(angle) * length / rows, up: spine[row - 1].up + Math.sin(angle) * length / rows });
  }
  for (let i = 0; i < position.count; i++) {
    const row = Math.floor(i / (columns + 1));
    const t = row / rows;
    const across = (i % (columns + 1)) / columns * 2 - 1;
    // Narrow at the heart, widest past the middle, then rounded or pointed.
    const breadth = width * (Math.sin(Math.PI * Math.min(.985, t ** .72 * .93 + .035)) ** (.7 * blunt) * .97 + .03);
    position.setXYZ(i, across * breadth, spine[row].up + across * across * breadth * cup, spine[row].out - across * across * breadth * .12);
    tone.lerpColors(inner, outer, t ** .8).multiplyScalar(1 - Math.abs(across) * .06 + (across === 0 ? .05 : 0));
    tone.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
const whorl = ({ count, turn = 0, y = 0, ...shape }: Whorl) => Array.from({ length: count }, (_, i) => petal(shape).rotateY((i + turn) / count * Math.PI * 2).translate(0, y, 0));
const dome = ({ rows, columns }: Detail, radius: number, color: string, y = .02, squash = .6) => tint(new THREE.SphereGeometry(radius, columns * 3, rows + 2).scale(1, squash, 1).translate(0, y, 0), color, (_x, py) => .78 + (py - y + radius) * 2.4);
/** Fine threads with a bead of pollen on each. */
const stamens = ({ rows, columns }: Detail, count: number, spread: number, height: number, color: string) => Array.from({ length: count }, (_, i) => {
  const angle = i * 2.4;
  const reach = spread * (.45 + (i % 3) * .27);
  return tint(new THREE.SphereGeometry(.0095, columns + 2, rows > 3 ? 5 : 3).translate(Math.cos(angle) * reach, height * (.8 + (i % 2) * .25), Math.sin(angle) * reach), color);
});

/** One per found item: poppy, sunflower, star lily, blue anemone and peony. */
export const blossoms = [
  (cut = fine) => join([...whorl({ ...cut, count: 4, length: .2, width: .15, rise: 1.0, curl: .75, cup: .55, blunt: .7, throat: "#5a1210", tip: "#e8412f" }), ...whorl({ ...cut, count: 3, turn: .5, y: .012, length: .17, width: .13, rise: 1.2, curl: .7, cup: .6, blunt: .7, throat: "#4a0f10", tip: "#f2573e" }), dome(cut, .034, "#2d3a24", .05, .9), ...stamens(cut, 12, .07, .085, "#2a1a22")]),
  (cut = fine) => join([...whorl({ ...cut, count: 13, length: .19, width: .038, rise: .38, curl: .42, cup: .25, blunt: 1.2, throat: "#f08a10", tip: "#ffd238" }), ...whorl({ ...cut, count: 11, turn: .5, y: .014, length: .15, width: .034, rise: .62, curl: .4, cup: .25, blunt: 1.2, throat: "#ee7f0c", tip: "#ffc21f" }), dome(cut, .075, "#6a3d17", .022, .5), ...stamens(cut, 16, .058, .058, "#c9862a")]),
  (cut = fine) => join([...whorl({ ...cut, count: 3, length: .24, width: .062, rise: .82, curl: 1.25, cup: .3, blunt: 1.5, throat: "#dfe6a4", tip: "#fffaf0" }), ...whorl({ ...cut, count: 3, turn: .5, y: .008, length: .22, width: .07, rise: .95, curl: 1.2, cup: .3, blunt: 1.5, throat: "#f2d8d2", tip: "#ffffff" }), dome(cut, .018, "#b7c46a", .03, 1.6), ...stamens(cut, 6, .075, .135, "#d8761c")]),
  (cut = fine) => join([...whorl({ ...cut, count: 8, length: .185, width: .058, rise: .55, curl: .55, cup: .4, throat: "#dbe9ff", tip: "#2f74e0" }), ...whorl({ ...cut, count: 7, turn: .5, y: .012, length: .135, width: .05, rise: .9, curl: .5, cup: .4, throat: "#e8f1ff", tip: "#4a90f0" }), dome(cut, .04, "#22305e", .03, .8), ...stamens(cut, 14, .066, .062, "#f3e6a8")]),
  (cut = fine) => join([...whorl({ ...cut, count: 7, length: .18, width: .085, rise: .5, curl: .3, cup: .75, blunt: .8, throat: "#a33a9c", tip: "#e27fd0" }), ...whorl({ ...cut, count: 6, turn: .5, y: .02, length: .145, width: .08, rise: .95, curl: .15, cup: .9, blunt: .8, throat: "#8e2f92", tip: "#ee9adb" }), ...whorl({ ...cut, count: 5, turn: .2, y: .035, length: .1, width: .065, rise: 1.3, curl: -.3, cup: 1, blunt: .8, throat: "#7d2788", tip: "#f6b3e6" })]),
];
/** The light each blossom gives off while it waits. */
export const bloomTones = ["#ff5a45", "#ffc62e", "#fff3d6", "#5a9bff", "#ef8fdc"];

const leafTones = ["#3f7a35", "#6ea548"];
/** A pointed leaf that starts at the origin and arches along +z. */
function leaf(length: number, width: number, rise = .7) {
  return petal({ length, width, rise, curl: rise * 1.5, cup: .35, blunt: 1.6, throat: leafTones[0], tip: leafTones[1] });
}
/** A slightly bent stem with two leaves, from the ground up to `height`. */
export function stalk(height: number) {
  return join([
    loft([{ at: [0, 0, 0], w: .017, color: "#3c6c30" }, { at: [.02, height * .45, .012], w: .0145, color: "#4a8238" }, { at: [0, height, 0], w: .017, color: "#5d9843" }], 7),
    tint(new THREE.SphereGeometry(.032, 9, 6).scale(1, .8, 1).translate(0, height - .004, 0), "#5d9843"),
    leaf(height * .52, .042, 1.05).rotateY(.6).translate(.008, height * .16, 0),
    leaf(height * .44, .037, 1.0).rotateY(.6 + Math.PI * .9).translate(.018, height * .34, .01),
  ]);
}

const tight = (index: number, scale: number) => blossoms[index](coarse).scale(scale, scale, scale);

/** Where each flower sits in the hand: one in the middle, the rest leaning out around it. */
export const bouquetSeats = [[0, .36, 0, 0], [.115, .3, .05, .55], [-.105, .31, .06, .55], [.05, .3, -.11, .55], [-.06, .29, -.105, .55]] as const;
export function bouquetStem(slot: number) {
  const [x, y, z] = bouquetSeats[slot];
  return loft([{ at: [-x * .35, -.16, -z * .35], w: .008, color: "#3c6c30" }, { at: [x * .1, .05, z * .1], w: .008, color: "#4a8238" }, { at: [x, y, z], w: .009, color: "#5d9843" }], 6);
}
export function bouquetWrap() {
  // A sheet of paper turned into a cone, with a ribbon around the grip.
  const paper = new THREE.LatheGeometry([[.03, -.1], [.036, -.02], [.05, .06], [.095, .17], [.15, .245]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
  const { position } = paper.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const angle = Math.atan2(position.getZ(i), position.getX(i));
    const frill = Math.max(0, y) * .32 * Math.sin(angle * 5);
    position.setXYZ(i, position.getX(i) * (1 + frill), y + Math.max(0, y - .1) * .4 * Math.cos(angle * 5 + 1), position.getZ(i) * (1 + frill));
  }
  paper.computeVertexNormals();
  const bow = [-1, 1].map((side) => tint(new THREE.TorusGeometry(.026, .0085, 6, 12).scale(1.25, .8, 1).rotateZ(side * .5).translate(side * .034, .008, .046), "#b8352b"));
  return join([tint(paper, "#f3e8cd"), tint(new THREE.TorusGeometry(.039, .011, 7, 18).rotateX(Math.PI / 2), "#b8352b"), ...bow, ...[0, 1, 2, 3].map((i) => leaf(.17, .034, 1.15).rotateY(i * 1.57 + .8).translate(0, .16, 0))]);
}

/** The finished wreath, lying flat: twigs wound in moss, leaves on both sides and four flowers of every color. */
export function wreath(random: () => number) {
  const radius = .47;
  const around = (part: THREE.BufferGeometry, angle: number, off = 0, y = 0) => part.translate(0, y, radius + off).rotateY(angle);
  const twigs = [0, 1, 2].map((i) => {
    const path = new THREE.CatmullRomCurve3(Array.from({ length: 18 }, (_, k) => {
      const angle = k / 18 * Math.PI * 2;
      return new THREE.Vector3(Math.sin(angle) * (radius + Math.sin(angle * 5 + i * 2.1) * .028), .045 + Math.cos(angle * 5 + i * 2.1) * .028, Math.cos(angle) * (radius + Math.sin(angle * 5 + i * 2.1) * .028));
    }), true);
    return tint(new THREE.TubeGeometry(path, 72, .017, 6, true), i ? "#6b4d30" : "#7d5c3a");
  });
  const moss = Array.from({ length: 40 }, (_, i) => around(
    tint(new THREE.IcosahedronGeometry(.062 + random() * .022, 1).scale(1.5, .8, 1), i % 3 ? "#35602c" : "#477a37", (_x, y) => .8 + y * 4),
    i / 40 * Math.PI * 2, (random() - .5) * .05, .035,
  ));
  const leaves = Array.from({ length: 60 }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    // Leaves follow the ring, fanned to both sides.
    return around(leaf(.19 + random() * .07, .042, .35 + random() * .5).rotateY(Math.PI / 2 + side * (.75 + random() * .35)), i / 60 * Math.PI * 2, side * .025, .05);
  });
  const flowers = Array.from({ length: 20 }, (_, i) => {
    const big = i % 2 === 0;
    return around(tight(i * 2 % 5, big ? .82 : .6).rotateX((random() - .35) * .5).rotateY(random() * 6), i / 20 * Math.PI * 2 + (random() - .5) * .06, big ? .01 : (i % 4 === 1 ? .07 : -.065), .1);
  });
  return join([...twigs, ...moss, ...leaves, ...flowers]);
}
/** The colors of loose petals, for the bursts. */
export const petalTones = ["#e8412f", "#ffcf3a", "#fff6e6", "#4a8ef0", "#ea8bd6"];
