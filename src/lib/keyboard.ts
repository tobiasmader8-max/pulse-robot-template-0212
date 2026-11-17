/**
 * Keeps bottom sheets above the on-screen keyboard.
 *
 * iOS lays the keyboard over the page without resizing it and only reports the new
 * visible area once the keyboard is fully up. Waiting for that makes sheets lag
 * behind and jump. So when a text field in a sheet gets focus, the offset is set
 * straight away from the keyboard height seen last time, and the sheet glides up
 * together with the keyboard; the real measurement then corrects it.
 *
 * CSS variables:
 *   --kb-inset  height covered by the keyboard (0px when closed)
 *   --vvh       height of the visible area
 */
const STORAGE_KEY = "spraylog-keyboard-height";

const isTextField = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLElement &&
  (el.matches("textarea, select") ||
    (el.matches("input") && !/^(checkbox|radio|range|button|submit|file|color)$/.test((el as HTMLInputElement).type)));

export function trackKeyboard() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const root = document.documentElement;
  const touch = window.matchMedia("(pointer: coarse)").matches;

  let lastHeight = Number(localStorage.getItem(STORAGE_KEY)) || 0;
  let inset = 0;
  const setInset = (px: number) => {
    const value = Math.round(px);
    if (value === inset) return;
    inset = value;
    root.style.setProperty("--kb-inset", `${value}px`);
  };

  const measure = () => {
    const covered = Math.max(0, root.clientHeight - viewport.height - viewport.offsetTop);
    // Small differences are browser chrome, not a keyboard.
    const keyboard = covered > 60 ? covered : 0;
    root.style.setProperty("--vvh", `${Math.round(viewport.height)}px`);
    if (keyboard) {
      lastHeight = keyboard;
      try {
        localStorage.setItem(STORAGE_KEY, String(Math.round(keyboard)));
      } catch {
        // not important
      }
    }
    // Right after a tap into a field, keep the predicted offset until the keyboard is reported.
    if (keyboard || performance.now() - predictedAt > 700) setInset(keyboard);
  };

  const reveal = () => {
    const field = document.activeElement;
    if (isTextField(field) && field.closest('[role="dialog"]')) field.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  let frame = 0;
  const onChange = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      measure();
      reveal();
    });
  };

  viewport.addEventListener("resize", onChange);
  viewport.addEventListener("scroll", onChange);

  // Only a field the user tapped opens the keyboard on iOS; programmatic focus does not.
  let tapped: EventTarget | null = null;
  let tappedAt = 0;
  document.addEventListener(
    "touchstart",
    (event) => {
      tapped = event.target;
      tappedAt = performance.now();
    },
    { capture: true, passive: true },
  );

  let predictedAt = -Infinity;
  let blurTimer = 0;
  document.addEventListener("focusin", (event) => {
    window.clearTimeout(blurTimer);
    const target = event.target as Element;
    if (!touch || !isTextField(target) || !target.closest('[role="dialog"]')) return;
    const byTap = performance.now() - tappedAt < 1000 && tapped instanceof Node && (target === tapped || target.contains(tapped) || (tapped as Element).closest?.("label")?.contains(target));
    if (byTap && !inset) {
      // Start moving with the keyboard instead of after it.
      predictedAt = performance.now();
      setInset(lastHeight || Math.round(window.innerHeight * 0.4));
    }
    // Correct the guess once the keyboard has settled (or did not appear at all).
    window.setTimeout(onChange, 750);
  });
  document.addEventListener("focusout", () => {
    // Moving from one field to the next keeps the keyboard up.
    blurTimer = window.setTimeout(() => {
      if (!isTextField(document.activeElement)) setInset(0);
      onChange();
    }, 80);
  });
  measure();
}
