import * as THREE from "three";
import { merge, type Toolkit } from "@/components/world-kit";

/** Half of the block's width and depth at its widest, and how much of every corner is cut off. */
const [wide, deep] = [.6, .55];
const cut = .07;
/** The stone block from the steps up to where the statue stands: how far it stands back, and how high. */
const outline = [[0, .32], [0, .425], [.022, .44], [.05, .455], [.07, .49], [.094, .5], [.1, .775], [.082, .79], [.05, .81], [.034, .84], [.012, .85], [0, .864], [0, .966], [.024, .99]];

/** A name cut into bronze, and polished by everybody who touched it. */
function createName(text: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#4a3a24";
  c.fillRect(0, 0, 512, 160);
  c.strokeStyle = "#8d7040";
  c.lineWidth = 6;
  c.strokeRect(13, 13, 486, 134);
  c.font = "700 84px Georgia, 'Times New Roman', serif";
  c.textBaseline = "middle";
  const gap = 9;
  const long = [...text].reduce((sum, letter) => sum + c.measureText(letter).width + gap, -gap);
  for (const [color, shift] of [["#1f1710", -3], ["#f3d796", 2], ["#cda455", 0]] as const) {
    c.fillStyle = color;
    let x = 256 - long / 2;
    for (const letter of text) { c.fillText(letter, x + shift, 84 + shift); x += c.measureText(letter).width + gap; }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** What the statue stands on: two steps, a carved block and a plate with his name. Returns the plate's picture, which has to be disposed. */
export function createPlinth({ mesh, material }: Pick<Toolkit, "mesh" | "material">, parent: THREE.Object3D, tones: Record<"stone" | "pale", THREE.Material>) {
  const position: number[] = [];
  const corners = ([back]: number[]) => {
    const [w, d] = [wide - back, deep - back];
    return [[w - cut, d], [w, d - cut], [w, cut - d], [w - cut, -d], [cut - w, -d], [-w, cut - d], [-w, d - cut], [cut - w, d]];
  };
  for (let i = 1; i < outline.length; i++) {
    const [below, above] = [outline[i - 1], outline[i]];
    const [low, high] = [corners(below), corners(above)];
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8;
      const [a, b, c, d] = [[low[j], below], [low[k], below], [high[k], above], [high[j], above]].map(([[x, z], [, y]]) => [x, y, z]);
      position.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const top = corners(outline.at(-1)!);
  for (let j = 1; j < 7; j++) for (const [x, z] of [top[0], top[j], top[j + 1]]) position.push(x, outline.at(-1)![1], z);
  const block = new THREE.BufferGeometry();
  block.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  block.computeVertexNormals();

  mesh(new THREE.CylinderGeometry(1.62, 1.7, .05, 8), tones.stone, 0, .125, 0, parent);
  mesh(new THREE.CylinderGeometry(1.7, 1.74, .15, 8), tones.stone, 0, .03, 0, parent);
  mesh(new THREE.CylinderGeometry(1.22, 1.28, .04, 8), tones.pale, 0, .32, 0, parent);
  mesh(new THREE.CylinderGeometry(1.28, 1.34, .16, 8), tones.pale, 0, .22, 0, parent);
  mesh(block, tones.pale, 0, 0, 0, parent);
  const moss = [[.74, .33, .5, .16], [.93, .33, .28, .09], [-.98, .33, -.1, .13], [-1.36, .14, .42, .17], [-1.2, .14, .7, .1], [.4, .33, -.86, .15], [1.42, .14, -.3, .14], [-.5, .43, .5, .075], [.56, .985, -.42, .07], [.45, .99, -.49, .05]];
  mesh(merge(moss.map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 1).scale(1, .42, 1).translate(x, y, z))), material("#5d7a45"), 0, 0, 0, parent).castShadow = false;

  const bronze = material("#6b5330", .45);
  const face = deep - .092;
  mesh(new THREE.BoxGeometry(.62, .21, .024), bronze, 0, .635, face, parent);
  for (const x of [-1, 1]) for (const y of [-1, 1]) mesh(new THREE.SphereGeometry(.013, 8, 6), bronze, x * .285, .635 + y * .08, face + .012, parent);
  const plate = material("#ffffff", .42);
  plate.map = createName("WILDAN");
  const name = mesh(new THREE.PlaneGeometry(.55, .172), plate, 0, .635, face + .0135, parent);
  name.castShadow = false;
  return { name, texture: plate.map };
}
