import path from "node:path";

export const DATA_DIR = path.resolve(
  process.env.DATA_DIR || path.join(process.cwd(), "data"),
);

export const PAGES_DIR = path.join(DATA_DIR, "pages");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
export const BRANDING_DIR = path.join(UPLOADS_DIR, "branding");
export const PAGE_MEDIA_DIR = path.join(UPLOADS_DIR, "pages");
export const CONFIG_DIR = path.join(DATA_DIR, "config");

export const SETTINGS_FILE = path.join(CONFIG_DIR, "settings.json");
export const USERS_FILE = path.join(DATA_DIR, "users.json");
export const SECRET_FILE = path.join(CONFIG_DIR, "secret");
export const API_TOKENS_FILE = path.join(CONFIG_DIR, "api-tokens.json");

export function slugToFile(slug: string): string {
  return path.join(PAGES_DIR, ...slug.split("/").filter(Boolean)) + ".md";
}

export function folderToDir(folder: string): string {
  return path.join(PAGES_DIR, ...folder.split("/").filter(Boolean));
}

/** Resolve a path and make sure it stays inside the pages directory. */
export function assertInsidePages(target: string): string {
  const resolved = path.resolve(target);
  if (resolved !== PAGES_DIR && !resolved.startsWith(PAGES_DIR + path.sep)) {
    throw new Error("Invalid path");
  }
  return resolved;
}

export function assertInsideData(target: string): string {
  const resolved = path.resolve(target);
  if (resolved !== DATA_DIR && !resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Invalid path");
  }
  return resolved;
}

/** Normalise user supplied slugs / folder paths. Returns "" for the root. */
export function normalizeSlug(input: string): string {
  return input
    .replace(/\\/g, "/")
    .replace(/\.md$/i, "")
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean)
    .join("/");
}

export function isValidSlug(slug: string): boolean {
  if (!slug) return false;
  const parts = slug.split("/");
  return parts.every(
    (part) =>
      part.length > 0 &&
      part.length <= 120 &&
      part !== "." &&
      part !== ".." &&
      !/[\\\0]/.test(part),
  );
}

export function slugifyTitle(title: string): string {
  const slug = title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/['"`]/g, "")
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "page";
}

export function titleFromSlug(slug: string): string {
  const last = slug.split("/").filter(Boolean).pop() ?? "Untitled";
  return last
    .replace(/[-_]+/g, " ")
    .replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

export function parentOfSlug(slug: string): string {
  const parts = slug.split("/").filter(Boolean);
  parts.pop();
  return parts.join("/");
}

export function baseName(slug: string): string {
  return slug.split("/").filter(Boolean).pop() ?? "";
}
