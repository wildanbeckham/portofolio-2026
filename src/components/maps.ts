import { anglerSpot, createMeadow } from "@/components/meadow";
import { campSpot, createMeadowLife, fireSpot } from "@/components/meadow-life";
import { potSpot } from "@/components/swamp-stall";
import { createSwamp } from "@/components/swamp";
import { castleSpot, createLife, fisherSpot } from "@/components/swamp-life";
import type { Point } from "@/components/world-kit";

const reach = { statue: 2.15, portal: 2.1, npc: 1.8 };

const swampStations = [
  { x: 0, z: 0, kind: "statue", reach: reach.statue, labelY: 3.8, approach: 1.9 },
  { x: -3.5, z: -12, kind: "portal", reach: reach.portal, labelY: 3.1, approach: 1.15 },
  { x: 15, z: -7.5, kind: "portal", reach: reach.portal, labelY: 3.1, approach: 1.15 },
  { x: 12.5, z: 7.5, kind: "npc", reach: reach.npc, labelY: 3.1, approach: 1.3 },
];
const swampMill = { x: -13, z: -3.5 };
const meadowStations = [
  { x: 0, z: 0, kind: "statue", reach: reach.statue, labelY: 2.65, approach: 1.9 },
  { x: -9, z: -13, kind: "portal", reach: reach.portal, labelY: 3.1, approach: 1.15 },
  { x: 17, z: -9, kind: "portal", reach: reach.portal, labelY: 3.1, approach: 1.15 },
  { x: 14.6, z: 8.4, kind: "npc", reach: reach.npc, labelY: 3.3, approach: 1.3 },
];
const meadowMill = { x: -20, z: -3.5 };

/** Everything that differs between worlds; movement, portals and dialogs are shared. */
export const maps = {
  swamp: {
    stations: swampStations,
    spawn: { x: 0, z: 2.8 },
    mill: { ...swampMill, turn: .35, scale: 1, ruined: true },
    // Winding trails from the altar to every point of interest.
    trails: [
      [swampStations[0], { x: -2.6, z: -4 }, { x: -1.6, z: -8.5 }, swampStations[1]],
      [swampStations[0], { x: 4.5, z: -2.6 }, { x: 9, z: -6.6 }, swampStations[2]],
      [swampStations[0], { x: 4.4, z: 3.8 }, { x: 8.6, z: 4.4 }, swampStations[3]],
      [swampStations[0], { x: -5, z: 1.2 }, { x: -9, z: -1.6 }, swampMill],
    ],
    clearings: [{ ...castleSpot, r: 4.2 }, { ...fisherSpot, r: 2.4 }],
    /** Fires that burn here anyway, for the ears, and for a camera that cannot look through their smoke. */
    fires: [] as Point[],
    /** What is cooking, for the ears as well. */
    pots: [potSpot] as Point[],
    createLand: createSwamp,
    createLife,
    palette: { stone: "#56645a", dark: "#26332c", pale: "#b4bfae", accent: "#4ea783", millRoof: "#4ea783" },
    portal: { low: "#104a3b", high: "#7af0bd", energy: "#96ebc8", glow: 14 },
    sunOffset: [-11, 18, 5],
    /** How many point lights there are in the end: portals, stall, braziers and his lantern. Three writes the number into every shader, and those of the people are begun before the land is. */
    lamps: 5,
    day: { sky: "#c3d3c4", ground: "#2c3126", fill: 2.6, sun: "#e6dfbf", key: 2.5, lantern: 8 },
    night: { sky: "#7fa3a6", ground: "#2c3126", fill: 1.7, sun: "#8fb9cf", key: 2, lantern: 10 },
    camera: { fov: 36, side: .39, height: .62, back: .855, aim: .7, far: 120 },
  },
  meadow: {
    stations: meadowStations,
    spawn: { x: 3.5, z: 2.5 },
    mill: { ...meadowMill, turn: .75, scale: 1.55, ruined: false },
    trails: [
      [meadowStations[0], { x: -3.4, z: -3.4 }, { x: -5.6, z: -8.6 }, meadowStations[1]],
      [meadowStations[0], { x: 5.4, z: -1.4 }, { x: 11, z: -5.8 }, meadowStations[2]],
      [meadowStations[0], { x: 4.2, z: 4.2 }, { x: 9.6, z: 5.4 }, meadowStations[3]],
      [meadowStations[0], { x: -6, z: 1.6 }, { x: -13, z: -.4 }, meadowMill],
    ],
    clearings: [{ ...campSpot, r: 4.6 }, { ...anglerSpot, r: 2 }],
    fires: [fireSpot] as Point[],
    pots: [fireSpot] as Point[],
    createLand: createMeadow,
    createLife: createMeadowLife,
    palette: { stone: "#8b8468", dark: "#3b3f3a", pale: "#cfc4a0", accent: "#3f6f9c", millRoof: "#8e3a2e" },
    portal: { low: "#27466e", high: "#ffe0a0", energy: "#ffd98a", glow: 5 },
    sunOffset: [-15, 13, -5],
    lamps: 3,
    day: { sky: "#c9d3bd", ground: "#7a6d2c", fill: 2, sun: "#ffdf9e", key: 4, lantern: 0 },
    night: { sky: "#6b86b5", ground: "#20261c", fill: 1.7, sun: "#a9c4ff", key: 2, lantern: 0 },
    // A low camera keeps the painted sky and the far castle in view.
    camera: { fov: 40, side: .42, height: .36, back: .92, aim: 2.7, far: 420 },
  },
} as const;
