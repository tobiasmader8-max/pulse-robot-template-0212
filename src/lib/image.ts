const MAX_SIDE = 2200;
const THUMB_SIDE = 640;
const MAX_BYTES = 3_000_000;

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

async function render(src: Source, maxSide: number, quality: number) {
  const scale = Math.min(1, maxSide / Math.max(src.width, src.height));
  const width = Math.round(src.width * scale);
  const height = Math.round(src.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(src.el, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("Das Bild konnte nicht verarbeitet werden.");
  return { blob, width, height };
}

/** Downscales a photo and creates a small preview so uploads stay small and lists load fast. */
export async function prepareImage(file: Blob) {
  const src = await load(file);
  try {
    // Stay well below the upload limit, even for very detailed photos.
    let full = await render(src, MAX_SIDE, 0.82);
    if (full.blob.size > MAX_BYTES) full = await render(src, 1800, 0.7);
    const thumb = await render(src, THUMB_SIDE, 0.72);
    return { image: full.blob, thumb: thumb.blob, width: full.width, height: full.height };
  } finally {
    src.close();
  }
}
