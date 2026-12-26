import * as THREE from "three";
import { createSkeleton } from "../../../src/components/people/skeleton.ts";
import { inFrame, smooth } from "./sdf.mjs";

/**
 * A figure on the stand: the game's own skeleton in its bind pose, plus the frames to sculpt in.
 * Joint positions come straight from skeleton.ts, so the bake and the game can never disagree.
 * `style` is how this person moves and what the hands hold (MotionStyle in motion/style.ts); it travels
 * with the sculpt. `budget` is the largest file in kilobytes, `size` the edge of its
 * picture in texels: 896 instead of 1024 gives better quality to somebody with much detail and a small budget. `still: true` makes a statue without bones that stands
 * forever in its `stance`, see stance.mjs. It is cut in the bind pose like everybody else.
 */
export function createFigure({ name, build = {}, extras: own = [], look = {}, style = {}, budget = 150, size = 1024, still = false, stance }) {
  const extras = [...halfBones(), ...own], person = createSkeleton(build, extras);
  const { unit, at } = person;
  const inverse = new Map(person.order.map((bone) => [bone, new THREE.Matrix4().copy(person.bone(bone).matrixWorld).invert().elements.slice()]));
  // Shapes are written for an average adult and fitted by height: feet stand on the ground at any build, the leg
  // stretches between ankle and hip, and whatever is above rides on top of it.
  const usual = createSkeleton().at, ankle = usual.footL.y, hip = usual.upperLegL.y, gain = at.upperLegL.y / unit - hip, stretch = 1 + gain / (hip - ankle);
  const average = unit === 1 && gain === 0;
  const surfaces = [], names = [], layers = [], covers = [], models = [], masses = [];
  // Bones that swing by themselves or carry something held, and whatever hangs on those.
  const adrift = new Set(); for (const { name, parent, spring, reach } of extras) if (spring || reach || name === "ground" || adrift.has(person.order.indexOf(parent))) adrift.add(person.order.indexOf(name));
  return {
    name, look, style, budget, size, still, stance, person, unit, at, order: person.order, build: person.build, extras, average,
    /** From a height on an average adult to the same place on this person, and back. */
    tall: (y) => (y < ankle ? y : y < hip ? ankle + (y - ankle) * stretch : y + gain) * unit,
    height(y) { const h = y / unit; return h < ankle ? h : h < hip + gain ? ankle + (h - ankle) / stretch : h - gain; },
    layers, surfaces, covers, models, masses,
    /** Adds sculpted layers. A layer may bring `cover`: whatever it hides is never built. Outside its own box it hides nothing. */
    wear(...added) {
      for (const layer of added.flat()) {
        layers.push(layer); masses.push(layer); if (!layer.cover) continue;
        covers.push({ owner: layer.name, posed: !!layer.posed, test(x, y, z) { const [low, high] = layer.bounds; return x > low[0] && x < high[0] && y > low[1] && y < high[1] && z > low[2] && z < high[2] && layer.cover(x, y, z); } });
      }
    },
    /** Something modelled elsewhere, such as hair, that should still keep light off its neighbours. */
    shade(mass) { masses.push(mass); },
    /** Surfaces are shared by name: how rough, how metallic, which weave, what runs along the edge, and whether its back is drawn too. `more` overrides numbers of the preset, such as `strength` of a light. The game's shader reads them. */
    surfaceOf(name, trim, open = false, more = {}) {
      const { hex: color, wide, lace, every } = trim ?? {}, key = [name, color, wide, lace, every, open, ...Object.entries(more)].join(), at = names.indexOf(key);
      if (at >= 0) return at;
      if (!presets[name]) throw new Error(`Unknown surface ${name}`);
      if (surfaces.length === 24) throw new Error(`${this.name}: more than 24 surfaces, the game's shader has no room for "${key}". Same name, trim and open make one surface.`);
      surfaces.push({ name, ...presets[name], ...more, ...open && { open }, ...trim && { trim: { color, wide, ...lace && { lace }, ...every && { every } } } });
      return names.push(key) - 1;
    },
    /** Names of layers and models that swing, with the largest share of a swinging bone in them. The baker fills it in. */
    swinging: new Map(), adrift,
    /** 0 to 1: how much of a place on something hangs on bones that swing. */
    sways(weigh, x, y, z) { let share = 0; for (const [bone, w] of weigh(x, y, z)) if (adrift.has(bone)) share += w; return Math.min(share, 1); },
    /**
     * Distance to the whole dressed person, for occlusion. `posed` asks for the layers that were cut in a statue's stance
     * instead. `calm` leaves out what swings, bit by bit where it lets go of the body: a braid that has moved on must not
     * leave its shadow behind. Name the layer that asks, or true.
     */
    solid(x, y, z, posed = false, calm = null) {
      let d = .4;
      for (let i = 0; i < masses.length; i++) {
        if (!masses[i].posed === posed) continue;
        const [min, max] = masses[i].bounds;
        const a = Math.max(min[0] - x, x - max[0], 0), b = Math.max(min[1] - y, y - max[1], 0), c = Math.max(min[2] - z, z - max[2], 0);
        if (a * a + b * b + c * c >= d * d || a > d || b > d || c > d) continue;
        let e = masses[i].field(x, y, z);
        if (calm && e < d && masses[i] !== calm && this.swinging.has(masses[i].name)) { const { name, weigh = models.find((model) => model.name === name)?.weigh } = masses[i]; if (weigh) e += .4 * this.sways(weigh, x, y, z); }
        if (e < d) d = e;
        if (d <= 0) return d;
      }
      return d;
    },
    /**
     * How much a place that is shut in the bind pose opens up when a limb swings out: up to 1 in armpit and groin, 1.4 on arms
     * and flanks under cloth that slides on the shoulders (mantleBones), which bares them. Baked shade stays mild there.
     */
    opens(x, y, z) {
      const ax = Math.abs(x) / unit, h = this.height(y), bared = person.has("mantleL") ? 1.4 * smooth(.06, .12, ax) * smooth(1.02, 1.12, h) * smooth(1.5, 1.42, h) : 0;
      return Math.max(bared, Math.max(...[["upperArmL", -.01, -.1, .13], ["upperLegL", -.06, -.1, .13]].map(([joint, dx, dy, r]) => {
        const p = at[joint]; return Math.max(1 - Math.hypot(Math.abs(x) - p.x - dx * unit, y - p.y - dy * unit, z - p.z) / (r * unit), 0);
      })) ** .5);
    },
    /** Sculpt in a bone's own frame, in metres of an average adult. */
    inBone(bone, field, scale = unit) {
      const m = inverse.get(bone);
      return scale === 1 ? inFrame(m, field) : inFrame(m, (x, y, z) => field(x / scale, y / scale, z / scale) * scale);
    },
    /** Sculpt the trunk in the coordinates of an average adult standing on the ground. */
    inTrunk(field) {
      return average ? field : (x, y, z) => field(x / unit, this.height(y), z / unit) * unit;
    },
    /** Length of a limb relative to the average, before `unit`. */
    reach: { arm: person.build.arms, leg: person.build.legs }, along: (bone) => (/Arm/.test(bone) ? person.build.arms : /Leg/.test(bone) ? person.build.legs : 1),
    inverse: (bone) => inverse.get(bone),
  };
}

