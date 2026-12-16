// Paramètres du joueur, mémorisés dans le navigateur.

export interface Settings {
  volume: number; // 0 à 1
  sensitivity: number; // 0.3 à 3
  quality: "basse" | "haute";
  name: string;
}

const KEY = "gav-settings";
const defaults: Settings = { volume: 0.7, sensitivity: 1, quality: "basse", name: "" };

function load(): Settings {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...defaults };
  }
}

let current = load();
const listeners = new Set<() => void>();

export const settings = {
  get: () => current,
  set(patch: Partial<Settings>) {
    current = { ...current, ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify(current));
    } catch {
      /* stockage indisponible : on garde en mémoire */
    }
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};
