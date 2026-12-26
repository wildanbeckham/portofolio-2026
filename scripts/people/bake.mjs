/**
 * Bakes sculpted people into small game files.
 *   node scripts/people/bake.mjs traveler [paladin ...] [--coarse 2] [--size 1024] [--only head,shirt] [--fresh] [--budget 150] [--share 1] [--threads 29] [--out public/people] [--debug dir]
 * A name is a recipe in scripts/people/cast. A layer that has not changed since the last bake keeps its cut, which
 * saves most of the time; `--fresh` cuts everything again. `--only` cuts the named layers and takes the rest from the
 * last bake without looking. `--budget` is the largest file in kilobytes: pictures are saved at the best quality that still fits.
 * `--share` scales every layer's triangles, and `--debug` writes the pictures out as PNG.
 */
import { createHash } from "node:crypto";
import { Worker } from "node:worker_threads";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { serialize, deserialize } from "node:v8";
import { tmpdir, cpus } from "node:os";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import sharp from "sharp";
import { gridFor } from "./kit/mesh.mjs";
import { unfold, untangle } from "./kit/atlas.mjs";
import { calmLight, dilate, rasterize, texelsOf } from "./kit/texture.mjs";
import { pack } from "./kit/pack.mjs";
import { presets } from "./kit/figure.mjs";
import { carried, cloudOf, strike, untucked } from "./kit/stance.mjs";
import { strongest } from "./kit/weigh.mjs";
import { EDGE, layGrain, smoothNormals } from "../../src/components/people/sculpt/unpack.ts";

const options = {}, names = [];
for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (a.startsWith("--")) options[a.slice(2)] = process.argv[i + 1]?.startsWith("--") ? true : process.argv[++i] ?? true; else names.push(a); }
const coarse = Number(options.coarse ?? 1), share = Number(options.share ?? 1);
const only = options.only ? String(options.only).split(",") : null;
const out = options.out ? resolve(String(options.out)) : fileURLToPath(new URL("../../public/people/", import.meta.url)), cache = join(tmpdir(), "people", out.replace(/[^\w]+/g, "-"));
mkdirSync(out, { recursive: true }); mkdirSync(cache, { recursive: true });
// skeleton.ts is loaded straight from the app; Node's note about its module type is just noise here.
process.removeAllListeners("warning"); process.on("warning", () => {});

