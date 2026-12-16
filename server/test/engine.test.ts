import { describe, expect, it } from "vitest";
import { ITEM_IDS, MAX_HP, START_HP, type ItemId } from "@gav/shared";
import { GameEngine } from "../src/engine/GameEngine.ts";
import { decideBotAction } from "../src/engine/bot.ts";
import { scriptedRng, seededRng } from "../src/engine/rng.ts";

/** Crée une partie de n joueurs (a, b, c…) et force le chargeur et le joueur actif. */
function setup(n = 3, opts: { magazine?: boolean[]; current?: string; rng?: number[] } = {}) {
  const ids = ["a", "b", "c", "d", "e", "f"].slice(0, n);
  // Les valeurs imposées ne s'appliquent qu'après la mise en place.
  let scripted = scriptedRng([], seededRng(42));
  const e = new GameEngine(
    ids.map((id, seat) => ({ id, seat, name: id.toUpperCase() })),
    { int: (min, max) => scripted.int(min, max) },
  );
  e.start();
  scripted = scriptedRng(opts.rng ?? [], seededRng(42));
  e.drainFx();
  for (const p of e.players) p.items = [];
  if (opts.magazine) e.magazine = [...opts.magazine];
  if (opts.current) e.currentPlayerId = opts.current;
  e.itemsUsedThisTurn = 0;
  e.forcedSelf = false;
  return e;
}
const give = (e: GameEngine, id: string, ...items: ItemId[]) => e.get(id)!.items.push(...items);
const hp = (e: GameEngine, id: string) => e.get(id)!.hp;

describe("Mise en place", () => {
  it("4 PV, 2 objets par joueur, chargeur entre N et 2N avec au moins 1 réelle et 1 blanche", () => {
    for (let seed = 1; seed < 300; seed++) {
      const n = 2 + (seed % 5);
      const e = new GameEngine(
        Array.from({ length: n }, (_, i) => ({ id: `p${i}`, seat: i, name: `P${i}` })),
        seededRng(seed),
      );
      e.start();
      expect(e.magazine.length).toBeGreaterThanOrEqual(n);
      expect(e.magazine.length).toBeLessThanOrEqual(2 * n);
      expect(e.magazine.some((b) => b)).toBe(true);
      expect(e.magazine.some((b) => !b)).toBe(true);
      expect(e.announcedLive).toBe(e.magazine.filter(Boolean).length);
      for (const p of e.players) {
        expect(p.hp).toBe(START_HP);
        expect(p.items).toHaveLength(2);
        for (const it of p.items) expect(ITEM_IDS).toContain(it);
      }
    }
  });
});

describe("Tirs", () => {
  it("balle réelle sur adversaire : -1 PV, tour suivant (sens horaire)", () => {
    const e = setup(3, { magazine: [true, false], current: "a" });
    expect(e.shoot("a", "c").ok).toBe(true);
    expect(hp(e, "c")).toBe(3);
    expect(e.currentPlayerId).toBe("b");
  });

  it("balle à blanc sur soi : le joueur rejoue avec à nouveau 2 objets", () => {
    const e = setup(3, { magazine: [false, true, false], current: "a" });
    give(e, "a", "lampe", "ethylotest", "fouille");
    e.useItem("a", 0);
    e.useItem("a", 0);
    expect(e.useItem("a", 0).ok).toBe(false); // 3e objet refusé
    e.shoot("a", "a");
    expect(e.currentPlayerId).toBe("a");
    expect(e.itemsUsedThisTurn).toBe(0);
  });

  it("balle à blanc sur adversaire : tour suivant", () => {
    const e = setup(3, { magazine: [false, true], current: "a" });
    e.shoot("a", "b");
    expect(e.currentPlayerId).toBe("b");
    expect(hp(e, "b")).toBe(4);
  });

  it("refuse de jouer hors de son tour", () => {
    const e = setup(3, { magazine: [true, false], current: "a" });
    expect(e.shoot("b", "a").ok).toBe(false);
  });

  it("fin de manche quand le chargeur est vide, premier joueur suivant", () => {
    const e = setup(3, { magazine: [false], current: "a" });
    e.roundStarterId = "a";
    e.shoot("a", "b");
    expect(e.round).toBe(2);
    expect(e.roundStarterId).toBe("b");
    expect(e.currentPlayerId).toBe("b");
    // objets conservés et cumulés
    expect(e.get("a")!.items.length).toBe(2);
  });

  it("dernière balle à blanc sur soi : pas de tour bonus, nouvelle manche", () => {
    const e = setup(3, { magazine: [false], current: "c" });
    e.roundStarterId = "a";
    e.shoot("c", "c");
    expect(e.round).toBe(2);
    expect(e.currentPlayerId).toBe("b");
  });

  it("le premier de manche saute les morts", () => {
    const e = setup(3, { magazine: [true], current: "c" });
    e.roundStarterId = "a";
    e.get("b")!.alive = false;
    e.get("b")!.hp = 0;
    e.shoot("c", "a");
    expect(e.currentPlayerId).toBe("c");
  });
});

