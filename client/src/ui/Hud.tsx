// Interface en jeu : viseur, chrono, journal, infos privées, dossier, pause.

import { useEffect, useState } from "react";
import { C2S, EMOTES, ITEMS, TURN_SECONDS, type ClientView } from "@gav/shared";
import { useItemFromDossier } from "../actions.ts";
import { isMyTurn, itemBlockReason, me, targetBlockReason } from "../game.ts";
import { exitPointerLock, getState, leaveRoom, send, setUi, useStore } from "../net/store.ts";
import { useHovered } from "../scene/interactive.ts";
import { ITEMS_ON_TABLE } from "../scene/TableProps.tsx";
import { sfx } from "../audio/sfx.ts";
import { Chat, Rules, SettingsPanel } from "./Panels.tsx";

function useNow(ms = 200) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
  return performance.now();
}

function Timer({ view }: { view: ClientView }) {
  const clock = useStore((s) => s.clock);
  const now = useNow(200);
  const g = view.game!;
  const busy = now < clock.busyEnd;
  const remaining = busy ? g.turnRemainingMs : Math.max(0, clock.deadline - now);
  const secs = Math.ceil(remaining / 1000);
  const mine = isMyTurn(view);
  useEffect(() => {
    if (mine && !busy && secs <= 5 && secs > 0) sfx.tick();
  }, [secs, mine, busy]);
  const pct = Math.min(100, (remaining / (TURN_SECONDS * 1000)) * 100);
  return (
    <div className={`timer ${secs <= 5 ? "urgent" : ""} ${busy ? "paused" : ""}`}>
      <div className="bar" style={{ width: `${pct}%` }} />
      <span>{busy ? "⏸" : `${secs}s`}</span>
    </div>
  );
}

function Crosshair({ view }: { view: ClientView }) {
  const hovered = useHovered();
  const targetItem = useStore((s) => s.ui.targetItem);
  const mine = isMyTurn(view);
  let label = "";
  if (hovered?.kind === "player") {
    const s = view.seats.find((x) => x?.id === hovered.id);
    if (s) {
      if (targetItem !== null && view.myItems[targetItem]) {
        const item = view.myItems[targetItem];
        const r = targetBlockReason(view, item, s);
        label = r ? `✕ ${r}` : `${ITEMS[item].icon} ${ITEMS[item].name} → ${s.name}`;
      } else label = mine ? (view.game?.forcedSelf ? `✕ Tir imposé sur toi` : `🔫 Tirer sur ${s.name}`) : s.name;
    }
  } else if (hovered?.kind === "self") {
    label = mine ? (targetItem !== null ? "✕ Choisis un adversaire" : "🔫 Te tirer dessus") : "Toi";
  } else if (hovered?.kind === "item") {
    const item = view.myItems[hovered.index];
    if (item) {
      const r = mine ? itemBlockReason(view, item) : null;
      label = `${ITEMS[item].icon} ${ITEMS[item].name}${r ? ` — ${r}` : ""}`;
    }
  }
  return (
    <>
      <div className={`crosshair ${hovered ? "on" : ""} ${mine ? "mine" : ""}`} />
      {label && <div className="aim-label">{label}</div>}
    </>
  );
}

