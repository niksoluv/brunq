import React from "react";
import ReactDOM from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { DesignProvider } from "./design";
import "./styles/tokens.css";
import "./styles/app.css";

// PWA service worker: auto-update registration (vite-plugin-pwa). Never
// critical to scheduling — failures must stay visible at dev level only.
try {
  registerSW({ immediate: true });
} catch (error: unknown) {
  console.warn("PWA registration unavailable:", error);
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <DesignProvider>
      <App />
    </DesignProvider>
  </React.StrictMode>,
);
