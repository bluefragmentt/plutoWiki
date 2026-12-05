import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { ensureDataDirs } from "./config";
import { API_TOKENS_FILE } from "./paths";
import type { ApiToken } from "./types";

type StoredToken = ApiToken & { hash: string };
type TokensFile = { tokens: StoredToken[] };

/** Every token starts with this, so it is recognisable in logs and scans. */
const TOKEN_PREFIX = "pluto_";
/** Enough choices for a few agents per person, not an unbounded list. */
const MAX_TOKENS = 25;
/** Bump `lastUsedAt` at most this often instead of once per request. */
const LAST_USED_INTERVAL_MS = 60_000;

let cache: { mtimeMs: number; tokens: StoredToken[] } | null = null;

export function hashApiToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function displayPrefix(token: string): string {
  return `${token.slice(0, TOKEN_PREFIX.length + 6)}…${token.slice(-4)}`;
}

function person(value: unknown): string | null {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, 80)
    : null;
}

function sanitizeToken(value: unknown): StoredToken | null {
  if (typeof value !== "object" || value === null) return null;
  const token = value as Partial<StoredToken>;
  if (typeof token.id !== "string" || !token.id) return null;
  if (typeof token.hash !== "string" || !/^[0-9a-f]{64}$/.test(token.hash)) {
    return null;
  }
  return {
    id: token.id,
    name:
      typeof token.name === "string" && token.name.trim()
        ? token.name.trim().slice(0, 60)
        : "API token",
    prefix:
      typeof token.prefix === "string" ? token.prefix.slice(0, 40) : "pluto_…",
    hash: token.hash,
    createdAt:
      typeof token.createdAt === "string"
        ? token.createdAt
        : new Date().toISOString(),
    createdBy: person(token.createdBy),
    createdById: person(token.createdById),
    lastUsedAt:
      typeof token.lastUsedAt === "string" ? token.lastUsedAt : null,
  };
}

async function readTokens(): Promise<StoredToken[]> {
  await ensureDataDirs();
  try {
    const stat = await fs.stat(API_TOKENS_FILE);
    if (cache && cache.mtimeMs === stat.mtimeMs) return cache.tokens;
    const raw = await fs.readFile(API_TOKENS_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<TokensFile>;
    const tokens = Array.isArray(parsed.tokens)
      ? parsed.tokens.map(sanitizeToken).filter((t): t is StoredToken => t !== null)
      : [];
    cache = { mtimeMs: stat.mtimeMs, tokens };
    return tokens;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

async function writeTokens(tokens: StoredToken[]): Promise<void> {
  await ensureDataDirs();
  const tmp = path.join(
    path.dirname(API_TOKENS_FILE),
    `.api-tokens-${process.pid}-${Date.now()}.json`,
  );
  await fs.writeFile(tmp, JSON.stringify({ tokens }, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600,
  });
  await fs.rename(tmp, API_TOKENS_FILE);
  cache = null;
}

export async function listApiTokens(): Promise<ApiToken[]> {
  const tokens = await readTokens();
  return tokens
    .map(({ hash: _hash, ...rest }) => rest)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Mint a token. The plain value is returned once and never stored. */
export async function createApiToken(input: {
  name: string;
  createdBy?: string | null;
  createdById?: string | null;
}): Promise<{ token: string; apiToken: ApiToken }> {
  const tokens = await readTokens();
  if (tokens.length >= MAX_TOKENS) {
    throw new Error(
      `You already have ${MAX_TOKENS} API tokens; revoke one first`,
    );
  }
  const name = input.name.trim().slice(0, 60);
  if (!name) throw new Error("A token name is required");

  const token = TOKEN_PREFIX + crypto.randomBytes(32).toString("base64url");
  const entry: StoredToken = {
    id: crypto.randomUUID(),
    name,
    prefix: displayPrefix(token),
    hash: hashApiToken(token),
    createdAt: new Date().toISOString(),
    createdBy: person(input.createdBy),
    createdById: person(input.createdById),
    lastUsedAt: null,
  };
  await writeTokens([...tokens, entry]);
  const { hash: _hash, ...apiToken } = entry;
  return { token, apiToken };
}

export async function revokeApiToken(id: string): Promise<boolean> {
  const tokens = await readTokens();
  const remaining = tokens.filter((token) => token.id !== id);
  if (remaining.length === tokens.length) return false;
  await writeTokens(remaining);
  return true;
}

/**
 * Resolve a presented token to its record, or null. Comparison is done over
 * every stored hash with a constant time check, so a wrong token cannot be
 * found faster by timing.
 */
export async function verifyApiToken(
  presented: string,
): Promise<ApiToken | null> {
  if (!presented.startsWith(TOKEN_PREFIX) || presented.length > 200) return null;
  const tokens = await readTokens();
  if (tokens.length === 0) return null;
  const given = Buffer.from(hashApiToken(presented), "hex");
  let matched: StoredToken | null = null;
  for (const token of tokens) {
    const stored = Buffer.from(token.hash, "hex");
    if (stored.length === given.length && crypto.timingSafeEqual(stored, given)) {
      matched = token;
    }
  }
  if (!matched) return null;

  const stamp = matched.lastUsedAt ? Date.parse(matched.lastUsedAt) : 0;
  if (!stamp || Date.now() - stamp > LAST_USED_INTERVAL_MS) {
    try {
      // Usage tracking is best effort: never fail a request over it.
      const fresh = await readTokens();
      const target = fresh.find((token) => token.id === matched!.id);
      if (target) {
        target.lastUsedAt = new Date().toISOString();
        await writeTokens(fresh);
      }
    } catch {
      // ignore
    }
  }

  const { hash: _hash, ...apiToken } = matched;
  return { ...apiToken };
}
