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
