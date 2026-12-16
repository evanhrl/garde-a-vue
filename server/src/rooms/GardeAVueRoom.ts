// Salle Colyseus : salon d'attente, partie, chrono, déconnexions et bots.
// Le serveur est la seule autorité : il ne reçoit que des intentions,
// et envoie à chaque joueur une vue filtrée de la partie.

import { Room, type Client, type Delayed } from "@colyseus/core";
import {
  ANIM_MS,
  BOT_THINK_MS,
  C2S,
  CHARACTER_IDS,
  CHAT_MAX_LENGTH,
  DISCONNECTED_AUTO_SHOT_MS,
  EMOTES,
  KICK_CODE,
  LOBBY_RECONNECT_SECONDS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  NAME_MAX_LENGTH,
  RECONNECT_SECONDS,
  S2C,
  SEAT_COUNT,
  START_HP,
  TURN_SECONDS,
  type C2SPayloads,
  type CharacterId,
  type ClientView,
  type FxEvent,
  type JoinOptions,
  type LogEntry,
  type SeatView,
} from "@gav/shared";
import { GameEngine } from "../engine/GameEngine.ts";
import { decideBotAction } from "../engine/bot.ts";
import { cryptoRng } from "../engine/rng.ts";

interface Seat {
  id: string;
  seat: number;
  name: string;
  character: CharacterId | null;
  ready: boolean;
  isBot: boolean;
  connected: boolean;
}

const usedCodes = new Set<string>();
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // sans I ni O (confusions)

function generateCode(): string {
  for (;;) {
    let code = "";
    for (let i = 0; i < 4; i++) code += CODE_LETTERS[cryptoRng.int(0, CODE_LETTERS.length - 1)];
    if (!usedCodes.has(code)) {
      usedCodes.add(code);
      return code;
    }
  }
}

function cleanText(raw: unknown, max: number): string {
  return String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);
}

const BOT_NAMES = ["Gendarme Lebot", "Brigadier Robert", "Agent Bip", "Major Circuit", "Cadet Octet", "Sergent Tic"];

export class GardeAVueRoom extends Room {
  maxClients = MAX_PLAYERS;

  private code = "";
  private seats: (Seat | null)[] = Array(SEAT_COUNT).fill(null);
  private hostId: string | null = null;
  private phase: "lobby" | "playing" | "ended" = "lobby";
  private engine: GameEngine | null = null;

  private timer: Delayed | null = null;
  private busyUntil = 0;
  private turnDeadline = 0;
  private scheduledSeq = -1;

  private lobbyLog: LogEntry[] = [];
  private lobbyLogId = 0;
  private chatId = 0;
  private dropped = new Set<string>();
  private rate = new Map<string, { tokens: number; last: number }>();
  private botCounter = 0;

