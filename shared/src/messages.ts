// Messages échangés entre le client et le serveur.
// Le client n'envoie que des intentions ; le serveur vérifie tout.

import type { CharacterId } from "./characters.ts";
import type { ChatLine, ClientView, FxEvent } from "./types.ts";

/** Options envoyées à la création ou à la connexion à une salle. */
export interface JoinOptions {
  name: string;
}

/** Client → serveur */
export const C2S = {
  setCharacter: "setCharacter",
  toggleReady: "toggleReady",
  kick: "kick",
  addBot: "addBot",
  removeBot: "removeBot",
  start: "start",
  useItem: "useItem",
  shoot: "shoot",
  chat: "chat",
  emote: "emote",
  rematch: "rematch",
  sync: "sync",
} as const;

export interface C2SPayloads {
  setCharacter: { character: CharacterId };
  toggleReady: Record<string, never>;
  kick: { playerId: string };
  addBot: Record<string, never>;
  removeBot: { playerId: string };
  start: Record<string, never>;
  /** index = position de l'objet dans l'inventaire du joueur */
  useItem: { index: number; targetId?: string };
  shoot: { targetId: string };
  chat: { text: string };
  emote: { index: number };
  rematch: Record<string, never>;
  /** Demande la vue complète (après connexion ou reconnexion). */
  sync: Record<string, never>;
}

/** Serveur → client */
export const S2C = {
  view: "view",
  fx: "fx",
  chat: "chat",
  emote: "emote",
  error: "error",
} as const;

export interface S2CPayloads {
  view: ClientView;
  fx: FxEvent[];
  chat: ChatLine;
  emote: { playerId: string; text: string };
  error: { message: string };
}
