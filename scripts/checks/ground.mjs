// The map in the head of the visitor from visitor.mjs, and how he finds his way with it.

/**
 * What anyone can see on the ground. Trails only make a route more attractive and water (x, z, radius) less so, so when
 * the land changes these cost time and never a failure. An open portal swallows whoever steps into it: that is a wall.
 */
export const sights = {
  swamp: {
    trails: [
      [[-1.4, -1.9], [-2.6, -3.8], [-2.5, -5.4], [-1.6, -8.2], [-2.1, -9.9], [-3.5, -12]], [[2.1, -1.1], [5.2, -3.2], [8.5, -6.3], [10.7, -7.1], [15, -7.5]],
      [[1.7, 1.6], [4.1, 3.7], [6, 4.1], [8.5, 4.4], [10.7, 5.9], [12.5, 7.5]], [[-2.2, .7], [-4.6, 1.2], [-6.1, .7], [-9.5, -1.9], [-13, -3.5]],
    ],
    water: [[-11, 8.5, 3.2], [-15.5, 6.3, 1.9], [10.5, -5.7, 2.9], [8.3, -2.2, 1.8], [8.5, -8.2, 1.5], [2.3, 8.3, 2.3], [5, 10.5, 1.8], [7.5, 12.5, 2], [15.8, 2.8, 2.1], [14, 1.5, 1.4], [-3, -6.5, 1.8], [-5, -6.5, 1.3], [0, -8.2, 1.7], [2.5, -8.7, 1.4]],
    portals: [[-3.5, -12], [15, -7.5]], beasts: 2, berth: 1.15,
  },
  meadow: {
    trails: [
      [[-1.7, -1.6], [-3.6, -3.8], [-5.8, -8.9], [-9, -13]], [[2.3, -.5], [5.4, -1.4], [8.3, -3.6], [11.6, -6.2], [17, -9]],
      [[1.5, 1.7], [3.8, 4], [5.8, 4.7], [9.6, 5.4], [13.6, 7.8], [14.6, 8.4]], [[-2.2, .7], [-5.5, 1.6], [-8.3, 1.3], [-16.1, -1.7], [-20, -3.5]],
    ],
    water: [[-12.2, 10.5, 3.7], [-16, 10.3, 1.8], [-8.7, 9.3, 1.2]],
    portals: [[-9, -13], [17, -9]], beasts: 3, berth: 1.5,
  },
};
/** All the way around whatever stands in the middle of every map. */
const ringTrail = [[2, 1.2], [2.2, -.8], [0, -2.2], [-2, -1], [-2, 1], [0, 2.4], [2, 1.2]];