  onCreate() {
    this.code = generateCode();
    this.roomId = this.code;
    this.setPrivate(true); // salle accessible uniquement avec son code

    const on = <K extends keyof C2SPayloads>(type: K, handler: (client: Client, msg: C2SPayloads[K]) => void) => {
      this.onMessage(type, (client: Client, msg: C2SPayloads[K]) => {
        if (!this.allow(client)) return this.sendError(client, "Doucement ! Trop d'actions d'un coup.");
        try {
          handler(client, (msg ?? {}) as C2SPayloads[K]);
        } catch (err) {
          console.error(err);
          this.sendError(client, "Action impossible.");
        }
      });
    };

    on(C2S.setCharacter, (client, { character }) => {
      if (this.phase !== "lobby") return;
      const me = this.seatOf(client.sessionId);
      if (!me || !CHARACTER_IDS.includes(character)) return;
      const taken = this.allSeats().some((s) => s.id !== me.id && s.character === character);
      if (taken) return this.sendError(client, "Ce suspect est déjà en cellule.");
      me.character = character;
      this.broadcastViews();
    });

    on(C2S.toggleReady, (client) => {
      if (this.phase !== "lobby") return;
      const me = this.seatOf(client.sessionId);
      if (!me) return;
      if (!me.character) return this.sendError(client, "Choisis d'abord ton personnage.");
      me.ready = !me.ready;
      this.broadcastViews();
    });

    on(C2S.kick, (client, { playerId }) => {
      if (this.phase !== "lobby" || client.sessionId !== this.hostId || playerId === this.hostId) return;
      const target = this.clients.find((c) => c.sessionId === playerId);
      const seat = this.seatOf(playerId);
      if (seat?.isBot) return this.removeSeat(playerId);
      if (target) {
        this.lobbyMsg(`${seat?.name ?? "Un joueur"} a été expulsé du salon.`);
        target.leave(KICK_CODE);
      }
    });

    on(C2S.addBot, (client) => {
      if (this.phase !== "lobby" || client.sessionId !== this.hostId) return;
      const free = this.freeSeat();
      if (free < 0) return this.sendError(client, "La table est pleine.");
      const freeChars = CHARACTER_IDS.filter((c) => !this.allSeats().some((s) => s.character === c));
      this.botCounter++;
      const id = `bot-${this.botCounter}`;
      this.seats[free] = {
        id,
        seat: free,
        name: this.uniqueName(BOT_NAMES[(this.botCounter - 1) % BOT_NAMES.length]),
        character: freeChars[cryptoRng.int(0, freeChars.length - 1)] ?? null,
        ready: true,
        isBot: true,
        connected: true,
      };
      this.lobbyMsg(`${this.seats[free]!.name} (bot) s'assoit à la table.`);
      this.updateLock();
      this.broadcastViews();
    });

    on(C2S.removeBot, (client, { playerId }) => {
      if (this.phase !== "lobby" || client.sessionId !== this.hostId) return;
      if (this.seatOf(playerId)?.isBot) this.removeSeat(playerId);
    });

    on(C2S.start, (client) => {
      if (this.phase !== "lobby" || client.sessionId !== this.hostId) return;
      const seats = this.allSeats();
      if (seats.length < MIN_PLAYERS) return this.sendError(client, "Il faut au moins 2 joueurs.");
      if (seats.some((s) => !s.character)) return this.sendError(client, "Tout le monde doit choisir un personnage.");
      if (seats.some((s) => s.id !== this.hostId && !s.ready)) return this.sendError(client, "Tout le monde n'est pas prêt.");
      if (seats.some((s) => !s.isBot && !s.connected)) return this.sendError(client, "Un joueur est déconnecté.");
      this.startGame();
    });

    on(C2S.useItem, (client, { index, targetId }) => {
      if (!this.engine || this.phase !== "playing") return;
      if (Date.now() < this.busyUntil) return this.sendError(client, "Attends la fin de l'animation.");
      const r = this.engine.useItem(client.sessionId, Number(index), targetId ? String(targetId) : undefined);
      if (!r.ok) return this.sendError(client, r.error);
      this.afterAction();
    });

    on(C2S.shoot, (client, { targetId }) => {
      if (!this.engine || this.phase !== "playing") return;
      if (Date.now() < this.busyUntil) return this.sendError(client, "Attends la fin de l'animation.");
      const r = this.engine.shoot(client.sessionId, String(targetId));
      if (!r.ok) return this.sendError(client, r.error);
      this.afterAction();
    });

    on(C2S.chat, (client, { text }) => {
      const me = this.seatOf(client.sessionId);
      const clean = cleanText(text, CHAT_MAX_LENGTH);
      if (!me || !clean) return;
      this.broadcast(S2C.chat, { id: ++this.chatId, fromId: me.id, name: me.name, text: clean });
    });

    on(C2S.emote, (client, { index }) => {
      const me = this.seatOf(client.sessionId);
      const text = EMOTES[Number(index)];
      if (!me || !text) return;
      this.broadcast(S2C.emote, { playerId: me.id, text });
    });

    on(C2S.sync, (client) => {
      client.send(S2C.view, this.buildView(client.sessionId));
    });

    on(C2S.rematch, (client) => {
      if (this.phase !== "ended" || client.sessionId !== this.hostId) return;
      this.backToLobby();
    });
  }

