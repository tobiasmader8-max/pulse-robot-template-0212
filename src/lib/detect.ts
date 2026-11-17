/**
 * Finds climbing holds on a wall photo, entirely in the browser.
 *
 * Holds are whatever stands out from the wall around it: each pixel is compared
 * with the average colour of its wider neighbourhood, the pixels that differ
 * enough are grouped into blobs, and each blob's outline becomes a polygon.
 * It works best on plain walls with contrasting holds; shadows, wall-coloured
 * holds and holds that touch each other need correcting by hand.
 */

export type Polygon = number[][];

export interface Bitmap {
  width: number;
  height: number;
  /** RGBA bytes, row by row. */
  data: Uint8ClampedArray;
}

const MAX_SIDE = 900;

/** Draws an image into a small canvas and returns its pixels. */
export async function loadBitmap(source: Blob | string): Promise<Bitmap> {
  const url = typeof source === "string" ? source : URL.createObjectURL(source);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, width, height);
    return { width, height, data: ctx.getImageData(0, 0, width, height).data };
  } finally {
    if (typeof source !== "string") URL.revokeObjectURL(url);
  }
}

// ----------------------------------------------------------------- helpers

/** Mean of each w×w window, via a summed-area table. */
export function boxBlur(src: Float32Array, W: number, H: number, radius: number) {
  const sat = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      row += src[y * W + x];
      sat[(y + 1) * (W + 1) + x + 1] = sat[y * (W + 1) + x + 1] + row;
    }
  }
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(H, y + radius + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(W, x + radius + 1);
      const sum = sat[y1 * (W + 1) + x1] - sat[y0 * (W + 1) + x1] - sat[y1 * (W + 1) + x0] + sat[y0 * (W + 1) + x0];
      out[y * W + x] = sum / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}

/** Grows (dilate) or shrinks (erode) a binary mask by one pixel. */
function morph(mask: Uint8Array, W: number, H: number, dilate: boolean) {
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let hit = dilate ? 0 : 1;
      for (let dy = -1; dy <= 1 && hit === (dilate ? 0 : 1); dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          const v = nx >= 0 && ny >= 0 && nx < W && ny < H ? mask[ny * W + nx] : 0;
          if (dilate ? v : !v) {
            hit = dilate ? 1 : 0;
            break;
          }
        }
      }
      out[y * W + x] = hit;
    }
  }
  return out;
}

const DX = [1, 1, 0, -1, -1, -1, 0, 1];
const DY = [0, 1, 1, 1, 0, -1, -1, -1];

/** Walks around a blob's edge (Moore neighbour tracing), starting at its top-left pixel. */
export function trace(labels: Int32Array, W: number, H: number, label: number, sx: number, sy: number): Polygon {
  const pts: Polygon = [];
  let x = sx;
  let y = sy;
  let dir = 5;
  const limit = 4 * (W + H) + 2000;
  do {
    pts.push([x, y]);
    let moved = false;
    for (let i = 0; i < 8; i++) {
      const d = (dir + i) % 8;
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx >= 0 && ny >= 0 && nx < W && ny < H && labels[ny * W + nx] === label) {
        x = nx;
        y = ny;
        dir = (d + 5) % 8;
        moved = true;
        break;
      }
    }
    if (!moved) break;
  } while ((x !== sx || y !== sy) && pts.length < limit);
  return pts;
}

/** Douglas–Peucker: drops points that deviate less than `epsilon` from the line through their neighbours. */
function simplifyOpen(pts: Polygon, epsilon: number): Polygon {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let worst = 0;
    let index = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len;
      if (d > worst) {
        worst = d;
        index = i;
      }
    }
    if (worst > epsilon && index > 0) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

export function simplify(pts: Polygon, epsilon: number, maxPoints = 48): Polygon {
  if (pts.length < 4) return pts;
  // Split the closed outline at its two most distant points so both halves simplify well.
  let far = 0;
  let best = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > best) {
      best = d;
      far = i;
    }
  }
  let eps = epsilon;
  for (;;) {
    const first = simplifyOpen(pts.slice(0, far + 1), eps);
    const second = simplifyOpen([...pts.slice(far), pts[0]], eps);
    const out = [...first.slice(0, -1), ...second.slice(0, -1)];
    if (out.length <= maxPoints || eps > 50) return out;
    eps *= 1.5;
  }
}

