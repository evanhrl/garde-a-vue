// État du client + connexion au serveur Colyseus.
// Le client n'envoie que des intentions ; il affiche ce que le serveur lui renvoie.

import { useSyncExternalStore } from "react";
import { Client, type Room } from "@colyseus/sdk";
import {
  C2S,
  CHARACTERS,
  ITEMS,
  KICK_CODE,
  ROOM_NAME,
  S2C,
  type C2SPayloads,
  type ChatLine,
  type ClientView,
  type FxEvent,
} from "@gav/shared";
import { sfx } from "../audio/sfx.ts";
import { settings } from "../settings.ts";

export interface FxItem {
  id: number;
  t: number; // performance.now() à la réception
  ev: FxEvent;
}

export interface Bubble {
  id: number;
  playerId: string;
  text: string;
  until: number;
}

export interface UiState {
  /** Objet sélectionné qui attend une cible adverse. */
  targetItem: number | null;
  dossierOpen: boolean;
  chatOpen: boolean;
  rulesOpen: boolean;
  settingsOpen: boolean;
  locked: boolean;
}

export interface AppState {
  screen: "menu" | "connecting" | "room";
  view: ClientView | null;
  fx: FxItem[];
  chat: ChatLine[];
  bubbles: Bubble[];
  toast: { id: number; text: string } | null;
  connection: "ok" | "lost";
  /** Échéance locale du chrono (performance.now) et fin de l'animation en cours. */
  clock: { deadline: number; busyEnd: number; turnSeq: number };
  ui: UiState;
  menuMessage: string | null;
}

const SESSION_KEY = "gav-session";
// En développement : serveur sur le port 2567. En ligne : même adresse que le site.
const wsProto = location.protocol === "https:" ? "wss" : "ws";
const serverUrl =
  (import.meta.env.VITE_SERVER_URL as string | undefined) ||
  (import.meta.env.DEV ? `${wsProto}://${location.hostname}:2567` : `${wsProto}://${location.host}`);

let state: AppState = {
  screen: "menu",
  view: null,
  fx: [],
  chat: [],
  bubbles: [],
  toast: null,
  connection: "ok",
  clock: { deadline: 0, busyEnd: 0, turnSeq: -1 },
  ui: { targetItem: null, dossierOpen: false, chatOpen: false, rulesOpen: false, settingsOpen: false, locked: false },
  menuMessage: null,
};

const listeners = new Set<() => void>();
function set(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  const p = typeof patch === "function" ? patch(state) : patch;
  state = { ...state, ...p };
  listeners.forEach((l) => l());
}

export function useStore<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => selector(state),
  );
}
export const getState = () => state;

let client: Client | null = null;
let room: Room | null = null;
let ids = 0;

function getClient() {
  if (!client) client = new Client(serverUrl);
  return client;
}

// ───────────────────────── Connexion ─────────────────────────

function saveSession(r: Room) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: r.reconnectionToken, at: Date.now() }));
  } catch {
    /* ignore */
  }
}
function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

function errorText(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/not found|introuvable|locked|no rooms/i.test(msg)) return "Aucune salle avec ce code (ou elle est pleine).";
  if (/déjà commencé|pleine/i.test(msg)) return msg;
  if (/fetch|network|ECONNREFUSED|failed/i.test(msg)) return "Impossible de joindre le serveur. Est-il lancé ?";
  return msg || "Connexion impossible.";
}

function bind(r: Room) {
  room = r;
  saveSession(r);

  r.onMessage(S2C.view, (v: ClientView) => onView(v));
  r.onMessage(S2C.fx, (fx: FxEvent[]) => onFx(fx));
  r.onMessage(S2C.chat, (line: ChatLine) => {
    set((s) => ({ chat: [...s.chat.slice(-49), line] }));
    sfx.ui();
  });
  r.onMessage(S2C.emote, ({ playerId, text }: { playerId: string; text: string }) => addBubble(playerId, text, 4000));
  r.onMessage(S2C.error, ({ message }: { message: string }) => toast(message));

  r.onDrop(() => set({ connection: "lost" }));
  r.onReconnect(() => {
    set({ connection: "ok" });
    r.send(C2S.sync, {});
  });
  r.onLeave((code: number) => {
    room = null;
    clearSession();
    exitPointerLock();
    set({
      screen: "menu",
      view: null,
      connection: "ok",
      menuMessage: code === KICK_CODE ? "L'hôte t'a expulsé du salon." : state.menuMessage,
    });
  });

  set({ screen: "room", chat: [], fx: [], bubbles: [], menuMessage: null });
  r.send(C2S.sync, {});
}

export async function createRoom(name: string) {
  set({ screen: "connecting", menuMessage: null });
  try {
    bind(await getClient().create(ROOM_NAME, { name }));
  } catch (err) {
    set({ screen: "menu", menuMessage: errorText(err) });
  }
}

export async function joinRoom(code: string, name: string) {
  set({ screen: "connecting", menuMessage: null });
  try {
    bind(await getClient().joinById(code.trim().toUpperCase(), { name }));
  } catch (err) {
    set({ screen: "menu", menuMessage: errorText(err) });
  }
}

/** Au chargement : si un onglet a été fermé pendant une partie, on y revient. */
export async function tryResume() {
  let saved: { token: string; at: number } | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null");
  } catch {
    saved = null;
  }
  if (!saved?.token || Date.now() - saved.at > 6 * 60 * 60 * 1000) return;
  set({ screen: "connecting" });
  try {
    bind(await getClient().reconnect(saved.token));
    toast("Te revoilà dans la salle d'interrogatoire.");
  } catch {
    clearSession();
    set({ screen: "menu" });
  }
}

export function leaveRoom() {
  clearSession();
  void room?.leave(true);
}

