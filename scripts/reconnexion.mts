// Test : déconnexion pendant la partie, tir automatique, puis reconnexion avec le jeton.
import { Client } from "@colyseus/sdk";
import { C2S, ROOM_NAME, S2C, type ClientView } from "@gav/shared";
const url = "ws://localhost:2567";
const c = new Client(url);
const r = await c.create(ROOM_NAME, { name: "Evan" });
let last: ClientView | null = null;
const bind = (room: typeof r) => { room.onMessage(S2C.view, (v: ClientView) => (last = v)); room.onMessage(S2C.fx, () => {}); room.onMessage(S2C.error, (e: any) => console.log("err", e.message)); room.send(C2S.sync, {}); };
bind(r);
r.send(C2S.setCharacter, { character: "motard" });
r.send(C2S.addBot, {});
await new Promise(res => setTimeout(res, 300));
r.send(C2S.start, {});
await new Promise(res => setTimeout(res, 500));
const token = r.reconnectionToken, sid = r.sessionId;
console.log("phase", last!.phase, "tour de", last!.game?.currentPlayerId === sid ? "moi" : "bot");
// Coupe la connexion sans consentement
(r as any).connection.close(4999);
await new Promise(res => setTimeout(res, 9000));
const c2 = new Client(url);
const r2 = await c2.reconnect(token);
bind(r2);
await new Promise(res => setTimeout(res, 500));
console.log("reconnecté, même id :", r2.sessionId === sid, "| connecté :", last!.seats.find(s => s?.id === sid)?.connected, "| PV :", last!.seats.find(s => s?.id === sid)?.hp, "| vivant :", last!.seats.find(s => s?.id === sid)?.alive);
console.log("journal :", last!.log.slice(-8).map(l => l.text));
await r2.leave(); process.exit(0);
