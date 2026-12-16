// Menu principal, présenté comme un dossier administratif.

import { useState } from "react";
import { NAME_MAX_LENGTH } from "@gav/shared";
import { createRoom, joinRoom, useStore } from "../net/store.ts";
import { settings } from "../settings.ts";
import { sfx } from "../audio/sfx.ts";
import { Rules, SettingsPanel } from "./Panels.tsx";

export function Menu() {
  const [name, setName] = useState(settings.get().name);
  const [code, setCode] = useState("");
  const [panel, setPanel] = useState<"rules" | "settings" | null>(null);
  const message = useStore((s) => s.menuMessage);
  const connecting = useStore((s) => s.screen === "connecting");

  const validName = name.trim().length > 0;
  const saveName = () => settings.set({ name: name.trim() });

  return (
    <div className="menu-wrap">
      <div className="folder">
        <div className="folder-tab">DOSSIER N° 2026-GAV</div>
        <div className="paper menu">
          <div className="stamp red">CONFIDENTIEL</div>
          <h1>GARDE À VUE</h1>
          <p className="subtitle">Roulette russe réglementaire — Brigade de campagne</p>

          <label className="field">
            Nom du suspect
            <input
              value={name}
              maxLength={NAME_MAX_LENGTH}
              placeholder="Ton pseudo"
              onChange={(e) => setName(e.target.value)}
              onBlur={saveName}
            />
          </label>

          <button
            className="btn big"
            disabled={!validName || connecting}
            onClick={() => {
              sfx.unlock();
              saveName();
              void createRoom(name.trim());
            }}
          >
            📁 Ouvrir une nouvelle affaire
          </button>

          <div className="join">
            <input
              value={code}
              maxLength={4}
              placeholder="CODE"
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
              onKeyDown={(e) => e.key === "Enter" && code.length === 4 && validName && joinRoom(code, name.trim())}
            />
            <button
              className="btn"
              disabled={!validName || code.length !== 4 || connecting}
              onClick={() => {
                sfx.unlock();
                saveName();
                void joinRoom(code, name.trim());
              }}
            >
              Rejoindre l'affaire
            </button>
          </div>

          {connecting && <p className="info">Transfert du suspect en cours…</p>}
          {message && <p className="error">{message}</p>}

          <div className="menu-links">
            <button className="btn small" onClick={() => setPanel("rules")}>
              📜 Règlement intérieur
            </button>
            <button className="btn small" onClick={() => setPanel("settings")}>
              ⚙️ Paramètres
            </button>
          </div>
        </div>
      </div>
      {panel === "rules" && <Rules onClose={() => setPanel(null)} />}
      {panel === "settings" && <SettingsPanel onClose={() => setPanel(null)} />}
    </div>
  );
}
