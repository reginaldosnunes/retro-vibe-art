import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// VT323 (OFL-1.1), hospedada junto com o app: só o subconjunto latino, sem requisição externa.
import "@fontsource/vt323/latin-400.css";

import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
