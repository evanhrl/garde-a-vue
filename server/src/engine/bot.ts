// IA simple pour les bots. Elle ne triche pas : elle ne connaît que ce qu'un
// joueur attentif peut savoir (balles annoncées, tirs passés, ses propres infos).

import { MAX_HP, type ItemId } from "@gav/shared";
import type { EnginePlayer, GameEngine } from "./GameEngine.ts";

export type BotAction =
  | { kind: "item"; index: number; targetId?: string }
  | { kind: "shoot"; targetId: string };

/** Ce que le bot "sait" sur la prochaine balle. */
function knownNext(engine: GameEngine, bot: EnginePlayer): boolean | null {
  const shotNo = engine.shotsThisRound + 1;
  for (const k of [...bot.knowledge].reverse()) {
    if (k.obsolete || k.kind !== "lampe" || k.round !== engine.round) continue;
    if (k.text.startsWith(`Balle n°${shotNo} `)) return k.text.includes("RÉELLE");
  }
  return null;
}

/** Probabilité que la prochaine balle soit réelle, d'après le comptage (ce qu'un humain peut mémoriser). */
function liveProbability(engine: GameEngine): number {
  if (engine.remaining === 0) return 0;
  return engine.remainingLive / engine.remaining;
}

function strongestOpponent(engine: GameEngine, bot: EnginePlayer): EnginePlayer {
  const opp = engine.alivePlayers().filter((p) => p.id !== bot.id);
  // Vise de préférence le plus faible (pour éliminer), sans Gendarme en carton.
  opp.sort((a, b) => Number(a.effects.carton) - Number(b.effects.carton) || a.hp - b.hp || b.items.length - a.items.length);
  return opp[0];
}

export function decideBotAction(engine: GameEngine, botId: string, random: () => number = Math.random): BotAction {
  const bot = engine.get(botId)!;
  const canUse = (item: ItemId, targetId?: string) => engine.itemBlockReason(bot, item, targetId) === null;
  const idx = (item: ItemId) => bot.items.indexOf(item);
  const next = knownNext(engine, bot);
  const p = next === null ? liveProbability(engine) : next ? 1 : 0;
  const target = strongestOpponent(engine, bot);

  if (engine.itemsUsedThisTurn < 2) {
    // Soins si blessé
    if (bot.hp < MAX_HP && idx("cafe") >= 0) return { kind: "item", index: idx("cafe") };
    if (bot.hp <= 2 && bot.hp < MAX_HP && idx("sandwich") >= 0 && bot.hp > 1) return { kind: "item", index: idx("sandwich") };
    // Information
    if (next === null && idx("lampe") >= 0 && canUse("lampe")) return { kind: "item", index: idx("lampe") };
    // Protection
    if (!bot.effects.carton && bot.hp <= 2 && idx("carton") >= 0) return { kind: "item", index: idx("carton") };
    // Attaque si la balle est probablement réelle
    if (!engine.forcedSelf && p >= 0.6 && idx("gyrophare") >= 0 && canUse("gyrophare")) return { kind: "item", index: idx("gyrophare") };
    // Vol
    if (idx("sachet") >= 0) {
      const rich = engine.alivePlayers().filter((o) => o.id !== bot.id && o.items.length > 0);
      if (rich.length) return { kind: "item", index: idx("sachet"), targetId: rich[Math.floor(random() * rich.length)].id };
    }
    // Contrôle sur l'adversaire le plus en forme
    const leader = engine
      .alivePlayers()
      .filter((o) => o.id !== bot.id)
      .sort((a, b) => b.hp - a.hp)[0];
    if (leader && idx("carnet") >= 0 && canUse("carnet", leader.id) && random() < 0.6)
      return { kind: "item", index: idx("carnet"), targetId: leader.id };
    if (leader && idx("gardeAVue") >= 0 && canUse("gardeAVue", leader.id) && random() < 0.5)
      return { kind: "item", index: idx("gardeAVue"), targetId: leader.id };
    // Chaos si la situation est mauvaise
    if (engine.forcedSelf && next === true && idx("fouille") >= 0 && canUse("fouille")) return { kind: "item", index: idx("fouille") };
  }

  if (engine.forcedSelf) return { kind: "shoot", targetId: bot.id };
  // Balle à blanc probable : on tente de rejouer. Sinon on tire sur un adversaire.
  if (p < 0.5 && !bot.effects.gyrophare) return { kind: "shoot", targetId: bot.id };
  return { kind: "shoot", targetId: target.id };
}
