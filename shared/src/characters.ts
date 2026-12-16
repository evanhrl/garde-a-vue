// Les 6 personnages (purement cosmétiques).

export const CHARACTER_IDS = ["adjudant", "stagiaire", "motard", "brigadiere", "maitreChien", "radar"] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

export interface CharacterDef {
  id: CharacterId;
  name: string;
  description: string;
  /** Couleurs du modèle provisoire. */
  body: string;
  skin: string;
  accent: string;
  /** Échelle du corps (proportions caricaturales). */
  scale: [number, number, number];
  lines: { shoot: string[]; hit: string[]; blankSelf: string[]; item: string[] };
}

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  adjudant: {
    id: "adjudant",
    name: "L'Adjudant-chef",
    description: "Énorme moustache, képi trop petit et médailles en pagaille.",
    body: "#1f2c4d",
    skin: "#e7b08a",
    accent: "#d4af37",
    scale: [1.25, 1.0, 1.2],
    lines: {
      shoot: ["En trente ans de carrière…", "Garde-à-vous !"],
      hit: ["Ma moustache !", "C'est une insulte au grade !"],
      blankSelf: ["Évidemment. Trente ans de métier."],
      item: ["Réquisitionné."],
    },
  },
  stagiaire: {
    id: "stagiaire",
    name: "Le Stagiaire",
    description: "Uniforme trop grand, gilet fluorescent et air paniqué.",
    body: "#2a3a66",
    skin: "#f2c9a5",
    accent: "#d6f03a",
    scale: [0.85, 1.1, 0.85],
    lines: {
      shoot: ["J'ai pas eu la formation pour ça !", "Pardon pardon pardon"],
      hit: ["AÏE ! C'est noté sur ma fiche de stage ?", "Maman…"],
      blankSelf: ["J'ai… j'ai survécu ?!"],
      item: ["C'est à qui, ça ?"],
    },
  },
  motard: {
    id: "motard",
    name: "Le Motard",
    description: "Casque, lunettes de soleil et blouson en cuir.",
    body: "#2b2b2b",
    skin: "#d79c74",
    accent: "#e8e8e8",
    scale: [1.1, 1.05, 1.0],
    lines: {
      shoot: ["Contrôle de vitesse.", "Vous rouliez trop vite."],
      hit: ["Même pas mal. Le casque.", "Ça va laisser une marque sur le cuir."],
      blankSelf: ["Cool."],
      item: ["Hop."],
    },
  },
  brigadiere: {
    id: "brigadiere",
    name: "La Brigadière-chef",
    description: "Carrure imposante, chignon serré et carnet de PV.",
    body: "#22305a",
    skin: "#c98d6a",
    accent: "#7a2f8a",
    scale: [1.3, 1.05, 1.25],
    lines: {
      shoot: ["Amende forfaitaire.", "Vous me ferez signer ici."],
      hit: ["Ça, c'est un outrage.", "Je vais vous verbaliser."],
      blankSelf: ["Je le savais."],
      item: ["Saisi."],
    },
  },
  maitreChien: {
    id: "maitreChien",
    name: "Le Maître-chien",
    description: "Sifflet autour du cou et chien endormi sous sa chaise.",
    body: "#2c3b2c",
    skin: "#e0a986",
    accent: "#b88a4a",
    scale: [1.0, 1.0, 1.0],
    lines: {
      shoot: ["Rex, ne regarde pas.", "*coup de sifflet*"],
      hit: ["Rex ! Mords-le !", "Le chien n'a même pas bougé…"],
      blankSelf: ["Bon chien. Bon moi."],
      item: ["Rex l'a trouvé."],
    },
  },
  radar: {
    id: "radar",
    name: "Le Gendarme du radar",
    description: "Bronzage de camping, jumelles et thermos de café.",
    body: "#34415e",
    skin: "#b8683e",
    accent: "#4a8a5a",
    scale: [1.05, 0.95, 1.05],
    lines: {
      shoot: ["Flashé.", "132 km/h, monsieur."],
      hit: ["J'ai renversé mon thermos !", "Pas le bronzage !"],
      blankSelf: ["Rien à signaler."],
      item: ["Je l'avais repéré aux jumelles."],
    },
  },
};