  onJoin(client: Client, options: JoinOptions) {
    if (this.phase !== "lobby") throw new Error("La partie a déjà commencé.");
    const free = this.freeSeat();
    if (free < 0) throw new Error("La table est pleine.");
    const name = this.uniqueName(cleanText(options?.name, NAME_MAX_LENGTH) || "Suspect");
    this.seats[free] = {
      id: client.sessionId,
      seat: free,
      name,
      character: null,
      ready: false,
      isBot: false,
      connected: true,
    };
    if (!this.hostId) this.hostId = client.sessionId;
    this.lobbyMsg(`${name} entre dans la salle d'interrogatoire.`);
    this.updateLock();
    this.broadcastViews();
  }

  onDrop(client: Client) {
    const seat = this.seatOf(client.sessionId);
    if (!seat) return;
    seat.connected = false;
    this.dropped.add(client.sessionId);
    if (this.phase === "playing") {
      this.engine?.log(`${seat.name} a perdu la connexion. Il a 2 minutes pour revenir.`, "system");
      // Si c'est son tour, le serveur tirera à sa place dans 3 secondes.
      if (this.engine?.currentPlayerId === seat.id) this.scheduleTurn(true);
    } else {
      this.lobbyMsg(`${seat.name} a perdu la connexion…`);
    }
    this.broadcastViews();
    this.allowReconnection(client, this.phase === "playing" ? RECONNECT_SECONDS : LOBBY_RECONNECT_SECONDS);
  }

  onReconnect(client: Client) {
    const seat = this.seatOf(client.sessionId);
    if (!seat) return;
    seat.connected = true;
    this.dropped.delete(client.sessionId);
    if (this.phase === "playing") this.engine?.log(`${seat.name} est de retour.`, "system");
    else this.lobbyMsg(`${seat.name} est de retour.`);
    this.broadcastViews();
  }

  onLeave(client: Client) {
    const id = client.sessionId;
    const seat = this.seatOf(id);
    const wasDropped = this.dropped.delete(id);
    if (!seat) return;

    if (this.phase === "lobby") {
      this.lobbyMsg(`${seat.name} quitte le salon.`);
      this.removeSeat(id);
    } else {
      seat.connected = false;
      if (this.phase === "playing" && this.engine) {
        this.engine.removePlayer(id, wasDropped ? "disconnect" : "left");
        this.afterAction();
      }
    }
    if (this.hostId === id) this.transferHost();
    this.broadcastViews();
  }

  onDispose() {
    usedCodes.delete(this.code);
    this.timer?.clear();
  }

  // ───────────────────────── Salon ─────────────────────────

  /** Place libre la plus éloignée des joueurs déjà assis (pour bien répartir autour de la table). */
  private freeSeat(): number {
    const taken = this.seats.map((s, i) => (s ? i : -1)).filter((i) => i >= 0);
    let best = -1;
    let bestDist = -1;
    for (let i = 0; i < SEAT_COUNT; i++) {
      if (this.seats[i]) continue;
      const d = taken.length
        ? Math.min(...taken.map((t) => Math.min(Math.abs(t - i), SEAT_COUNT - Math.abs(t - i))))
        : SEAT_COUNT;
      if (d > bestDist) {
        best = i;
        bestDist = d;
      }
    }
    return best;
  }

  private allSeats(): Seat[] {
    return this.seats.filter((s): s is Seat => s !== null);
  }

  private seatOf(id: string): Seat | undefined {
    return this.allSeats().find((s) => s.id === id);
  }

