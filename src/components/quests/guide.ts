import * as THREE from "three";
import { setGuide } from "@/components/quest-store";
import { turnTo } from "@/components/world-kit";
import { approach, flat, smooth, type StoryStage } from "@/components/quests/stage";

const ring = 1;
/** Closer than this the goal speaks for itself. */
const arrived = 2;
/** The camera has to see the chevron at least this steeply, or it shrinks to a line. */
const readable = .72;

/** Two rounded arms that meet in a tip at +z, lying flat. */
function chevron() {
  const [half, back, thick] = [.31, .27, .15];
  const shape = new THREE.Shape();
  shape.moveTo(0, .12);
  shape.lineTo(half, .12 - back);
  shape.lineTo(half, .12 - back - thick);
  shape.lineTo(0, .12 - thick * 1.05);
  shape.lineTo(-half, .12 - back - thick);
  shape.lineTo(-half, .12 - back);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: .035, bevelEnabled: true, bevelThickness: .028, bevelSize: .032, bevelSegments: 4, curveSegments: 6 }).rotateX(Math.PI / 2).translate(0, .02, 0);
}

/**
 * The small golden chevron near the ground that circles the visitor and points to what comes next.
 * `through` is how much tall grass it has to show through, in units toward the lens.
 */
export function createGuide({ kit, life, camera, visitor, own, shine, still, touch }: StoryStage, through: number) {
  // Drawn after the world and before the visitor (see visitor.ts): grass never covers it, his legs do.
  const early = { blending: THREE.CustomBlending, depthWrite: false, fog: false };
  const gold = own(new THREE.MeshStandardMaterial({ color: "#ffc63f", emissive: "#d98a12", emissiveIntensity: .8, roughness: .35, ...early }));
  const rim = own(new THREE.MeshBasicMaterial({ color: "#4a2a08", side: THREE.BackSide, ...early }));
  // Behind the visitor a faint trace of it remains.
  const ghost = own(new THREE.MeshBasicMaterial({ color: "#ffcf5c", transparent: true, opacity: .3, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false }));
  for (const material of [gold, rim]) material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <begin_vertex>", material === rim ? "vec3 transformed = position + normal * .028;" : "#include <begin_vertex>")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 nearer = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + ${through.toFixed(2)}, 1.0); gl_Position.z = nearer.z / nearer.w * gl_Position.w;`);
  };
  const geometry = chevron();
  const root = new THREE.Group();
  root.visible = false;
  const parts = [rim, gold, ghost].map((material, order) => {
    const part = new THREE.Mesh(geometry, material);
    part.renderOrder = 1 + order * .1;
    root.add(part);
    return part;
  });
  const [,, trace] = parts;
  trace.renderOrder = 5;
  kit.scene.add(root);
  const glow = shine("pool", "#ffb63a", 1.5);
  // Like the chevron itself, it lies on the grass as well.
  glow.material.transparent = true;
  glow.renderOrder = 1;
  const face = new THREE.Vector3();
  const along = new THREE.Vector3();
  const side = new THREE.Vector3();
  const stand = new THREE.Matrix4();
  let shown = 0;
  let way = 0;
  let room = ring;

  /** How far ahead of the visitor there is room for it: whoever stands there does not get it stuck in his shins. */
  function clearance(player: THREE.Vector3) {
    let free = ring;
    for (const { root: { position } } of life.residents) {
      const [x, z] = [position.x - player.x, position.z - player.z];
      const ahead = x * Math.sin(way) + z * Math.cos(way);
      if (ahead > 0 && Math.abs(x * Math.cos(way) - z * Math.sin(way)) < .5) free = Math.min(free, ahead - .55);
    }
    return Math.max(.42, free);
  }

  return {
    update(goal: THREE.Vector3 | null, time: number, dt: number) {
      const player = visitor.position;
      const distance = goal ? flat(goal, player) : 0;
      const wanted = !!goal && distance > arrived;
      // One running step is about one unit.
      setGuide(wanted ? Math.round(distance) : null);
      const before = shown;
      shown = still() ? Number(wanted) : approach(shown, Number(wanted), dt * 5);
      if (still() && shown !== before) touch();
      root.visible = shown > 0;
      glow.setPower(.42 * smooth(shown));
      if (!root.visible) return;
      if (wanted) {
        const next = Math.atan2(goal!.x - player.x, goal!.z - player.z);
        if (still() && next !== way) touch();
        way = before < .1 || still() ? next : turnTo(way, next, Math.min(1, dt * 9));
      }
      const beat = still() ? 0 : Math.max(0, Math.sin(time * 4.2));
      const free = clearance(player);
      room = still() ? free : room + (free - room) * Math.min(1, dt * 8);
      const reach = room + beat * .09;
      root.position.set(player.x + Math.sin(way) * reach, .17, player.z + Math.cos(way) * reach);
      glow.position.set(root.position.x, .06, root.position.z);
      // Lean the plane it lies in toward the lens, by as much as a low camera needs.
      face.subVectors(camera.position, player);
      const lean = Math.max(0, readable - Math.atan2(face.y, Math.hypot(face.x, face.z)));
      const toward = Math.atan2(face.x, face.z);
      // Only the visitor himself lets it shine through, not a horse or a tent that stands before both.
      trace.visible = Math.cos(way - toward) < 0 && Math.abs(Math.sin(way - toward)) * reach < .6;
      face.set(Math.sin(toward) * Math.sin(lean), Math.cos(lean), Math.cos(toward) * Math.sin(lean));
      along.set(Math.sin(way), 0, Math.cos(way));
      along.addScaledVector(face, -along.dot(face)).normalize();
      side.crossVectors(face, along);
      root.quaternion.setFromRotationMatrix(stand.makeBasis(side, face, along));
      root.scale.setScalar(smooth(shown) * (1 + beat * .06) || .001);
    },
  };
}
