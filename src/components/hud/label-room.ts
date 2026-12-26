import { useEffect, type RefObject } from "react";

const margin = 8;
/** Rounding must not hide a label that fits exactly. */
const whole = .98;

/**
 * Labels follow their stations, and on the way they would cross the title, the guide, a notice or the
 * controls. A label is there while it fits completely below the guide, or beside it below the header and
 * whatever is being announced, and above the controls. To the sides it keeps clear of a notch, as the header
 * does. The browser keeps watch, so nothing is measured while the world moves.
 */
export function useLabelRoom(labels: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const layer = labels.current;
    const shell = layer?.parentElement;
    const [header, notices, guide, controls] = [".world-header", ".notices", ".world-guide", ".world-bottom"].map((name) => shell?.querySelector(name));
    if (!layer || !shell || !header || !notices || !guide || !controls) return;
    let watching: IntersectionObserver[] = [];

    function watch() {
      watching.forEach((observer) => observer.disconnect());
      const { top, left, right, bottom } = shell!.getBoundingClientRect();
      const { height: announced, bottom: noticesEnd } = notices!.getBoundingClientRect();
      const { left: start, right: end, bottom: headerEnd } = header!.getBoundingClientRect();
      const ceiling = Math.max(headerEnd, announced && noticesEnd);
      const [before, after] = [start - left, right - end].map(Math.round);
      const { bottom: guideEnd, right: guideSide } = guide!.getBoundingClientRect();
      const below = Math.round(bottom - controls!.getBoundingClientRect().top) + margin;
      const rooms = [
        `-${Math.round(Math.max(guideEnd, ceiling) - top) + margin}px -${after}px -${below}px -${before}px`,
        `-${Math.round(ceiling - top) + margin}px -${after}px -${below}px -${Math.round(guideSide - left) + margin}px`,
      ];
      const fits = rooms.map(() => new Set<Element>());
      watching = rooms.map((rootMargin, room) => {
        const observer = new IntersectionObserver((entries) => {
          for (const { target, intersectionRatio } of entries) {
            if (intersectionRatio >= whole) fits[room].add(target); else fits[room].delete(target);
            (target as HTMLElement).inert = !fits.some((labelsIn) => labelsIn.has(target));
          }
        }, { root: shell, rootMargin, threshold: whole });
        for (const label of layer!.children) observer.observe(label);
        return observer;
      });
    }

    const resized = new ResizeObserver(watch);
    [shell, header, notices, guide, controls].forEach((element) => resized.observe(element));
    return () => { resized.disconnect(); watching.forEach((observer) => observer.disconnect()); };
  }, [labels]);
}
