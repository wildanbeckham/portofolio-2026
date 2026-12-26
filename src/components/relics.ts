import * as THREE from "three";
import { join, loft, tint, type Slice } from "@/components/quests/shapes";
import { seeded } from "@/components/world-kit";

/** How far before its sword a shield stands on the ground, and how high up it touches the blade. */
const before = .25;
const touching = .5;
/** How far a shield leans back to rest on a sword that leans itself. */
export const leaning = (sword: number) => Math.atan((before - touching * Math.tan(sword)) / touching);
/** Where that shield stands, seen from the foot of the sword. */
export const shieldAt = (turn: number, scale: number) => ({ x: Math.sin(turn) * before * scale, z: Math.cos(turn) * before * scale });

/** Flat faces between rows of points, each with a color of its own. */
function plates(rows: THREE.Vector3[][], color: (at: THREE.Vector3, row: number, column: number) => THREE.Color) {
  const position: number[] = [];
  const colors: number[] = [];
  const middle = new THREE.Vector3();
  for (let i = 1; i < rows.length; i++) for (let j = 1; j < rows[i].length; j++) {
    const [a, b, c, d] = [rows[i - 1][j - 1], rows[i][j - 1], rows[i][j], rows[i - 1][j]];
    const tone = color(middle.copy(a).add(c).multiplyScalar(.5), i - 1, j - 1);
    for (const point of [a, b, c, a, c, d]) { position.push(...point.toArray()); colors.push(tone.r, tone.g, tone.b); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** A sword left standing since the battle, point down. Rust climbs up from the ground. */
export function oldSword() {
  const random = seeded(311);
  const [steel, rust] = [new THREE.Color("#a3abaa"), new THREE.Color("#6f4327")];
  const tone = new THREE.Color();
  const rows = Array.from({ length: 12 }, (_, i) => {
    const y = -.08 + i / 11 * .97;
    const wide = .027 + y * .009;
    const [left, right] = [wide * (1 - random() * .16), wide * (1 - random() * .16)];
    // Two edges, and on either side a groove between two ridges.
    return [[-left, 0], [-.012, .009], [0, .004], [.012, .009], [right, 0], [.012, -.009], [0, -.004], [-.012, -.009], [-left, 0]].map(([x, z]) => new THREE.Vector3(x, y, z));
  });
  const blade = plates(rows, ({ y }) => tone.copy(steel).multiplyScalar(.82 + random() * .3).lerp(rust, THREE.MathUtils.clamp(.8 - y * 1.25 + (random() - .5) * .5, 0, .85)));
  const brass = "#8d6f39";
  const guard = loft([[-.16, .872, .013, .026], [-.135, .882, .01, .015], [-.05, .897, .012, .014], [0, .9, .019, .02], [.05, .897, .012, .014], [.135, .882, .01, .015], [.16, .872, .013, .026]].map(([x, y, w, h]): Slice => ({ at: [x, y, 0], w, h, color: brass })), 8, 2);
  const grip = loft(Array.from({ length: 13 }, (_, i): Slice => ({ at: [0, .912 + i * .0155, 0], w: i % 2 ? .0178 : .0148, h: i % 2 ? .0145 : .0118, color: i % 2 ? "#4d3324" : "#2c1c14" })), 8, 1);
  const wheel = new THREE.LatheGeometry([[0, .017], [.017, .017], [.02, .012], [.031, .01], [.037, .004], [.037, -.004], [.031, -.01], [.02, -.012], [.017, -.017], [0, -.017]].map(([x, y]) => new THREE.Vector2(x, y)), 16).rotateX(Math.PI / 2).translate(0, 1.128, 0);
  return join([blade, guard, grip, tint(wheel, brass)]);
}

/** The painted shield of a knight, standing on its point. Its colors have seen many summers. */
export function oldShield() {
  const random = seeded(907);
  const [high, wide] = [.66, .245];
  const half = (down: number) => wide * (down < .3 ? 1 : (1 - ((down - .3) / .7) ** 2.1) ** .8);
  const point = (across: number, down: number, back = 0) => { const x = across * half(down); return new THREE.Vector3(x, high * (1 - down) - .05, -x * x * .95 - back); };
  const [columns, rows] = [8, 12];
  const sheet = (back: number) => Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: columns + 1 }, (_, j) => point(j / columns * 2 - 1, i / rows, back)));
  const [red, cream, bare] = ["#7f2d25", "#c4b48c", "#5d4630"].map((color) => new THREE.Color(color));
  const tone = new THREE.Color();
  // Quartered in two colors that have lost their shine.
  const front = plates(sheet(0), (_, row, column) => tone.copy(column < columns / 2 === row < rows * .42 ? red : cream).lerp(bare, random() * .16).multiplyScalar(.93 + random() * .08));
  const behind = plates(sheet(.014), (_, row, column) => tone.copy(bare).multiplyScalar(.7 + ((column * 7 + row) % 3) * .12));
  const outline = [...Array.from({ length: 5 }, (_, i) => point(i / 2 - 1, 0, .007)), ...Array.from({ length: 11 }, (_, i) => point(1, (i + 1) / 12, .007)), point(0, 1, .007), ...Array.from({ length: 11 }, (_, i) => point(-1, (11 - i) / 12, .007))];
  const rim = tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline, true, "catmullrom", .15), 60, .0125, 6, true), "#6f726c");
  const rivets = [[-.55, .12], [.55, .12], [0, .42], [-.4, .62], [.4, .62]].map(([across, down]) => tint(new THREE.SphereGeometry(.013, 8, 6).translate(...point(across, down, -.002).toArray()), "#8d8f88"));
  return join([front, behind, rim, ...rivets]).rotateZ(.09);
}