const cell = .3;
/** This close to a portal the visitor only dares small steps toward it. */
export const caution = 2.4;
const [columns, rows] = [181, 161];
const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** The map in the visitor's head. Unknown ground counts as free until he has bumped into something there. */
export class Ground {
  walls = new Map();
  /** How often he has bumped into the same thing while somebody was close. */
  tries = new Map();
  /** Never a way through, not even where he has set foot by mistake. */
  portals = new Set();
  /** The ground around them: a wider curve is quicker. */
  mouths = new Set();
  /** Trails, and wherever somebody has walked. */
  worn = new Set();
  walked = new Set();
  /** What looks like a bad idea: water, and whatever lies close to something he bumped into. */
  doubt = new Map();
  constructor(map) {
    for (const trail of [...sights[map].trails, ringTrail]) for (let i = 1; i < trail.length; i++) {
      const [[ax, az], [bx, bz]] = [trail[i - 1], trail[i]];
      const count = Math.ceil(Math.hypot(bx - ax, bz - az) / .15);
      for (let k = 0; k <= count; k++) for (const [ox, oz] of [[0, 0], [cell, 0], [-cell, 0], [0, cell], [0, -cell]]) this.worn.add(this.at(ax + (bx - ax) * k / count + ox, az + (bz - az) * k / count + oz));
    }
    for (const [px, pz] of sights[map].portals) {
      for (let x = -1.2; x <= 1.2; x += cell) for (let z = -1.05; z <= 1.05; z += cell) this.portals.add(this.at(px + x, pz + z));
      for (let x = -caution; x <= caution; x += cell) for (let z = -caution; z <= caution; z += cell) if (Math.hypot(x, z) <= caution) this.mouths.add(this.at(px + x, pz + z));
    }
    for (const [px, pz, r] of sights[map].water) this.suspect(px, pz, r, 4);
  }
  at(x, z) { return (Math.round(z / cell) + (rows - 1) / 2) * columns + Math.round(x / cell) + (columns - 1) / 2; }
  spot(key) { return { x: (key % columns - (columns - 1) / 2) * cell, z: (Math.floor(key / columns) - (rows - 1) / 2) * cell }; }
  suspect(x, z, r, weight) {
    for (let dx = -r; dx <= r; dx += cell) for (let dz = -r; dz <= r; dz += cell) if (Math.hypot(dx, dz) <= r) {
      const key = this.at(x + dx, z + dz);
      this.doubt.set(key, Math.min(6, (this.doubt.get(key) ?? 0) + weight));
    }
  }
  /**
   * Something beside him stops him on one axis. Whoever is just passing moves on, a tree does not. Which of the two it was
   * he only learns by trying again, so what keeps stopping him is remembered longer every time.
   */
  bump({ x, z }, dx, dz, passing) {
    const here = this.at(x, z);
    const there = this.at(x + dx * .24, z + dz * .24);
    const key = there === here ? here + dx + dz * columns : there;
    const isNew = !this.walls.has(key);
    // Where somebody has walked before there is no tree either.
    const unsure = passing || this.walked.has(key);
    const tries = this.tries.get(key) ?? 0;
    if (unsure) this.tries.set(key, tries + 1);
    this.walls.set(key, Math.max(this.walls.get(key) ?? 0, unsure ? Date.now() + 1200 * 2 ** Math.min(tries, 5) : Infinity));
    if (isNew && !passing) this.suspect(x + dx * .5, z + dz * .5, .9, .8);
  }
  /** Where he stands is no wall. But touching the rim of a cell proves nothing: most of it may be water. */
  tread(x, z) {
    const key = this.at(x, z);
    const middle = this.spot(key);
    this.worn.add(key);
    if (Math.abs(x - middle.x) > .1 || Math.abs(z - middle.z) > .1) return;
    this.walked.add(key);
    this.walls.delete(key);
    this.tries.delete(key);
  }
  solid(key, now) { return this.portals.has(key) || (this.walls.get(key) ?? 0) > now; }
  /** Going on like this leads into a portal within so many units. */
  swallows({ x, z }, way, within) {
    for (let far = cell; far <= within; far += cell) if (this.portals.has(this.at(x + way.x * far, z + way.z * far))) return true;
    return false;
  }
  crowded(x, z, from, crowd) {
    return crowd.some((one) => { const gap = Math.hypot(one.x - x, one.z - z); return gap < one.r && gap < Math.hypot(one.x - from.x, one.z - from.z); });
  }
  /** Nothing is in the way of a straight line. Where nobody has been yet, that is only sure for a few steps. */
  clear(from, to, crowd, now) {
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const count = Math.ceil(length / .15);
    let last = this.at(from.x, from.z);
    for (let i = 1; i <= count; i++) {
      const [x, z] = [from.x + (to.x - from.x) * i / count, from.z + (to.z - from.z) * i / count];
      const key = this.at(x, z);
      if (key === last) continue;
      if (this.solid(key, now) || this.crowded(x, z, from, crowd) || (length > 2.4 && !this.worn.has(key))) return false;
      // Nobody slips through diagonally between two walls.
      const across = key % columns - last % columns;
      if (across && Math.abs(key - last) > 1 && this.solid(last + across, now) && this.solid(key - across, now)) return false;
      last = key;
    }
    return true;
  }
  /** The cheapest way to within reach of a point, or null when everything around is blocked. */
  route(from, to, within, crowd, now) {
    const start = this.at(from.x, from.z);
    const cost = new Map([[start, 0]]);
    const back = new Map();
    const done = new Set();
    // Sorted into buckets by estimated length: good enough, and much simpler than a heap.
    const open = [[start]];
    const near = Math.max(.7 * cell, within - .15);
    const rest = (key) => { const { x, z } = this.spot(key); return Math.max(0, Math.hypot(x - to.x, z - to.z) - near) / cell; };
    for (let bucket = 0; bucket < open.length; bucket++) for (const key of open[bucket] ?? []) {
      if (done.has(key)) continue;
      done.add(key);
      if (rest(key) === 0) {
        const route = [];
        for (let at = key; at !== undefined; at = back.get(at)) route.unshift(this.spot(at));
        return route;
      }
      const [i, j] = [key % columns, Math.floor(key / columns)];
      for (const [di, dj] of steps) {
        if (i + di < 1 || j + dj < 1 || i + di >= columns - 1 || j + dj >= rows - 1) continue;
        const next = key + di + dj * columns;
        if (done.has(next) || this.solid(next, now) || (di && dj && (this.solid(key + di, now) || this.solid(key + dj * columns, now)))) continue;
        const { x, z } = this.spot(next);
        if (this.crowded(x, z, from, crowd)) continue;
        const hugging = steps.slice(0, 4).filter(([ei, ej]) => this.solid(next + ei + ej * columns, now)).length;
        const total = cost.get(key) + Math.hypot(di, dj) * ((this.worn.has(next) ? .55 : 1 + (this.doubt.get(next) ?? 0)) + (this.mouths.has(next) ? 3 : 0)) + hugging * .6;
        if (total >= (cost.get(next) ?? Infinity)) continue;
        cost.set(next, total);
        back.set(next, key);
        (open[Math.max(bucket, Math.floor((total + rest(next) * .55) * 2))] ??= []).push(next);
      }
    }
    return null;
  }
}