  private uniqueName(base: string): string {
    const names = new Set(this.allSeats().map((s) => s.name.toLowerCase()));
    if (!names.has(base.toLowerCase())) return base;
    for (let i = 2; ; i++) {
      const cand = `${base} (${i})`;
      if (!names.has(cand.toLowerCase())) return cand;
    }
  }

  private removeSeat(id: string) {
    const idx = this.seats.findIndex((s) => s?.id === id);
    if (idx >= 0) this.seats[idx] = null;
    this.updateLock();
    this.broadcastViews();
  }

  private transferHost() {
    const next = this.allSeats().find((s) => !s.isBot && s.connected && s.id !== this.hostId);
    this.hostId = next?.id ?? null;
    if (next) {
      const msg = `${next.name} devient l'hôte.`;
      if (this.phase === "playing") this.engine?.log(msg, "system");
      else this.lobbyMsg(msg);
    }
  }

  /** Verrouille la salle si la table est pleine (bots compris). */
  private updateLock() {
    if (this.phase !== "lobby") return;
    if (this.allSeats().length >= SEAT_COUNT) this.lock();
    else this.unlock();
  }

  private lobbyMsg(text: string) {
    this.lobbyLog.push({ id: ++this.lobbyLogId, text, tone: "system" });
    if (this.lobbyLog.length > 40) this.lobbyLog.shift();
  }

  private backToLobby() {
    this.timer?.clear();
    this.engine = null;
    this.phase = "lobby";
    // Les joueurs partis libèrent leur place ; les autres gardent leur personnage.
    for (const s of this.allSeats()) {
      if (!s.isBot && !s.connected) this.seats[s.seat] = null;
      else s.ready = s.isBot;
    }
    this.lobbyMsg("Revanche ! Tout le monde reprend sa place.");
    this.updateLock();
    this.broadcastViews();
  }

  // ───────────────────────── Partie ─────────────────────────

  private startGame() {
    this.phase = "playing";
    this.lock();
    this.engine = new GameEngine(
      this.allSeats().map((s) => ({ id: s.id, seat: s.seat, name: s.name })),
      cryptoRng,
    );
    this.engine.start();
    this.afterAction();
  }

  /** Après chaque action : animations, vues, et programmation du tour suivant. */
  private afterAction() {
    const engine = this.engine;
    if (!engine) return;
    const fx = engine.drainFx();
    const anim = fx.reduce((t, e) => t + this.animDuration(e), 0);
    const now = Date.now();
    this.busyUntil = Math.max(this.busyUntil, now) + anim;
    // Le chrono est en pause pendant les animations : on décale l'échéance.
    if (engine.turnSeq === this.scheduledSeq) this.turnDeadline += anim;

    if (fx.length) this.broadcast(S2C.fx, fx);

    if (engine.phase === "ended") {
      this.phase = "ended";
      this.timer?.clear();
      this.unlock();
    } else {
      this.scheduleTurn(false);
    }
    this.broadcastViews();
  }

  private animDuration(e: FxEvent): number {
    switch (e.type) {
      case "round":
        return ANIM_MS.roundStart;
      case "shot":
        return ANIM_MS.shot;
      case "item":
        return ANIM_MS.item;
      case "skip":
        return ANIM_MS.skip;
      case "elimination":
        return ANIM_MS.elimination;
      default:
        return 0;
    }
  }

