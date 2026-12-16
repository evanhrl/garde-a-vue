// Moteur de règles de « Garde à Vue ».
// Indépendant de Colyseus et de Three.js : il ne fait que manipuler des données,
// ce qui permet de le tester entièrement avec Vitest.

import {
  ITEMS,
  ITEM_IDS,
  ITEMS_PER_ROUND,
  MAX_HP,
  MAX_ITEMS_PER_TURN,
  START_HP,
  type EndTitle,
  type EndView,
  type FxEvent,
  type ItemId,
  type KnowledgeEntry,
  type LogEntry,
  type PendingEffects,
  type PlayerStats,
} from "@gav/shared";
import { pick, shuffle, type Rng } from "./rng.ts";

export interface EnginePlayerInit {
  id: string;
  seat: number;
  name: string;
}

export interface EnginePlayer {
  id: string;
  seat: number;
  name: string;
  hp: number;
  alive: boolean;
  items: ItemId[];
  effects: PendingEffects;
  knowledge: KnowledgeEntry[];
  stats: PlayerStats;
}

export type ActionResult = { ok: true } | { ok: false; error: string };

const fail = (error: string): ActionResult => ({ ok: false, error });
const OK: ActionResult = { ok: true };

const noEffects = (): PendingEffects => ({ carton: false, gyrophare: false, gardeAVue: false, carnet: false });
const emptyStats = (): PlayerStats => ({
  shots: 0,
  selfShots: 0,
  hitsGiven: 0,
  damageTaken: 0,
  itemsUsed: 0,
  spoiledSandwiches: 0,
  blanksOnSelf: 0,
  skippedTurns: 0,
});

export class GameEngine {
  readonly players: EnginePlayer[];
  phase: "playing" | "ended" = "playing";
  round = 0;
  /** Chargeur : true = balle réelle. Ne quitte JAMAIS le serveur. */
  magazine: boolean[] = [];
  announcedLive = 0;
  announcedBlank = 0;
  shotsThisRound = 0;
  currentPlayerId: string | null = null;
  roundStarterId: string | null = null;
  itemsUsedThisTurn = 0;
  forcedSelf = false;
  turnSeq = 0;
  winnerId: string | null = null;
  eliminationOrder: string[] = [];

  /** Événements à envoyer aux clients pour les animations (vidés par la salle). */
  private fx: FxEvent[] = [];
  private logs: LogEntry[] = [];
  private logId = 0;
  private knowledgeId = 0;

  constructor(
    players: EnginePlayerInit[],
    private readonly rng: Rng,
  ) {
    if (players.length < 2) throw new Error("Il faut au moins 2 joueurs.");
    this.players = [...players]
      .sort((a, b) => a.seat - b.seat)
      .map((p) => ({
        ...p,
        hp: START_HP,
        alive: true,
        items: [],
        effects: noEffects(),
        knowledge: [],
        stats: emptyStats(),
      }));
  }

  // ───────────────────────── Lecture ─────────────────────────

  get(id: string): EnginePlayer | undefined {
    return this.players.find((p) => p.id === id);
  }

  alivePlayers(): EnginePlayer[] {
    return this.players.filter((p) => p.alive);
  }

  get current(): EnginePlayer | undefined {
    return this.currentPlayerId ? this.get(this.currentPlayerId) : undefined;
  }

  /** Nombre de balles restantes (usage serveur / bots uniquement). */
  get remaining(): number {
    return this.magazine.length;
  }

  get remainingLive(): number {
    return this.magazine.filter(Boolean).length;
  }

  drainFx(): FxEvent[] {
    const out = this.fx;
    this.fx = [];
    return out;
  }

  getLog(): LogEntry[] {
    return this.logs;
  }

  log(text: string, tone: LogEntry["tone"] = "info") {
    this.logs.push({ id: ++this.logId, text, tone });
    if (this.logs.length > 80) this.logs.splice(0, this.logs.length - 80);
  }

  /** Joueur vivant suivant dans le sens horaire (sièges croissants). */
  nextAliveAfter(seat: number): EnginePlayer {
    const sorted = this.players;
    for (let i = 1; i <= sorted.length; i++) {
      const idx = (sorted.findIndex((p) => p.seat === seat) + i) % sorted.length;
      const cand = sorted[idx];
      if (cand.alive) return cand;
    }
    throw new Error("Aucun joueur vivant.");
  }

