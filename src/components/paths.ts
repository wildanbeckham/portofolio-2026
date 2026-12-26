import type { Point } from "@/components/world-kit";

const step = .5;
const [columns, rows] = [114, 88];
const left = -columns * step / 2;
const top = -rows * step / 2;
const neighbours = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]] as const;

/** Hands out the cheapest first. */
function createQueue() {
  const items: [number, number][] = [];
  return {
    add(cost: number, index: number) {
      let at = items.length;
      items.push([cost, index]);
      for (let above = (at - 1) >> 1; at > 0 && items[above][0] > cost; above = (at - 1) >> 1) { [items[at], items[above]] = [items[above], items[at]]; at = above; }
    },
    /** -1 when nothing is left. */
    next() {
      const first = items[0];
      const last = items.pop();
      if (!first || !last) return -1;
      if (items.length) {
        items[0] = last;
        for (let at = 0; ;) {
          const [a, b] = [at * 2 + 1, at * 2 + 2];
          let least = at;
          if (a < items.length && items[a][0] < items[least][0]) least = a;
          if (b < items.length && items[b][0] < items[least][0]) least = b;
          if (least === at) break;
          [items[at], items[least]] = [items[least], items[at]];
          at = least;
        }
      }
      return first[1];
    },
  };
}

/** Knows the way around everything that stands still. Survey the map once everything is in its place. */
export function createPaths(isFree: (x: number, z: number) => boolean) {
  const ground = new Uint8Array(columns * rows);
  /** Room enough for a whole person, not just for the middle of one. */
  const isRoomy = (x: number, z: number) => isFree(x, z) && isFree(x + step / 2, z) && isFree(x - step / 2, z) && isFree(x, z + step / 2) && isFree(x, z - step / 2);
  const cell = ({ x, z }: Point) => {
    const i = Math.min(columns - 1, Math.max(0, Math.round((x - left) / step)));
    const j = Math.min(rows - 1, Math.max(0, Math.round((z - top) / step)));
    return j * columns + i;
  };
  const place = (index: number): Point => ({ x: left + index % columns * step, z: top + Math.floor(index / columns) * step });
  /** Nothing stands on the line itself. */
  function isOpen(from: Point, to: Point) {
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / .25);
    for (let i = 1; i < steps; i++) if (!isFree(from.x + (to.x - from.x) * i / steps, from.z + (to.z - from.z) * i / steps)) return false;
    return true;
  }
  /** Whether somebody can walk there in a straight line. Where he stands and where he wants to go does not count: he is there already, or will manage. */
  function isClear(from: Point, to: Point) {
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / .25);
    const [start, end] = [cell(from), cell(to)];
    for (let i = 1; i < steps; i++) {
      const here = cell({ x: from.x + (to.x - from.x) * i / steps, z: from.z + (to.z - from.z) * i / steps });
      if (!ground[here] && here !== start && here !== end) return false;
    }
    // The grid is coarse. Only what passes on it is worth a closer look.
    return isOpen(from, to);
  }
  return {
    /** The nearest place with room to stand. */
    nearest(to: Point): Point {
      if (isRoomy(to.x, to.z)) return to;
      let best = cell(to);
      let least = Infinity;
      for (let index = 0; index < ground.length; index++) {
        if (!ground[index]) continue;
        const { x, z } = place(index);
        const far = Math.hypot(x - to.x, z - to.z);
        if (far < least) { least = far; best = index; }
      }
      return place(best);
    },
    survey() {
      const wide = columns + 1;
      const look = (dx: number, dz: number) => Uint8Array.from({ length: wide * (rows + 1) }, (_, index) => Number(isFree(left + index % wide * step - dx, top + Math.floor(index / wide) * step - dz)));
      // The same as isRoomy() everywhere. What lies halfway between two places belongs to both, so nothing is asked twice.
      const [middle, beside, before] = [look(0, 0), look(step / 2, 0), look(0, step / 2)];
      for (let index = 0; index < ground.length; index++) {
        const at = Math.floor(index / columns) * wide + index % columns;
        ground[index] = middle[at] & beside[at] & beside[at + 1] & before[at] & before[at + wide];
      }
    },
    /** The corners to walk to, one after the other, until within reach of the goal. Null when there is no way. */
    find(from: Point, to: Point, within: number): Point[] | null {
      if (isClear(from, to)) return [{ ...to }];
      const start = cell(from);
      const near = Math.max(within, step * .75);
      const ahead = (index: number) => { const { x, z } = place(index); return Math.hypot(x - to.x, z - to.z); };
      const cost = new Float32Array(ground.length).fill(Infinity);
      const came = new Int32Array(ground.length).fill(-1);
      const queue = createQueue();
      queue.add(0, start);
      // From a spot the grid has no room for, the first step is taken by eye as well.
      if (!ground[start]) for (let index = 0; index < ground.length; index++) {
        const there = ground[index] ? place(index) : from;
        const first = Math.hypot(there.x - from.x, there.z - from.z);
        if (there === from || first > 1.4 || !isOpen(from, there)) continue;
        cost[index] = first;
        came[index] = start;
        queue.add(first + ahead(index), index);
      }
      let end = -1;
      cost[start] = 0;
      for (let here = queue.next(); here >= 0; here = queue.next()) {
        const rest = ahead(here);
        // Between a log and a table the grid sees no room: the last step is taken by eye.
        if (rest <= near || rest < 1.4 && isOpen(place(here), to)) { end = here; break; }
        for (const [di, dj, length] of neighbours) {
          const i = here % columns + di;
          const j = Math.floor(here / columns) + dj;
          if (i < 0 || j < 0 || i >= columns || j >= rows) continue;
          const next = j * columns + i;
          // Never between two things that touch at a corner.
          if (!ground[next] || di && dj && !(ground[here + di] && ground[here + dj * columns])) continue;
          const total = cost[here] + length * step;
          if (total >= cost[next] - 1e-4) continue;
          cost[next] = total;
          came[next] = here;
          queue.add(total + ahead(next), next);
        }
      }
      if (end < 0) return null;
      const way: Point[] = [];
      for (let index = end; index !== start && index >= 0; index = came[index]) way.unshift(place(index));
      if (Math.hypot(place(end).x - to.x, place(end).z - to.z) > .05 && isFree(to.x, to.z)) way.push({ ...to });
      // Nobody walks in steps of a grid: cut every corner that can be cut.
      const corners: Point[] = [];
      let here: Point = from;
      while (way.length) {
        let far = way.length - 1;
        while (far > 0 && !isClear(here, way[far])) far--;
        corners.push(here = way[far]);
        way.splice(0, far + 1);
      }
      return corners;
    },
  };
}
