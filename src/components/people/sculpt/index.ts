import * as THREE from "three";
import { createMotion, type Motion } from "../motion";
import { resolveStyle } from "../motion/style";
import { createSkeleton, type PersonSkeleton } from "../skeleton";
import { followJoints, giveHands } from "./joints";
import { createClayMaterials } from "./material";
import { fetchSculpt, unfoldSculpt, type Parcel } from "./read";

/**
 * People sculpted as distance fields and baked offline by scripts/people/bake.mjs. This side only
 * unpacks: one skinned mesh in two draw calls and two textures per person, all of it disposable.
 */
export type Figure = {
  name: string;
  root: THREE.Group;
  person: PersonSkeleton;
  /** Moves the whole body, and whatever it holds. The recipe decided the style. */
  motion: Motion;
  /** Carved from one piece: nobody ever moves it. */
  still: boolean;
  /** How much of the body has appeared, from 0 to 1. It starts out complete. */
  appear(here: number): void;
  setNight(night: boolean): void;
  dispose(): void;
};

/** Lets the page draw a frame before the next bit of work. A hidden page draws none, so nobody waits for it for long. */
export const breathe = () => new Promise<void>((go) => { const late = setTimeout(go, 100); requestAnimationFrame(() => { clearTimeout(late); setTimeout(go); }); });

/**
 * Builds the shaders for somebody in this scene while the page goes on drawing. That includes the one for the
 * shadow, which three would only think of in the middle of the first frame. Everybody after the first finds them ready.
 */
async function buildShaders(renderer: THREE.WebGLRenderer, body: THREE.Mesh, scene: THREE.Scene, camera: THREE.Camera) {
  const shade = new (body instanceof THREE.SkinnedMesh ? THREE.SkinnedMesh : THREE.Mesh)(body.geometry, body.customDepthMaterial);
  // A shadow is drawn into a picture of its own, and three builds other shaders for that than for the screen.
  const old = renderer.getRenderTarget(), aside = new THREE.WebGLRenderTarget(1, 1), { fog } = scene;
  renderer.setRenderTarget(aside); scene.fog = null;
  const shaded = renderer.compileAsync(shade, camera, scene);
  renderer.setRenderTarget(old); scene.fog = fog;
  await Promise.all([shaded, renderer.compileAsync(body, camera, scene)]);
  aside.dispose();
}
export async function preparePerson(renderer: THREE.WebGLRenderer, { root }: Figure, scene: THREE.Scene, camera: THREE.Camera, pause = breathe) {
  await buildShaders(renderer, root.children.find((child): child is THREE.Mesh => child instanceof THREE.Mesh)!, scene, camera);
  // The first question to a new shader waits for the graphics card, so ask one per frame, and none that is still being built for somebody else.
  for (const program of [...renderer.info.programs!] as (THREE.WebGLProgram & { isReady: () => boolean })[]) if (!asked.has(program) && program.isReady()) { asked.add(program); await pause(); program.getUniforms(); }
}
const asked = new WeakSet<object>();
/**
 * Has the shaders everybody needs built with two stand-ins, one with bones and one without, before the world and the real bodies are there.
 * They stand on an empty stage with the lights of the world: fog, a sky, a sun that throws shadows, and so many `lamps`. Three lets go of a
 * shader nobody uses any more, so keep the stand-ins for as long as somebody may come.
 */
export function rehearse(renderer: THREE.WebGLRenderer, camera: THREE.Camera, lamps: number) {
  const stage = new THREE.Scene(), sun = new THREE.DirectionalLight();
  stage.fog = new THREE.Fog(0);
  sun.castShadow = true;
  stage.add(new THREE.HemisphereLight(), sun, ...Array.from({ length: lamps }, () => new THREE.PointLight()));
  const clays = [THREE.SkinnedMesh, THREE.Mesh].map((Body) => {
    const clay = createClayMaterials({ header: { surfaces: [], look: {} } }, renderer, new THREE.Vector3());
    const body = new Body(new THREE.PlaneGeometry(), clay.materials);
    body.customDepthMaterial = clay.shade;
    void buildShaders(renderer, body, stage, camera);
    return clay;
  });
  return () => clays.forEach((clay) => clay.dispose());
}

/** A statue answers to everything a person can be asked, and does nothing. */
const frozen = (): Motion => ({ style: resolveStyle(), footfall: 0, strain: 0, update() {}, settle() {}, grip: () => 0 });

/**
 * Downloads somebody ahead of time. `small` halves the pictures, which takes a quarter of the memory.
 * The ending is one of our own: a .bin is what download managers take away from the page and offer to save.
 */
export const fetchPerson = (name: string, small = false) => fetchSculpt(`/people/${name}.clay`, small);

/** `name` is a file in public/people, without its ending. The work is cut into pieces of a few milliseconds, and `pause` between them lets the page draw a frame, so the world never stops when somebody arrives. */
export async function createPerson(renderer: THREE.WebGLRenderer, name: string, { small = false, parcel = fetchPerson(name, small), pause = breathe }: { small?: boolean; parcel?: Promise<Parcel>; pause?: () => Promise<void> } = {}): Promise<Figure> {
  const packed = await parcel;
  await pause();
  const sculpt = await unfoldSculpt(packed, pause);
  const { header, geometry } = sculpt;
  await pause();
  const person = createSkeleton(header.build, header.extras);
  followJoints(person);
  const clay = createClayMaterials(sculpt, renderer, person.at.head.clone().add(new THREE.Vector3(0, .07, -.01).multiplyScalar(person.unit)));
  // Once the graphics card has it, the page need not keep six megabytes of pictures and half a megabyte of mesh as well.
  for (const picture of clay.pictures) { await pause(); renderer.initTexture(picture); (picture.image as ImageBitmap).close(); }
  for (const attribute of [...Object.values(geometry.attributes), geometry.index!]) (attribute as THREE.BufferAttribute).onUpload(function (this: { array: unknown }) { this.array = null; });
  await pause();
  if (header.look.ghost) {
    const [solid, hair] = geometry.groups; geometry.clearGroups();
    for (const first of [2, 0]) { geometry.addGroup(solid.start, solid.count, first); geometry.addGroup(hair.start, hair.count, first + 1); }
  }
  const mesh = header.still ? new THREE.Mesh(geometry, clay.materials) : new THREE.SkinnedMesh(geometry, clay.materials);
  mesh.name = name;
  mesh.customDepthMaterial = clay.shade;
  mesh.castShadow = !header.look.ghost;
  mesh.receiveShadow = true;
  // Generous and fixed, so nobody disappears at the edge of the view while a cape swings out.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.5);
  if (mesh instanceof THREE.SkinnedMesh) { mesh.boundingSphere = geometry.boundingSphere; mesh.bind(person.skeleton, new THREE.Matrix4()); }
  const root = new THREE.Group();
  root.name = name;
  root.add(mesh);
  clay.setNight(false);
  const motion = header.still ? frozen() : createMotion(person, header.style), { update } = motion;
  motion.update = (input) => { clay.tick(input.dt); update(input); };
  if (!header.still) { root.add(person.hips); giveHands(person, motion, root); }
  return {
    name, root, person, motion, still: !!header.still, appear: clay.appear, setNight: clay.setNight,
    dispose() {
      root.removeFromParent();
      geometry.dispose();
      person.skeleton.dispose();
      clay.dispose();
    },
  };
}
