// Que se passe-t-il quand on clique sur quelque chose (au viseur ou dans le dossier) ?

import { C2S, ITEMS } from "@gav/shared";
import { isMyTurn, itemBlockReason, targetBlockReason } from "./game.ts";
import { getState, send, setUi, toast } from "./net/store.ts";
import type { Target } from "./scene/interactive.ts";
import { sfx } from "./audio/sfx.ts";

export function act(target: Target | null) {
  const { view, ui, clock } = getState();
  if (!view || view.phase !== "playing" || !target) return;
  if (!isMyTurn(view)) {
    if (target.kind !== "item") toast("Ce n'est pas ton tour.");
    return;
  }
  if (performance.now() < clock.busyEnd) {
    toast("Attends la fin de l'animation.");
    return;
  }
  const game = view.game!;

  // Un objet attend sa cible
  if (ui.targetItem !== null) {
    const item = view.myItems[ui.targetItem];
    if (target.kind === "player" && item) {
      const seat = view.seats.find((s) => s?.id === target.id);
      const reason = seat ? targetBlockReason(view, item, seat) : "Cible invalide.";
      if (reason) return toast(reason);
      send(C2S.useItem, { index: ui.targetItem, targetId: target.id });
      setUi({ targetItem: null });
      return;
    }
    if (target.kind === "item") {
      if (target.index === ui.targetItem) return setUi({ targetItem: null });
    } else {
      return toast("Choisis un adversaire (ou Échap pour annuler).");
    }
  }

  switch (target.kind) {
    case "item": {
      const item = view.myItems[target.index];
      if (!item) return;
      const reason = itemBlockReason(view, item);
      if (reason) return toast(reason);
      sfx.ui();
      if (ITEMS[item].target === "opponent") {
        setUi({ targetItem: target.index });
        toast(`${ITEMS[item].name} : vise un adversaire et clique.`);
      } else {
        send(C2S.useItem, { index: target.index });
      }
      return;
    }
    case "player": {
      if (game.forcedSelf) return toast("Carnet de PV : tu dois te tirer dessus (regarde tes mains).");
      send(C2S.shoot, { targetId: target.id });
      return;
    }
    case "self": {
      send(C2S.shoot, { targetId: view.youId });
      return;
    }
  }
}

export function useItemFromDossier(index: number, targetId?: string) {
  const { view } = getState();
  if (!view) return;
  const item = view.myItems[index];
  if (!item) return;
  const reason = itemBlockReason(view, item);
  if (reason) return toast(reason);
  if (ITEMS[item].target === "opponent") {
    if (!targetId) return;
    const seat = view.seats.find((s) => s?.id === targetId);
    const r = seat ? targetBlockReason(view, item, seat) : "Cible invalide.";
    if (r) return toast(r);
  }
  send(C2S.useItem, { index, targetId });
}
