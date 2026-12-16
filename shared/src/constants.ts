// Constantes de jeu partagées entre le client et le serveur.

export const ROOM_NAME = "garde_a_vue";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const SEAT_COUNT = 6;

export const START_HP = 4;
export const MAX_HP = 4;

export const ITEMS_PER_ROUND = 2;
export const MAX_ITEMS_PER_TURN = 2;

/** Durée d'un tour (secondes). */
export const TURN_SECONDS = 30;
/** Délai avant élimination d'un joueur déconnecté (secondes). */
export const RECONNECT_SECONDS = 120;
/** Délai de reconnexion accordé dans le salon (secondes). */
export const LOBBY_RECONNECT_SECONDS = 30;
/** Délai avant le tir automatique d'un joueur déconnecté (ms). */
export const DISCONNECTED_AUTO_SHOT_MS = 3000;

/** Durées des animations : le chrono est en pause pendant ce temps (ms). */
export const ANIM_MS = {
  roundStart: 4500,
  shot: 2200,
  item: 1300,
  skip: 1500,
  elimination: 1500,
} as const;

/** Délai de réflexion des bots (ms). */
export const BOT_THINK_MS = { min: 1200, max: 2600 } as const;

export const CHAT_MAX_LENGTH = 160;
export const NAME_MAX_LENGTH = 16;

/** Code de fermeture envoyé à un joueur expulsé par l'hôte. */
export const KICK_CODE = 4001;
/** Code de fermeture quand la salle est fermée. */
export const ROOM_CLOSED_CODE = 4002;

export const EMOTES = [
  "Papiers, s'il vous plaît.",
  "Circulez, y'a rien à voir !",
  "Je vous ai à l'œil…",
  "Vous avez le droit de garder le silence.",
  "C'est pas réglementaire, ça.",
  "Bon. On va tous se calmer.",
  "Je fais ça pour la retraite.",
  "Quelqu'un a vu mon képi ?",
] as const;
