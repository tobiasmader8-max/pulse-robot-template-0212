import { useSyncExternalStore } from "react";

/** Device-level display preferences, kept in localStorage. */
const RING_SHAPES = "spraylog-ring-shapes";
const listeners = new Set<() => void>();

const read = (key: string) => {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
};

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/** Whether hold types are also told apart by shape, for people who cannot rely on colour. */
export const useRingShapes = () => useSyncExternalStore(subscribe, () => read(RING_SHAPES));

export function setRingShapes(on: boolean) {
  try {
    if (on) localStorage.setItem(RING_SHAPES, "1");
    else localStorage.removeItem(RING_SHAPES);
  } catch {
    // storage unavailable: the preference simply does not persist
  }
  listeners.forEach((cb) => cb());
}

const LIGHT_WALL = "spraylog-light-wall";

/** Whether the photo is darkened around the boulder's holds (the default) or shown at full brightness. */
export const useDimWall = () => useSyncExternalStore(subscribe, () => !read(LIGHT_WALL));

export function setDimWall(on: boolean) {
  try {
    if (on) localStorage.removeItem(LIGHT_WALL);
    else localStorage.setItem(LIGHT_WALL, "1");
  } catch {
    // storage unavailable: the choice lasts until the page reloads
  }
  listeners.forEach((cb) => cb());
}

/** True the first time it is asked for a given hint, false afterwards. */
export function firstTime(hint: string) {
  const key = `spraylog-hint-${hint}`;
  try {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, "1");
    return true;
  } catch {
    return false;
  }
}

const LAST_WALL = "spraylog-wall";

/** The wall the app opens on, or null when none has been viewed on this device. */
export function lastWall() {
  try {
    return localStorage.getItem(LAST_WALL);
  } catch {
    return null;
  }
}

export function rememberWall(id: string | null) {
  try {
    if (id) localStorage.setItem(LAST_WALL, id);
    else localStorage.removeItem(LAST_WALL);
  } catch {
    // storage unavailable: the app simply opens on the first gym
  }
}
