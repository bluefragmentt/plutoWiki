import crypto from "node:crypto";
import fs from "node:fs/promises";
import { USERS_FILE } from "./paths";

/** True until the first administrator account exists. */
export async function setupRequired(): Promise<boolean> {
  try {
    const raw = await fs.readFile(USERS_FILE, "utf8");
    const parsed = JSON.parse(raw) as { users?: unknown };
    return !Array.isArray(parsed.users) || parsed.users.length === 0;
  } catch {
    return true;
  }
}

/** The setup wizard can be locked behind a secret for publicly reachable hosts. */
export function setupTokenRequired(): boolean {
  return Boolean(process.env.SETUP_TOKEN);
}

export function setupTokenValid(provided: unknown): boolean {
  const expected = process.env.SETUP_TOKEN;
  if (!expected) return true;
  if (typeof provided !== "string" || !provided) return false;
  const given = Buffer.from(provided);
  const want = Buffer.from(expected);
  if (given.length !== want.length) return false;
  return crypto.timingSafeEqual(given, want);
}
