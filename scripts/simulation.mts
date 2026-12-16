// Simulation : 2 humains + 2 bots jouent une partie complète contre le serveur.
// Lancer le serveur, puis : npx tsx scripts/simulation.ts
import { Client } from "@colyseus/sdk";
import { C2S, ROOM_NAME, S2C, type ClientView } from "@gav/shared";

const url = process.env.SERVER ?? "ws://localhost:2567";
const c1 = new Client(url), c2 = new Client(url);
const r1 = await c1.create(ROOM_NAME, { name: "Evan" });
const r2 = await c2.joinById(r1.roomId, { name: "Evan" });
console.log("code de salle :", r1.roomId);

const views = new Map<string, ClientView>();
let ended = false, fxCount = 0, errors: string[] = [];
for (const r of [r1, r2]) {
  r.onMessage(S2C.view, (v: ClientView) => {
    views.set(r.sessionId, v);
    if (v.phase === "ended" && !ended) { ended = true; console.log("FIN — gagnant:", v.seats.find(s => s?.id === v.end?.winnerId)?.name, "titres:", v.end?.titles.map(t => t.title).join(", ")); }
    // Joue simplement : se tire dessus si c'est son tour, après l'animation
    if (v.phase === "playing" && v.game?.currentPlayerId === r.sessionId) {
      setTimeout(() => r.send(C2S.shoot, { targetId: Math.random() < 0.5 ? r.sessionId : v.seats.find(s => s && s.id !== r.sessionId && s.alive)!.id }), v.game.busyMs + 50);
    }
  });
  r.onMessage(S2C.fx, (fx: unknown[]) => { fxCount += fx.length; });
  r.onMessage(S2C.error, (e: { message: string }) => errors.push(e.message));
  r.onMessage(S2C.chat, () => {}); r.onMessage(S2C.emote, () => {});
  r.send(C2S.sync, {});
}
await new Promise(r => setTimeout(r, 300));
const v2 = views.get(r2.sessionId)!;
console.log("pseudos :", v2.seats.filter(Boolean).map(s => s!.name));
// Vérifie que la vue ne contient jamais le chargeur
if (JSON.stringify(v2).includes("magazine")) throw new Error("FUITE du chargeur !");
r1.send(C2S.setCharacter, { character: "adjudant" });
r2.send(C2S.setCharacter, { character: "adjudant" }); // doit être refusé
await new Promise(r => setTimeout(r, 200));
r2.send(C2S.setCharacter, { character: "stagiaire" });
r1.send(C2S.addBot, {}); r1.send(C2S.addBot, {});
await new Promise(r => setTimeout(r, 200));
r1.send(C2S.start, {}); // refusé : r2 pas prêt
await new Promise(r => setTimeout(r, 200));
r2.send(C2S.toggleReady, {});
await new Promise(r => setTimeout(r, 200));
r1.send(C2S.start, {});
const t0 = Date.now();
while (!ended && Date.now() - t0 < 240_000) await new Promise(r => setTimeout(r, 500));
const v1 = views.get(r1.sessionId)!;
console.log("événements fx reçus :", fxCount, "| manches :", v1.end?.rounds);
console.log("erreurs reçues :", [...new Set(errors)]);
console.log("extrait du journal :", v1.log.slice(-6).map(l => l.text));
// Inventaire privé : r1 ne voit que le sien
console.log("r1 voit myItems de taille", v1.myItems.length, "; vues des autres = nombres seulement :", v1.seats.filter(Boolean).map(s => s!.itemCount));
await r1.leave(); await r2.leave();
process.exit(ended ? 0 : 1);
