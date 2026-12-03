import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./design/tokens.css";
import "./design/fonts.css";
import "./design/base.css";
import "./design/components.css";
import "./styles.css";
import "./client-features.css";
import { registerServiceWorker } from "./lib/share";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registerServiceWorker();
