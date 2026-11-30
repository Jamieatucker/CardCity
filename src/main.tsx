import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import "@fontsource/bebas-neue/400.css";
import "@fontsource/outfit/400.css";
import "@fontsource/outfit/700.css";
import { App } from "@/App";
import { VaultProvider } from "@/components/VaultProvider";
import "@/styles/globals.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

createRoot(root).render(
  <StrictMode>
    <HashRouter>
      <VaultProvider>
        <App />
      </VaultProvider>
    </HashRouter>
  </StrictMode>,
);
