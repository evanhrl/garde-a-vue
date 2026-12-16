import { useEffect } from "react";
import { pruneBubbles, tryResume, useStore } from "./net/store.ts";
import { GameScene } from "./scene/GameScene.tsx";
import { EndScreen } from "./ui/EndScreen.tsx";
import { Hud } from "./ui/Hud.tsx";
import { Lobby } from "./ui/Lobby.tsx";
import { Menu } from "./ui/Menu.tsx";

export function App() {
  const screen = useStore((s) => s.screen);
  const view = useStore((s) => s.view);
  const toast = useStore((s) => s.toast);

  useEffect(() => {
    void tryResume();
    // Fait disparaître les bulles expirées
    const id = setInterval(pruneBubbles, 400);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="app">
      <GameScene />
      {screen !== "room" && <Menu />}
      {screen === "room" && view?.phase === "lobby" && <Lobby view={view} />}
      {screen === "room" && view?.phase === "playing" && view.game && <Hud view={view} />}
      {screen === "room" && view?.phase === "ended" && view.end && <EndScreen view={view} />}
      {toast && (
        <div className="toast" key={toast.id}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
