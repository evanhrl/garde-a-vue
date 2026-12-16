// Panneaux réutilisables : règlement intérieur, paramètres, chat.

import { useEffect, useRef, useState } from "react";
import { C2S, EMOTES, ITEMS, ITEM_IDS } from "@gav/shared";
import { send, setUi, useStore } from "../net/store.ts";
import { settings } from "../settings.ts";
import { useSettings } from "../scene/quality.ts";
import { sfx } from "../audio/sfx.ts";

export function Rules({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="paper rules">
        <div className="stamp">RÈGLEMENT INTÉRIEUR</div>
        <h2>Brigade de Saint-Glinglin — Salle d'interrogatoire n°2</h2>
        <ol>
          <li>De 2 à 6 suspects autour de la table. 4 PV chacun (4 tasses de café), jamais plus.</li>
          <li>
            Chaque manche : chacun reçoit <b>2 objets</b> (gardés d'une manche à l'autre), puis le pistolet est chargé de
            balles réelles et à blanc. On annonce combien de chaque, <b>jamais l'ordre</b>. Pas de compteur : à toi de
            mémoriser.
          </li>
          <li>
            À ton tour (30 s) : utilise 0, 1 ou 2 objets, puis <b>tire obligatoirement</b> sur un adversaire ou sur
            toi-même. Si le temps est écoulé, tu te tires dessus.
          </li>
          <li>
            <b>Balle à blanc sur toi-même : tu rejoues</b> (avec à nouveau 2 objets). Sinon, le tour passe au suivant, dans
            le sens horaire.
          </li>
          <li>La manche s'arrête quand le chargeur est vide. Le dernier suspect en vie gagne.</li>
          <li>Déconnecté ? Tu as 2 minutes pour revenir ; en attendant, le serveur tire sur toi à chaque tour.</li>
        </ol>
        <h3>Objets saisis</h3>
        <div className="item-list">
          {ITEM_IDS.map((id) => (
            <div key={id} className="item-row">
              <span className="icon">{ITEMS[id].icon}</span>
              <div>
                <b>{ITEMS[id].name}</b> <small>({ITEMS[id].family})</small>
                <div>{ITEMS[id].description}</div>
              </div>
            </div>
          ))}
        </div>
        <h3>Commandes</h3>
        <p>
          Clic pour verrouiller la souris · <b>viser + clic</b> : tirer ou utiliser un objet · regarder <b>tes mains</b> :
          te viser · <b>Tab</b> : dossier des objets · <b>Entrée</b> : chat · <b>1 à 8</b> : répliques · <b>Échap</b> :
          pause / annuler.
        </p>
        <button className="btn" onClick={onClose}>
          Lu et approuvé
        </button>
      </div>
    </div>
  );
}

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const s = useSettings();
  const [fs, setFs] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const h = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);
  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="paper settings">
        <div className="stamp">PARAMÈTRES</div>
        <label>
          Volume : {Math.round(s.volume * 100)} %
          <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => settings.set({ volume: +e.target.value })} />
        </label>
        <label>
          Sensibilité de la souris : {s.sensitivity.toFixed(1)}
          <input
            type="range"
            min={0.3}
            max={3}
            step={0.1}
            value={s.sensitivity}
            onChange={(e) => settings.set({ sensitivity: +e.target.value })}
          />
        </label>
        <div className="row">
          Qualité graphique :
          {(["basse", "haute"] as const).map((q) => (
            <button key={q} className={`btn small ${s.quality === q ? "on" : ""}`} onClick={() => settings.set({ quality: q })}>
              {q === "basse" ? "Basse (PC portable)" : "Haute (ombres)"}
            </button>
          ))}
        </div>
        <div className="row">
          Plein écran :
          <button
            className="btn small"
            onClick={() => (fs ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
          >
            {fs ? "Quitter le plein écran" : "Passer en plein écran"}
          </button>
        </div>
        <button className="btn" onClick={() => { sfx.ui(); onClose(); }}>
          Fermer
        </button>
      </div>
    </div>
  );
}

export function Chat({ compact }: { compact?: boolean }) {
  const chat = useStore((s) => s.chat);
  const open = useStore((s) => s.ui.chatOpen);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    list.current?.scrollTo(0, list.current.scrollHeight);
  }, [chat]);
  const submit = () => {
    if (text.trim()) send(C2S.chat, { text });
    setText("");
    if (compact) setUi({ chatOpen: false });
  };
  return (
    <div className={`chat ${compact ? "compact" : ""} ${open ? "open" : ""}`}>
      <div className="lines" ref={list}>
        {chat.slice(compact && !open ? -4 : -40).map((l) => (
          <div key={l.id}>
            <b>{l.name} :</b> {l.text}
          </div>
        ))}
      </div>
      {(!compact || open) && (
        <input
          ref={input}
          value={text}
          maxLength={160}
          placeholder="Message… (Entrée)"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") submit();
            if (e.key === "Escape") setUi({ chatOpen: false });
          }}
          onBlur={() => compact && setUi({ chatOpen: false })}
        />
      )}
    </div>
  );
}

export function EmoteBar() {
  return (
    <div className="emotes">
      {EMOTES.map((e, i) => (
        <button key={i} className="btn tiny" title={e} onClick={() => send(C2S.emote, { index: i })}>
          {i + 1}. {e}
        </button>
      ))}
    </div>
  );
}
