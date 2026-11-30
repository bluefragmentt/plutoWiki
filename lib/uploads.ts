import fs from "node:fs/promises";
import path from "node:path";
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

