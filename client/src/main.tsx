import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Outils de test en développement uniquement.
if (import.meta.env.DEV) {
  void Promise.all([import("./net/store.ts"), import("./actions.ts")]).then(([store, actions]) => {
    (window as unknown as Record<string, unknown>).__gav = { ...store, ...actions };
  });
}
