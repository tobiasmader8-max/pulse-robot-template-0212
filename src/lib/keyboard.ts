/**
 * Keeps bottom sheets above the on-screen keyboard.
 *
 * iOS lays the keyboard over the page without resizing it, so anything pinned to
 * the bottom edge ends up underneath. The visual viewport tells us how much of
 * the screen is really visible; we expose that as CSS variables:
 *   --kb-inset  height covered by the keyboard (0px when closed)
 *   --vvh       height of the visible area
 */
export function trackKeyboard() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const root = document.documentElement;

  const update = () => {
    const covered = Math.max(0, root.clientHeight - viewport.height - viewport.offsetTop);
    // Small differences are browser chrome, not a keyboard.
    root.style.setProperty("--kb-inset", `${covered > 60 ? Math.round(covered) : 0}px`);
    root.style.setProperty("--vvh", `${Math.round(viewport.height)}px`);
  };

  const reveal = () => {
    const field = document.activeElement;
    if (field instanceof HTMLElement && field.matches("input, textarea, select") && field.closest('[role="dialog"]')) {
      field.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  };

  let frame = 0;
  const onChange = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      update();
      reveal();
    });
  };

  viewport.addEventListener("resize", onChange);
  viewport.addEventListener("scroll", onChange);
  // The keyboard animates in after focus; look again once it has settled.
  document.addEventListener("focusin", () => window.setTimeout(onChange, 350));
  update();
}
