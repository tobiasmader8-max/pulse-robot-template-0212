/**
 * Client for the Segment Anything worker: loads the models on first use, analyses
 * one wall photo at a time and answers "outline at this point" and "find all holds".
 */
import type { Polygon } from "./detect";

export interface SamProgress {
  stage: "download" | "encode" | "detect";
  done: number;
  total: number;
}

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; onProgress?: (p: SamProgress) => void };

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();
let embeddedUrl: string | null = null;
let embedding: Promise<void> | null = null;

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./sam.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (event) => {
    const msg = event.data;
    const job = pending.get(msg.id);
    if (!job) return;
    if (msg.type === "progress") job.onProgress?.(msg);
    else {
      pending.delete(msg.id);
      if (msg.type === "error") job.reject(new Error(msg.message));
      else job.resolve(msg.data);
    }
  };
  worker.onerror = (event) => {
    const error = new Error(event.message || "Die KI-Erkennung ist abgestürzt.");
    pending.forEach((job) => job.reject(error));
    pending.clear();
    worker?.terminate();
    worker = null;
    embeddedUrl = null;
    embedding = null;
  };
  return worker;
}

function call<T>(message: Record<string, unknown>, onProgress?: (p: SamProgress) => void, transfer: Transferable[] = []) {
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, onProgress });
    getWorker().postMessage({ ...message, id }, transfer);
  });
}

/** Whether this browser can run the models at all. */
export const samSupported = () => typeof WebAssembly === "object" && typeof Worker === "function";

/** Pixels of the photo with the long side scaled to 1024, as SAM's encoder expects. */
async function pixels(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Das Wandfoto konnte nicht geladen werden.");
  const bitmap = await createImageBitmap(await res.blob());
  const scale = 1024 / Math.max(bitmap.width, bitmap.height);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return { rgba: ctx.getImageData(0, 0, width, height).data, width, height };
}

/** Loads the models and analyses the photo; repeated calls for the same photo reuse the result. */
export function prepare(imageUrl: string, onProgress?: (p: SamProgress) => void) {
  if (embeddedUrl === imageUrl && embedding) return embedding;
  embeddedUrl = imageUrl;
  embedding = (async () => {
    await call({ type: "load" }, onProgress);
    const { rgba, width, height } = await pixels(imageUrl);
    await call({ type: "embed", rgba, width, height }, onProgress, [rgba.buffer]);
  })().catch((err) => {
    embeddedUrl = null;
    embedding = null;
    throw err;
  });
  return embedding;
}

/** Outline of the object at a point (0..1 coordinates), or null if SAM finds nothing there. */
export async function outlineAt(imageUrl: string, x: number, y: number) {
  await prepare(imageUrl);
  return call<Polygon | null>({ type: "point", x, y });
}

/** Finds all holds on the photo. `sensitivity` 0 finds only clear holds, 1 also faint ones. */
export async function findHolds(imageUrl: string, sensitivity: number, onProgress?: (p: SamProgress) => void) {
  await prepare(imageUrl, onProgress);
  return call<Polygon[]>({ type: "auto", sensitivity }, onProgress);
}
