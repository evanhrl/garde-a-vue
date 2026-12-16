// Aides côté client : disposition autour de la table et règles d'affichage.
// (Le serveur revérifie toujours tout : ceci ne sert qu'à griser les boutons.)

import { ITEMS, MAX_HP, MAX_ITEMS_PER_TURN, SEAT_COUNT, type ClientView, type ItemId, type SeatView } from "@gav/shared";

export const TABLE_RADIUS = 1.35;
export const SEAT_RADIUS = 1.85;
export const EYE_HEIGHT = 1.32;

/** Angle d'un siège : les sièges se suivent dans le sens horaire vu du dessus. */
export function seatAngle(seat: number) {
  return (-seat * 2 * Math.PI) / SEAT_COUNT;
}

export function seatPos(seat: number, radius = SEAT_RADIUS): [number, number, number] {
  const a = seatAngle(seat);
  return [Math.sin(a) * radius, 0, Math.cos(a) * radius];
}

/** Rotation (Y) pour qu'un objet au siège regarde le centre de la table. */
export function seatFacing(seat: number) {
  return seatAngle(seat) + Math.PI;
}

export function me(v: ClientView | null): SeatView | undefined {
  return v?.seats.find((s) => s?.id === v.youId) ?? undefined;
}

export function isMyTurn(v: ClientView | null) {
  return !!v && v.phase === "playing" && v.game?.currentPlayerId === v.youId;
}

export function itemBlockReason(v: ClientView, item: ItemId): string | null {
  const self = me(v);
  if (!self || !v.game) return "Pas en jeu.";
  if (!isMyTurn(v)) return "Ce n'est pas ton tour.";
  if (v.game.itemsUsedThisTurn >= MAX_ITEMS_PER_TURN) return "Maximum 2 objets par tour.";
  switch (item) {
    case "sandwich":
    case "cafe":
      if (self.hp >= MAX_HP) return "Tu as déjà tous tes PV.";
      break;
    case "carton":
      if (self.effects.carton) return "Déjà protégé.";
      break;
    case "gyrophare":
      if (self.effects.gyrophare) return "Déjà allumé.";
      break;
    case "fouille":
      if (!v.game.canShuffle) return "Il ne reste qu'une balle.";
      break;
    case "sachet":
      if (!v.seats.some((s) => s && s.alive && s.id !== v.youId && s.itemCount > 0)) return "Personne n'a d'objet.";
      break;
  }
  return null;
}

export function targetBlockReason(v: ClientView, item: ItemId, target: SeatView): string | null {
  if (ITEMS[item].target !== "opponent") return null;
  if (!target.alive || target.id === v.youId) return "Cible invalide.";
  if (item === "sachet" && target.itemCount === 0) return `${target.name} n'a aucun objet.`;
  if (item === "gardeAVue" && target.effects.gardeAVue) return "Déjà en garde à vue.";
  if (item === "carnet" && target.effects.carnet) return "PV déjà en attente.";
  return null;
}
