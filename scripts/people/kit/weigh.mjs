import { clamp, mix, smooth } from "./sdf.mjs";

/** A joint hands over in two steps: parent, the bone that turns half way, child. */
export const relay = (t) => { const a = smooth(0, .64, t), b = smooth(.36, 1, t); return [1 - a, a - b, b]; };

/**
 * Skin weights as a function of the place in the bind pose, not of the layer. Skin, shirt and vest
 * at the same spot get the same weights, so they bend as one and never poke through each other.
 */
export function bodyWeights(figure, body) {
  const { at, unit } = figure, index = new Map(figure.order.map((name, i) => [name, i]));
  const of = (name) => index.get(name);
  const sub = (p, q) => [p.x - q.x, p.y - q.y, p.z - q.z];
  const unitOf = (v) => { const l = Math.hypot(...v); return v.map((n) => n / l); };
  const down = unitOf(sub(at.lowerArmL, at.upperArmL)), fore = unitOf(sub(at.handL, at.lowerArmL)), thigh = unitOf(sub(at.lowerLegL, at.upperLegL)), shin = unitOf(sub(at.footL, at.lowerLegL));
  const along = (joint, dir, x, y, z) => ((x - joint.x) * dir[0] + (y - joint.y) * dir[1] + (z - joint.z) * dir[2]) / unit;
  const handOf = figure.inverse("handL"), scale = body.headScale, headY = body.headY;
  const { ball, region: { mouth, aboveLips, lid } } = body.head;

  /** Adds bone weights for a point to `out`, a Map from bone index to weight. */
  return function weigh(x, y, z, out = new Map()) {
    const add = (name, w) => { if (w > .0005) out.set(of(name), (out.get(of(name)) ?? 0) + w); };
    const ax = Math.abs(x), side = x >= 0 ? "L" : "R";
    const ty = figure.height(y), tz = z / unit, tx = ax / unit;
    let left = 1;

    /* arm */
    const reach = along(at.upperArmL, down, ax, y, z);
    let arm = 0;
    if (tx > .07 && ty > .6) {
      const trunk = ty < 1.06 ? Math.min(body.torso(ax, y, z), body.leg(ax, y, z)) : body.torso(ax, y, z);
      const gap = (trunk - Math.min(body.armUpper(ax, y, z), body.armLower(ax, y, z), body.hand(ax, y, z))) / unit;
      arm = smooth(-.036, .034, gap) * smooth(-.055, .035, reach);
    }
    if (arm > 0) {
      const [stay, half, go] = relay(arm), [above, bend, elbow] = relay((along(at.lowerArmL, down, ax, y, z) + .052) / .104), wrist = smooth(-.022, .02, along(at.handL, fore, ax, y, z));
      arm = go;
      add(`upperArm${side}.half`, half);
      add(`upperArm${side}`, arm * above); add(`lowerArm${side}.half`, arm * bend);
      add(`lowerArm${side}`, arm * elbow * (1 - wrist));
      if (wrist > 0) {
        const m = handOf, hx = (m[0] * ax + m[4] * y + m[8] * z + m[12]) / unit * 1000 / body.hand2, hy = (m[1] * ax + m[5] * y + m[9] * z + m[13]) / unit * 1000 / body.hand2, hz = (m[2] * ax + m[6] * y + m[10] * z + m[14]) / unit * 1000 / body.hand2;
        // The thumb leaves the palm along a slanted line; fingers start at the knuckles.
        const toThumb = segment(hx, hy, hz, [-6, -34, 26], [-18, -111, 63]), toPalm = Math.min(segment(hx, hy, hz, [0, -10, 0], [0, -92, 10]), segment(hx, hy, hz, [1, -85, 27.5], [-3.5, -127, 29.6]), segment(hx, hy, hz, [-3.5, -127, 29.6], [-24, -164, 32])); // the forefinger lies closer to the thumb than to the palm
        const thumb = smooth(-7, 8, toPalm - toThumb - 1.5) * smooth(-26, -44, hy) * smooth(14, 26, hz);
        const fingers = smooth(-80, -101, hy) * (1 - thumb);
        add(`thumb${side}`, left * arm * elbow * wrist * thumb); const tips = mix(smooth(-123, -137, hy), .42 * smooth(-102, -142, hy), smooth(-16, -23, hz)); // the little finger ends just below that joint: it bends along softly, or it would turn inside out
        add(`fingers${side}`, left * arm * elbow * wrist * fingers * (1 - tips)); add(`fingers${side}.again`, left * arm * elbow * wrist * fingers * tips);
        add(`hand${side}`, left * arm * elbow * wrist * (1 - thumb - fingers));
      }
      left = stay;
    }
    if (left < .001) return out;

    /* leg */
    if (ty < 1.05) {
      const hipX = at.upperLegL.x / unit;
      const fold = .51 * (tx - hipX) - .857 * (ty - .915) - .035 * smooth(0, -.09, tz);
      const [stay, half, leg] = relay(smooth(-.06, .066, fold));
      if (stay < 1) {
        const [above, bend, knee] = relay((along(at.lowerLegL, thigh, ax, y, z) + .062) / .124), ankle = smooth(-.028, .022, along(at.footL, shin, ax, y, z) + .22 * Math.max(tz - .03, 0)), toes = smooth(-.022, .022, (z - at.toesL.z) / unit);
        const share = (name, w) => { const l = smooth(-.02, .02, x / unit); add(`${name}L`, w * l); add(`${name}R`, w * (1 - l)); };
        share("upperLeg", left * leg * above); share("lowerLeg", left * leg * knee * (1 - ankle));
        share("foot", left * leg * knee * ankle * (1 - toes)); share("toes", left * leg * knee * ankle * toes);
        for (const [name, w] of [["upperLeg", left * half], ["lowerLeg", left * leg * bend]]) { const l = smooth(-.02, .02, x / unit); add(`${name}L.half`, w * l); add(`${name}R.half`, w * (1 - l)); }
        left *= stay;
      }
    }
    if (left < .001) return out;

    /* head and neck */
    const hx = x / scale, hy = (y - headY) / scale, hz = z / scale;
    const head = smooth(-50, -6, hy + .62 * hz) * smooth(1.46, 1.5, ty);
    const neck = Math.max(head, smooth(1.445, 1.502, ty + .4 * tz) * smooth(.12, .07, tx));
    if (head > 0) {
      const face = left * head;
      let jaw = 0;
      if (hz > 0 && hy < 32) {
        // The lower lip goes with the jaw and the upper one stays. Towards the corners they share the way more and more, so an
        // open mouth is round; the cheek beside it stretches softly.
        const s = Math.abs(hx) / mouth.half, v = aboveLips(hx, hy), firm = Math.sqrt(Math.max(1 - s * s, 0)) * smooth(50, 66, hz), soft = mix(11, 25, smooth(.8, 1.7, s));
        jaw = .5 - .5 * Math.sign(v) * (firm + (1 - firm) * smooth(0, soft, Math.abs(v)));
        jaw *= smooth(-4, 46, hz) * smooth(-66, -50, hy - .25 * (hz - 80));
      }
      // The skin over the eye gives way a little when the lid below it comes down, so that the fold flattens.
      const ex = Math.abs(hx) - ball.x, ey = hy - ball.y, ez = hz - ball.z;
      let fold = 0;
      if (ez > 0 && ey > -4 && Math.hypot(ex, ey, ez) < ball.r + 8) { const t = lid.span(ex), rise = ey - lid.up(t); fold = .36 * smooth(9, 1, rise) * smooth(-2, -.6, rise) * smooth(.02, .3, t) * smooth(.99, .75, t); }
      add(`lid${side}.half`, face * fold); add("jaw", face * jaw * (1 - fold)); add("head", face * (1 - jaw) * (1 - fold));
    }
    add("neck", left * (neck - head)); left *= 1 - neck;
    if (left < .001) return out;

    /* trunk */
    const collar = smooth(.045, .15, tx) * smooth(1.27, 1.41, ty) * .85;
    const chest = smooth(1.15, 1.3, ty), waist = smooth(.985, 1.12, ty);
    add(`shoulder${side}`, left * chest * collar); add("chest", left * chest * (1 - collar));
    add("spine", left * (1 - chest) * waist); add("hips", left * (1 - chest) * (1 - waist));
    return out;
  };
}

