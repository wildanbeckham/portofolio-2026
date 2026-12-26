import * as THREE from "three";
import { quests } from "@/data/quests";
import { deliverQuest, findItem, isDelivering, questState } from "@/components/quest-store";
import { sound } from "@/components/sound";
import { seeded } from "@/components/world-kit";
import { reportCount } from "@/components/quests/count";
import { blossoms, bloomTones, bouquetSeats, bouquetStem, bouquetWrap, petalTones, stalk, wreath as weave } from "@/components/quests/flora";
import { softMaterial } from "@/components/quests/shapes";
import { palette } from "@/components/quests/sparks";
import { approach, flat, smooth, type Action, type Story, type StoryStage } from "@/components/quests/stage";

/** Spread over the whole field, a walk apart. Free on phones too, where the meadow grows differently. */
const flowerSpots = [{ x: -10, z: 5.5 }, { x: 12, z: 1.2 }, { x: 2.5, z: -12.5 }, { x: 6, z: 12.5 }, { x: -13, z: -8 }];
const reach = 1.7;
const height = .74;
const size = 1.55;
/** Laying the flowers down comes before opening the knight's own section. */
const shrineReach = 2.7;
const center = { x: 0, z: 0 };
/** How much room the finished wreath takes up, with somebody standing beside it. */
const berth = .85;
/** How many seconds it takes to kneel down with the bouquet. */
const kneeling = .4;

