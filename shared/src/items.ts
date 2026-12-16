// Les 10 objets bonus. Pour ajouter un objet : l'ajouter ici, puis gérer
// son effet dans server/src/engine/GameEngine.ts (méthode useItem).

export const ITEM_IDS = [
  "sandwich",
  "cafe",
  "carton",
  "lampe",
  "ethylotest",
  "gyrophare",
  "sachet",
  "gardeAVue",
  "carnet",
  "fouille",
] as const;

export type ItemId = (typeof ITEM_IDS)[number];

export type ItemFamily = "Soin" | "Protection" | "Information" | "Attaque" | "Vol" | "Contrôle" | "Chaos";

/** Qui l'objet vise : soi-même, un adversaire, ou personne. */
export type ItemTarget = "self" | "opponent" | "none";

export interface ItemDef {
  id: ItemId;
  name: string;
  family: ItemFamily;
  target: ItemTarget;
  description: string;
  /** Couleur principale du modèle 3D provisoire. */
  color: string;
  /** Petit pictogramme pour l'interface 2D. */
  icon: string;
}

export const ITEMS: Record<ItemId, ItemDef> = {
  sandwich: {
    id: "sandwich",
    name: "Sandwich mis sous scellés",
    family: "Soin",
    target: "self",
    description: "75 % de chances de récupérer 1 PV. 25 % de chances qu'il soit périmé : -1 PV (peut être fatal).",
    color: "#d9a54a",
    icon: "🥪",
  },
  cafe: {
    id: "cafe",
    name: "Café de la brigade",
    family: "Soin",
    target: "self",
    description: "Récupère 1 PV.",
    color: "#6b3f22",
    icon: "☕",
  },
  carton: {
    id: "carton",
    name: "Gendarme en carton",
    family: "Protection",
    target: "self",
    description:
      "Le prochain tir adverse qui te vise (même à blanc) est dévié vers un autre joueur vivant au hasard, tireur compris. Ne protège pas d'un tir imposé.",
    color: "#c8a878",
    icon: "🧍",
  },
  lampe: {
    id: "lampe",
    name: "Lampe torche de ronde",
    family: "Information",
    target: "none",
    description: "Te montre, à toi seul, si la prochaine balle est réelle ou à blanc.",
    color: "#e8e070",
    icon: "🔦",
  },
  ethylotest: {
    id: "ethylotest",
    name: "Éthylotest",
    family: "Information",
    target: "none",
    description: "Te dit, à toi seul, combien de balles réelles se trouvent parmi les 3 prochaines (ou les dernières restantes).",
    color: "#5fb0e0",
    icon: "🎈",
  },
  gyrophare: {
    id: "gyrophare",
    name: "Gyrophare",
    family: "Attaque",
    target: "self",
    description: "Ton prochain tir inflige 2 dégâts, même sur toi. Perdu si la balle est à blanc.",
    color: "#2a6cf0",
    icon: "🚨",
  },
  sachet: {
    id: "sachet",
    name: "Sachet de saisie",
    family: "Vol",
    target: "opponent",
    description: "Vole un objet au hasard à un adversaire (qui doit en avoir). Utilisable dans le même tour.",
    color: "#e0e0e0",
    icon: "🛍️",
  },
  gardeAVue: {
    id: "gardeAVue",
    name: "Garde à vue",
    family: "Contrôle",
    target: "opponent",
    description: "L'adversaire ciblé saute son prochain tour.",
    color: "#9a9aa8",
    icon: "🔗",
  },
  carnet: {
    id: "carnet",
    name: "Carnet de PV",
    family: "Contrôle",
    target: "opponent",
    description: "À son prochain tour, l'adversaire ciblé est obligé de se tirer dessus.",
    color: "#3a7a3a",
    icon: "📒",
  },
  fouille: {
    id: "fouille",
    name: "Fouille du véhicule",
    family: "Chaos",
    target: "none",
    description: "Mélange au hasard toutes les balles restantes. Les infos obtenues avant deviennent obsolètes.",
    color: "#c04040",
    icon: "🚗",
  },
};