async function bake(name) {
  const started = performance.now(), clock = [], lap = (label) => clock.push(`${label} ${((performance.now() - started) / 1000).toFixed(1)}s`);
  const recipe = new URL(`./cast/${name}.mjs`, import.meta.url).href, figure = (await import(recipe)).default(), crew = hire({ recipe, coarse }), size = Number(options.size ?? figure.size);

  /* ----- cut every layer out of the clay ----- */
  const boxes = await Promise.all(figure.layers.map((_, layer) => crew.run("fit", { layer }))), grown = figure.layers.filter(({ bounds }, i) => String(bounds) !== String(boxes[i]));
  figure.layers.forEach((layer, i) => { layer.bounds = boxes[i]; }); await crew.all("boxes", boxes);
  if (grown.length) console.log(`${name}: larger boxes for ${grown.map((l) => l.name).join(", ")}`);
  const store = join(cache, `${name}.bin`), old = existsSync(store) && !options.fresh ? deserialize(readFileSync(store)) : {}, kept = [];
  const version = createHash("sha1").update(["worker", "mesh", "atlas"].map((part) => readFileSync(new URL(`./kit/${part}.mjs`, import.meta.url))).join() + coarse + share).digest("hex");
  const layers = await Promise.all(figure.layers.map(async (layer, index) => {
    const last = old[layer.name];
    if (only && !only.includes(layer.name) && last) return last;
    // A layer nobody has touched since the last bake keeps its cut. Paint and light are always new.
    if (last?.probes && last.version === version && !only && last.print === await crew.run("print", { layer: index, probes: last.probes })) { kept.push(layer.name); return last; }
    if (layer.mesh) return crew.run("finish", { layer: index, parts: [], share }); // modelled by hand, only painted here
    const grid = gridFor({ bounds: layer.bounds, cell: layer.cell * coarse }), step = Math.max(Math.ceil(grid.count / 96), 8), tasks = [];
    for (let from = 0; from < grid.count; from += step) tasks.push(crew.run("blocks", { layer: index, from, to: Math.min(from + step, grid.count) }));
    const parts = (await Promise.all(tasks)).flat();
    if (!parts.length) throw new Error(`Layer ${layer.name} is empty`);
    return { ...await crew.run("finish", { layer: index, parts, share }), version };
  }));
  writeFileSync(store, serialize(Object.fromEntries(figure.layers.map((layer, i) => [layer.name, layers[i]]))));
  if (kept.length) console.log(`${name}: ${kept.length === figure.layers.filter((layer) => !layer.mesh).length ? "every cut" : kept.join(", ")} kept from the last bake`);
  lap("cut");

  /* ----- one mesh, one texture ----- */
  const merged = untangle(merge(layers)), unfolded = unfold(merged, { size, gutter: size >= 1024 ? 5 : 4, pinned: figure.layers.flatMap((layer, index) => (layer.charts ?? []).map((pin) => ({ layer: index, ...pin }))) });
  lap("unfold");
  const file = settleNumbers(figure, merged, unfolded, size);
  // A statue is painted in the bind pose it was cut in, but light reaches it the way it stands, and that is what the file tells.
  const pose = figure.still && strike(figure), set = pose && settleNumbers(figure, { ...merged, positions: untucked(merged.positions, carried(pose, merged.positions, merged.ids, merged.weights, inPlace(figure, merged)), merged.indices) }, unfolded, size);
  const share32 = (array) => { const shared = new array.constructor(new SharedArrayBuffer(array.byteLength)); shared.set(array); return shared; };
  const owner = new Int32Array(new SharedArrayBuffer(size * size * 4)), bary = new Float32Array(new SharedArrayBuffer(size * size * 8));
  rasterize({ indices: unfolded.indices, uvs: file.uvs }, size, owner, bary);
  const color = new Uint8Array(new SharedArrayBuffer(size * size * 3)), bump = new Uint8Array(new SharedArrayBuffer(size * size * 3));
  const grid = pose ? cloudOf({ ...set, indices: merged.indices }, (t) => figure.layers[merged.layers[t]].open) : volumeFor(layers), shared = pose ? grid.values.buffer : new SharedArrayBuffer(grid.size[0] * grid.size[1] * grid.size[2] * 4);
  const swinging = pose ? new Map() : swayed(figure, merged), calm = swinging.size ? new SharedArrayBuffer(shared.byteLength) : null;
  if (!pose) await Promise.all(Array.from({ length: grid.size[2] }, (_, k) => crew.run("slab", { from: k, to: k + 1, grid: { origin: grid.origin, cell: grid.cell, size: grid.size }, shared, calm, swinging })));
  lap("grid");
  const shapeOf = (f) => ({ positions: share32(f.spread(f.positions)), normals: share32(f.spread(f.normals)), grain: share32(grainOf(f.spread(f.positions), f.uvs, unfolded.indices)) });
  const scene = { size, rays: coarse > 1.4 ? 12 : 24, ...shapeOf(file), posed: pose && shapeOf(set), indices: share32(unfolded.indices), layerOf: share32(merged.layers), texel: share32(texelsOf(file, unfolded.indices)), owner, bary, color, bump, grid: { ...grid, values: new Float32Array(shared) }, calm: calm && new Float32Array(calm), swinging };
  await crew.all("scene", scene);
  // Modelled parts such as hair keep their light in the second texture coordinate.
  for (const model of figure.models) if (model.soak) {
    const normals = smoothNormals(model.positions, model.indices, model.positions.length / 3), run = 120, tasks = [];
    for (let v = 0; v < model.positions.length / 3; v += run) tasks.push(crew.run("soak", { positions: model.positions.slice(v * 3, (v + run) * 3), normals: normals.slice(v * 3, (v + run) * 3), calm: Boolean(calm) && !(swinging.get(model.name) > .5) }));
    (await Promise.all(tasks)).forEach((lit, n) => lit.forEach((l, i) => { model.uvs[(n * run + i) * 2 + 1] = l; }));
    if (model.even) shareLight(model);
  }
  const band = 8;
  await Promise.all(Array.from({ length: size / band }, (_, i) => crew.run("rows", { from: i * band, to: (i + 1) * band })));
  crew.dismiss();
  lap("paint");
  const raw = { raw: { width: size, height: size, channels: 3 } };
  calmLight(bump, owner, size, (t) => figure.layers[merged.layers[t]].surface === "steel");
  const colorImage = dilate(color, owner, size), bumpImage = dilate(bump, owner, size);
  if (options.debug) { mkdirSync(options.debug, { recursive: true }); writeFileSync(join(options.debug, `${name}-layers.bin`), Buffer.from(Uint8Array.from(owner, (t) => (t < 0 ? 255 : merged.layers[t])))); await Promise.all([sharp(colorImage, raw).png().toFile(join(options.debug, `${name}-color.png`)), sharp(bumpImage, raw).png().toFile(join(options.debug, `${name}-bump.png`))]); }
  // Paint and light are soft, so they travel at half size, one above the other. That leaves two numbers for
  // the normal map; setting the third to their luma empties one of the codec's three planes.
  const half = size / 2, light = Buffer.alloc(size * size * 3), normals = Buffer.from(bumpImage);
  for (let i = 0; i < size * size; i++) { light.fill(bumpImage[i * 3 + 2], i * 3, i * 3 + 3); normals[i * 3 + 2] = Math.min((.299 * normals[i * 3] + .587 * normals[i * 3 + 1]) / .886 + .5, 255); }
  const avif = (image, width, height, quality, effort) => sharp(image, { raw: { width, height, channels: 3 } }).avif({ effort, chromaSubsampling: "4:4:4", quality }).toBuffer();
  const paint = Buffer.concat([halve(colorImage, size), halve(light, size)]), budget = Number(options.budget ?? figure.budget) * 1000;
  const people = { names: [...figure.layers, ...figure.models].map((part) => part.name), header: { name, build: figure.build, extras: pose ? [] : figure.extras, surfaces: figure.surfaces, look: figure.look, style: figure.style, box: (set || file).box, ...pose && { still: true } }, ...withModels(figure, merged, unfolded, set || file, pose) };
  // The best quality that fits is looked for with a hasty encoder, whose files are 3 to 4 % smaller, then saved with the thorough one.
  const bare = pack({ ...people, images: [] }).file.length, fits = ({ images }, room = 1) => bare + (images[0].length + images[1].length) * room + 16 < budget;
  const save = async (quality, effort) => ({ quality, images: await Promise.all([avif(normals, size, size, quality, effort), avif(paint, half, size, Math.round(18 + quality * .8), effort)]) });
  let low = 26, high = 47; while (high - low > 1) { const middle = (low + high) >> 1; if (fits(await save(middle, 3), 1.034)) low = middle; else high = middle; }
  const last = await Promise.all([1, 0, -1].map((more) => save(Math.min(Math.max(low + more, 24), 46), 6))), chosen = last.find((one) => fits(one)) ?? last.at(-1);
  const packed = pack({ ...people, images: chosen.images });
  writeFileSync(join(out, `${name}.clay`), packed.file);
  lap("pack");
  // How much texture went to places no light ever reaches: garments there should cull more.
  const lit = figure.layers.map(() => [0, 0]);
  for (let i = 0; i < owner.length; i++) if (owner[i] >= 0) { const l = lit[merged.layers[owner[i]]]; l[0]++; if (bump[i * 3 + 2] < 5) l[1]++; }
  console.log(`${name}: ${packed.info.triangles} triangles (${figure.models.map((m) => `${m.name} ${m.indices.length / 3}`).join(", ")}), ${packed.info.points} points, ${packed.info.spots} spots, ${(packed.file.length / 1000).toFixed(1)} kB (pictures at quality ${chosen.quality}), ${unfolded.charts} charts, ${(unfolded.used * 100).toFixed(0)}% of the atlas, ${(1000 / unfolded.scale).toFixed(2)} mm per texel at density 1`);
  console.log("  layers", figure.layers.map((l, i) => `${l.name} ${layers[i].indices.length / 3}/${Math.round(layers[i].full / 1000)}k ${(layers[i].error * 1000).toFixed(1)}mm ${(lit[i][0] / 10486).toFixed(1)}%${lit[i][1] > lit[i][0] * .04 ? ` (dark ${Math.round(lit[i][1] / lit[i][0] * 100)}%)` : ""}`).join(", "));
  console.log("  bytes", JSON.stringify(packed.sizes));
  console.log("  time", clock.join(", "));
}

