// Salon d'attente : code, joueurs, fiches signalétiques, prêt, bots, lancement.

import { useState } from "react";
import { C2S, CHARACTERS, CHARACTER_IDS, MIN_PLAYERS, type ClientView } from "@gav/shared";
import { leaveRoom, send, toast } from "../net/store.ts";
import { sfx } from "../audio/sfx.ts";
import { Chat, Rules } from "./Panels.tsx";

export function Lobby({ view }: { view: ClientView }) {
  const [rules, setRules] = useState(false);
  const seats = view.seats.filter((s) => s !== null);
  const meSeat = seats.find((s) => s.id === view.youId);
  const isHost = view.hostId === view.youId;
  const everyoneReady = seats.every((s) => s.id === view.hostId || s.ready);
  const allChars = seats.every((s) => s.character);
  const canStart = isHost && seats.length >= MIN_PLAYERS && everyoneReady && allChars;

  const copy = () => {
    void navigator.clipboard?.writeText(view.roomCode);
    toast("Code copié !");
  };

  return (
    <div className="lobby">
      <div className="paper lobby-left">
        <div className="stamp">AFFAIRE EN COURS</div>
        <div className="code" onClick={copy} title="Cliquer pour copier">
          Code de l'affaire : <b>{view.roomCode}</b> 📋
        </div>
        <h3>Suspects ({seats.length}/6)</h3>
        <ul className="players">
          {view.seats.map((s, i) =>
            s ? (
              <li key={s.id} className={s.id === view.youId ? "me" : ""}>
                <span className="seatno">{i + 1}</span>
                <span className="pname">
                  {s.isHost && "⭐ "}
                  {s.name}
                  {s.isBot && " 🤖"}
                  {!s.connected && " ⚡"}
                </span>
                <span className="pchar">{s.character ? CHARACTERS[s.character].name : "—"}</span>
                <span className={`ready ${s.ready || s.isHost ? "ok" : ""}`}>{s.isHost ? "Hôte" : s.ready ? "Prêt" : "Pas prêt"}</span>
                {isHost && s.id !== view.youId && (
                  <button
                    className="btn tiny"
                    onClick={() => send(s.isBot ? C2S.removeBot : C2S.kick, { playerId: s.id })}
                    title={s.isBot ? "Retirer le bot" : "Expulser"}
                  >
                    ✕
                  </button>
                )}
              </li>
            ) : (
              <li key={`empty-${i}`} className="empty">
                <span className="seatno">{i + 1}</span> chaise vide
              </li>
            ),
          )}
        </ul>
        <div className="lobby-actions">
          {isHost ? (
            <>
              <button className="btn small" onClick={() => send(C2S.addBot, {})} disabled={seats.length >= 6}>
                + Ajouter un bot
              </button>
              <button
                className="btn big"
                disabled={!canStart}
                onClick={() => {
                  sfx.unlock();
                  send(C2S.start, {});
                }}
              >
                🚨 Lancer l'interrogatoire
              </button>
              {!canStart && (
                <small className="hint">
                  {seats.length < MIN_PLAYERS
                    ? "Il faut au moins 2 suspects (ajoute un bot pour tester)."
                    : !allChars
                      ? "Tout le monde doit choisir son personnage."
                      : "En attente que tout le monde soit prêt."}
                </small>
              )}
            </>
          ) : (
            <button
              className={`btn big ${meSeat?.ready ? "on" : ""}`}
              onClick={() => {
                sfx.unlock();
                send(C2S.toggleReady, {});
              }}
            >
              {meSeat?.ready ? "✔ Prêt (annuler)" : "Je suis prêt"}
            </button>
          )}
          <button className="btn small" onClick={() => setRules(true)}>
            📜 Règlement
          </button>
          <button className="btn small" onClick={leaveRoom}>
            Quitter
          </button>
        </div>
        <Chat />
      </div>

      <div className="cards">
        {CHARACTER_IDS.map((id) => {
          const c = CHARACTERS[id];
          const owner = seats.find((s) => s.character === id);
          const mine = owner?.id === view.youId;
          const taken = owner && !mine;
          return (
            <button
              key={id}
              className={`card ${mine ? "mine" : ""} ${taken ? "taken" : ""}`}
              disabled={!!taken}
              onClick={() => {
                sfx.ui();
                send(C2S.setCharacter, { character: id });
              }}
            >
              <div className="card-head">FICHE SIGNALÉTIQUE</div>
              <div className="mugshot" style={{ background: c.body }}>
                <div className="face" style={{ background: c.skin }} />
                <div className="kepi" />
                <div className="acc" style={{ background: c.accent }} />
              </div>
              <div className="card-name">{c.name}</div>
              <div className="card-desc">{c.description}</div>
              {taken && <div className="taken-stamp">DÉJÀ EN CELLULE</div>}
              {mine && <div className="mine-stamp">C'EST TOI</div>}
            </button>
          );
        })}
      </div>
      {rules && <Rules onClose={() => setRules(false)} />}
    </div>
  );
}
