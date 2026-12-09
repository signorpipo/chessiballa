import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LiteApp } from "./lite-app.js";

const root = document.getElementById("root");
if (!root) throw new Error("Missing element: #root");

createRoot(root).render(
  <StrictMode>
    <LiteApp />
  </StrictMode>,
);
