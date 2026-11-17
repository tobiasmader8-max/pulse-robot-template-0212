/// <reference lib="webworker" />
/**
 * Segment Anything in a Web Worker.
 *
 * MobileSAM turns the wall photo into an embedding once (the slow step). After that
 * SAM's mask decoder answers "which object is at this point?" in a few dozen
 * milliseconds. Automatic detection asks that question at points where the photo
 * stands out from the wall, keeps the masks that look like holds, drops the regular
 * grid of T-nut holes and turns every mask into an outline polygon.
 */
import * as ort from "onnxruntime-web/wasm";
import ortWasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import ortLoader from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import { boxBlur, simplify, trace, type Polygon } from "./detect";

const ENCODER_URL = "/models/mobile-sam-encoder-37326714.onnx";
const DECODER_URL = "/models/sam-decoder-4f76a687.onnx";
const MODEL_CACHE = "spraylog-sam-v1";
const SIDE = 1024;
const MEAN = [123.675, 116.28, 103.53];
const STD = [58.395, 57.12, 57.375];

// The runtime files are emitted by the build with a content hash in their name.
ort.env.wasm.wasmPaths = { wasm: ortWasm, mjs: ortLoader };
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;

type Request =
  | { id: number; type: "load" }
  | { id: number; type: "embed"; rgba: Uint8ClampedArray; width: number; height: number }
  | { id: number; type: "point"; x: number; y: number }
  | { id: number; type: "auto"; sensitivity: number };

const post = (message: unknown) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(message);
const progress = (id: number, stage: string, done: number, total: number) => post({ id, type: "progress", stage, done, total });

// ------------------------------------------------------------------ models

let sessions: Promise<{ encoder: ort.InferenceSession; decoder: ort.InferenceSession }> | null = null;

/** Downloads a model once and keeps it in the Cache Storage so it survives reloads. */
async function fetchModel(url: string, onBytes: (loaded: number, total: number) => void) {
  const cache = "caches" in self ? await caches.open(MODEL_CACHE).catch(() => null) : null;
  const cached = await cache?.match(url);
  const res = cached ?? (await fetch(url));
  if (!res.ok || !res.body) throw new Error("Das KI-Modell konnte nicht geladen werden.");
  const total = Number(res.headers.get("content-length")) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onBytes(loaded, total);
  }
  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  if (!cached) await cache?.put(url, new Response(bytes, { headers: { "content-type": "application/octet-stream" } })).catch(() => undefined);
  return bytes;
}

function load(id: number) {
  sessions ??= (async () => {
    const sizes = [28_106_856, 16_509_322];
    const got = [0, 0];
    const report = (i: number) => (loaded: number) => {
      got[i] = loaded;
      progress(id, "download", got[0] + got[1], sizes[0] + sizes[1]);
    };
    const [enc, dec] = await Promise.all([fetchModel(ENCODER_URL, report(0)), fetchModel(DECODER_URL, report(1))]);
    const options: ort.InferenceSession.SessionOptions = { executionProviders: ["wasm"], graphOptimizationLevel: "all" };
    return {
      encoder: await ort.InferenceSession.create(enc, options),
      decoder: await ort.InferenceSession.create(dec, options),
    };
  })().catch((err) => {
    sessions = null;
    throw err;
  });
  return sessions;
}

// ------------------------------------------------------------------- state

interface Image {
  /** Size of the encoder input (long side 1024). */
  w: number;
  h: number;
  /** Size at which masks are computed: half of the above. */
  w2: number;
  h2: number;
  embedding: ort.Tensor;
  /** Brightness at mask resolution, for the T-nut filter. */
  gray: Float32Array;
  /** How much each pixel stands out from the wall around it. */
  saliency: Float32Array;
}

let image: Image | null = null;

async function embed(id: number, rgba: Uint8ClampedArray, w: number, h: number) {
  const { encoder } = await load(id);
  progress(id, "encode", 0, 1);
  // Normalise, convert to planar RGB and pad to a 1024×1024 square, as SAM expects.
  const input = new Float32Array(3 * SIDE * SIDE);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const o = y * SIDE + x;
      input[o] = (rgba[i] - MEAN[0]) / STD[0];
      input[SIDE * SIDE + o] = (rgba[i + 1] - MEAN[1]) / STD[1];
      input[2 * SIDE * SIDE + o] = (rgba[i + 2] - MEAN[2]) / STD[2];
    }
  }
  const out = await encoder.run({ x: new ort.Tensor("float32", input, [1, 3, SIDE, SIDE]) });
  const w2 = Math.floor(w / 2);
  const h2 = Math.floor(h / 2);
  const { gray, saliency } = analyse(rgba, w, h, w2, h2);
  image = { w, h, w2, h2, embedding: out.image_embeddings, gray, saliency };
  progress(id, "encode", 1, 1);
}

