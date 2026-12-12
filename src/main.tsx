import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { useAppStore } from "@/store";

// Dev-only handle for the E2E journeys (e2e/journeys.mjs) and console debugging. Not in builds.
if (import.meta.env.DEV) (window as unknown as { __cineflow: unknown }).__cineflow = { store: useAppStore };

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
