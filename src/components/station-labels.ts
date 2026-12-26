import * as THREE from "three";
import { createSilhouette } from "@/components/silhouette";

const gap = 6;
/** Once a label has stepped aside for the visitor, he has to be this far from it before it returns. */
const slack = 10;

/**
 * The buttons that float above the stations and open them. When two stations line up in the picture, the later one
 * in the list makes room for the earlier, so none ever covers another. And a label never covers the visitor: while he
 * walks behind its station it is gone.
 * Where the interface leaves no room for a label, the HUD hides it (see hud/label-room.ts).
 */
export function createStationLabels(layer: HTMLElement, stations: readonly { x: number; z: number; labelY: number }[]) {
  const labels = Array.from(layer.querySelectorAll("button"), (node, index) => ({
    node, station: stations[index], width: 0, height: 0, x: 0, y: 0, shift: 0, seen: false, over: false, shownX: -1, shownY: -1,
  })).filter(({ station }) => station);
  // The buttons outlive a map.
  for (const { node } of labels) node.dataset.over = "false";
  const spot = new THREE.Vector3();
  const silhouette = createSilhouette();
  let width = 1;
  let height = 1;

  /** How far a label has to move so that it clears the ones before it, up or down, whichever is nearer. */
  function clearance(index: number) {
    const label = labels[index];
    let shift = 0;
    for (let before = 0; before < index; before++) {
      const other = labels[before];
      if (!other.seen || Math.abs(other.x - label.x) >= (other.width + label.width) / 2 + gap) continue;
      const bottom = label.y + shift;
      const otherBottom = other.y + other.shift;
      const up = bottom - (otherBottom - other.height - gap);
      const down = otherBottom + gap - (bottom - label.height);
      if (up > 0 && down > 0) shift += up <= down ? -up : down;
    }
    return shift;
  }

  return {
    /** Sizes only change together with the screen. */
    measure(viewWidth: number, viewHeight: number) {
      width = viewWidth;
      height = viewHeight;
      for (const label of labels) { label.width = label.node.offsetWidth; label.height = label.node.offsetHeight; }
    },
    place(camera: THREE.Camera, visitor: THREE.Vector3, instant: boolean, dt: number) {
      const soon = 1 - Math.exp(-10.5 * dt);
      silhouette.follow(visitor, camera, width, height);
      for (let index = 0; index < labels.length; index++) {
        const label = labels[index];
        const { node, station } = label;
        spot.set(station.x, station.labelY, station.z).project(camera);
        const seen = spot.z >= -1 && spot.z <= 1 && Math.abs(spot.x) <= .9 && Math.abs(spot.y) <= .88;
        if (seen !== label.seen || label.shownX < 0) node.style.visibility = seen ? "visible" : "hidden";
        const isNew = seen && !label.seen;
        label.seen = seen;
        if (!seen) { label.shownX = 0; continue; }
        label.x = (spot.x * .5 + .5) * width;
        label.y = (-spot.y * .5 + .5) * height;
        const shift = clearance(index);
        label.shift = instant || isNew ? shift : label.shift + (shift - label.shift) * soon;
        const y = label.y + label.shift;
        const over = silhouette.covered(label.x - label.width / 2, y - label.height, label.x + label.width / 2, y, label.over ? slack : 0);
        if (over !== label.over) node.dataset.over = String(label.over = over);
        if (Math.abs(label.x - label.shownX) + Math.abs(y - label.shownY) < .1) continue;
        node.style.left = `${(label.shownX = label.x).toFixed(1)}px`;
        node.style.top = `${(label.shownY = y).toFixed(1)}px`;
      }
    },
  };
}
