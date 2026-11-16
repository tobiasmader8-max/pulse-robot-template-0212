import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { trackKeyboard } from './lib/keyboard'

// Safari ignores user-scalable=no; block its page pinch gesture explicitly.
for (const type of ["gesturestart", "gesturechange"]) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}

trackKeyboard();

// Keeps the installed app upright where the platform allows it; elsewhere a notice asks to turn the phone back.
(screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.("portrait").catch(() => undefined);

createRoot(document.getElementById("root")!).render(<App />);