  // ───────────────────────── Déroulement ─────────────────────────

  start(): void {
    const starter = pick(this.alivePlayers(), this.rng);
    this.roundStarterId = starter.id;
    this.log("L'interrogatoire commence. Personne ne sort d'ici.", "system");
    this.startRound(starter);
  }

  private startRound(starter: EnginePlayer): void {
    this.round++;
    this.shotsThisRound = 0;
    this.roundStarterId = starter.id;
    const alive = this.alivePlayers();

    // 1. Distribution : 2 objets par joueur vivant, conservés d'une manche à l'autre.
    for (const p of alive) {
      for (let i = 0; i < ITEMS_PER_ROUND; i++) p.items.push(pick(ITEM_IDS, this.rng));
      // Les infos des manches précédentes ne servent plus.
      p.knowledge = [];
    }

    // 2. Rechargement : entre N et 2N balles, au moins 1 réelle et 1 à blanc.
    const n = alive.length;
    const total = this.rng.int(n, 2 * n);
    const live = this.rng.int(1, total - 1);
    const mag = [...Array(live).fill(true), ...Array(total - live).fill(false)] as boolean[];
    this.magazine = shuffle(mag, this.rng);
    this.announcedLive = live;
    this.announcedBlank = total - live;

    // 3. Annonce
    this.fx.push({ type: "round", round: this.round, live, blank: total - live, starterId: starter.id });
    this.log(
      `Manche ${this.round} : ${live} balle${live > 1 ? "s" : ""} réelle${live > 1 ? "s" : ""}, ${total - live} à blanc. Chacun reçoit ${ITEMS_PER_ROUND} objets.`,
      "round",
    );

    // 4. Premier tour
    this.beginTurn(starter, false);
  }

  private beginTurn(player: EnginePlayer, replay: boolean): void {
    let p = player;
    if (!replay) {
      // Garde à vue : le joueur saute son tour (une seule fois).
      let guard = 0;
      while (p.effects.gardeAVue && guard++ < this.players.length * 2) {
        p.effects.gardeAVue = false;
        p.stats.skippedTurns++;
        this.fx.push({ type: "skip", playerId: p.id });
        this.log(`${p.name} est en garde à vue et saute son tour.`, "item");
        p = this.nextAliveAfter(p.seat);
      }
      // Carnet de PV : ce tour-ci, tir obligatoire sur soi.
      this.forcedSelf = p.effects.carnet;
      p.effects.carnet = false;
      if (this.forcedSelf) this.log(`${p.name} doit payer son PV : tir obligatoire sur lui-même.`, "item");
    } else {
      // Un tour rejoué (balle à blanc sur soi) ne consomme ni Garde à vue ni Carnet.
      this.forcedSelf = false;
    }
    this.currentPlayerId = p.id;
    this.itemsUsedThisTurn = 0;
    this.turnSeq++;
    this.fx.push({ type: "turn", playerId: p.id, replay, forced: this.forcedSelf });
  }

  /** Après une action qui termine le tour (ou un décès), passe à la suite. */
  private advance(fromSeat: number, replayPlayer: EnginePlayer | null): void {
    if (this.checkGameOver()) return;

    if (this.magazine.length === 0) {
      // Fin de manche : le premier joueur change (suivant de celui qui avait commencé).
      const prevStarter = this.get(this.roundStarterId!)!;
      const next = this.nextAliveAfter(prevStarter.seat);
      this.startRound(next);
      return;
    }
    if (replayPlayer && replayPlayer.alive) {
      this.beginTurn(replayPlayer, true);
      return;
    }
    this.beginTurn(this.nextAliveAfter(fromSeat), false);
  }

  private checkGameOver(): boolean {
    const alive = this.alivePlayers();
    if (alive.length > 1) return false;
    this.phase = "ended";
    this.winnerId = alive[0]?.id ?? null;
    this.currentPlayerId = null;
    this.fx.push({ type: "gameOver", winnerId: this.winnerId });
    const w = this.winnerId ? this.get(this.winnerId)! : null;
    this.log(w ? `${w.name} est le dernier en vie. Affaire classée.` : "Plus personne. Affaire classée.", "system");
    return true;
  }