/** Neighbours of a modelled part share their light, `even` of it (0 to 1), and `bright` of the shade is left out: with a shade of its own every lock of hair looks like a scale. */
function shareLight({ positions, uvs, even, bright = 0 }, reach = .015) {
  const own = Float32Array.from({ length: uvs.length / 2 }, (_, i) => uvs[i * 2 + 1]), cells = new Map(), key = (x, y, z) => `${x},${y},${z}`, cell = (i) => [0, 1, 2].map((c) => Math.floor(positions[i * 3 + c] / reach));
  own.forEach((_, i) => { const k = key(...cell(i)); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); });
  own.forEach((light, i) => {
    const [a, b, c] = cell(i); let sum = 0, all = 0;
    for (let x = a - 1; x <= a + 1; x++) for (let y = b - 1; y <= b + 1; y++) for (let z = c - 1; z <= c + 1; z++) for (const j of cells.get(key(x, y, z)) ?? []) { const d = Math.hypot(positions[i * 3] - positions[j * 3], positions[i * 3 + 1] - positions[j * 3 + 1], positions[i * 3 + 2] - positions[j * 3 + 2]) / reach; if (d < 1) { const w = (1 - d * d) ** 2; sum += w * own[j]; all += w; } }
    const lit = light + (sum / all - light) * even; uvs[i * 2 + 1] = lit + (1 - lit) * bright;
  });
}

