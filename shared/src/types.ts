// Types des données envoyées par le serveur au client.
// Chaque client reçoit une "vue" filtrée : jamais l'ordre des balles,
// jamais l'inventaire des autres, jamais les infos privées des autres.

import type { CharacterId } from "./characters.ts";
import type { ItemId } from "./items.ts";

export type Phase = "lobby" | "playing" | "ended";

export interface PendingEffects {
  /** Gendarme en carton actif (visible par tous). */
  carton: boolean;
  /** Gyrophare activé pour le prochain tir. */
  gyrophare: boolean;
  /** Garde à vue reçue : sautera son prochain tour. */
  gardeAVue: boolean;
  /** Carnet de PV reçu : devra se tirer dessus à son prochain tour. */
  carnet: boolean;
}

export interface SeatView {
  id: string;
  seat: number;
  name: string;
  character: CharacterId | null;
  isHost: boolean;
  isBot: boolean;
  ready: boolean;
  connected: boolean;
  // Infos de partie (publiques)
  hp: number;
  alive: boolean;
  itemCount: number;
  effects: PendingEffects;
}

export interface KnowledgeEntry {
  id: number;
  round: number;
  kind: "lampe" | "ethylotest" | "vol";
  text: string;
  obsolete: boolean;
}

export interface GameView {
  round: number;
  /** Nombre de balles annoncées au début de la manche (pas de compteur des balles restantes). */
  announcedLive: number;
  announcedBlank: number;
  currentPlayerId: string | null;
  turnSeq: number;
  itemsUsedThisTurn: number;
  /** Le joueur actif est obligé de se tirer dessus (Carnet de PV). */
  forcedSelf: boolean;
  /** Temps restant du tour au moment de l'envoi (ms), chrono hors animations. */
  turnRemainingMs: number;
  /** Durée de l'animation en cours avant que le chrono reprenne (ms). */
  busyMs: number;
  /** Indique seulement si la Fouille est possible (≥ 2 balles), sans dévoiler le nombre exact. */
  canShuffle: boolean;
}

export interface EndTitle {
  title: string;
  playerId: string;
  detail: string;
}

export interface PlayerStats {
  shots: number;
  selfShots: number;
  hitsGiven: number;
  damageTaken: number;
  itemsUsed: number;
  spoiledSandwiches: number;
  blanksOnSelf: number;
  skippedTurns: number;
}

export interface EndView {
  winnerId: string | null;
  rounds: number;
  titles: EndTitle[];
  stats: Record<string, PlayerStats>;
  eliminationOrder: string[];
}

export interface LogEntry {
  id: number;
  text: string;
  tone: "info" | "shot" | "hit" | "item" | "elim" | "round" | "system";
}

export interface ChatLine {
  id: number;
  fromId: string;
  name: string;
  text: string;
}

export interface ClientView {
  roomCode: string;
  phase: Phase;
  youId: string;
  hostId: string | null;
  seats: (SeatView | null)[];
  myItems: ItemId[];
  myKnowledge: KnowledgeEntry[];
  game: GameView | null;
  end: EndView | null;
  log: LogEntry[];
}

/** Événements pour les animations côté client. */
export type FxEvent =
  | { type: "round"; round: number; live: number; blank: number; starterId: string }
  | { type: "turn"; playerId: string; replay: boolean; forced: boolean }
  | { type: "skip"; playerId: string }
  | {
      type: "shot";
      shooterId: string;
      targetId: string;
      finalTargetId: string;
      deflected: boolean;
      live: boolean;
      damage: number;
      auto: boolean;
    }
  | { type: "item"; playerId: string; item: ItemId; targetId: string | null; outcome?: "heal" | "spoiled" }
  | { type: "elimination"; playerId: string; reason: "shot" | "sandwich" | "disconnect" | "left" }
  | { type: "gameOver"; winnerId: string | null };