describe("Éliminations et victoire", () => {
  it("à 0 PV : éliminé, perd ses objets, effets annulés", () => {
    const e = setup(3, { magazine: [true, false, false], current: "a" });
    const b = e.get("b")!;
    b.hp = 1;
    b.items = ["cafe", "lampe"];
    b.effects.carnet = true;
    e.shoot("a", "b");
    expect(b.alive).toBe(false);
    expect(b.items).toEqual([]);
    expect(b.effects.carnet).toBe(false);
    expect(e.currentPlayerId).toBe("c");
  });

  it("la partie s'arrête dès qu'il reste un seul joueur", () => {
    const e = setup(2, { magazine: [true, true, false], current: "a" });
    e.get("b")!.hp = 1;
    e.shoot("a", "b");
    expect(e.phase).toBe("ended");
    expect(e.winnerId).toBe("a");
    expect(e.endView().titles.length).toBeGreaterThan(0);
  });

  it("se tuer soi-même fait gagner l'autre à 2", () => {
    const e = setup(2, { magazine: [true, false], current: "a" });
    e.get("a")!.hp = 1;
    e.shoot("a", "a");
    expect(e.winnerId).toBe("b");
  });

  it("départ ou déconnexion pendant son tour : éliminé, tour suivant", () => {
    const e = setup(3, { magazine: [true, false], current: "a" });
    e.removePlayer("a", "disconnect");
    expect(e.get("a")!.alive).toBe(false);
    expect(e.currentPlayerId).toBe("b");
  });
});

describe("Objets de soin", () => {
  it("Café : +1 PV, interdit à 4 PV", () => {
    const e = setup(2, { magazine: [true, false], current: "a" });
    give(e, "a", "cafe");
    expect(e.useItem("a", 0).ok).toBe(false);
    e.get("a")!.hp = 2;
    expect(e.useItem("a", 0).ok).toBe(true);
    expect(hp(e, "a")).toBe(3);
  });

  it("Sandwich périmé (25 %) : -1 PV et peut tuer", () => {
    const e = setup(3, { magazine: [true, false], current: "a", rng: [1] }); // 1 = périmé
    e.get("a")!.hp = 1;
    give(e, "a", "sandwich");
    e.useItem("a", 0);
    expect(e.get("a")!.alive).toBe(false);
    expect(e.currentPlayerId).toBe("b");
  });

  it("Sandwich frais : +1 PV sans dépasser le max", () => {
    const e = setup(2, { magazine: [true, false], current: "a", rng: [3] });
    e.get("a")!.hp = 3;
    give(e, "a", "sandwich");
    e.useItem("a", 0);
    expect(hp(e, "a")).toBe(MAX_HP);
  });
});

describe("Gyrophare", () => {
  it("2 dégâts sur adversaire", () => {
    const e = setup(3, { magazine: [true, false], current: "a" });
    give(e, "a", "gyrophare");
    e.useItem("a", 0);
    e.shoot("a", "b");
    expect(hp(e, "b")).toBe(2);
  });

  it("2 dégâts aussi sur soi", () => {
    const e = setup(3, { magazine: [true, false], current: "a" });
    give(e, "a", "gyrophare");
    e.useItem("a", 0);
    e.shoot("a", "a");
    expect(hp(e, "a")).toBe(2);
  });

  it("perdu si la balle est à blanc", () => {
    const e = setup(3, { magazine: [false, true, false], current: "a" });
    give(e, "a", "gyrophare");
    e.useItem("a", 0);
    e.shoot("a", "b");
    expect(e.get("a")!.effects.gyrophare).toBe(false);
  });
});

