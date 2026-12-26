import * as THREE from "three";

const tall = 2.1;

/** Where the visitor stands in the picture, in pixels, so that whatever floats above the world can keep clear of him. */
export function createSilhouette() {
  const spot = new THREE.Vector3();
  const box = { left: 0, right: 0, top: 0, bottom: 0 };
  return {
    box,
    follow(visitor: THREE.Vector3, camera: THREE.Camera, width: number, height: number) {
      const middle = (spot.copy(visitor).project(camera).x * .5 + .5) * width;
      box.bottom = (-spot.y * .5 + .5) * height;
      spot.copy(visitor).y += tall;
      box.top = (-spot.project(camera).y * .5 + .5) * height;
      const half = (box.bottom - box.top) * .35;
      box.left = middle - half;
      box.right = middle + half;
    },
    /** `slack` keeps a decision once made from flipping back at the very edge. */
    covered: (left: number, top: number, right: number, bottom: number, slack = 0) =>
      left < box.right + slack && right > box.left - slack && top < box.bottom + slack && bottom > box.top - slack,
  };
}