export function send<K extends keyof C2SPayloads>(type: K, payload: C2SPayloads[K]) {
  room?.send(type, payload);
}

// ───────────────────────── Réception ─────────────────────────

function onView(v: ClientView) {
  const now = performance.now();
  const g = v.game;
  const prev = state.view;
  const clock = g
    ? { deadline: now + g.busyMs + g.turnRemainingMs, busyEnd: now + g.busyMs, turnSeq: g.turnSeq }
    : state.clock;
  // Annule la sélection d'objet si ce n'est plus notre tour.
  const ui = { ...state.ui };
  if (!g || g.currentPlayerId !== v.youId) ui.targetItem = null;
  if (ui.targetItem !== null && ui.targetItem >= v.myItems.length) ui.targetItem = null;
  set({ view: v, clock, ui });
  if (v.phase === "playing" && prev?.phase !== "playing") sfx.startAmbience();
  if (v.phase === "ended" && prev?.phase === "playing") exitPointerLock();
}

function nameOf(id: string) {
  return state.view?.seats.find((s) => s?.id === id)?.name ?? "?";
}
function charOf(id: string) {
  const c = state.view?.seats.find((s) => s?.id === id)?.character;
  return c ? CHARACTERS[c] : null;
}
const pickLine = (lines?: string[]) => (lines && lines.length ? lines[Math.floor(Math.random() * lines.length)] : null);

function onFx(events: FxEvent[]) {
  // Les événements d'un même lot sont joués les uns après les autres.
  let delay = 0;
  const now = performance.now();
  const items: FxItem[] = [];
  for (const ev of events) {
    const t = now + delay;
    items.push({ id: ++ids, t, ev });
    scheduleSound(ev, delay);
    delay += durationOf(ev);
  }
  set((s) => ({ fx: [...s.fx.slice(-40), ...items] }));
}

function durationOf(ev: FxEvent) {
  switch (ev.type) {
    case "round":
      return 4500;
    case "shot":
      return 2200;
    case "item":
      return 1300;
    case "skip":
    case "elimination":
      return 1500;
    default:
      return 0;
  }
}

function scheduleSound(ev: FxEvent, delay: number) {
  const later = (ms: number, fn: () => void) => setTimeout(fn, delay + ms);
  const me = state.view?.youId;
  switch (ev.type) {
    case "round":
      later(0, sfx.siren);
      for (let i = 0; i < ev.live + ev.blank; i++) later(600, () => sfx.bullet(i));
      later(3600, sfx.hammer);
      break;
    case "turn":
      if (ev.playerId === me) later(0, sfx.turn);
      break;
    case "shot": {
      later(200, sfx.hammer);
      later(700, ev.live ? sfx.gunshot : sfx.click);
      const shooterChar = charOf(ev.shooterId);
      later(0, () => {
        const line = pickLine(shooterChar?.lines.shoot);
        if (line && Math.random() < 0.6) addBubble(ev.shooterId, line, 1600);
      });
      later(900, () => {
        if (ev.deflected) addBubble(ev.targetId, "Gendarme en carton : DÉVIÉ !", 1800);
        if (ev.live) {
          const line = pickLine(charOf(ev.finalTargetId)?.lines.hit);
          addBubble(ev.finalTargetId, `-${ev.damage} PV ! ${line ?? ""}`, 2200);
        } else if (ev.shooterId === ev.finalTargetId) {
          addBubble(ev.shooterId, `Clic… ${pickLine(shooterChar?.lines.blankSelf) ?? ""}`, 2000);
        } else {
          addBubble(ev.finalTargetId, "Clic. À blanc.", 1500);
        }
      });
      break;
    }
    case "item": {
      later(0, () => {
        if (ev.outcome === "heal") sfx.heal();
        else if (ev.outcome === "spoiled") sfx.spoiled();
        else if (ev.item === "fouille") sfx.shuffle();
        else if (ev.item === "gardeAVue") sfx.cuffs();
        else if (ev.item === "gyrophare") sfx.siren();
        else sfx.item();
        const def = ITEMS[ev.item];
        let text = `${def.icon} ${def.name}`;
        if (ev.targetId) text += ` → ${nameOf(ev.targetId)}`;
        if (ev.outcome === "spoiled") text += " … PÉRIMÉ !";
        addBubble(ev.playerId, text, 1800);
      });
      break;
    }
    case "skip":
      later(0, () => {
        sfx.cuffs();
        addBubble(ev.playerId, "🔗 En garde à vue : tour sauté !", 1800);
      });
      break;
    case "elimination":
      later(0, () => {
        sfx.cuffs();
        addBubble(ev.playerId, "🚔 EN GARDE À VUE (définitive)", 2500);
      });
      break;
    case "gameOver":
      later(0, sfx.win);
      break;
  }
}

export function addBubble(playerId: string, text: string, ms: number) {
  const b: Bubble = { id: ++ids, playerId, text, until: performance.now() + ms };
  set((s) => ({ bubbles: [...s.bubbles.filter((x) => x.until > performance.now()).slice(-12), b] }));
}

/** Retire les bulles expirées (appelé régulièrement). */
export function pruneBubbles() {
  const now = performance.now();
  if (state.bubbles.some((b) => b.until < now)) set((st) => ({ bubbles: st.bubbles.filter((b) => b.until >= now) }));
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
export function toast(text: string) {
  set({ toast: { id: ++ids, text } });
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => set({ toast: null }), 3000);
}

// ───────────────────────── Interface ─────────────────────────

export function setUi(patch: Partial<UiState>) {
  set((s) => ({ ui: { ...s.ui, ...patch } }));
}

export function exitPointerLock() {
  if (document.pointerLockElement) document.exitPointerLock();
}

export const myName = () => settings.get().name;
