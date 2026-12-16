// Textures « peintes » générées en canvas : pas d'image à télécharger.

import * as THREE from "three";

const cache = new Map<string, THREE.CanvasTexture>();

function make(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  cache.set(key, t);
  return t;
}

/** Petites taches et salissures « peintes à la main ». */
function grime(g: CanvasRenderingContext2D, w: number, h: number, n: number, color: string, maxR: number) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = color;
    g.globalAlpha = 0.04 + Math.random() * 0.08;
    g.beginPath();
    g.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * maxR, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

export const tex = {
  wall: () =>
    make("wall", 512, 512, (g) => {
      g.fillStyle = "#7d8a68";
      g.fillRect(0, 0, 512, 512);
      grime(g, 512, 512, 220, "#3a3a28", 40);
      grime(g, 512, 512, 80, "#a8b08a", 30);
      // soubassement plus sombre
      g.fillStyle = "#4d5640";
      g.fillRect(0, 380, 512, 132);
      g.fillStyle = "#2f3426";
      g.fillRect(0, 376, 512, 6);
      // coulures
      for (let i = 0; i < 14; i++) {
        g.fillStyle = "rgba(40,40,20,0.12)";
        const x = Math.random() * 512;
        g.fillRect(x, 0, 2 + Math.random() * 4, 80 + Math.random() * 220);
      }
    }, [3, 1]),
  floor: () =>
    make("floor", 512, 512, (g) => {
      const s = 64;
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          g.fillStyle = (x + y) % 2 ? "#5c5246" : "#3a332b";
          g.fillRect(x * s, y * s, s, s);
        }
      grime(g, 512, 512, 300, "#1a1510", 30);
    }, [5, 5]),
  wood: () =>
    make("wood", 512, 512, (g) => {
      g.fillStyle = "#7a4a26";
      g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 70; i++) {
        g.strokeStyle = `rgba(${40 + Math.random() * 30},${20 + Math.random() * 15},8,0.35)`;
        g.lineWidth = 1 + Math.random() * 3;
        g.beginPath();
        const y = Math.random() * 512;
        g.moveTo(0, y);
        g.bezierCurveTo(170, y + Math.random() * 30 - 15, 340, y + Math.random() * 30 - 15, 512, y);
        g.stroke();
      }
      grime(g, 512, 512, 40, "#2a1405", 50);
      // ronds de café
      for (let i = 0; i < 5; i++) {
        g.strokeStyle = "rgba(50,25,10,0.35)";
        g.lineWidth = 4;
        g.beginPath();
        g.arc(80 + Math.random() * 350, 80 + Math.random() * 350, 22, 0, Math.PI * 2);
        g.stroke();
      }
    }),
  ceiling: () =>
    make("ceiling", 256, 256, (g) => {
      g.fillStyle = "#8f8f84";
      g.fillRect(0, 0, 256, 256);
      g.strokeStyle = "#6c6c62";
      for (let i = 0; i <= 4; i++) {
        g.strokeRect(i * 64, 0, 0.5, 256);
        g.strokeRect(0, i * 64, 256, 0.5);
      }
      grime(g, 256, 256, 60, "#5a4a2a", 30);
    }, [4, 4]),
  wanted: (seed: number) =>
    make(`wanted-${seed}`, 256, 340, (g) => {
      g.fillStyle = "#e8dcb0";
      g.fillRect(0, 0, 256, 340);
      grime(g, 256, 340, 40, "#8a7040", 30);
      g.fillStyle = "#1a1a1a";
      g.font = "bold 40px Georgia, serif";
      g.textAlign = "center";
      g.fillText("RECHERCHÉ", 128, 52);
      // visage caricatural
      g.fillStyle = "#c9b48a";
      g.fillRect(48, 70, 160, 170);
      g.fillStyle = "#3a2a1a";
      g.beginPath();
      g.arc(128, 150, 55, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#e8dcb0";
      g.fillRect(100, 135, 14, 8);
      g.fillRect(142, 135, 14, 8);
      g.fillRect(108, 175, 40, 5);
      const crimes = ["Vol de poules", "Excès de pétanque", "Klaxon abusif", "Fraude au loto", "Tapage de tracteur"];
      g.font = "italic 20px Georgia, serif";
      g.fillStyle = "#1a1a1a";
      g.fillText(crimes[seed % crimes.length], 128, 275);
      g.font = "bold 22px Georgia, serif";
      g.fillText(`Récompense : ${(seed * 37) % 90 + 10} €`, 128, 312);
    }),
  label: (text: string, bg = "#f2e6c8", fg = "#1a1a1a", w = 256, h = 64) =>
    make(`label-${text}-${bg}-${fg}-${w}x${h}`, w, h, (g) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = fg;
      g.font = `bold ${Math.floor(h * 0.42)}px Arial, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, w / 2, h / 2 + 2);
    }),
  icon: (emoji: string, bg: string) =>
    make(`icon-${emoji}-${bg}`, 128, 128, (g) => {
      g.fillStyle = bg;
      g.beginPath();
      g.arc(64, 64, 60, 0, Math.PI * 2);
      g.fill();
      g.font = "72px serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(emoji, 64, 70);
    }),
  minitel: () =>
    make("minitel", 256, 192, (g) => {
      g.fillStyle = "#0b1a0b";
      g.fillRect(0, 0, 256, 192);
      g.fillStyle = "#4dff6a";
      g.font = "bold 22px monospace";
      g.fillText("3615 GENDARME", 18, 40);
      g.font = "16px monospace";
      g.fillText("> Fichier des", 18, 80);
      g.fillText("  suspects...", 18, 102);
      g.fillText("> Connexion 0,34F/min", 18, 140);
      g.fillText("_", 18, 170);
    }),
  portrait: () =>
    make("portrait", 256, 320, (g) => {
      g.fillStyle = "#2c3a5a";
      g.fillRect(0, 0, 256, 320);
      g.fillStyle = "#e0b896";
      g.beginPath();
      g.ellipse(128, 140, 60, 75, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#1a1a2a";
      g.fillRect(40, 230, 176, 90);
      g.fillStyle = "#d4af37";
      g.fillRect(80, 250, 20, 20);
      g.fillStyle = "#e8e8e8";
      g.font = "bold 18px Georgia";
      g.textAlign = "center";
      g.fillText("PORTRAIT OFFICIEL", 128, 30);
      g.fillStyle = "#3a2a1a";
      g.fillRect(98, 165, 60, 10);
    }),
  corkboard: () =>
    make("cork", 512, 320, (g) => {
      g.fillStyle = "#b08a58";
      g.fillRect(0, 0, 512, 320);
      grime(g, 512, 320, 400, "#6a4a20", 6);
      const notes: [number, number, string][] = [
        [40, 40, "Qui a mangé\nle sandwich ?"],
        [200, 30, "Pistes :\n- le chien ?"],
        [360, 60, "ALIBI\nBIDON"],
        [80, 190, "Témoin :\nun canard"],
        [300, 200, "Café volé\n3 fois !!"],
      ];
      const pts: [number, number][] = [];
      for (const [x, y, t] of notes) {
        g.fillStyle = ["#f5f0a0", "#f0c8c8", "#c8e8f0"][Math.floor(Math.random() * 3)];
        g.fillRect(x, y, 110, 80);
        g.fillStyle = "#222";
        g.font = "15px Comic Sans MS, cursive";
        t.split("\n").forEach((line, i) => g.fillText(line, x + 8, y + 26 + i * 20));
        pts.push([x + 55, y + 6]);
        g.fillStyle = "#c22";
        g.beginPath();
        g.arc(x + 55, y + 6, 5, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = "#d22";
      g.lineWidth = 2;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.lineTo(pts[0][0], pts[0][1]);
      g.stroke();
    }),
  cardboardCop: () =>
    make("cardboard", 256, 512, (g) => {
      g.clearRect(0, 0, 256, 512);
      g.fillStyle = "#c8a878";
      // silhouette
      g.beginPath();
      g.arc(128, 110, 52, 0, Math.PI * 2);
      g.fill();
      g.fillRect(58, 160, 140, 260);
      g.fillRect(70, 420, 45, 90);
      g.fillRect(141, 420, 45, 90);
      g.fillStyle = "#24345e";
      g.fillRect(70, 48, 116, 26);
      g.fillRect(58, 165, 140, 120);
      g.fillStyle = "#111";
      g.fillRect(100, 100, 14, 8);
      g.fillRect(142, 100, 14, 8);
      g.fillStyle = "#5a2a10";
      g.fillRect(96, 128, 64, 10);
      g.fillStyle = "#fff";
      g.font = "bold 26px Arial";
      g.textAlign = "center";
      g.fillText("STOP", 128, 240);
    }),
  sign: () =>
    make("sign-gav", 256, 96, (g) => {
      g.fillStyle = "#f4f0e0";
      g.fillRect(0, 0, 256, 96);
      g.strokeStyle = "#b01010";
      g.lineWidth = 6;
      g.strokeRect(3, 3, 250, 90);
      g.fillStyle = "#b01010";
      g.font = "bold 28px Arial";
      g.textAlign = "center";
      g.fillText("EN GARDE", 128, 42);
      g.fillText("À VUE", 128, 76);
    }),
};
