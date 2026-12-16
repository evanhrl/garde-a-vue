// Écran de fin : « Procès-verbal de fin d'affaire ».

import { C2S, CHARACTERS, type ClientView } from "@gav/shared";
import { leaveRoom, send } from "../net/store.ts";

export function EndScreen({ view }: { view: ClientView }) {
  const end = view.end!;
  const name = (id: string | null) => view.seats.find((s) => s?.id === id)?.name ?? "personne";
  const winner = view.seats.find((s) => s?.id === end.winnerId);
  const isHost = view.hostId === view.youId;
  const iWon = end.winnerId === view.youId;
  const order = [...end.eliminationOrder].reverse();
  const date = new Date().toLocaleDateString("fr-FR");

  return (
    <div className="modal end">
      <div className="paper pv">
        <div className="stamp red">AFFAIRE CLASSÉE</div>
        <h2>PROCÈS-VERBAL DE FIN D'AFFAIRE</h2>
        <p className="pv-meta">
          Affaire n° {view.roomCode} · le {date} · {end.rounds} manche{end.rounds > 1 ? "s" : ""}
        </p>
        <p className="pv-winner">
          {iWon ? "🏆 Tu es " : "🏆 "}
          {iWon ? "le dernier suspect en vie. Relâché faute de preuves." : <>
            <b>{winner?.name ?? "Personne"}</b>
            {winner?.character ? ` (${CHARACTERS[winner.character].name})` : ""} est le dernier suspect en vie. Relâché faute de preuves.
          </>}
        </p>

        <h3>Mentions au dossier</h3>
        <ul className="titles">
          {end.titles.map((t) => (
            <li key={t.title}>
              <b>{t.title}</b> : {name(t.playerId)} <small>— {t.detail}</small>
            </li>
          ))}
        </ul>

        <h3>Ordre des mises en garde à vue</h3>
        <ol className="order">
          {winner && <li>🏆 {winner.name}</li>}
          {order.map((id) => (
            <li key={id}>{name(id)}</li>
          ))}
        </ol>

        <table className="stats">
          <thead>
            <tr>
              <th>Suspect</th>
              <th>Tirs</th>
              <th>Sur soi</th>
              <th>Dégâts infligés</th>
              <th>PV perdus</th>
              <th>Objets</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(end.stats).map(([id, s]) => (
              <tr key={id}>
                <td>{name(id)}</td>
                <td>{s.shots}</td>
                <td>{s.selfShots}</td>
                <td>{s.hitsGiven}</td>
                <td>{s.damageTaken}</td>
                <td>{s.itemsUsed}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="row">
          {isHost ? (
            <button className="btn big" onClick={() => send(C2S.rematch, {})}>
              🔁 Revanche
            </button>
          ) : (
            <span className="info">En attente de l'hôte pour la revanche…</span>
          )}
          <button className="btn" onClick={leaveRoom}>
            Retour au menu
          </button>
        </div>
        <div className="signature">Signé : le Commandant de brigade (illisible)</div>
      </div>
    </div>
  );
}