/** Half-size brightness and local-contrast maps (the colour difference to the wider neighbourhood). */
function analyse(rgba: Uint8ClampedArray, w: number, h: number, w2: number, h2: number) {
  const n = w2 * h2;
  const ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  const gray = new Float32Array(n);
  for (let y = 0; y < h2; y++) {
    for (let x = 0; x < w2; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const i = ((y * 2 + dy) * w + x * 2 + dx) * 4;
          r += rgba[i];
          g += rgba[i + 1];
          b += rgba[i + 2];
        }
      }
      r /= 4;
      g /= 4;
      b /= 4;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const o = y * w2 + x;
      gray[o] = luma;
      ch[0][o] = luma;
      ch[1][o] = (r - luma) * 0.713 + 128;
      ch[2][o] = (b - luma) * 0.564 + 128;
    }
  }
  const radius = Math.max(8, Math.round(Math.max(w2, h2) * 0.07));
  const blurred = ch.map((c) => ({ fine: boxBlur(c, w2, h2, 1), wide: boxBlur(c, w2, h2, radius) }));
  const saliency = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const dl = (blurred[0].fine[i] - blurred[0].wide[i]) * 0.55;
    const dr = blurred[1].fine[i] - blurred[1].wide[i];
    const db = blurred[2].fine[i] - blurred[2].wide[i];
    saliency[i] = Math.sqrt(dl * dl + dr * dr + db * db);
  }
  return { gray, saliency };
}

// --------------------------------------------------------------- decoding

interface Mask {
  score: number;
  area: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** 1 inside the mask, cropped to the bounding box. */
  bits: Uint8Array;
}

interface Limits {
  minIou: number;
  minStability: number;
  minArea: number;
  maxArea: number;
}

const maskInput = new ort.Tensor("float32", new Float32Array(256 * 256), [1, 1, 256, 256]);
const noMask = new ort.Tensor("float32", new Float32Array([0]), [1]);

/** Asks SAM for the object at a point (mask pixels) and returns the best fitting candidate. */
async function decodeAt(px: number, py: number, limits: Limits): Promise<Mask | null> {
  const { decoder } = await sessions!;
  const img = image!;
  const { w2, h2 } = img;
  const feeds = {
    image_embeddings: img.embedding,
    point_coords: new ort.Tensor("float32", new Float32Array([px * 2, py * 2, 0, 0]), [1, 2, 2]),
    point_labels: new ort.Tensor("float32", new Float32Array([1, -1]), [1, 2]),
    mask_input: maskInput,
    has_mask_input: noMask,
    orig_im_size: new ort.Tensor("float32", new Float32Array([h2, w2]), [2]),
  };
  const out = await decoder.run(feeds);
  const logits = out.masks.data as Float32Array;
  const iou = out.iou_predictions.data as Float32Array;
  const plane = w2 * h2;
  const ix = Math.min(w2 - 1, Math.max(0, Math.round(px)));
  const iy = Math.min(h2 - 1, Math.max(0, Math.round(py)));
  const found: Mask[] = [];

  // Masks 1–3 are SAM's three guesses (part, object, object plus surroundings).
  for (let k = 1; k <= 3; k++) {
    const base = k * plane;
    if (logits[base + iy * w2 + ix] <= 0) continue;
    let inner = 0;
    let outer = 0;
    let area = 0;
    for (let i = 0; i < plane; i++) {
      const v = logits[base + i];
      if (v > 1) inner++;
      if (v > -1) outer++;
      if (v > 0) area++;
    }
    const stability = inner / Math.max(1, outer);
    if (iou[k] < limits.minIou || stability < limits.minStability) continue;
    if (area < limits.minArea || area > limits.maxArea) continue;

    // Keep only the connected part under the point.
    const seen = new Uint8Array(plane);
    const stack = [iy * w2 + ix];
    seen[stack[0]] = 1;
    let x0 = ix;
    let x1 = ix;
    let y0 = iy;
    let y1 = iy;
    let count = 0;
    while (stack.length) {
      const p = stack.pop()!;
      count++;
      const x = p % w2;
      const y = (p - x) / w2;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      const visit = (q: number) => {
        if (!seen[q] && logits[base + q] > 0) {
          seen[q] = 1;
          stack.push(q);
        }
      };
      if (x > 0) visit(p - 1);
      if (x < w2 - 1) visit(p + 1);
      if (y > 0) visit(p - w2);
      if (y < h2 - 1) visit(p + w2);
    }
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    if (count < limits.minArea) continue;
    // Thin streaks (seams, edges) and sprawling shapes are not holds.
    if (Math.max(bw, bh) / Math.min(bw, bh) > 6 || count / (bw * bh) < 0.25) continue;
    const bits = new Uint8Array(bw * bh);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) bits[(y - y0) * bw + x - x0] = seen[y * w2 + x];
    found.push({ score: iou[k] * stability, area: count, x0, y0, x1, y1, bits });
  }
  if (!found.length) return null;
  // Prefer the whole hold over a part of it: the larger mask wins unless clearly worse.
  found.sort((a, b) => b.area - a.area);
  let best = found[0];
  for (const m of found.slice(1)) if (m.score > best.score + 0.04) best = m;
  return best;
}