  private eliminate(p: EnginePlayer, reason: "shot" | "sandwich" | "disconnect" | "left"): void {
    p.hp = 0;
    p.alive = false;
    p.items = [];
    p.effects = noEffects(); // les effets en attente qui le visaient sont annulés
    p.knowledge = [];
    this.eliminationOrder.push(p.id);
    this.fx.push({ type: "elimination", playerId: p.id, reason });
    const why = {
      shot: "est mis en garde à vue définitive",
      sandwich: "a mangé le sandwich de trop",
      disconnect: "a disparu trop longtemps",
      left: "a quitté l'interrogatoire",
    }[reason];
    this.log(`${p.name} ${why}. Éliminé.`, "elim");
  }

  // ───────────────────────── Actions ─────────────────────────

  private checkTurn(playerId: string): EnginePlayer | string {
    if (this.phase !== "playing") return "La partie est terminée.";
    const p = this.get(playerId);
    if (!p || !p.alive) return "Tu n'es plus dans la partie.";
    if (this.currentPlayerId !== playerId) return "Ce n'est pas ton tour.";
    return p;
  }

  /** Raison pour laquelle un objet est inutilisable, ou null s'il est utilisable. */
  itemBlockReason(p: EnginePlayer, item: ItemId, targetId?: string): string | null {
    const def = ITEMS[item];
    if (this.itemsUsedThisTurn >= MAX_ITEMS_PER_TURN) return "Maximum 2 objets par tour.";
    switch (item) {
      case "sandwich":
      case "cafe":
        if (p.hp >= MAX_HP) return "Tu as déjà tous tes PV.";
        break;
      case "carton":
        if (p.effects.carton) return "Un Gendarme en carton te protège déjà.";
        break;
      case "gyrophare":
        if (p.effects.gyrophare) return "Le Gyrophare est déjà allumé.";
        break;
      case "fouille":
        if (this.magazine.length < 2) return "Il ne reste qu'une balle : rien à mélanger.";
        break;
    }
    if (def.target === "opponent") {
      if (!targetId) return "Choisis un adversaire.";
      const t = this.get(targetId);
      if (!t || !t.alive || t.id === p.id) return "Cible invalide.";
      if (item === "sachet" && t.items.length === 0) return `${t.name} n'a aucun objet.`;
      if (item === "gardeAVue" && t.effects.gardeAVue) return `${t.name} est déjà en garde à vue.`;
      if (item === "carnet" && t.effects.carnet) return `${t.name} a déjà un PV en attente.`;
    }
    return null;
  }

