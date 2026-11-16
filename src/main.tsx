import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'

// Safari ignores user-scalable=no; block its page pinch gesture explicitly.
for (const type of ["gesturestart", "gesturechange"]) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}

createRoot(document.getElementById("root")!).render(<App />);
