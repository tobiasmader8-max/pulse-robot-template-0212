/**
 * Kurzes Tippen im Finger. Android kann das direkt. Auf dem iPhone löst nur der Systemschalter eines aus:
 * bis iOS 26.4 auch, wenn ihn die Seite umlegt, danach passiert nichts.
 */
export function haptic() {
  if (typeof navigator.vibrate === "function") return void navigator.vibrate(12);
  const label = document.createElement("label"), input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  label.ariaHidden = "true";
  label.style.display = "none";
  label.append(input);
  document.body.append(label);
  label.click();
  label.remove();
}