/** Averages four texels into one. */
function halve(image, size, channels = 3) {
  const half = size / 2, out = Buffer.alloc(half * half * channels);
  for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) for (let c = 0; c < channels; c++) { const i = (y * 2 * size + x * 2) * channels + c; out[(y * half + x) * channels + c] = (image[i] + image[i + channels] + image[i + size * channels] + image[i + size * channels + channels] + 2) >> 2; }
  return out;
}

/** Worker threads with a queue: hand out jobs, collect results. */
function hire(data) {
  const queue = [], waiting = new Map(); let next = 0;
  const crew = Array.from({ length: Number(options.threads ?? Math.max(cpus().length - 3, 2)) }, () => {
    const worker = new Worker(new URL("./kit/worker.mjs", import.meta.url), { workerData: data, env: { ...process.env, NODE_NO_WARNINGS: "1" } }); worker.busy = true;
    worker.on("message", ({ id, ready, result, error }) => {
      worker.busy = false;
      if (!ready) { const task = waiting.get(id); waiting.delete(id); if (error) task.reject(new Error(error)); else task.resolve(result); }
      feed();
    });
    worker.on("error", (error) => { console.error(error); process.exit(1); });
    return worker;
  });
  function feed() { for (const worker of crew) if (!worker.busy && queue.length) { const job = queue.shift(); worker.busy = true; worker.postMessage(job); } }
  const send = (worker, type, payload) => new Promise((resolve, reject) => { const id = next++; waiting.set(id, { resolve, reject }); if (worker) worker.postMessage({ id, type, data: payload }); else { queue.push({ id, type, data: payload }); feed(); } });
  return { run: (type, payload) => send(null, type, payload), all: (type, payload) => Promise.all(crew.map((worker) => send(worker, type, payload))), dismiss: () => crew.forEach((worker) => worker.terminate()) };
}