  /** Programme l'action automatique du tour en cours (bot, déconnecté ou fin du chrono). */
  private scheduleTurn(_force: boolean) {
    const engine = this.engine;
    const current = engine?.current;
    if (!engine || !current || engine.phase !== "playing") return;
    const seat = this.seatOf(current.id);
    if (!seat) return;
    const now = Date.now();
    const busy = Math.max(0, this.busyUntil - now);
    const newTurn = engine.turnSeq !== this.scheduledSeq;

    if (newTurn) {
      this.scheduledSeq = engine.turnSeq;
      this.turnDeadline = now + busy + TURN_SECONDS * 1000;
    }

    let fireAt: number;
    if (seat.isBot) {
      fireAt = now + busy + cryptoRng.int(BOT_THINK_MS.min, BOT_THINK_MS.max);
    } else if (!seat.connected) {
      fireAt = now + busy + DISCONNECTED_AUTO_SHOT_MS;
    } else {
      // Joueur humain connecté : fin du chrono (prolongée par les animations).
      fireAt = this.turnDeadline;
    }

    this.timer?.clear();
    const seq = engine.turnSeq;
    this.timer = this.clock.setTimeout(() => this.onTurnTimer(seq), Math.max(0, fireAt - now));
  }

  private onTurnTimer(seq: number) {
    const engine = this.engine;
    if (!engine || engine.phase !== "playing" || engine.turnSeq !== seq) return;
    const id = engine.currentPlayerId!;
    const seat = this.seatOf(id);
    if (seat?.isBot) {
      const action = decideBotAction(engine, id);
      const r =
        action.kind === "item" ? engine.useItem(id, action.index, action.targetId) : engine.shoot(id, action.targetId);
      if (!r.ok) engine.shoot(id, id);
    } else {
      engine.autoShoot(id);
    }
    this.afterAction();
  }

  // ───────────────────────── Vues filtrées ─────────────────────────

  private buildView(forId: string): ClientView {
    const engine = this.engine;
    const now = Date.now();
    const seats: (SeatView | null)[] = this.seats.map((s) => {
      if (!s) return null;
      const p = engine?.get(s.id);
      return {
        id: s.id,
        seat: s.seat,
        name: s.name,
        character: s.character,
        isHost: s.id === this.hostId,
        isBot: s.isBot,
        ready: s.ready,
        connected: s.connected,
        hp: p ? Math.max(0, p.hp) : START_HP,
        alive: p ? p.alive : true,
        itemCount: p ? p.items.length : 0,
        effects: p ? { ...p.effects } : { carton: false, gyrophare: false, gardeAVue: false, carnet: false },
      };
    });
    const me = engine?.get(forId);
    const busyMs = Math.max(0, this.busyUntil - now);
    return {
      roomCode: this.code,
      phase: this.phase,
      youId: forId,
      hostId: this.hostId,
      seats,
      myItems: me ? [...me.items] : [],
      myKnowledge: me ? me.knowledge.map((k) => ({ ...k })) : [],
      game: engine
        ? {
            round: engine.round,
            announcedLive: engine.announcedLive,
            announcedBlank: engine.announcedBlank,
            currentPlayerId: engine.currentPlayerId,
            turnSeq: engine.turnSeq,
            itemsUsedThisTurn: engine.itemsUsedThisTurn,
            forcedSelf: engine.forcedSelf,
            turnRemainingMs: Math.max(0, this.turnDeadline - now - busyMs),
            busyMs,
            canShuffle: engine.remaining >= 2,
          }
        : null,
      end: engine && this.phase === "ended" ? engine.endView() : null,
      log: engine ? engine.getLog().slice(-60) : this.lobbyLog,
    };
  }

  private broadcastViews() {
    for (const client of this.clients) {
      client.send(S2C.view, this.buildView(client.sessionId));
    }
  }

  private sendError(client: Client, message: string) {
    client.send(S2C.error, { message });
  }

  /** Limite simple : 8 messages par seconde et par joueur. */
  private allow(client: Client): boolean {
    const now = Date.now();
    const r = this.rate.get(client.sessionId) ?? { tokens: 8, last: now };
    r.tokens = Math.min(8, r.tokens + ((now - r.last) / 1000) * 8);
    r.last = now;
    if (r.tokens < 1) {
      this.rate.set(client.sessionId, r);
      return false;
    }
    r.tokens -= 1;
    this.rate.set(client.sessionId, r);
    return true;
  }
}