function Dossier({ view }: { view: ClientView }) {
  const [pending, setPending] = useState<number | null>(null);
  const opponents = view.seats.filter((s) => s && s.alive && s.id !== view.youId);
  const knowledge = view.myKnowledge;
  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && setUi({ dossierOpen: false })}>
      <div className="paper dossier">
        <div className="stamp">DOSSIER — OBJETS SAISIS ({view.myItems.length})</div>
        {view.myItems.length === 0 && <p>Aucun objet. Tu en recevras 2 au début de chaque manche.</p>}
        <div className="dossier-grid">
          {view.myItems.map((item, i) => {
            const def = ITEMS[item];
            const reason = itemBlockReason(view, item);
            return (
              <div key={`${i}-${item}`} className={`dossier-item ${reason ? "blocked" : ""} ${pending === i ? "sel" : ""}`}>
                <div className="icon">{def.icon}</div>
                <div className="body">
                  <b>{def.name}</b>
                  {i >= ITEMS_ON_TABLE && <small> (dans le tiroir)</small>}
                  <div className="desc">{def.description}</div>
                  {reason && isMyTurn(view) && <div className="why">{reason}</div>}
                  {pending === i ? (
                    <div className="targets">
                      Cible :
                      {opponents.map((s) => {
                        const r = targetBlockReason(view, item, s!);
                        return (
                          <button
                            key={s!.id}
                            className="btn tiny"
                            disabled={!!r}
                            title={r ?? ""}
                            onClick={() => {
                              useItemFromDossier(i, s!.id);
                              setPending(null);
                            }}
                          >
                            {s!.name}
                          </button>
                        );
                      })}
                      <button className="btn tiny" onClick={() => setPending(null)}>
                        Annuler
                      </button>
                    </div>
                  ) : (
                    <button
                      className="btn tiny"
                      disabled={!!reason}
                      onClick={() => (def.target === "opponent" ? setPending(i) : useItemFromDossier(i))}
                    >
                      Utiliser
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {knowledge.length > 0 && (
          <>
            <h3>Notes personnelles</h3>
            {knowledge.map((k) => (
              <div key={k.id} className={`note ${k.obsolete ? "obsolete" : ""}`}>
                {k.text} {k.obsolete && <em>(obsolète)</em>}
              </div>
            ))}
          </>
        )}
        <button className="btn" onClick={() => setUi({ dossierOpen: false })}>
          Fermer (Tab)
        </button>
      </div>
    </div>
  );
}

export function Hud({ view }: { view: ClientView }) {
  const ui = useStore((s) => s.ui);
  const connection = useStore((s) => s.connection);
  const bubbles = useStore((s) => s.bubbles);
  const mySeat = me(view);
  const g = view.game!;
  const mine = isMyTurn(view);
  const current = view.seats.find((s) => s?.id === g.currentPlayerId);
  const myBubbles = bubbles.filter((b) => b.playerId === view.youId && b.until > performance.now());

  // Raccourcis clavier
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = getState().ui;
      if (st.chatOpen) return;
      if (e.key === "Tab") {
        e.preventDefault();
        if (st.dossierOpen) setUi({ dossierOpen: false });
        else {
          exitPointerLock();
          setUi({ dossierOpen: true });
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        exitPointerLock();
        setUi({ chatOpen: true });
      } else if (e.key === "Escape") {
        setUi({ targetItem: null, dossierOpen: false, rulesOpen: false, settingsOpen: false });
      } else if (/^[1-8]$/.test(e.key) && st.locked) {
        send(C2S.emote, { index: Number(e.key) - 1 });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const [hasLocked, setHasLocked] = useState(false);
  useEffect(() => {
    if (ui.locked) setHasLocked(true);
  }, [ui.locked]);
  const free = !ui.locked && !ui.dossierOpen && !ui.chatOpen && !ui.rulesOpen && !ui.settingsOpen;
  const paused = free && hasLocked;

  return (
    <div className="hud">
      <Crosshair view={view} />

      <div className="top">
        <div className="round">
          Manche {g.round} · annoncées : <span className="live">{g.announcedLive} réelle{g.announcedLive > 1 ? "s" : ""}</span>,{" "}
          <span className="blank">{g.announcedBlank} à blanc</span>
        </div>
        <div className={`turn ${mine ? "mine" : ""}`}>
          {mine
            ? g.forcedSelf
              ? "📒 À TOI — tir imposé sur toi-même (regarde tes mains)"
              : `🔫 À TOI DE JOUER — objets : ${g.itemsUsedThisTurn}/2`
            : `Au tour de ${current?.name ?? "…"}`}
        </div>
        <Timer view={view} />
      </div>

      <div className="journal">
        <div className="journal-title">PROCÈS-VERBAL</div>
        <div className="journal-lines">
          {view.log.slice(-9).map((l) => (
            <div key={l.id} className={`log t-${l.tone}`}>
              {l.text}
            </div>
          ))}
        </div>
      </div>

      {view.myKnowledge.length > 0 && (
        <div className="notes">
          <div className="journal-title">🔒 Tes notes (privées)</div>
          {view.myKnowledge.slice(-4).map((k) => (
            <div key={k.id} className={`note ${k.obsolete ? "obsolete" : ""}`}>
              {k.text} {k.obsolete && <em>(obsolète)</em>}
            </div>
          ))}
        </div>
      )}

      <div className="my-status">
        <div className="hp">
          {Array.from({ length: 4 }, (_, i) => (
            <span key={i} className={i < (mySeat?.hp ?? 0) ? "cup" : "cup lost"}>
              ☕
            </span>
          ))}
        </div>
        <div className="effects">
          {mySeat?.effects.carton && <span title="Gendarme en carton actif">🧍 Protégé</span>}
          {mySeat?.effects.gyrophare && <span title="Prochain tir à 2 dégâts">🚨 ×2</span>}
          {mySeat?.effects.gardeAVue && <span>🔗 Garde à vue</span>}
          {mySeat?.effects.carnet && <span>📒 PV à payer</span>}
        </div>
        <div className="items-hint">
          {view.myItems.length} objet{view.myItems.length > 1 ? "s" : ""} · <b>Tab</b> : dossier
          {view.myItems.length > ITEMS_ON_TABLE && ` (+${view.myItems.length - ITEMS_ON_TABLE} dans le tiroir)`}
        </div>
        {myBubbles.map((b) => (
          <div key={b.id} className="bubble self">
            {b.text}
          </div>
        ))}
      </div>

      {ui.targetItem !== null && view.myItems[ui.targetItem] && (
        <div className="target-hint">
          {ITEMS[view.myItems[ui.targetItem]].icon} Vise un adversaire et clique · clic droit ou Échap pour annuler
        </div>
      )}

      {mySeat && !mySeat.alive && <div className="spectator">🚔 Tu es en garde à vue définitive — mode spectateur</div>}
      {connection === "lost" && <div className="conn">⚡ Connexion perdue… reconnexion en cours</div>}

      <Chat compact />
      <div className="emote-hint">1–8 : répliques · Entrée : chat</div>

      {free && !hasLocked && <div className="click-hint">🖱️ Clique dans la salle pour prendre le pistolet en main</div>}

      {paused && (
        <div className="pause" onMouseDown={(e) => e.stopPropagation()}>
          <div className="paper pause-box">
            <div className="stamp">PAUSE (la partie continue)</div>
            <p>Clique sur la scène pour reprendre le contrôle de la souris.</p>
            <div className="emote-list">
              {EMOTES.map((e, i) => (
                <button key={i} className="btn tiny" onClick={() => send(C2S.emote, { index: i })}>
                  {i + 1}. {e}
                </button>
              ))}
            </div>
            <div className="row">
              <button className="btn" onClick={() => setUi({ rulesOpen: true })}>
                📜 Règlement
              </button>
              <button className="btn" onClick={() => setUi({ settingsOpen: true })}>
                ⚙️ Paramètres
              </button>
              <button className="btn" onClick={() => setUi({ dossierOpen: true })}>
                📁 Dossier
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  if (confirm("Quitter la partie ? Tu seras éliminé.")) leaveRoom();
                }}
              >
                Quitter
              </button>
            </div>
            <button className="btn big resume" onClick={() => document.querySelector("canvas")?.requestPointerLock()}>
              ▶ Reprendre
            </button>
          </div>
        </div>
      )}

      {ui.dossierOpen && <Dossier view={view} />}
      {ui.rulesOpen && <Rules onClose={() => setUi({ rulesOpen: false })} />}
      {ui.settingsOpen && <SettingsPanel onClose={() => setUi({ settingsOpen: false })} />}
    </div>
  );
}
