# 🚨 Garde à Vue

Roulette russe multijoueur dans le navigateur (2 à 6 joueurs), dans une salle d'interrogatoire de gendarmerie de campagne.
TypeScript · Colyseus 0.18 · React · Three.js / React Three Fiber / Drei · Vitest · npm workspaces.

## Lancer le jeu en local (Windows, Node 20+)

```bash
npm install
npm run dev
```

- Client : http://localhost:5173
- Serveur : ws://localhost:2567

Pour tester seul : crée une affaire, choisis un personnage, clique sur **+ Ajouter un bot**, puis **Lancer l'interrogatoire**.
Pour tester à deux sur le même PC : ouvre un 2e navigateur (ou une fenêtre privée) et rejoins avec le code à 4 lettres.

## Commandes en jeu

| Action | Commande |
| --- | --- |
| Prendre le contrôle de la souris | clic dans la salle |
| Tirer sur un joueur / utiliser un objet | viser + clic gauche |
| Se tirer dessus | regarder ses mains + clic |
| Annuler la sélection d'un objet | clic droit ou Échap |
| Dossier des objets (inventaire complet + notes privées) | Tab |
| Chat | Entrée |
| Répliques rapides | touches 1 à 8 |
| Pause (la partie continue) | Échap |

## Tests

```bash
npm test             # 38 tests du moteur de règles (toutes les interactions entre objets)
npm run typecheck    # vérification TypeScript du serveur et du client
npm run simulation   # (serveur lancé) partie complète en ligne : 2 joueurs + 2 bots
```

## Organisation du code

```
shared/   types, constantes, liste des 10 objets, 6 personnages, messages client ↔ serveur
server/
  src/engine/GameEngine.ts   moteur de règles pur (sans Colyseus ni Three.js)
  src/engine/bot.ts          IA des bots (ne triche pas)
  src/engine/rng.ts          hasard cryptographique (+ hasard reproductible pour les tests)
  src/rooms/GardeAVueRoom.ts salon, partie, chrono, déconnexions, bots, vues filtrées
  test/engine.test.ts        tests Vitest
client/
  src/net/store.ts           connexion Colyseus, état, reconnexion automatique
  src/scene/                 scène 3D (décor, personnages, pistolet, table, caméra)
  src/ui/                    menu, salon, interface en jeu, fin de partie
  src/audio/sfx.ts           sons générés (Web Audio)
```

**Sécurité** : le serveur est la seule autorité. Le chargeur ne quitte jamais le serveur. Chaque joueur reçoit une vue filtrée : son inventaire complet, le *nombre* d'objets des autres, et ses propres infos de Lampe torche, d'Éthylotest ou de vol.

**Ajouter un objet** : l'ajouter dans `shared/src/items.ts`, puis gérer son effet dans `useItem()` de `GameEngine.ts`, avec un test.

## Ce qui est provisoire

- **Personnages, pistolet et décor** : formes simples en attendant tes modèles Blender. Pour les remplacer, exporte en `.glb` dans `client/public/models/` et charge-les avec `useGLTF` de Drei dans `Character.tsx` et `Decor.tsx`.
- **Sons** : générés par le navigateur. Tu pourras les remplacer par des sons de Freesound ou de Kenney dans `audio/sfx.ts`.

## Mise en ligne (gratuite, un seul service Render)

Le serveur de jeu sert aussi le site : il n'y a qu'une seule adresse à partager.

1. Envoie le projet sur GitHub (`git add .`, `git commit`, `git push`).
2. Sur render.com : **New → Blueprint**, puis choisis le dépôt. Le fichier `render.yaml` règle tout : compilation avec `npm install && npm run build`, lancement avec `npm start`, Node 22.
   - Sans Blueprint : **New → Web Service**, Build Command `npm install && npm run build`, Start Command `npm start`, variable `NODE_VERSION` = `22`, offre Free.
3. Partage l'adresse donnée par Render (par exemple `https://garde-a-vue.onrender.com`).

Vérification : `/sante` doit afficher « Serveur Garde à Vue : en service. »

⚠️ L'offre gratuite met le service en veille après 15 minutes sans activité : la première ouverture de la soirée prend environ une minute.

Pour tester la version de production en local : `npm run build`, puis `npm start`, puis ouvre http://localhost:2567.