function merge(layers) {
  const total = (key) => layers.reduce((s, l) => s + l[key].length, 0);
  const m = { positions: new Float32Array(total("positions")), flat: new Float32Array(total("positions")), indices: new Uint32Array(total("indices")), ids: new Uint8Array(total("ids")), weights: new Uint8Array(total("weights")), edges: new Uint8Array(total("edges")), densities: new Float32Array(total("densities")), layers: new Uint8Array(total("densities")) };
  let v = 0, i = 0, t = 0;
  layers.forEach((l, n) => {
    m.positions.set(l.positions, v * 3); m.flat.set(l.flat ?? l.positions, v * 3); m.ids.set(l.ids, v * 4); m.weights.set(l.weights, v * 4); m.edges.set(l.edges, v); m.densities.set(l.densities, t); m.layers.fill(n, t, t + l.densities.length);
    for (let k = 0; k < l.indices.length; k++) m.indices[i + k] = l.indices[k] + v;
    v += l.positions.length / 3; i += l.indices.length; t += l.densities.length;
  });
  return m;
}

/** Rounds everything to what the file can hold, so the texture is baked against exactly what the game draws. */
function settleNumbers(figure, { positions, indices }, { source, uvs }, size) {
  const step = .0002, low = [1e9, 1e9, 1e9];
  for (let i = 0; i < positions.length; i++) low[i % 3] = Math.min(low[i % 3], positions[i]);
  const box = { low: low.map((v) => Math.floor(v * 50 - 1) / 50), step };
  const places = Int32Array.from(positions, (v, i) => Math.round((v - box.low[i % 3]) / step)), real = Float32Array.from(places, (q, i) => q * step + box.low[i % 3]);
  const spots = Int32Array.from(uvs, (v) => Math.round(v * 2048 / size));
  return {
    box, places, spots, positions: real, normals: smoothNormals(real, indices, real.length / 3), uvs: Float32Array.from(spots, (q) => q * size / 2048),
    /** Point values repeated for every corner. */
    spread: (array) => { const out = new Float32Array(source.length * 3); source.forEach((v, c) => { for (let k = 0; k < 3; k++) out[c * 3 + k] = array[v * 3 + k]; }); return out; },
  };
}

/** The direction of v at every spot, rounded and read back the way the shader does it. */
function grainOf(position, uv, index) {
  const surface = new Uint8Array(uv.length * 2), out = new Float32Array(position.length); layGrain({ index, position, uv, surface });
  for (let s = 0; s < out.length / 3; s++) {
    const x = surface[s * 4 + 2] / 127.5 - 1, y = surface[s * 4 + 3] / 127.5 - 1, z = 1 - Math.abs(x) - Math.abs(y);
    out.set(z < 0 ? [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1), z] : [x, y, z], s * 3);
  }
  return out;
}

function volumeFor(layers) {
  const low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9], cell = .008;
  for (const { positions } of layers) for (let i = 0; i < positions.length; i++) { low[i % 3] = Math.min(low[i % 3], positions[i]); high[i % 3] = Math.max(high[i % 3], positions[i]); }
  const origin = low.map((v) => v - .05);
  return { origin, cell, size: high.map((v, i) => Math.ceil((v + .05 - origin[i]) / cell)) };
}

/** Layers and models that hang on bones that swing, by name, each with the largest share of such a bone in it. */
function swayed(figure, { indices, layers, ids, weights }) {
  const most = new Map(), tell = (name, share) => { if (share > .02 && share > (most.get(name) ?? 0)) most.set(name, share); };
  if (!figure.adrift.size) return most;
  const shares = Array.from({ length: ids.length / 4 }, (_, v) => [0, 1, 2, 3].reduce((sum, i) => sum + (figure.adrift.has(ids[v * 4 + i]) ? weights[v * 4 + i] / 255 : 0), 0));
  indices.forEach((v, i) => tell(figure.layers[layers[Math.floor(i / 3)]].name, shares[v]));
  for (const { name, positions, weigh } of figure.models) for (let v = 0; v < positions.length; v += 3) tell(name, figure.sways(weigh, positions[v], positions[v + 1], positions[v + 2]));
  return most;
}

