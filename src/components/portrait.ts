import * as THREE from "three";
import { createCast } from "@/components/people/cast";
import type { Action } from "@/components/people/motion";
import { breathe } from "@/components/people/sculpt";
import { animatePortal } from "@/components/portals";

/** Somebody at a fixed place, in the world as well as in a portrait. */
export type Pose = { name: string; act: Action; at: readonly [number, number, number]; turn: number; scale: number };
/** Things are copied from the world. People come in person: a body belongs to the stage it stands on. */
export type Subject = {
  set?: THREE.Object3D; star?: Pose;
  /** Made of stone, or fast asleep. */
  still?: boolean;
  /** What has to fit into the picture: how wide, how high, and how far up its middle is. */
  frame?: readonly [number, number, number];
};

/** A gate is as wide as it is high. */
const gate = [4.2, 4.2, 1.55] as const;
/** Seconds a greeting takes, and at least so long he then just stands there and looks back. */
const greeting = 2.8;
const rest = 16;

/** The small stage beside an open section: whatever the visitor came in through, up close, in a canvas of its own. One at a time. */
export function createPortraits(subjects: readonly Subject[], ground: THREE.ColorRepresentation, reduced: MediaQueryList) {
  let close: (() => void) | undefined;

  function show(host: HTMLDivElement, index: number) {
    close?.();
    const { set, star, still = false, frame: [across, up, center] = gate } = subjects[index] ?? {};
    if (!set && !star) return;
    const view = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    view.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    view.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    view.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(view.domElement);
    const model = set?.clone(true) ?? new THREE.Group();
    model.position.set(0, 0, 0);
    model.rotation.set(0, -.18, 0);
    // Share world geometry; animated uniforms belong to the portrait alone.
    const vortex = model.getObjectByName("vortex") as THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial> | undefined;
    if (vortex) vortex.material = vortex.material.clone();
    const updatePortal = vortex ? animatePortal(model) : undefined;
    const stage = new THREE.Scene();
    stage.add(model);
    const fill = new THREE.HemisphereLight(0xe4f5ed, ground, 3);
    const key = new THREE.DirectionalLight(0xfff7e6, 3);
    key.position.set(-3, 6, 5);
    stage.add(fill, key);
    const lens = new THREE.PerspectiveCamera(34, 1, .1, 40);
    const cast = createCast({ renderer: view, scene: stage, camera: lens, onArrival: draw, still: () => still || reduced.matches });
    const person = star && cast.invite(star.name, true);
    if (star && person) {
      model.add(person.root);
      person.root.position.set(...star.at);
      person.root.rotation.y = star.turn;
      person.root.scale.setScalar(star.scale);
      person.settle(star.act, still ? null : lens.position);
    }
    let time = 0;
    /** What the star does, and for how much longer. He greets once, and never by the clock after that. */
    const turn = { act: "idle" as Action, left: .5, greeted: false };
    let previous = 0;
    let inView = true;
    let closed = false;
    function draw() {
      if (closed) return;
      const frozen = reduced.matches;
      updatePortal?.(frozen ? 0 : time, true);
      view.render(stage, lens);
      host.dataset.previewTime = (frozen ? 0 : time).toFixed(3);
    }
    function tick(now: number) {
      // Whoever reads this for every picture is not told of a change any more.
      if (reduced.matches) return schedule();
      const dt = Math.min((now - (previous || now)) / 1000, .04);
      time += dt;
      previous = now;
      if (star && person?.figure) {
        turn.left -= dt;
        if (turn.left <= 0) {
          const again = turn.greeted && Math.random() < .7 ? "look" : star.act;
          Object.assign(turn, turn.act === "idle" ? { act: again, left: greeting, greeted: true } : { act: "idle", left: rest * (1 + Math.random()) });
        }
        person.update({ dt, speed: 0, action: turn.act, look: turn.act === "look" ? null : lens.position });
      }
      draw();
    }
    function schedule() {
      if (closed) return;
      previous = 0;
      if (reduced.matches && star && !still) person?.settle(star.act, lens.position);
      view.setAnimationLoop(!document.hidden && inView && !reduced.matches && !still ? tick : null);
      draw();
    }
    function resize() {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      view.setSize(width, height, false);
      lens.aspect = width / height;
      lens.updateProjectionMatrix();
      // On a small stage whoever stands is seen from the knees up.
      const share = height < 220 && up > across ? .7 : 1;
      const middle = center + up * (1 - share) * .38;
      const distance = Math.max(up, across / lens.aspect) * share / (2 * Math.tan(THREE.MathUtils.degToRad(17)));
      lens.position.set(distance * .25, middle + distance * .18, distance);
      lens.lookAt(0, middle, 0);
      draw();
    }
    function themeChange() {
      const isDark = document.documentElement.classList.contains("dark");
      fill.intensity = isDark ? 2.5 : 3;
      key.color.set(isDark ? "#c3ddd8" : "#fff7e6");
      cast.setNight(isDark);
      draw();
    }
    function lostContext(event: Event) {
      event.preventDefault();
      cleanup();
      host.dataset.preview = "error";
    }
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    const visibility = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; schedule(); });
    visibility.observe(host);
    const theme = new MutationObserver(themeChange);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    reduced.addEventListener("change", schedule);
    document.addEventListener("visibilitychange", schedule);
    view.domElement.addEventListener("webglcontextlost", lostContext);
    function cleanup() {
      if (closed) return;
      closed = true;
      view.setAnimationLoop(null);
      observer.disconnect(); visibility.disconnect(); theme.disconnect();
      reduced.removeEventListener("change", schedule);
      document.removeEventListener("visibilitychange", schedule);
      view.domElement.removeEventListener("webglcontextlost", lostContext);
      vortex?.material.dispose();
      cast.dispose();
      view.dispose(); view.forceContextLoss(); view.domElement.remove();
      if (close === cleanup) close = undefined;
    }
    close = cleanup;
    resize(); themeChange(); schedule();
    // An empty stage is not worth looking at, neither while somebody is on the way nor when he cannot come.
    // The very first drawing keeps the graphics card busy, and nobody should see that.
    void cast.ready().then(breathe).then(breathe).then(() => { if (closed) return; schedule(); host.dataset.preview = set || person?.figure ? "ready" : "error"; });
    return cleanup;
  }
  return { show, close: () => close?.() };
}
