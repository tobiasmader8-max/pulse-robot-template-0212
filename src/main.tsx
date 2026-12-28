import { createRoot } from "react-dom/client";
import { toast } from "sonner";
import App from "./App";
import "./index.css";

// Zum Beispiel bei vollem Speicher: nie still scheitern, wenn etwas nicht gespeichert wurde.
window.addEventListener("unhandledrejection", () => {
  toast.error("Das hat nicht geklappt. Prüfe, ob auf dem iPhone noch Speicher frei ist, und versuche es noch einmal.");
});

// Safari auf dem iPhone übergeht user-scalable=no, deshalb die Zoom-Geste selbst abfangen.
for (const type of ["gesturestart", "gesturechange"]) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });

// Zusätzlich zur Sperre im CSS: Außerhalb von Eingabefeldern beginnt keine Textauswahl, also auch keine Lupe.
document.addEventListener("selectstart", (e) => {
  if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) e.preventDefault();
});

createRoot(document.getElementById("root")!).render(<App />);
