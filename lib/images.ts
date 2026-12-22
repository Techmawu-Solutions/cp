/**
 * Reads an uploaded image, scales it down to fit `maxDim` pixels and returns
 * it as a data URL, so pictures in questions stay small enough to store and
 * load quickly on phones. PNGs (diagrams, transparency) stay PNG, photos
 * become JPEG, and SVGs are kept as they are. In production the file goes
 * to storage and the question keeps its URL.
 */
export async function imageToDataUrl(file: File, maxDim = 1200): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
  if (file.type === "image/svg+xml") return raw;
  const img = new Image();
  img.src = raw;
  await img.decode();
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  if (scale === 1 && file.size < 400_000) return raw;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return file.type === "image/png" || file.type === "image/gif" ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.85);
}

export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,image/svg+xml";
export const isImageFile = (f: File) => /^image\/(png|jpe?g|webp|gif|svg\+xml)$/.test(f.type);

/** Pictures a cover may come from (spec sections 18 and 19): no SVG, which can carry script. */
export const COVER_ACCEPT = "image/png,image/jpeg,image/webp";
export const isCoverFile = (f: File) => /^image\/(png|jpe?g|webp)$/.test(f.type);

/**
 * A class or subject cover: the middle of the picture cut to 16:9 and
 * shrunk to `width` pixels across, as a JPEG data URL (well under cpback's
 * 2 MB limit). Small pictures are not stretched.
 */
export async function coverToDataUrl(file: File, width = 960): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const ratio = 16 / 9;
    const [sw, sh] = img.width / img.height > ratio ? [img.height * ratio, img.height] : [img.width, img.width / ratio];
    const w = Math.round(Math.min(width, sw));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = Math.round(w / ratio);
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** What a form's picture value asks the server to do: put a new one, take it away, or nothing. */
export function thumbnailChange(before: string | undefined, after: string): { put: string } | "remove" | null {
  if (after.startsWith("data:")) return { put: after };
  return !after && before ? "remove" : null;
}