/** Five flowers for the resting knight: picked into a bouquet, laid down as a wreath. */
export function createWreath({ kit, life, visitor, obstacles, sparks, own, shine, still, touch }: StoryStage): Story {
  const { scene } = kit;
  const id = "wreath";
  const { prompts } = quests[id];
  const petals = own(softMaterial(.62));
  // Petals let light through, so they never turn black against the sun or at night.
  petals.emissive.set("#ffffff");
  petals.emissiveIntensity = .12;
  petals.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= diffuseColor.rgb;"); };
  const heads = blossoms.map((build) => build());
  const stems = stalk(height);
  const twinkle = palette("#fff6d0", "#ffe08a", "#ffffff");
  const point = new THREE.Vector3();

  // Horses and residents walk around them.
  kit.landings.push(...flowerSpots);
  const flowers = flowerSpots.map((spot, index) => {
    const root = new THREE.Group();
    root.position.set(spot.x, 0, spot.z);
    root.rotation.y = index * 1.3;
    scene.add(root);
    const stem = new THREE.Mesh(stems, petals);
    const head = new THREE.Mesh(heads[index], petals);
    head.position.y = height;
    head.rotation.set(.32, 0, .1);
    head.scale.setScalar(size);
    stem.castShadow = head.castShadow = true;
    root.add(stem, head);
    const shaft = shine("shaft", bloomTones[index], .95, 4.4);
    shaft.position.set(spot.x, .1, spot.z);
    const halo = shine("halo", bloomTones[index], 1.7);
    halo.position.set(spot.x, height + .08, spot.z);
    const pool = shine("pool", bloomTones[index], 2.6);
    pool.position.set(spot.x, .06, spot.z);
    const action: Action = { target: `quest:${id}:${index}`, hint: prompts.near, run: () => pick(index) };
    return { index, spot, root, head, shaft, halo, pool, action, taken: 0, wanted: 0, spark: index * .3 };
  });

  const bouquet = new THREE.Group();
  bouquet.visible = false;
  // Small enough to look over.
  bouquet.scale.setScalar(.8);
  scene.add(bouquet);
  const wrap = new THREE.Mesh(bouquetWrap(), petals);
  bouquet.add(wrap);
  const slots = bouquetSeats.map(([x, y, z, lean], slot) => {
    const head = new THREE.Mesh(heads[slot], petals);
    head.position.set(x, y, z);
    head.rotation.set(z * lean * 8, 0, -x * lean * 8);
    head.scale.setScalar(.68);
    const stem = new THREE.Mesh(bouquetStem(slot), petals);
    bouquet.add(head, stem);
    return { head, stem, grown: 0 };
  });

  const crown = new THREE.Mesh(weave(seeded(5)), petals);
  crown.castShadow = crown.receiveShadow = true;
  crown.visible = false;
  // Where the knight is looking, propped against his knee: upright, above the grass, open to the path.
  crown.position.set(-1.22, .8, 1.02);
  crown.rotation.set(1.26, .22, .3, "YXZ");
  scene.add(crown);
  const ring = { x: crown.position.x, z: crown.position.z, r: 0 };
  obstacles.push(ring);
  const grace = shine("halo", "#ffd98a", 3.2);
  grace.position.copy(crown.position);
  let laid = 0;
  let wantLaid = 0;
  let kneels = 0;

  function pick(index: number) {
    const flower = flowers[index];
    visitor.face(flower.spot);
    visitor.gesture("reach");
    sound.play("pick");
    findItem(id, index);
    reportCount(id);
    sparks.burst({ at: point.set(flower.spot.x, height, flower.spot.z), count: 26, colors: twinkle, shape: "star", speed: 1.2, lift: .8, gravity: .9, life: 1.1, size: .16, radius: .12 });
  }
  const place: Action = {
    target: `quest:${id}:place`, hint: prompts.place,
    run() {
      if (kneels > 0) return;
      visitor.face(crown.position);
      visitor.gesture("reach");
      if (still()) lay(); else kneels = kneeling;
    },
  };
  /** The bouquet leaves his hand down at the grass, and turns into the wreath. */
  function lay() {
    sound.play("place");
    sound.play("progress");
    deliverQuest(id);
    if (still()) return;
    const colors = palette(...petalTones);
    point.copy(crown.position).setY(.5);
    sparks.burst({ at: point, count: 70, colors, shape: "petal", speed: 1.9, lift: 2.4, gravity: 1.1, life: 3.4, size: .13, radius: .35, stagger: .5 });
    sparks.burst({ at: point, count: 24, colors: twinkle, shape: "star", speed: 1.1, lift: .9, gravity: .4, life: 1.5, size: .17, radius: .5, stagger: .4 });
  }

  return {
    id,
    action() {
      if (questState(id).status !== "active") return null;
      if (isDelivering(id)) return flat(visitor.position, center) < shrineReach ? place : null;
      let best: Action | null = null;
      let nearest = reach;
      for (const { spot, wanted, action } of flowers) {
        const distance = flat(visitor.position, spot);
        if (!wanted && distance < nearest) { nearest = distance; best = action; }
      }
      return best;
    },
    goal(out) {
      if (isDelivering(id)) { out.copy(crown.position).setY(0); return true; }
      let nearest = Infinity;
      for (const { spot, wanted } of flowers) {
        const distance = flat(visitor.position, spot);
        if (wanted || distance >= nearest) continue;
        nearest = distance;
        out.set(spot.x, 0, spot.z);
      }
      return nearest < Infinity;
    },
    sync(instant) {
      const { status, found } = questState(id);
      const jump = instant || still();
      for (const flower of flowers) {
        flower.wanted = Number(found.includes(flower.index));
        if (jump) flower.taken = flower.wanted;
      }
      // The bouquet fills up in the order the flowers were found.
      const carried = status === "active" ? found.length : 0;
      slots.forEach(({ head, stem }, slot) => {
        head.visible = stem.visible = slot < carried;
        if (slot < found.length) head.geometry = heads[found[slot]];
        if (jump) slots[slot].grown = 1;
        else if (slot === carried - 1) slots[slot].grown = 0;
      });
      bouquet.visible = carried > 0;
      visitor.carry("bouquet", carried > 0);
      wantLaid = Number(status === "ready" || status === "done");
      if (jump) laid = wantLaid;
      life.butterflies?.(wantLaid ? center : null);
      touch();
    },
    update(time, dt) {
      if (kneels > 0 && (kneels -= dt) <= 0 && isDelivering(id)) lay();
      const active = questState(id).status !== "new";
      for (const flower of flowers) {
        const { index, spot, root, head, shaft, halo, pool, wanted } = flower;
        flower.taken = approach(flower.taken, wanted, dt * 2.6);
        const left = 1 - smooth(flower.taken);
        root.visible = left > .01;
        root.scale.setScalar(Math.max(.01, left));
        const beat = still() ? .9 : .84 + Math.sin(time * 2.1 + index * 1.7) * .16;
        head.rotation.z = .1 + (still() ? 0 : Math.sin(time * 1.4 + index) * .07);
        // Before anybody asked they only glimmer; the beam is for those who are looking.
        shaft.setPower(active ? .8 * left * beat : 0);
        shaft.tick(still() ? 0 : time);
        halo.setPower((active ? .5 : .22) * left * beat);
        pool.setPower((active ? .3 : .1) * left);
        if (still() || !left) continue;
        flower.spark -= dt;
        if (flower.spark > 0 || flat(visitor.position, spot) > 19) continue;
        flower.spark = (active ? .16 : .7) + Math.random() * .25;
        sparks.burst({ at: point.set(spot.x, height + .25, spot.z), count: 1, colors: twinkle, shape: "star", speed: .12, lift: .25, life: 1.5, size: .15, radius: .42 });
      }
      if (bouquet.visible) {
        visitor.hand(bouquet.position);
        bouquet.rotation.set(.34, visitor.facing, 0, "YXZ");
        slots.forEach((slot) => {
          slot.grown = still() ? 1 : approach(slot.grown, 1, dt * 3);
          slot.head.scale.setScalar(.68 * smooth(slot.grown) * (1 + Math.sin(slot.grown * Math.PI) * .3));
        });
      }
      laid = still() ? wantLaid : approach(laid, wantLaid, dt * 1.5);
      crown.visible = laid > 0;
      // Whoever has just laid it down stands close, and can still step back.
      if (!wantLaid) ring.r = 0; else if (flat(visitor.position, ring) > berth) ring.r = berth;
      crown.scale.setScalar(1.2 * smooth(laid) * (1 + Math.sin(laid * Math.PI) * .12) || .001);
      grace.setPower(.2 * laid * (still() ? 1 : .88 + Math.sin(time * 1.3) * .12));
    },
  };
}