describe("Gendarme en carton", () => {
  it("dévie le tir, le protégé est exclu, les 2 dégâts du Gyrophare suivent", () => {
    const e = setup(3, { magazine: [true, false], current: "a" });
    e.get("b")!.effects.carton = true;
    give(e, "a", "gyrophare");
    e.useItem("a", 0);
    e.shoot("a", "b");
    expect(hp(e, "b")).toBe(4);
    const lost = [hp(e, "a"), hp(e, "c")];
    expect(lost).toContain(2);
    expect(e.get("b")!.effects.carton).toBe(false);
  });

  it("peut renvoyer le tir sur le tireur", () => {
    let hitShooter = false;
    for (let s = 1; s < 50 && !hitShooter; s++) {
      const e = setup(3, { magazine: [true, false], current: "a", rng: [s % 2] });
      e.get("b")!.effects.carton = true;
      e.shoot("a", "b");
      if (hp(e, "a") === 3) hitShooter = true;
    }
    expect(hitShooter).toBe(true);
  });

  it("consommé par un tir à blanc", () => {
    const e = setup(3, { magazine: [false, true], current: "a" });
    e.get("b")!.effects.carton = true;
    e.shoot("a", "b");
    expect(e.get("b")!.effects.carton).toBe(false);
  });

  it("pas de réaction en chaîne", () => {
    const e = setup(2 + 1, { magazine: [true, false], current: "a", rng: [1] });
    e.get("b")!.effects.carton = true;
    e.get("c")!.effects.carton = true;
    e.shoot("a", "b");
    // Si le tir tombe sur C, son Gendarme reste actif
    if (hp(e, "c") === 3) expect(e.get("c")!.effects.carton).toBe(true);
  });

  it("ne protège pas d'un tir imposé par le Carnet de PV (tir sur soi)", () => {
    const e = setup(3, { magazine: [true, false, false], current: "a" });
    e.get("b")!.effects.carton = true;
    e.get("b")!.effects.carnet = true;
    e.shoot("a", "c"); // c perd 1, tour de b
    expect(e.currentPlayerId).toBe("b");
    expect(e.forcedSelf).toBe(true);
    expect(e.shoot("b", "a").ok).toBe(false);
    expect(e.shoot("b", "b").ok).toBe(true);
    expect(e.get("b")!.effects.carton).toBe(true);
  });

  it("un seul Gendarme à la fois", () => {
    const e = setup(2, { magazine: [true, false], current: "a" });
    give(e, "a", "carton", "carton");
    expect(e.useItem("a", 0).ok).toBe(true);
    expect(e.useItem("a", 0).ok).toBe(false);
  });
});

describe("Objets d'information", () => {
  it("Lampe torche : info privée sur la prochaine balle", () => {
    const e = setup(2, { magazine: [true, false], current: "a" });
    give(e, "a", "lampe");
    e.useItem("a", 0);
    expect(e.get("a")!.knowledge[0].text).toContain("RÉELLE");
    expect(e.get("b")!.knowledge).toHaveLength(0);
  });

  it("Éthylotest : compte les 3 prochaines ou les dernières", () => {
    const e = setup(2, { magazine: [true, false, true, true], current: "a" });
    give(e, "a", "ethylotest");
    e.useItem("a", 0);
    expect(e.get("a")!.knowledge[0].text).toContain(": 2 réelles");
    const e2 = setup(2, { magazine: [true, false], current: "a" });
    give(e2, "a", "ethylotest");
    e2.useItem("a", 0);
    expect(e2.get("a")!.knowledge[0].text).toContain("(les dernières) : 1 réelle");
  });

  it("Fouille : rend les infos obsolètes, interdite avec 1 balle", () => {
    const e = setup(2, { magazine: [true, false, false], current: "a" });
    give(e, "a", "lampe", "fouille");
    e.useItem("a", 0);
    e.useItem("a", 0);
    expect(e.get("a")!.knowledge[0].obsolete).toBe(true);
    const e2 = setup(2, { magazine: [true], current: "a" });
    give(e2, "a", "fouille");
    expect(e2.useItem("a", 0).ok).toBe(false);
  });
});

describe("Sachet de saisie", () => {
  it("vole un objet utilisable le même tour, info au voleur et au volé", () => {
    const e = setup(3, { magazine: [true, false], current: "a" });
    give(e, "a", "sachet");
    give(e, "b", "cafe");
    e.get("a")!.hp = 3;
    e.useItem("a", 0, "b");
    expect(e.get("a")!.items).toEqual(["cafe"]);
    expect(e.get("b")!.items).toEqual([]);
    expect(e.get("a")!.knowledge[0].kind).toBe("vol");
    expect(e.get("b")!.knowledge[0].kind).toBe("vol");
    expect(e.get("c")!.knowledge).toHaveLength(0);
    expect(e.useItem("a", 0).ok).toBe(true);
    expect(hp(e, "a")).toBe(4);
  });

  it("impossible sur un inventaire vide", () => {
    const e = setup(2, { magazine: [true, false], current: "a" });
    give(e, "a", "sachet");
    expect(e.useItem("a", 0, "b").ok).toBe(false);
  });
});