  useItem(playerId: string, index: number, targetId?: string): ActionResult {
    const p = this.checkTurn(playerId);
    if (typeof p === "string") return fail(p);
    const item = p.items[index];
    if (!item) return fail("Objet introuvable.");
    const blocked = this.itemBlockReason(p, item, targetId);
    if (blocked) return fail(blocked);

    p.items.splice(index, 1);
    this.itemsUsedThisTurn++;
    p.stats.itemsUsed++;
    const name = ITEMS[item].name;
    const target = targetId ? this.get(targetId)! : null;
    const shotNo = this.shotsThisRound + 1;

    switch (item) {
      case "cafe": {
        p.hp = Math.min(MAX_HP, p.hp + 1);
        this.fx.push({ type: "item", playerId: p.id, item, targetId: null, outcome: "heal" });
        this.log(`${p.name} boit le ${name} : +1 PV.`, "item");
        break;
      }
      case "sandwich": {
        const spoiled = this.rng.int(1, 4) === 1; // 25 %
        this.fx.push({ type: "item", playerId: p.id, item, targetId: null, outcome: spoiled ? "spoiled" : "heal" });
        if (spoiled) {
          p.stats.spoiledSandwiches++;
          p.stats.damageTaken++;
          p.hp -= 1;
          this.log(`${p.name} mange le ${name}… il était périmé : -1 PV.`, "hit");
          if (p.hp <= 0) {
            this.eliminate(p, "sandwich");
            this.advance(p.seat, null);
          }
        } else {
          p.hp = Math.min(MAX_HP, p.hp + 1);
          this.log(`${p.name} mange le ${name} : +1 PV.`, "item");
        }
        break;
      }
      case "carton": {
        p.effects.carton = true;
        this.fx.push({ type: "item", playerId: p.id, item, targetId: null });
        this.log(`${p.name} installe un ${name}.`, "item");
        break;
      }
      case "gyrophare": {
        p.effects.gyrophare = true;
        this.fx.push({ type: "item", playerId: p.id, item, targetId: null });
        this.log(`${p.name} allume le ${name} : prochain tir à 2 dégâts.`, "item");
        break;
      }
      case "lampe": {
        const live = this.magazine[0];
        this.addKnowledge(p, "lampe", `Balle n°${shotNo} de la manche : ${live ? "RÉELLE" : "à blanc"}.`);
        this.fx.push({ type: "item", playerId: p.id, item, targetId: null });
        this.log(`${p.name} éclaire le chargeur avec la ${name}.`, "item");
        break;
      }
      case "ethylotest": {
        const window = this.magazine.slice(0, 3);
        const count = window.filter(Boolean).length;
        const last = shotNo + window.length - 1;
        const range = window.length === 1 ? `Balle n°${shotNo}` : `Balles n°${shotNo} à ${last}`;
        const suffix = this.magazine.length < 3 ? " (les dernières)" : "";
        this.addKnowledge(p, "ethylotest", `${range}${suffix} : ${count} réelle${count > 1 ? "s" : ""}.`);
        this.fx.push({ type: "item", playerId: p.id, item, targetId: null });
        this.log(`${p.name} souffle dans l'${name}.`, "item");
        break;
      }
      case "sachet": {
        const t = target!;
        const idx = this.rng.int(0, t.items.length - 1);
        const [stolen] = t.items.splice(idx, 1);
        p.items.push(stolen);
        this.addKnowledge(p, "vol", `Tu as saisi chez ${t.name} : ${ITEMS[stolen].name}.`);
        this.addKnowledge(t, "vol", `${p.name} t'a saisi : ${ITEMS[stolen].name}.`);
        this.fx.push({ type: "item", playerId: p.id, item, targetId: t.id });
        this.log(`${p.name} place un objet de ${t.name} sous scellés.`, "item");
        break;
      }
      case "gardeAVue": {
        const t = target!;
        t.effects.gardeAVue = true;
        this.fx.push({ type: "item", playerId: p.id, item, targetId: t.id });
        this.log(`${p.name} place ${t.name} en garde à vue : il sautera son prochain tour.`, "item");
        break;
      }
      case "carnet": {
        const t = target!;
        t.effects.carnet = true;
        this.fx.push({ type: "item", playerId: p.id, item, targetId: t.id });
        this.log(`${p.name} dresse un PV à ${t.name} : il devra se tirer dessus.`, "item");
        break;
      }
      case "fouille": {
        shuffle(this.magazine, this.rng);
        for (const pl of this.players) {
          for (const k of pl.knowledge) if (k.kind !== "vol" && k.round === this.round) k.obsolete = true;
        }
        this.fx.push({ type: "item", playerId: p.id, item, targetId: null });
        this.log(`${p.name} fouille le véhicule : les balles restantes sont mélangées !`, "item");
        break;
      }
    }
    return OK;
  }

  private addKnowledge(p: EnginePlayer, kind: KnowledgeEntry["kind"], text: string) {
    p.knowledge.push({ id: ++this.knowledgeId, round: this.round, kind, text, obsolete: false });
  }

