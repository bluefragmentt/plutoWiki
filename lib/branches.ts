import fs from "node:fs/promises";
import path from "node:path";
import {
  assertInsidePages,
  folderToDir,
  isValidSlug,
  normalizeSlug,
} from "./paths";

/** The description travels with the branch: it sits inside the branch folder. */
const DESCRIPTION_FILE = ".branch.json";
const MAX_LENGTH = 600;

function descriptionFile(branch: string): string {
  return assertInsidePages(path.join(folderToDir(branch), DESCRIPTION_FILE));
}

export async function readBranchDescription(branch: string): Promise<string> {
  const normalized = normalizeSlug(branch);
  if (!normalized || !isValidSlug(normalized)) return "";
  try {
    const raw = await fs.readFile(descriptionFile(normalized), "utf8");
    const parsed = JSON.parse(raw) as { description?: unknown };
    return typeof parsed.description === "string"
      ? parsed.description.slice(0, MAX_LENGTH)
      : "";
  } catch {
    return "";
  }
}

export async function saveBranchDescription(
  branch: string,
  description: unknown,
): Promise<string> {
  const normalized = normalizeSlug(branch);
  if (!normalized || !isValidSlug(normalized)) {
    throw new Error("Invalid branch path");
  }
  const stat = await fs
    .stat(assertInsidePages(folderToDir(normalized)))
    .catch(() => null);
  if (!stat || !stat.isDirectory()) throw new Error("Branch not found");

  const text =
    typeof description === "string"
      ? description.trim().slice(0, MAX_LENGTH)
      : "";
  const file = descriptionFile(normalized);

  if (!text) {
    await fs.rm(file, { force: true });
    return "";
  }

  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify({ description: text }, null, 2) + "\n", "utf8");
  await fs.rename(tmp, file);
  return text;
}