/** Which points were cut in the stance already. */
function inPlace(figure, { indices, layers, positions }) {
  const there = new Uint8Array(positions.length / 3); for (let i = 0; i < indices.length; i++) if (figure.layers[layers[Math.floor(i / 3)]].posed) there[indices[i]] = 1;
  return (v) => there[v] === 1;
}

/** The way a layer is longest, found by turning a guess towards its spread again and again. */
function longest({ positions, indices, layers }, layer) {
  const points = [...new Set(indices.filter((_, i) => layers[Math.floor(i / 3)] === layer))].map((v) => positions.subarray(v * 3, v * 3 + 3)), middle = [0, 1, 2].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length);
  let way = [.3, 1, .2];
  for (let i = 0; i < 24; i++) {
    const next = [0, 0, 0];
    for (const p of points) { const d = p.map((v, k) => v - middle[k]), along = d[0] * way[0] + d[1] * way[1] + d[2] * way[2]; for (let k = 0; k < 3; k++) next[k] += d[k] * along; }
    const l = Math.hypot(...next) || 1; way = next.map((v) => v / l);
  }
  return way;
}
/** A direction in two numbers: folded onto a square, the way the shader opens it again. */
function packed([x, y, z]) {
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z), u = x / l, v = y / l;
  return (z < 0 ? [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)] : [u, v]).map((n) => Math.round(n * 50) / 50);
}

/** Lays the arrays out the way the file wants them and appends hand-modelled parts such as eyes. */
function withModels(figure, merged, { indices, source }, { box, places, spots }, pose) {
  const points = { positions: [...places], ids: [...merged.ids], weights: [...merged.weights], edge: [...merged.edges], surface: new Array(places.length / 3).fill(0), layer: new Array(places.length / 3).fill(0) };
  const corners = { point: [...source], uvs: [...spots] }, triangles = [...indices];
  const kinds = figure.layers.map(({ surface, trim, open, strength, fibre }, i) => figure.surfaceOf(surface, trim, open, { ...strength && { strength }, ...presets[surface]?.kind === "wood" && { fibre: packed(fibre ?? longest(merged, i)) } }));
  for (let i = 0; i < merged.indices.length; i++) { const layer = merged.layers[Math.floor(i / 3)]; points.surface[merged.indices[i]] = kinds[layer]; points.layer[merged.indices[i]] = layer; }
  if (pose) points.ids.forEach((_, i) => { points.ids[i] = 0; points.weights[i] = i % 4 ? 0 : 255; }); // no bones, no weights
  for (const model of figure.models) {
    const base = points.surface.length, corner = corners.point.length, surface = figure.surfaceOf(model.surface);
    if (!model.positions.every(Number.isFinite)) throw new Error(`${model.name} has points that are nowhere`);
    for (let v = 0; v < model.positions.length / 3; v++) {
      const { ids, weights } = strongest(model.weigh(model.positions[v * 3], model.positions[v * 3 + 1], model.positions[v * 3 + 2])), at = model.positions.slice(v * 3, v * 3 + 3), there = pose && !model.posed ? carried(pose, at, ids, weights) : at;
      for (let c = 0; c < 3; c++) points.positions.push(Math.round((there[c] - box.low[c]) / box.step));
      points.ids.push(...pose ? [0, 0, 0, 0] : ids); points.weights.push(...pose ? [255, 0, 0, 0] : weights); points.edge.push(model.surface === "hair" ? Math.min(Math.round((model.ends?.[v] ?? 99) * EDGE), 255) : 0); points.surface.push(surface); points.layer.push(figure.layers.length + figure.models.indexOf(model));
      // A quarter millimetre of strand and 32 shades of light are plenty.
      const [fineU, fineV] = model.soak ? [8, 64] : [1, 1];
      corners.point.push(base + v); corners.uvs.push(Math.round(model.uvs[v * 2] * 2048 / fineU) * fineU, Math.round(model.uvs[v * 2 + 1] * 2048 / fineV) * fineV);
    }
    for (const i of model.indices) triangles.push(i + corner);
  }
  return { points, corners, triangles };
}

for (const name of names) await bake(name);
