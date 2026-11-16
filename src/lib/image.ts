const MAX_SIDE = 2200;
const QUALITY = 0.82;

type Source = { el: CanvasImageSource; width: number; height: number; close: () => void };

async function load(file: Blob): Promise<Source> {
  if ("createImageBitmap" in window) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { el: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      // fall through to <img> decoding
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { el: img, width: img.naturalWidth, height: img.naturalHeight, close: () => undefined };
  } catch {
    throw new Error("Das Bild konnte nicht gelesen werden. Bitte JPG, PNG oder WebP verwenden.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Downscales and re-encodes a photo so uploads stay small and load fast. */
export async function compressImage(file: Blob): Promise<{ blob: Blob; width: number; height: number }> {
  const src = await load(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(src.width, src.height));
  const width = Math.round(src.width * scale);
  const height = Math.round(src.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(src.el, 0, 0, width, height);
  src.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
  if (!blob) throw new Error("Das Bild konnte nicht verarbeitet werden.");
  return { blob, width, height };
}
