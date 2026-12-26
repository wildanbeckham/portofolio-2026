import * as THREE from "three";
import { quests, type PersonId, type QuestId } from "@/data/quests";
import { questState } from "@/components/quest-store";
import type { Resident } from "@/components/world-kit";
import { approach, smooth, type StoryStage } from "@/components/quests/stage";

/** The signs above the givers' heads: a story to offer, or somebody waiting for the visitor to come back. */
export function createMarkers({ kit, camera, visitor, sign: makeSign, shine, still }: StoryStage, givers: { quest: QuestId; resident: Resident }[]) {
  const signs = givers.map(({ quest, resident }) => {
    const root = new THREE.Group();
    kit.scene.add(root);
    const news = makeSign("news");
    const back = makeSign("back");
    root.add(news, back);
    const halo = shine("halo", "#ffb63a", 1.9, 1.9, root);
    halo.position.y = .38;
    return { quest, resident, root, news, back, halo, size: 0, room: 1 };
  });
  /** Whether the picture shows something at a place right in front of the visitor. */
  function covers({ x, y, z }: THREE.Vector3) {
    const eye = camera.position;
    const [dx, dz] = [visitor.position.x - eye.x, visitor.position.z - eye.z];
    const share = ((x - eye.x) * dx + (z - eye.z) * dz) / (dx * dx + dz * dz);
    if (share < .1 || share > .97) return false;
    const aside = Math.abs((x - eye.x) * dz - (z - eye.z) * dx) / Math.hypot(dx, dz) / share;
    const high = eye.y + (y + .3 - eye.y) / share - visitor.position.y;
    return aside < .75 && high > -.4 && high < 2.4;
  }

  return {
    /** Extra room above a head that carries a sign, so bubbles float over it. */
    above: (id: PersonId) => signs.some(({ quest, size }) => quests[quest].giver === id && size > .1) ? .95 : 0,
    update(time: number, dt: number, hidden: boolean) {
      for (const sign of signs) {
        const { status } = questState(sign.quest);
        const wanted = !hidden && !sign.resident.awaited() && (status === "new" || status === "ready");
        // Shrink away completely before the other sign grows in its place.
        const swapping = wanted && sign.news.visible !== (status === "new");
        sign.size = still() ? Number(wanted) : approach(sign.size, Number(wanted && !swapping), dt * 4);
        if (still() || sign.size < .02) { sign.news.visible = status === "new"; sign.back.visible = !sign.news.visible; }
        sign.root.visible = sign.size > .01;
        if (!sign.root.visible) continue;
        const { x, y, z } = sign.resident.root.position;
        sign.root.position.set(x, y + sign.resident.top + .24 + (still() ? 0 : Math.sin(time * 2.4 + x) * .06), z);
        sign.root.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z) + (still() ? 0 : Math.sin(time * 1.3) * .3);
        sign.room = still() ? 1 : approach(sign.room, covers(sign.root.position) ? .45 : 1, dt * 3);
        // Close to the lens it need not be as large to be seen.
        const far = THREE.MathUtils.clamp(camera.position.distanceTo(sign.root.position) / 20, .62, 1.15);
        const grown = smooth(sign.size) * (1 + Math.sin(sign.size * Math.PI) * .25) * far * sign.room;
        sign.root.scale.setScalar(grown * 1.05);
        sign.halo.setPower(.34 * grown);
      }
    },
  };
}
