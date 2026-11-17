import type { HoldShape } from "./types";

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Das Foto konnte nicht gelesen werden."));
    reader.readAsDataURL(blob);
  });

/**
 * Builds an SVG for editing the outlines in Inkscape, Illustrator, Affinity or Figma:
 * the photo as a locked bottom layer and every hold as a polygon on the layer above,
 * in pixel coordinates of the photo. Spraylog reads the same file back in.
 */
export async function buildShapesSvg(imageUrl: string, width: number, height: number, shapes: HoldShape[]) {
  const res = await fetch(imageUrl);
  if (!res.ok) throw new Error("Das Wandfoto konnte nicht geladen werden.");
  const photo = await blobToDataUrl(await res.blob());
  const stroke = Math.max(2, Math.round(Math.max(width, height) / 600));
  const polygons = shapes
    .map((s) => {
      const points = s.pts.map(([x, y]) => `${(x * width).toFixed(1)},${(y * height).toFixed(1)}`).join(" ");
      return `    <polygon id="hold-${s.id}" points="${points}" />`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!--
  Spraylog – Griff-Umrisse
  Ebene "Griffe": ein Polygon pro Griff. Verschieben, Punkte bearbeiten, löschen oder neue Formen
  (Polygon, Pfad, Kreis, Ellipse) zeichnen. Ebene "Foto" ist gesperrt und wird beim Hochladen ignoriert.
  Die Größe des Dokuments nicht ändern, sonst passen die Umrisse nicht mehr zum Foto.
-->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
     xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
     xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
     width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <g id="foto" inkscape:groupmode="layer" inkscape:label="Foto" sodipodi:insensitive="true">
    <image x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none" href="${photo}" xlink:href="${photo}" />
  </g>
  <g id="griffe" inkscape:groupmode="layer" inkscape:label="Griffe"
     fill="#00e5ff" fill-opacity="0.25" stroke="#00e5ff" stroke-width="${stroke}" stroke-linejoin="round">
${polygons}
  </g>
</svg>
`;
}

/** Offers a text file for download (on iPhone: "Laden" or the share sheet). */
export function download(text: string, filename: string, type = "image/svg+xml") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
