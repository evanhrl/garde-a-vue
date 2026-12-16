import { randomInt } from "node:crypto";

/** Générateur aléatoire : renvoie un entier dans [min, max] inclus. */
export interface Rng {
  int(min: number, max: number): number;
}

/** Hasard cryptographique pour les vraies parties. */
export const cryptoRng: Rng = {
  int: (min, max) => randomInt(min, max + 1),
};

/** Hasard reproductible pour les tests (mulberry32). */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { int: (min, max) => min + Math.floor(next() * (max - min + 1)) };
}

/** Hasard piloté pour les tests : renvoie les valeurs dans l'ordre (bornées). */
export function scriptedRng(values: number[], fallback: Rng = seededRng(1)): Rng {
  const queue = [...values];
  return {
    int(min, max) {
      if (queue.length === 0) return fallback.int(min, max);
      const v = queue.shift()!;
      return Math.min(max, Math.max(min, v));
    },
  };
}

export function shuffle<T>(arr: T[], rng: Rng): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pick<T>(arr: readonly T[], rng: Rng): T {
  return arr[rng.int(0, arr.length - 1)];
}
