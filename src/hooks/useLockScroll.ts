import { useEffect } from "react";

/**
 * Pins the page while a full-screen view is open, so swiping down does not
 * drag or bounce the whole app (only the wall photo moves).
 */
export function useLockScroll() {
  useEffect(() => {
    document.documentElement.classList.add("lock-scroll");
    return () => document.documentElement.classList.remove("lock-scroll");
  }, []);
}
