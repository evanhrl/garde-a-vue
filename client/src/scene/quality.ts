import { useSyncExternalStore } from "react";
import { settings } from "../settings.ts";

export function useQuality() {
  return useSyncExternalStore(settings.subscribe, () => settings.get().quality);
}

export function useSettings() {
  return useSyncExternalStore(settings.subscribe, settings.get);
}
