// Registre des objets visables au viseur (joueurs, objets de l'inventaire, soi-même).

import { useEffect, useSyncExternalStore, type RefObject } from "react";
import type * as THREE from "three";
import { getState, type FxItem } from "../net/store.ts";

export type Target = { kind: "player"; id: string } | { kind: "self" } | { kind: "item"; index: number };

export const interactive = new Map<THREE.Object3D, Target>();

export function useInteractive(ref: RefObject<THREE.Object3D | null>, target: Target | null) {
  const key = target ? JSON.stringify(target) : "";
  useEffect(() => {
    const obj = ref.current;
    if (!obj || !target) return;
    interactive.set(obj, target);
    return () => {
      interactive.delete(obj);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, key]);
}

// Petit magasin pour la cible survolée (évite de re-rendre toute l'interface).
let hovered: Target | null = null;
const hoverListeners = new Set<() => void>();
export function setHovered(t: Target | null) {
  const same = JSON.stringify(t) === JSON.stringify(hovered);
  if (same) return;
  hovered = t;
  hoverListeners.forEach((l) => l());
}
export function getHovered() {
  return hovered;
}
export function useHovered() {
  return useSyncExternalStore(
    (l) => {
      hoverListeners.add(l);
      return () => hoverListeners.delete(l);
    },
    () => hovered,
  );
}

/** Dernier événement d'animation correspondant, encore en cours. */
export function activeFx<T extends FxItem["ev"]["type"]>(
  type: T,
  durationMs: number,
  pred: (ev: Extract<FxItem["ev"], { type: T }>) => boolean = () => true,
): { ev: Extract<FxItem["ev"], { type: T }>; elapsed: number } | null {
  const now = performance.now();
  const list = getState().fx;
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i];
    if (f.ev.type !== type) continue;
    const elapsed = now - f.t;
    if (elapsed < 0) continue; // pas encore commencé
    if (elapsed > durationMs) return null;
    const ev = f.ev as Extract<FxItem["ev"], { type: T }>;
    if (pred(ev)) return { ev, elapsed };
  }
  return null;
}
