import { useSyncExternalStore } from "react";
import { mapOrder, type MapId } from "@/data/maps";

const listeners = new Set<() => void>();
let current: MapId | undefined;

function read(): MapId {
  if (!current) {
    let stored: string | null = null;
    try { stored = localStorage.getItem("map"); } catch { /* The default map works without storage. */ }
    current = mapOrder.find((id) => id === stored) ?? "swamp";
  }
  return current;
}

export function setMap(next: MapId) {
  current = next;
  try { localStorage.setItem("map", next); } catch { /* Keep switching usable when storage is blocked. */ }
  listeners.forEach((listener) => listener());
}

export function useMap() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, read, () => "swamp" as const);
}
