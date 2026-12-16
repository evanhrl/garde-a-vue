// Point d'entrée du serveur de jeu.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { ROOM_NAME } from "@gav/shared";
import { GardeAVueRoom } from "./rooms/GardeAVueRoom.ts";

const port = Number(process.env.PORT ?? 2567);
// Site compilé (npm run build) : servi par ce même serveur s'il existe.
const clientDist = join(dirname(fileURLToPath(import.meta.url)), "../../client/dist");

const server = new Server({
  transport: new WebSocketTransport({
    // Ping régulier : détecte vite les déconnexions et garde la connexion active.
    pingInterval: 5000,
    pingMaxRetries: 3,
  }),
  greet: false,
  express: (app) => {
    app.get("/sante", (_req, res) => {
      res.send("Serveur Garde à Vue : en service.");
    });
    if (existsSync(clientDist)) {
      app.use(express.static(clientDist));
    } else {
      app.get("/", (_req, res) => {
        res.send("Serveur Garde à Vue : en service (site non compilé : lance npm run build).");
      });
    }
  },
});

server.define(ROOM_NAME, GardeAVueRoom);

server.listen(port).then(() => {
  console.log(`🚨 Serveur Garde à Vue prêt sur le port ${port}`);
});
