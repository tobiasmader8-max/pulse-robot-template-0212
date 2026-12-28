import { createRoot } from "react-dom/client";
import { toast } from "sonner";
import App from "./App";
import "./index.css";

// Zum Beispiel bei vollem Speicher: nie still scheitern, wenn etwas nicht gespeichert wurde.
window.addEventListener("unhandledrejection", () => {
  toast.error("Das hat nicht geklappt. Prüfe, ob auf dem iPhone noch Speicher frei ist, und versuche es noch einmal.");
});

createRoot(document.getElementById("root")!).render(<App />);
