# Image du jeu Garde à Vue : serveur Colyseus + site compilé, sur un seul port.
FROM node:22-slim
WORKDIR /app

# Dépendances d'abord (mise en cache)
COPY package.json package-lock.json .npmrc ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci

# Code + compilation du site
COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=2567
EXPOSE 2567
CMD ["npm", "start"]