function overlap(a: Mask, b: Mask) {
  const x0 = Math.max(a.x0, b.x0);
  const x1 = Math.min(a.x1, b.x1);
  const y0 = Math.max(a.y0, b.y0);
  const y1 = Math.min(a.y1, b.y1);
  if (x0 > x1 || y0 > y1) return 0;
  const aw = a.x1 - a.x0 + 1;
  const bw = b.x1 - b.x0 + 1;
  let n = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (a.bits[(y - a.y0) * aw + x - a.x0] && b.bits[(y - b.y0) * bw + x - b.x0]) n++;
    }
  }
  return n;
}

/** Outline of a mask in 0..1 coordinates of the photo. */
function toPolygon(m: Mask): Polygon {
  const { w2, h2 } = image!;
  const bw = m.x1 - m.x0 + 1;
  const bh = m.y1 - m.y0 + 1;
  // Pad by one pixel so the tracer can walk around the edge.
  const W = bw + 2;
  const labels = new Int32Array(W * (bh + 2));
  let start = -1;
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      if (!m.bits[y * bw + x]) continue;
      const p = (y + 1) * W + x + 1;
      labels[p] = 1;
      if (start < 0) start = p;
    }
  }
  const raw = trace(labels, W, bh + 2, 1, start % W, Math.floor(start / W));
  const poly = simplify(raw, Math.max(0.6, Math.sqrt(m.area) * 0.035));
  return poly.map(([x, y]) => [
    Math.min(1, Math.max(0, (x - 1 + m.x0 + 0.5) / w2)),
    Math.min(1, Math.max(0, (y - 1 + m.y0 + 0.5) / h2)),
  ]);
}

function polygonShape(pts: Polygon) {
  let area = 0;
  let perimeter = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    area += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    perimeter += Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
  }
  return { area: Math.abs(area) / 2, perimeter };
}

// ------------------------------------------------------------------ modes

async function segmentPoint(x: number, y: number) {
  const { w2, h2 } = image!;
  const area = w2 * h2;
  // A tap is deliberate, so accept more than automatic detection does.
  const mask = await decodeAt(x * w2, y * h2, { minIou: 0.5, minStability: 0.6, minArea: 6, maxArea: area * 0.08 });
  return mask ? toPolygon(mask) : null;
}