/**
 * Bones that make half the turn of a joint. Skin that hangs on them keeps its volume where plain
 * blending would pinch, and knee cops and shoulder plates ride on them like the real thing. They carry
 * the joint's name, so skeleton.ts puts them on the joint for every build. `upperArmL.lift` and `upperArmR.lift` make
 * half of the arm's swing as well but not its turn about itself, for plates that rise with the arm and never twist.
 */
function halfBones() {
  const plain = createSkeleton();
  return ["upperArm.half", "lowerArm.half", "upperLeg.half", "lowerLeg.half", "lid.half", "upperArm.lift"].flatMap((helper) => ["L", "R"].map((side) => { const [name, way] = helper.split("."), joint = name + side; return { name: `${joint}.${way}`, parent: plain.bone(joint).parent.name, at: plain.rest.get(joint).toArray() }; }))
    // The middle knuckles of the four fingers. The game bends them as far as the first ones once more, so a fist closes around its grip.
    .concat(["L", "R"].map((side) => ({ name: `fingers${side}.again`, parent: `fingers${side}`, at: [side === "L" ? -.003 : .003, -.044, 0] })));
}

/**
 * kind picks the shading model in the game: skin, eye, hair, cloth, leather, metal, stone, wood or glow. A layer of
 * wood may bring `fibre: [x, y, z]`, the way its fibres run (default: along its longest side), and one that glows
 * `strength` (2.4 a flame behind glass, 1 a dim mushroom, 5 hardly any colour left).
 */
export const presets = {
  skin: { kind: "skin", rough: .56, metal: 0 }, eye: { kind: "eye", rough: .12, metal: 0 }, hair: { kind: "hair", rough: .5, metal: 0 },
  linen: { kind: "cloth", rough: .92, metal: 0, weave: 1 }, wool: { kind: "cloth", rough: .97, metal: 0, weave: .8 }, twill: { kind: "cloth", rough: .9, metal: 0, weave: .7 },
  leather: { kind: "leather", rough: .58, metal: 0 }, boots: { kind: "leather", rough: .5, metal: 0 }, gloves: { kind: "leather", rough: .62, metal: 0 },
  steel: { kind: "metal", rough: .3, metal: 1 }, gold: { kind: "metal", rough: .34, metal: 1 }, brass: { kind: "metal", rough: .42, metal: 1 },
  stone: { kind: "stone", rough: .95, metal: 0 }, iron: { kind: "metal", rough: .55, metal: 1 }, wood: { kind: "wood", rough: .75, metal: 0 }, glow: { kind: "glow", rough: .6, metal: 0, strength: 2.4 },
};
