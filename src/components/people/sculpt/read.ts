import * as THREE from "three";
import type { MotionStyle } from "../motion";
import type { Build, ExtraBone } from "../skeleton";
import type { Ghost } from "./ghost";
import { layGrain, unpack, type MeshInfo } from "./unpack";

/** How a surface answers light. The names and numbers come from scripts/people/kit/figure.mjs. */
export type Surface = { name: string; kind: "skin" | "eye" | "hair" | "cloth" | "leather" | "metal" | "stone" | "wood" | "glow"; rough: number; metal: number; weave?: number; fibre?: [number, number]; strength?: number; open?: boolean; trim?: { color: string; wide: number; lace?: boolean; every?: number } };
/** Colours the shader mixes itself: the iris, and the darkest and lightest strand of hair. `shine` lets the eyes glow, 0 to 2. */
export type Look = { eyes?: string; hair?: [string, string]; shine?: number; ghost?: Ghost };
/** `still` marks a statue: baked in its pose, it needs no bones. `layers` says how many spots each layer has, in order: the game has no use for it, but it tells which garment a spot belongs to. */
type Header = MeshInfo & { name: string; build: Build; extras: ExtraBone[]; surfaces: Surface[]; look: Look; style?: Partial<MotionStyle>; still?: boolean; parts: number[]; layers?: [name: string, spots: number][] };
/** What comes out of a file: the mesh is still packed. `bump` is the normal map. `color` has the paint in its upper half and the light of the open sky in its lower half. */
export type Parcel = { header: Header; shape: Uint8Array; bump: ImageBitmap; color: ImageBitmap };
export type Sculpt = { header: Header; geometry: THREE.BufferGeometry; bump: ImageBitmap; color: ImageBitmap };

/** Hair needs a material of its own, so its triangles go to the end of the list. `hairy` says for each surface whether it is hair. */
function hairLast(index: Uint16Array, surface: Uint8Array, hairy: Uint8Array) {
  const sorted = new Uint16Array(index.length); let at = 0, solid = 0;
  for (let hair = 0; hair < 2; hair++) {
    for (let i = 0; i < index.length; i += 3) if (hairy[surface[index[i] * 4]] === hair) { sorted[at++] = index[i]; sorted[at++] = index[i + 1]; sorted[at++] = index[i + 2]; }
    if (!hair) solid = at;
  }
  return { index: sorted, solid };
}

/** Browsers without streams for this get the small unpacker that comes with three. */
async function gunzip(bytes: Uint8Array<ArrayBuffer>) {
  if (typeof DecompressionStream === "undefined") return (await import("three/addons/libs/fflate.module.js")).gunzipSync(bytes);
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

/** Tries twice. The second time gets past a line that hung or changed, and has the patience for a slow one. */
async function download(url: string, [seconds, ...more]: number[] = [10, 45]): Promise<ArrayBuffer> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(seconds * 1000) });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return await response.arrayBuffer();
  } catch (error) {
    if (!more.length) throw error;
    // With no line at all the second try would fail as fast as the first. A phone between two networks is back within seconds.
    if (!navigator.onLine) await new Promise((go) => { addEventListener("online", go, { once: true }); setTimeout(go, 20000); });
    await new Promise((go) => setTimeout(go, 800));
    return download(url, more);
  }
}

/**
 * Downloads one sculpt written by scripts/people/bake.mjs. Everything here happens beside the page, not in its way.
 * `small` halves the pictures while they are decoded: a quarter of the memory, for small screens and minor people.
 */
export async function fetchSculpt(url: string, small = false): Promise<Parcel> {
  const file = await download(url), start = 8 + new DataView(file).getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 8, start - 8))) as Header;
  let at = start;
  const [shape, bump, color] = header.parts.map((length) => new Uint8Array(file, (at += length) - length, length));
  const picture = async (bytes: Uint8Array<ArrayBuffer>) => {
    const plain = { premultiplyAlpha: "none", colorSpaceConversion: "none" } as const, whole = await createImageBitmap(new Blob([bytes], { type: "image/avif" }), plain);
    if (!small) return whole;
    const half = await createImageBitmap(whole, { ...plain, resizeWidth: whole.width / 2, resizeHeight: whole.height / 2, resizeQuality: "medium" });
    whole.close();
    return half;
  };
  const [bytes, bumpImage, colorImage] = await Promise.all([gunzip(shape), picture(bump), picture(color)]);
  return { header, shape: bytes, bump: bumpImage, color: colorImage };
}

/** Bytes as the real numbers they are in the shader. When it gets them as bytes, Windows builds the shader a second time, in the middle of the first drawing. */
const real = (bytes: Uint8Array) => new THREE.BufferAttribute(Float32Array.from(bytes), 4);

/** Unfolds the mesh: about ten milliseconds of work, a few times that for the first person. `pause` is where others may do theirs. */
export async function unfoldSculpt({ header, shape, bump, color }: Parcel, pause = async () => {}): Promise<Sculpt> {
  const mesh = unpack(header, shape), { position, normal, uv, skinIndex, skinWeight, surface } = mesh;
  await pause();
  layGrain(mesh);
  const geometry = new THREE.BufferGeometry(), { index, solid } = hairLast(mesh.index, surface, Uint8Array.from(header.surfaces, ({ kind }) => Number(kind === "hair")));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.addGroup(0, solid, 0);
  geometry.addGroup(solid, index.length - solid, 1);
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  if (!header.still) {
    geometry.setAttribute("skinIndex", real(skinIndex));
    geometry.setAttribute("skinWeight", new THREE.BufferAttribute(skinWeight, 4, true));
  }
  geometry.setAttribute("surface", real(surface));
  return { header, geometry, bump, color };
}