async function autoDetect(id: number, sensitivity: number) {
  const img = image!;
  const { w2, h2, saliency, gray } = img;
  const n = w2 * h2;
  const s = Math.min(1, Math.max(0, sensitivity));

  // Points worth asking about: where the photo stands out from the wall.
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    sum += saliency[i];
    sumSq += saliency[i] * saliency[i];
  }
  const mean = sum / n;
  const std = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  const threshold = Math.max(9, mean + std * (2 - 1.6 * s));

  const salient = new Uint8Array(n);
  for (let i = 0; i < n; i++) salient[i] = saliency[i] > threshold ? 1 : 0;

  // One point per salient blob (its strongest pixel) first, then a grid over the blobs.
  const points: { x: number; y: number; priority: number }[] = [];
  const label = new Int32Array(n);
  let next = 0;
  for (let start = 0; start < n; start++) {
    if (!salient[start] || label[start]) continue;
    next++;
    const stack = [start];
    label[start] = next;
    let area = 0;
    let best = start;
    while (stack.length) {
      const p = stack.pop()!;
      area++;
      if (saliency[p] > saliency[best]) best = p;
      const x = p % w2;
      for (const q of [p - 1, p + 1, p - w2, p + w2]) {
        if (q < 0 || q >= n || (q === p - 1 && x === 0) || (q === p + 1 && x === w2 - 1)) continue;
        if (salient[q] && !label[q]) {
          label[q] = next;
          stack.push(q);
        }
      }
    }
    if (area >= 4) points.push({ x: best % w2, y: Math.floor(best / w2), priority: 1e6 + area });
  }
  const step = 5;
  for (let y = 2; y < h2; y += step) {
    for (let x = 2; x < w2; x += step) if (salient[y * w2 + x]) points.push({ x, y, priority: saliency[y * w2 + x] });
  }
  points.sort((a, b) => b.priority - a.priority);

  const limits: Limits = {
    minIou: 0.8 - 0.16 * s,
    minStability: 0.88 - 0.16 * s,
    minArea: Math.max(4, n * 0.00004),
    maxArea: n * 0.03,
  };
  const covered = new Uint8Array(n);
  const cover = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const cx = x + dx;
        const cy = y + dy;
        if (cx >= 0 && cy >= 0 && cx < w2 && cy < h2 && dx * dx + dy * dy <= r * r) covered[cy * w2 + cx] = 1;
      }
    }
  };
  const kept: Mask[] = [];
  let lastReport = 0;
  for (let i = 0; i < points.length; i++) {
    const { x, y } = points[i];
    if (Date.now() - lastReport > 250) {
      lastReport = Date.now();
      progress(id, "detect", i, points.length);
    }
    if (covered[y * w2 + x]) continue;
    const m = await decodeAt(x, y, limits);
    if (!m) {
      cover(x, y, 3);
      continue;
    }
    let replace = -1;
    let drop = false;
    for (let j = 0; j < kept.length; j++) {
      const inter = overlap(m, kept[j]);
      if (!inter || inter / Math.min(m.area, kept[j].area) <= 0.6) continue;
      // A bigger mask containing an accepted one replaces it (whole hold instead of a part).
      if (m.area > kept[j].area && inter / kept[j].area > 0.85 && m.score >= kept[j].score - 0.04) replace = j;
      else drop = true;
      break;
    }
    if (drop) {
      cover(x, y, 3);
      continue;
    }
    if (replace >= 0) kept[replace] = m;
    else kept.push(m);
    const bw = m.x1 - m.x0 + 1;
    for (let yy = m.y0; yy <= m.y1; yy++) {
      for (let xx = m.x0; xx <= m.x1; xx++) if (m.bits[(yy - m.y0) * bw + xx - m.x0]) covered[yy * w2 + xx] = 1;
    }
  }
  progress(id, "detect", points.length, points.length);

  // T-nut holes: many small, round, dark blobs of nearly the same size. Remove that cluster.
  const sorted = Array.from(gray).sort((a, b) => a - b);
  const wallLum = sorted[Math.floor(sorted.length / 2)];
  const described = kept.map((m) => {
    const pts = toPolygon(m);
    const { area, perimeter } = polygonShape(pts.map(([px, py]) => [px * w2, py * h2]));
    let lum = 0;
    const bw = m.x1 - m.x0 + 1;
    for (let yy = m.y0; yy <= m.y1; yy++) {
      for (let xx = m.x0; xx <= m.x1; xx++) if (m.bits[(yy - m.y0) * bw + xx - m.x0]) lum += gray[yy * w2 + xx];
    }
    return { m, pts, round: perimeter ? (4 * Math.PI * area) / perimeter ** 2 : 0, lum: lum / m.area };
  });
  const tiny = described.filter((d) => d.m.area < n * 0.0008 && d.round > 0.6 && d.lum < wallLum * 0.75);
  let result = described;
  if (tiny.length >= 12) {
    const areas = tiny.map((d) => d.m.area).sort((a, b) => a - b);
    const median = areas[Math.floor(areas.length / 2)];
    const nuts = new Set(tiny.filter((d) => d.m.area >= 0.45 * median && d.m.area <= 2.2 * median));
    if (nuts.size >= 12) result = described.filter((d) => !nuts.has(d));
  }
  return result.map((d) => d.pts).filter((p) => p.length >= 3);
}

// --------------------------------------------------------------- messages

self.onmessage = async (event: MessageEvent<Request>) => {
  const req = event.data;
  try {
    let data: unknown = null;
    if (req.type === "load") await load(req.id);
    else if (req.type === "embed") await embed(req.id, req.rgba, req.width, req.height);
    else if (!image) throw new Error("Das Foto ist noch nicht analysiert.");
    else if (req.type === "point") data = await segmentPoint(req.x, req.y);
    else if (req.type === "auto") data = await autoDetect(req.id, req.sensitivity);
    post({ id: req.id, type: "result", data });
  } catch (err) {
    post({ id: req.id, type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
