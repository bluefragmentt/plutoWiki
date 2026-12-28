import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { ensureDataDirs } from "./config";
import { CONFIG_DIR } from "./paths";

export type UpdateAction = "check" | "update" | "rollback";
export type UpdateState = "running" | "success" | "error";

export type UpdateStatus = {
  action: UpdateAction;
  state: UpdateState;
  message: string;
  currentVersion: string | null;
  currentCommit: string | null;
  availableVersion: string | null;
  availableCommit: string | null;
  updateAvailable: boolean | null;
  startedAt: string;
  finishedAt: string | null;
  log: string[];
};

export type PendingUpdate = { action: UpdateAction; requestedAt: string };

/** Installed by deploy/install-updater.sh, outside the app directory. */
export const UPDATE_HELPER =
  process.env.PLUTO_WIKI_UPDATE_HELPER ||
  "/usr/local/lib/plutowiki/update-helper.js";

const REQUEST_FILE = path.join(CONFIG_DIR, "update-request");
const STATUS_FILE = path.join(CONFIG_DIR, "update-status.json");
const ACTIONS: UpdateAction[] = ["check", "update", "rollback"];
/** A request file younger than this means the helper has not taken it yet. */
const PENDING_AGE_MS = 30_000;

export function isUpdateAction(value: unknown): value is UpdateAction {
  return typeof value === "string" && (ACTIONS as string[]).includes(value);
}

export async function updaterInstalled(): Promise<boolean> {
  try {
    await fs.access(UPDATE_HELPER);
    return true;
  } catch {
    return false;
  }
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function sanitizeStatus(value: unknown): UpdateStatus | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (!isUpdateAction(raw.action)) return null;
  if (raw.state !== "running" && raw.state !== "success" && raw.state !== "error") {
    return null;
  }
  const updateAvailable =
    typeof raw.updateAvailable === "boolean" ? raw.updateAvailable : null;
  const log = Array.isArray(raw.log)
    ? raw.log.filter((line): line is string => typeof line === "string").slice(-80)
    : [];
  return {
    action: raw.action,
    state: raw.state,
    message: typeof raw.message === "string" ? raw.message : "",
    currentVersion: stringOrNull(raw.currentVersion),
    currentCommit: stringOrNull(raw.currentCommit),
    availableVersion: stringOrNull(raw.availableVersion),
    availableCommit: stringOrNull(raw.availableCommit),
    updateAvailable,
    startedAt: typeof raw.startedAt === "string" ? raw.startedAt : "",
    finishedAt: stringOrNull(raw.finishedAt),
    log,
  };
}

export async function readUpdateStatus(): Promise<UpdateStatus | null> {
  try {
    const raw = await fs.readFile(STATUS_FILE, "utf8");
    return sanitizeStatus(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function readPendingUpdate(): Promise<PendingUpdate | null> {
  try {
    const raw = await fs.readFile(REQUEST_FILE, "utf8");
    const parsed = JSON.parse(raw) as { action?: unknown; requestedAt?: unknown };
    if (!isUpdateAction(parsed.action)) return null;
    if (typeof parsed.requestedAt !== "string") return null;
    if (Date.now() - new Date(parsed.requestedAt).getTime() > PENDING_AGE_MS) {
      // Stale request: the helper is not running, so it no longer counts.
      return null;
    }
    return { action: parsed.action, requestedAt: parsed.requestedAt };
  } catch {
    return null;
  }
}

export async function requestUpdate(
  action: UpdateAction,
  requestedBy: string,
): Promise<{ ok: boolean; error?: string }> {
  await ensureDataDirs();
  if (await readPendingUpdate()) {
    return { ok: false, error: "An update request is already waiting to start" };
  }
  const payload = JSON.stringify({
    id: crypto.randomUUID(),
    action,
    requestedBy,
    requestedAt: new Date().toISOString(),
  });
  const tmp = path.join(
    CONFIG_DIR,
    `.update-request-${process.pid}-${Date.now()}`,
  );
  await fs.writeFile(tmp, payload, { encoding: "utf8", mode: 0o644 });
  await fs.rename(tmp, REQUEST_FILE);
  return { ok: true };
}
