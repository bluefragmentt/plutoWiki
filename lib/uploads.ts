import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { assertInsideData, BRANDING_DIR, PAGE_MEDIA_DIR } from "./paths";

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

export function mimeFor(file: string): string {
  return MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
}

export function isBrandingPath(relative: string): boolean {
  return relative.startsWith("branding/");
}

/** Resolve an upload path ("pages/foo.png") to an absolute file in the data dir. */
export function uploadFile(relative: string): string {
  const clean = relative
    .replace(/\\/g, "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/");
  return assertInsideData(path.join(PAGE_MEDIA_DIR, "..", clean));
}

export async function readUpload(
  relative: string,
): Promise<{ data: Buffer; type: string } | null> {
  try {
    const file = uploadFile(relative);
    const data = await fs.readFile(file);
    return { data, type: mimeFor(file) };
  } catch {
    return null;
  }
}

export async function saveUpload(
  relative: string,
  data: Uint8Array,
): Promise<string> {
  const file = uploadFile(relative);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, data);
  return "/media/" + relative.replace(/\\/g, "/");
}

/** Remove an uploaded file. Returns false when it was already gone. */
export async function deleteUpload(relative: string): Promise<boolean> {
  try {
    await fs.unlink(uploadFile(relative));
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** A problem the uploader can fix, so it can be shown as a 400. */
export class UploadError extends Error {}

const IMAGE_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/avif": "avif",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
};

/** Avatars are square and small, so every page can show them cheaply. */
export const AVATAR_SIZE = 256;

/** SVG is left out: opening an SVG directly can run the script inside it. */
const AVATAR_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
]);

/** Crop the middle square, scale it down and store it as a small WebP. */
async function saveAvatar(file: File, base: string): Promise<string> {
  if (!AVATAR_TYPES.has(file.type)) {
    throw new UploadError("Avatars must be PNG, JPG, GIF, WebP or AVIF images");
  }
  let bytes: Buffer;
  try {
    const input = Buffer.from(await file.arrayBuffer());
    bytes = await sharp(input, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover", position: "centre" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new UploadError("That file could not be read as an image");
  }
  return saveUpload(`avatars/${Date.now()}-${base}.webp`, bytes);
}

/** Validate and store an uploaded image, returning its `/media/...` URL. */
export async function saveImageUpload(
  file: unknown,
  kind: string,
): Promise<string> {
  if (!(file instanceof File)) throw new UploadError("No file uploaded");
  if (file.size > MAX_IMAGE_BYTES) {
    throw new UploadError("Images must be 8 MB or smaller");
  }
  const base =
    (file.name || "image")
      .replace(/\.[^.]+$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "image";
  if (kind === "avatar") return saveAvatar(file, base);

  const ext = IMAGE_EXT[file.type];
  if (!ext) throw new UploadError("Unsupported image type");

  const folder = kind === "branding" ? "branding" : "pages";
  const name = `${Date.now()}-${base}.${ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  return saveUpload(`${folder}/${name}`, bytes);
}