  shoot(playerId: string, targetId: string, auto = false): ActionResult {
    const shooter = this.checkTurn(playerId);
    if (typeof shooter === "string") return fail(shooter);
    const target = this.get(targetId);
    if (!target || !target.alive) return fail("Cible invalide.");
    if (this.forcedSelf && target.id !== shooter.id) return fail("Carnet de PV : tu dois te tirer dessus.");
    if (this.magazine.length === 0) return fail("Le chargeur est vide.");

    const live = this.magazine.shift()!;
    this.shotsThisRound++;
    const damage = shooter.effects.gyrophare ? 2 : 1;
    shooter.effects.gyrophare = false; // consommé même si la balle est à blanc
    const selfShot = target.id === shooter.id;

    // Gendarme en carton : intercepte le premier tir adverse (réel ou à blanc).
    // Il ne s'applique jamais à un tir sur soi (donc jamais à un tir imposé par le Carnet).
    let finalTarget = target;
    let deflected = false;
    if (!selfShot && target.effects.carton) {
      target.effects.carton = false;
      const candidates = this.alivePlayers().filter((p) => p.id !== target.id);
      finalTarget = pick(candidates, this.rng);
      deflected = true; // pas de réaction en chaîne
    }

    shooter.stats.shots++;
    if (selfShot) shooter.stats.selfShots++;

    this.fx.push({
      type: "shot",
      shooterId: shooter.id,
      targetId: target.id,
      finalTargetId: finalTarget.id,
      deflected,
      live,
      damage: live ? damage : 0,
      auto,
    });

    const who = selfShot ? "lui-même" : target.name;
    const prefix = auto ? `Temps écoulé : ${shooter.name} se tire dessus` : `${shooter.name} tire sur ${who}`;
    if (deflected) {
      this.log(`${prefix}… mais le Gendarme en carton dévie le tir vers ${finalTarget.id === shooter.id ? "le tireur" : finalTarget.name} !`, "shot");
    }
    if (live) {
      finalTarget.hp -= damage;
      finalTarget.stats.damageTaken += damage;
      if (finalTarget.id !== shooter.id) shooter.stats.hitsGiven += damage;
      this.log(
        `${deflected ? "PAN !" : `${prefix} : PAN !`} ${finalTarget.name} perd ${damage} PV.`,
        "hit",
      );
      if (finalTarget.hp <= 0) this.eliminate(finalTarget, "shot");
    } else {
      if (selfShot) shooter.stats.blanksOnSelf++;
      this.log(`${deflected ? "Clic." : `${prefix} : clic, balle à blanc.`}${selfShot ? " Il rejoue." : ""}`, "shot");
    }

    const replay = !live && selfShot ? shooter : null;
    this.advance(shooter.seat, replay);
    return OK;
  }

  /** Fin du chrono, ou joueur déconnecté : tir automatique sur soi-même. */
  autoShoot(playerId: string): ActionResult {
    return this.shoot(playerId, playerId, true);
  }

  /** Élimination hors tir : déconnexion trop longue ou départ volontaire. */
  removePlayer(playerId: string, reason: "disconnect" | "left"): void {
    if (this.phase !== "playing") return;
    const p = this.get(playerId);
    if (!p || !p.alive) return;
    const wasCurrent = this.currentPlayerId === p.id;
    this.eliminate(p, reason);
    if (this.checkGameOver()) return;
    if (wasCurrent) this.advance(p.seat, null);
  }

  // ───────────────────────── Fin de partie ─────────────────────────

  endView(): EndView {
    const stats: Record<string, PlayerStats> = {};
    for (const p of this.players) stats[p.id] = p.stats;
    return {
      winnerId: this.winnerId,
      rounds: this.round,
      titles: this.computeTitles(),
      stats,
      eliminationOrder: [...this.eliminationOrder],
    };
  }

  private computeTitles(): EndTitle[] {
    const defs: { title: string; key: keyof PlayerStats; detail: (n: number) => string }[] = [
      { title: "Plus gros bourrin", key: "hitsGiven", detail: (n) => `${n} dégât${n > 1 ? "s" : ""} infligé${n > 1 ? "s" : ""}` },
      { title: "Mangeur de sandwich périmé", key: "spoiledSandwiches", detail: (n) => `${n} sandwich${n > 1 ? "s" : ""} douteux` },
      { title: "Kamikaze réglementaire", key: "selfShots", detail: (n) => `S'est tiré dessus ${n} fois` },
      { title: "Chanceux du chargeur", key: "blanksOnSelf", detail: (n) => `${n} balle${n > 1 ? "s" : ""} à blanc sur lui-même` },
      { title: "Collectionneur de scellés", key: "itemsUsed", detail: (n) => `${n} objet${n > 1 ? "s" : ""} utilisé${n > 1 ? "s" : ""}` },
      { title: "Punching-ball de la brigade", key: "damageTaken", detail: (n) => `${n} PV perdus` },
      { title: "Mis au placard", key: "skippedTurns", detail: (n) => `${n} tour${n > 1 ? "s" : ""} en garde à vue` },
    ];
    const titles: EndTitle[] = [];
    for (const d of defs) {
      let best: EnginePlayer | null = null;
      for (const p of this.players) if (p.stats[d.key] > 0 && (!best || p.stats[d.key] > best.stats[d.key])) best = p;
      if (best) titles.push({ title: d.title, playerId: best.id, detail: d.detail(best.stats[d.key]) });
    }
    return titles;
  }
}
