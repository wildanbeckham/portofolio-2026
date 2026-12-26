import * as THREE from "three";
import { join, loft, tint } from "@/components/quests/shapes";

/** What Pak Tulang's line brings up. Each lies on its side, about as long as a hand to an elbow. */

/** An old boot that has been down there for a while. */
export function boot() {
  const leather = "#7a5233";
  const dark = "#4b3221";
  const upper = loft([
    { at: [0, .43, -.1], w: .085, h: .1, color: dark }, { at: [0, .36, -.1], w: .083, h: .098, color: leather }, { at: [0, .25, -.095], w: .078, h: .09, color: leather },
    { at: [0, .15, -.075], w: .08, h: .095, color: leather }, { at: [0, .09, -.02], w: .082, h: .085, color: leather },
    { at: [0, .072, .06], w: .08, h: .06, color: leather }, { at: [0, .062, .14], w: .076, h: .052, color: leather }, { at: [0, .055, .2], w: .045, h: .035, color: dark },
  ], 14);
  const cuff = tint(new THREE.TorusGeometry(.088, .017, 7, 16).rotateX(Math.PI / 2).scale(1, 1, 1.14).translate(0, .425, -.1), dark);
  const sole = tint(new THREE.CapsuleGeometry(.078, .24, 5, 14).rotateX(Math.PI / 2).scale(1.06, .26, 1).translate(0, .018, .04), "#2b211b");
  const heel = tint(new THREE.CylinderGeometry(.074, .08, .05, 12).translate(0, -.006, -.105), "#2b211b");
  const laces = [0, 1, 2, 3].map((i) => tint(new THREE.CapsuleGeometry(.0085, .085, 3, 6).rotateZ(Math.PI / 2 + (i % 2 ? .3 : -.3)).translate(0, .155 + i * .052, .018 - i * .012), "#d9c79a"));
  const weed = tint(new THREE.SphereGeometry(.05, 9, 6).scale(1.2, .5, 1).translate(.02, .125, .1), "#5f8f45");
  const frond = loft([{ at: [.03, .44, -.03], w: .018, h: .008, color: "#6fa04c" }, { at: [.09, .36, .02], w: .022, h: .008, color: "#5f8f45" }, { at: [.115, .22, .03], w: .018, h: .007, color: "#4d7a3a" }, { at: [.105, .1, .045], w: .004, h: .004, color: "#4d7a3a" }], 6);
  return join([upper, cuff, sole, heel, ...laces, weed, frond]);
}

/** A distant cousin: all bones, and rather surprised. Swims along +z. */
export function boneFish() {
  const bone = "#efe7cf";
  const shade = "#cfc3a2";
  const skull = loft([
    { at: [0, 0, .06], w: .03, h: .06, color: shade }, { at: [0, .006, .1], w: .055, h: .1, color: bone }, { at: [0, .004, .16], w: .062, h: .1, color: bone },
    { at: [0, -.006, .22], w: .046, h: .068, color: bone }, { at: [0, -.016, .27], w: .02, h: .026, color: shade },
  ], 14);
  const eyes = [-1, 1].flatMap((side) => [tint(new THREE.SphereGeometry(.026, 12, 9).translate(side * .05, .026, .175), "#1d2320"), tint(new THREE.SphereGeometry(.009, 8, 6).translate(side * .073, .034, .183), "#9ff0c4")]);
  const jaw = tint(new THREE.TorusGeometry(.05, .009, 6, 14, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI).translate(0, -.045, .2), shade);
  const spine = Array.from({ length: 9 }, (_, i) => tint(new THREE.SphereGeometry(.019 - i * .001, 8, 6).scale(1, 1, 1.25).translate(0, -.002, .055 - i * .042), i % 2 ? shade : bone));
  const ribs = Array.from({ length: 7 }, (_, i) => {
    const size = [.075, .092, .095, .087, .073, .055, .036][i];
    return tint(new THREE.TorusGeometry(size, .0075, 5, 14, Math.PI * 1.5).rotateZ(-Math.PI * .25 + Math.PI / 2).rotateY(Math.PI / 2 - .28).scale(.72, 1.08, 1).translate(0, 0, .03 - i * .042), bone);
  });
  const tail = [1, -1].flatMap((side) => [0, 1, 2].map((ray) => tint(new THREE.CapsuleGeometry(.0085, .1 + ray * .025, 3, 6).rotateX(Math.PI / 2 - side * (.28 + ray * .3)).translate(0, side * (.02 + ray * .024), -.375 - .03 * (2 - ray) * .3), ray === 2 ? bone : shade)));
  return join([skull, ...eyes, jaw, ...spine, ...ribs, ...tail]);
}

/** The letter inside the bottle, tied with a ribbon. Both stand upright along y. */
export function letter() {
  return join([
    tint(new THREE.CylinderGeometry(.034, .034, .17, 14).translate(0, .125, 0), "#f4e7c4"),
    tint(new THREE.TorusGeometry(.035, .006, 6, 16).rotateX(Math.PI / 2).translate(0, .125, 0), "#b23a2e"),
    tint(new THREE.CylinderGeometry(.03, .026, .062, 12).translate(0, .43, 0), "#a9784a"),
    tint(new THREE.SphereGeometry(.03, 10, 7).scale(1, .6, .5).translate(.036, .125, .012), "#b23a2e"),
  ]);
}
export function bottle() {
  const outline = [[0, .012], [.05, 0], [.082, .012], [.088, .05], [.087, .22], [.075, .275], [.043, .325], [.034, .36], [.034, .405], [.043, .41], [.043, .428], [.033, .432], [.026, .42]];
  return new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), 20);
}

/** A cork float: white belly, red cap and a thin tip that catches the light. Rests with y=0 at the waterline. */
export function bobber() {
  const outline = [[0, -.15], [.012, -.148], [.014, -.1], [.05, -.075], [.083, -.03], [.092, .012], [.083, .05], [.05, .09], [.02, .108], [.012, .12], [.011, .27], [.02, .28], [.024, .3], [.018, .322], [0, .33]];
  const geometry = new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), 18);
  const { position } = geometry.attributes;
  const colors = [["#f6f0dd", .012], ["#d8402c", .13], ["#f6f0dd", .265], ["#ffb340", 1]] as const;
  const tone = new THREE.Color();
  const color = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) tone.set(colors.find(([, top]) => position.getY(i) <= top)![0]).toArray(color, i * 3);
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geometry.computeVertexNormals();
  return geometry;
}