/** Pushes every point away from the centre, so the outline sits just outside the hold. */
function inflate(pts: Polygon, by: number): Polygon {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return pts.map(([x, y]) => {
    const d = Math.hypot(x - cx, y - cy) || 1;
    return [x + ((x - cx) / d) * by, y + ((y - cy) / d) * by];
  });
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const normalise = (pts: Polygon, W: number, H: number): Polygon =>
  pts.map(([x, y]) => [clamp01((x + 0.5) / W), clamp01((y + 0.5) / H)]);

/** Labels connected blobs of a mask and returns the outline of each acceptable one. */
function outlines(mask: Uint8Array, W: number, H: number, minArea: number, maxArea: number): Polygon[] {
  const labels = new Int32Array(W * H);
  const stack = new Int32Array(W * H);
  const result: Polygon[] = [];
  let label = 0;
  for (let start = 0; start < W * H; start++) {
    if (!mask[start] || labels[start]) continue;
    label++;
    let top = 0;
    stack[top++] = start;
    labels[start] = label;
    let area = 0;
    let minX = W;
    let maxX = 0;
    let minY = H;
    let maxY = 0;
    while (top) {
      const p = stack[--top];
      const x = p % W;
      const y = (p - x) / W;
      area++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      for (let d = 0; d < 8; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const q = ny * W + nx;
        if (mask[q] && !labels[q]) {
          labels[q] = label;
          stack[top++] = q;
        }
      }
    }
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    // Skip specks, huge regions (lighting, volumes) and thin streaks (seams, tape, cables).
    if (area < minArea || area > maxArea || Math.max(bw, bh) / Math.min(bw, bh) > 7 || area / (bw * bh) < 0.2) continue;
    const sx = start % W;
    const raw = trace(labels, W, H, label, sx, (start - sx) / W);
    if (raw.length < 6) continue;
    const poly = simplify(inflate(raw, 1.5), Math.max(1.1, Math.sqrt(area) * 0.045));
    if (poly.length >= 3) result.push(normalise(poly, W, H));
  }
  return result;
}

// ------------------------------------------------------------------ public

/**
 * Detects holds on the whole photo.
 * @param sensitivity 0 finds only the most obvious holds, 1 also faint ones (and more false hits).
 */
export function detectHolds(bitmap: Bitmap, sensitivity = 0.5): Polygon[] {
  const { width: W, height: H, data } = bitmap;
  const n = W * H;
  // Luma and two chroma channels: colour differences count fully, brightness (shadows) only partly.
  const lum = new Float32Array(n);
  const cb = new Float32Array(n);
  const cr = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    cb[i] = -0.169 * r - 0.331 * g + 0.5 * b;
    cr[i] = 0.5 * r - 0.419 * g - 0.081 * b;
  }
  const radius = Math.max(8, Math.round(Math.max(W, H) * 0.07));
  const channels = [lum, cb, cr].map((c) => ({ fine: boxBlur(c, W, H, 1), wide: boxBlur(c, W, H, radius) }));
  const diff = new Float32Array(n);
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const dl = (channels[0].fine[i] - channels[0].wide[i]) * 0.55;
    const db = channels[1].fine[i] - channels[1].wide[i];
    const dr = channels[2].fine[i] - channels[2].wide[i];
    const d = Math.sqrt(dl * dl + db * db + dr * dr);
    diff[i] = d;
    sum += d;
    sumSq += d * d;
  }
  const mean = sum / n;
  const std = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  const threshold = Math.max(9, mean + std * (2.3 - 1.9 * clamp01(sensitivity)));

  let mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) mask[i] = diff[i] > threshold ? 1 : 0;
  // Close small gaps inside holds, then remove specks.
  mask = morph(morph(mask, W, H, true), W, H, false);
  mask = morph(morph(mask, W, H, false), W, H, true);

  const found = outlines(mask, W, H, Math.max(20, n * 0.00008), n * 0.04);
  return found.sort((a, b) => a[0][1] - b[0][1]).slice(0, 600);
}

/** A round outline, used when nothing distinct is found under a tap. */
export function circle(x: number, y: number, radius: number, aspect: number, steps = 14): Polygon {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return [clamp01(x + Math.cos(a) * radius), clamp01(y + Math.sin(a) * radius * aspect)];
  });
}

/**
 * Outlines the hold under a tap by spreading from the tapped pixel over similar colours.
 * @param x,y tap position, 0..1
 */
export function growHold(bitmap: Bitmap, x: number, y: number, tolerance = 34): Polygon {
  const { width: W, height: H, data } = bitmap;
  const px = Math.min(W - 1, Math.max(0, Math.round(x * W)));
  const py = Math.min(H - 1, Math.max(0, Math.round(y * H)));
  // Seed colour: average of the 3×3 pixels around the tap.
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let count = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = px + dx;
      const ny = py + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const i = (ny * W + nx) * 4;
      sr += data[i];
      sg += data[i + 1];
      sb += data[i + 2];
      count++;
    }
  }
  sr /= count;
  sg /= count;
  sb /= count;

  const reach = Math.round(Math.max(W, H) * 0.1);
  const mask = new Uint8Array(W * H);
  const stack = [py * W + px];
  mask[py * W + px] = 1;
  let area = 0;
  const tol2 = tolerance * tolerance;
  while (stack.length) {
    const p = stack.pop()!;
    const cx = p % W;
    const cy = (p - cx) / W;
    area++;
    for (let d = 0; d < 8; d += 2) {
      const nx = cx + DX[d];
      const ny = cy + DY[d];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || Math.abs(nx - px) > reach || Math.abs(ny - py) > reach) continue;
      const q = ny * W + nx;
      if (mask[q]) continue;
      const i = q * 4;
      const dr = data[i] - sr;
      const dg = data[i + 1] - sg;
      const db = data[i + 2] - sb;
      if (dr * dr + dg * dg + db * db > tol2) continue;
      mask[q] = 1;
      stack.push(q);
    }
  }
  const fallback = () => circle(x, y, 0.022, W / H);
  // Too small to be a hold, or it spread across the wall itself.
  if (area < 20 || area > reach * reach * 2.2) return fallback();
  const closed = morph(morph(mask, W, H, true), W, H, false);
  const [poly] = outlines(closed, W, H, 20, W * H);
  return poly ?? fallback();
}