describe("Garde à vue et Carnet de PV", () => {
  it("Garde à vue : saute le prochain tour", () => {
    const e = setup(3, { magazine: [false, true, false], current: "a" });
    give(e, "a", "gardeAVue");
    e.useItem("a", 0, "b");
    e.shoot("a", "c");
    expect(e.currentPlayerId).toBe("c");
  });

  it("Garde à vue à 2 joueurs : on rejoue", () => {
    const e = setup(2, { magazine: [false, true, false], current: "a" });
    give(e, "a", "gardeAVue");
    e.useItem("a", 0, "b");
    e.shoot("a", "b");
    expect(e.currentPlayerId).toBe("a");
  });

  it("Garde à vue + Carnet : saute d'abord, puis tir imposé au tour suivant", () => {
    const e = setup(2, { magazine: [false, false, true, false, false], current: "a" });
    give(e, "a", "gardeAVue", "carnet");
    e.useItem("a", 0, "b");
    e.useItem("a", 0, "b");
    e.shoot("a", "b"); // blanc, b saute → a rejoue
    expect(e.currentPlayerId).toBe("a");
    expect(e.forcedSelf).toBe(false);
    e.shoot("a", "b"); // blanc → tour de b, forcé
    expect(e.currentPlayerId).toBe("b");
    expect(e.forcedSelf).toBe(true);
  });

  it("Carnet + balle à blanc : le joueur rejoue normalement", () => {
    const e = setup(3, { magazine: [false, false, true, true], current: "b" });
    e.forcedSelf = true;
    e.shoot("b", "b");
    expect(e.currentPlayerId).toBe("b");
    expect(e.forcedSelf).toBe(false);
  });

  it("un tour rejoué ne consomme pas la Garde à vue", () => {
    const e = setup(3, { magazine: [false, true, false, true], current: "a" });
    e.get("a")!.effects.gardeAVue = true;
    e.shoot("a", "a"); // blanc sur soi, rejoue
    expect(e.currentPlayerId).toBe("a");
    expect(e.get("a")!.effects.gardeAVue).toBe(true);
  });

  it("pas de cumul et conservés d'une manche à l'autre", () => {
    const e = setup(3, { magazine: [false], current: "a" });
    e.roundStarterId = "c";
    give(e, "a", "gardeAVue", "gardeAVue");
    e.useItem("a", 0, "b");
    expect(e.useItem("a", 0, "b").ok).toBe(false);
    e.shoot("a", "c"); // fin de manche, nouveau premier = a
    expect(e.round).toBe(2);
    expect(e.currentPlayerId).toBe("a");
    expect(e.get("b")!.effects.gardeAVue).toBe(true);
  });

  it("le joueur forcé peut utiliser ses objets avant de tirer", () => {
    const e = setup(2, { magazine: [true, false], current: "a" });
    e.forcedSelf = true;
    e.get("a")!.hp = 3;
    give(e, "a", "cafe");
    expect(e.useItem("a", 0).ok).toBe(true);
  });
});

describe("Chrono et bots", () => {
  it("fin du chrono : tir automatique sur soi (Gyrophare compris)", () => {
    const e = setup(3, { magazine: [true, false], current: "a" });
    e.get("a")!.effects.gyrophare = true;
    e.autoShoot("a");
    expect(hp(e, "a")).toBe(2);
  });

  it("des parties entières entre bots se terminent toujours avec un gagnant", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const n = 2 + (seed % 5);
      const e = new GameEngine(
        Array.from({ length: n }, (_, i) => ({ id: `p${i}`, seat: i, name: `P${i}` })),
        seededRng(seed),
      );
      e.start();
      const rand = seededRng(seed * 7);
      let guard = 0;
      while (e.phase === "playing" && guard++ < 5000) {
        const id = e.currentPlayerId!;
        const a = decideBotAction(e, id, () => rand.int(0, 999) / 1000);
        const r = a.kind === "item" ? e.useItem(id, a.index, a.targetId) : e.shoot(id, a.targetId);
        if (!r.ok) e.shoot(id, id); // filet de sécurité
      }
      expect(e.phase).toBe("ended");
      expect(e.winnerId).not.toBeNull();
      expect(e.alivePlayers()).toHaveLength(1);
    }
  });
});
