import fs from "node:fs/promises";
import crypto from "node:crypto";
import path from "node:path";
import {
  BRANDING_DIR,
  CONFIG_DIR,
  DATA_DIR,
  PAGE_MEDIA_DIR,
  PAGES_DIR,
  SECRET_FILE,
  SETTINGS_FILE,
  UPLOADS_DIR,
} from "./paths";
import {
  DEFAULT_SETTINGS,
  type PublicSettings,
  type Settings,
} from "./types";

const COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\))$/;

let dirsPromise: Promise<void> | null = null;
let settingsCache: { mtimeMs: number; value: Settings } | null = null;

async function mkdirs() {
  await fs.mkdir(PAGES_DIR, { recursive: true });
  await fs.mkdir(PAGE_MEDIA_DIR, { recursive: true });
  await fs.mkdir(BRANDING_DIR, { recursive: true });
  await fs.mkdir(CONFIG_DIR, { recursive: true });
}

export async function ensureDataDirs(): Promise<void> {
  if (!dirsPromise) {
    dirsPromise = mkdirs().catch((error) => {
      dirsPromise = null;
      throw error;
    });
  }
  return dirsPromise;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mergeDeep<T>(base: T, patch: unknown): T {
  if (!isPlainObject(base) || !isPlainObject(patch)) {
    return (patch === undefined ? base : (patch as T));
  }
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (!(key in result)) continue;
    const current = result[key];
    if (isPlainObject(current) && isPlainObject(value)) {
      result[key] = mergeDeep(current, value);
    } else if (value !== undefined) {
      result[key] = value;
    }
  }
  return result as T;
}

function sanitizeColor(value: unknown, fallback: string): string {
  return typeof value === "string" && COLOR_RE.test(value.trim())
    ? value.trim()
    : fallback;
}

function sanitizeText(value: unknown, fallback: string, maxLength = 400): string {
  return typeof value === "string" ? value.slice(0, maxLength) : fallback;
}

function sanitizeUrl(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/")) return trimmed.slice(0, 600);
  if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) return trimmed.slice(0, 600);
  return fallback;
}

/**
 * Older settings files called the square mark `logo` (with a separate
 * `favicon`). Both are the icon now; the login-only logo is a new field.
 */
function migrateLegacySite(input: unknown): unknown {
  if (!isPlainObject(input) || !isPlainObject(input.site)) return input;
  const site = input.site;
  if ("icon" in site) return input;
  const legacy = site.logo || site.favicon;
  const next: Record<string, unknown> = {
    ...site,
    icon: typeof legacy === "string" ? legacy : "",
  };
  delete next.logo;
  return { ...input, site: next };
}

function sanitizeSettings(input: unknown, fallback: Settings): Settings {
  const merged = mergeDeep(fallback, migrateLegacySite(input));
  return {
    site: {
      name: sanitizeText(merged.site.name, fallback.site.name, 80) || fallback.site.name,
      description: sanitizeText(merged.site.description, fallback.site.description, 200),
      header: sanitizeUrl(merged.site.header, fallback.site.header),
      icon: sanitizeUrl(merged.site.icon, fallback.site.icon),
      logo: sanitizeUrl(merged.site.logo, fallback.site.logo),
      homePage: sanitizeText(merged.site.homePage, fallback.site.homePage, 300).replace(/^\/+/, ""),
      footer: sanitizeText(merged.site.footer, fallback.site.footer, 200),
    },
    theme: {
      sidebarBg: sanitizeColor(merged.theme.sidebarBg, fallback.theme.sidebarBg),
      sidebarText: sanitizeColor(merged.theme.sidebarText, fallback.theme.sidebarText),
      topbarBg: sanitizeColor(merged.theme.topbarBg, fallback.theme.topbarBg),
      topbarText: sanitizeColor(merged.theme.topbarText, fallback.theme.topbarText),
      contentBg: sanitizeColor(merged.theme.contentBg, fallback.theme.contentBg),
      contentText: sanitizeColor(merged.theme.contentText, fallback.theme.contentText),
      editorBg: sanitizeColor(merged.theme.editorBg, fallback.theme.editorBg),
      accent: sanitizeColor(merged.theme.accent, fallback.theme.accent),
      link: sanitizeColor(merged.theme.link, fallback.theme.link),
      loginBg: sanitizeUrl(merged.theme.loginBg, fallback.theme.loginBg),
      loginOverlay: Math.min(
        100,
        Math.max(0, Number(merged.theme.loginOverlay) || 0),
      ),
    },
    access: {
      publicAccess: Boolean(merged.access.publicAccess),
      allowSignup: Boolean(merged.access.allowSignup),
    },
    oidc: {
      enabled: Boolean(merged.oidc.enabled),
      name: sanitizeText(merged.oidc.name, fallback.oidc.name, 60) || fallback.oidc.name,
      issuer: sanitizeUrl(merged.oidc.issuer, fallback.oidc.issuer),
      clientId: sanitizeText(merged.oidc.clientId, fallback.oidc.clientId, 300),
      clientSecret: sanitizeText(merged.oidc.clientSecret, fallback.oidc.clientSecret, 500),
      scopes: sanitizeText(merged.oidc.scopes, fallback.oidc.scopes, 200) || "openid profile email",
    },
  };
}

async function readSettingsFile(): Promise<Settings> {
  await ensureDataDirs();
  try {
    const stat = await fs.stat(SETTINGS_FILE);
    if (settingsCache && settingsCache.mtimeMs === stat.mtimeMs) {
      return settingsCache.value;
    }
    const raw = await fs.readFile(SETTINGS_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    const value = sanitizeSettings(parsed, DEFAULT_SETTINGS);
    settingsCache = { mtimeMs: stat.mtimeMs, value };
    return value;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      const value = sanitizeSettings({}, DEFAULT_SETTINGS);
      await writeSettings(value);
      settingsCache = null;
      return value;
    }
    throw error;
  }
}

async function writeSettings(settings: Settings): Promise<void> {
  await ensureDataDirs();
  const tmp = path.join(CONFIG_DIR, `.settings-${process.pid}-${Date.now()}.json`);
  await fs.writeFile(tmp, JSON.stringify(settings, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600,
  });
  await fs.rename(tmp, SETTINGS_FILE);
  settingsCache = null;
}

export async function getSettings(): Promise<Settings> {
  return readSettingsFile();
}

export async function saveSettings(patch: unknown): Promise<Settings> {
  const current = await getSettings();
  const next = sanitizeSettings(patch, current);
  await writeSettings(next);
  return next;
}

export function publicSettings(settings: Settings): PublicSettings {
  return {
    site: settings.site,
    theme: settings.theme,
    access: settings.access,
    oidc: { enabled: settings.oidc.enabled, name: settings.oidc.name },
  };
}

export async function getAuthSecret(): Promise<string> {
  const fromEnv = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  await ensureDataDirs();
  try {
    const existing = (await fs.readFile(SECRET_FILE, "utf8")).trim();
    if (existing.length >= 16) return existing;
  } catch {
    // fall through and create one
  }
  const generated = crypto.randomBytes(32).toString("base64url");
  await fs.writeFile(SECRET_FILE, generated + "\n", { mode: 0o600 });
  return generated;
}

/** Ensure the base data directory exists (used by /api/health). */
export async function dataDirReady(): Promise<boolean> {
  try {
    await ensureDataDirs();
    await fs.access(DATA_DIR);
    return true;
  } catch {
    return false;
  }
}

export { UPLOADS_DIR };