/** Whether a point lies inside a polygon (ray casting). */
export function contains(pts: Polygon, x: number, y: number) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Centre and enclosing radius of an outline, in the units rings use (radius relative to image width). */
export function bounds(pts: Polygon, aspect: number) {
  const x = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const y = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const r = Math.max(...pts.map((p) => Math.hypot(p[0] - x, (p[1] - y) / aspect)));
  return { x, y, r: Math.min(0.5, Math.max(0.004, r)) };
}

/**
 * Reads hold outlines from an SVG drawn over the wall photo: every closed shape
 * (polygon, path, circle, …) becomes one hold. Coordinates follow the SVG's viewBox.
 */
export function parseSvgShapes(text: string): { id: string | null; pts: Polygon }[] {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const source = doc.documentElement;
  if (!source || source.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) {
    throw new Error("Die Datei ist kein gültiges SVG.");
  }
  // The file is rendered off-screen to measure it; drop anything that could run or load.
  source.querySelectorAll("script, foreignObject, image, use, style").forEach((el) => el.remove());
  source.querySelectorAll("*").forEach((el) => {
    for (const attr of [...el.attributes]) if (/^on/i.test(attr.name) || /href$/i.test(attr.name)) el.removeAttribute(attr.name);
  });

  const viewBox = source.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number);
  const vx = viewBox?.length === 4 ? viewBox[0] : 0;
  const vy = viewBox?.length === 4 ? viewBox[1] : 0;
  const vw = viewBox?.length === 4 ? viewBox[2] : parseFloat(source.getAttribute("width") ?? "");
  const vh = viewBox?.length === 4 ? viewBox[3] : parseFloat(source.getAttribute("height") ?? "");
  if (!(vw > 0) || !(vh > 0)) throw new Error("Dem SVG fehlt die Größenangabe (viewBox oder width/height).");

  const host = document.importNode(source, true) as unknown as SVGSVGElement;
  host.setAttribute("viewBox", `${vx} ${vy} ${vw} ${vh}`);
  host.setAttribute("width", String(vw));
  host.setAttribute("height", String(vh));
  host.style.cssText = "position:fixed;left:-99999px;top:0;visibility:hidden;pointer-events:none";
  document.body.appendChild(host);
  try {
    const shapes: { id: string | null; pts: Polygon }[] = [];
    let tooLarge = 0;
    host.querySelectorAll<SVGGeometryElement>("polygon, polyline, path, circle, ellipse, rect").forEach((el) => {
      const length = el.getTotalLength?.() ?? 0;
      const matrix = el.getCTM();
      if (!length || !matrix) return;
      const steps = Math.min(160, Math.max(12, Math.round(length / (Math.max(vw, vh) * 0.004))));
      const pts: Polygon = [];
      for (let i = 0; i < steps; i++) {
        const p = el.getPointAtLength((i / steps) * length).matrixTransform(matrix);
        pts.push([p.x / vw, p.y / vh]);
      }
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const w = Math.max(...xs) - Math.min(...xs);
      const h = Math.max(...ys) - Math.min(...ys);
      // Ignore frames and backgrounds covering most of the picture, and stray dots.
      if (w * h > 0.3) tooLarge++;
      if (w * h > 0.3 || w < 0.003 || h < 0.003) return;
      const poly = simplify(pts, 0.0012).map(([x, y]) => [clamp01(x), clamp01(y)]);
      // Outlines exported by Spraylog carry their id, so boulders keep pointing at the same hold.
      const id = /^hold-([A-Za-z0-9-]{1,40})$/.exec(el.id)?.[1] ?? null;
      if (poly.length >= 3) shapes.push({ id, pts: poly });
    });
    if (!shapes.length && tooLarge) {
      // Typical for an export of only the selection: the file is as small as one hold, so its position on the wall is lost.
      throw new Error(
        "Das SVG ist nur so groß wie der Umriss selbst. Exportiere die ganze Zeichenfläche in Fotogröße (nicht nur die Auswahl), mit allen Griffen in einer Datei.",
      );
    }
    if (!shapes.length) throw new Error("Im SVG wurden keine Umrisse gefunden.");
    return shapes.slice(0, 800);
  } finally {
    host.remove();
  }
}