/** Everything on one bone, or a fixed mix of bones: armour, buckles, bags. */
export const rigid = (figure, bones) => {
  const list = Object.entries(typeof bones === "string" ? { [bones]: 1 } : bones).map(([name, w]) => [name, w]);
  return (x, y, z, out = new Map()) => {
    const side = x >= 0 ? "L" : "R";
    for (const [name, w] of list) { const id = figure.order.indexOf(name.replace("*", side)); if (id < 0) throw new Error(`Unknown bone ${name}`); out.set(id, (out.get(id) ?? 0) + w); }
    return out;
  };
};

/** Blends two weight functions: 0 is all `a`, 1 is all `b`. */
export const fade = (a, b, amount) => (x, y, z, out = new Map()) => {
  const t = clamp(amount(x, y, z), 0, 1);
  if (t < 1) for (const [id, w] of a(x, y, z)) out.set(id, (out.get(id) ?? 0) + w * (1 - t));
  if (t > 0) for (const [id, w] of b(x, y, z)) out.set(id, (out.get(id) ?? 0) + w * t);
  return out;
};

/**
 * Like `fade`, but half way over it is `middle` that leads, a bone that turns half as far. A wide seam such as the
 * one under a sleeve then swings open in an arc instead of being cut short.
 */
export const swing = (a, middle, b, amount) => (x, y, z, out = new Map()) => {
  relay(clamp(amount(x, y, z), 0, 1)).forEach((share, i) => { if (share > 0) for (const [id, w] of [a, middle, b][i](x, y, z)) out.set(id, (out.get(id) ?? 0) + w * share); });
  return out;
};

/** A chain of bones hanging down: each takes over around its own joint. */
export const chain = (figure, names, soft = .5) => {
  const ids = names.map((name) => figure.order.indexOf(name)), ys = names.map((name) => figure.at[name].y);
  return (x, y, z, out = new Map()) => {
    let left = 1;
    for (let i = ids.length - 1; i > 0; i--) {
      const width = (ys[i - 1] - ys[i]) * soft, w = smooth(ys[i] + width * .6, ys[i] - width, y) * left;
      if (w > 0) out.set(ids[i], (out.get(ids[i]) ?? 0) + w);
      left -= w;
    }
    out.set(ids[0], (out.get(ids[0]) ?? 0) + left);
    return out;
  };
};

/** The four strongest bones, in a fixed order so neighbours look alike, with weights in 63rds. */
export function strongest(map) {
  const top = [...map].filter(([, w]) => w > .012).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, [, w]) => s + w, 0) || 1;
  const parts = top.map(([, w]) => Math.round(w / sum * 63)); parts[0] += 63 - parts.reduce((s, b) => s + b, 0);
  const list = top.map(([id], i) => [id, parts[i]]).filter(([, w]) => w > 0).sort((a, b) => a[0] - b[0]);
  return { ids: [0, 1, 2, 3].map((i) => list[i]?.[0] ?? 0), weights: [0, 1, 2, 3].map((i) => list[i]?.[1] ?? 0) };
}

function segment(x, y, z, a, b) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = clamp(((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz), 0, 1);
  return Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t);
}
