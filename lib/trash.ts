import fs from "node:fs/promises";
import path from "node:path";
import { DATA_DIR, folderToDir, isValidSlug, normalizeSlug, slugToFile } from "./paths";
import { recordChange } from "./history";

export const TRASH_DIR = path.join(DATA_DIR, "trash");

export type TrashKind = "page" | "folder";

export type TrashEntry = {
  id: string;
  slug: string;
  kind: TrashKind;
  title: string;
  deletedAt: string;
};

type Meta = Omit<TrashEntry, "id">;

/** Ids are `<timestamp>__<encoded slug>` plus `%` escapes, nothing exotic. */
const ID_PATTERN = /^[A-Za-z0-9._%~-]+$/;

function safeId(id: string): string {
  if (!ID_PATTERN.test(id) || id.includes("..")) {
    throw new Error("Invalid deleted page");
  }
  return id;
}

async function readMeta(id: string): Promise<Meta> {
  const raw = await fs.readFile(path.join(TRASH_DIR, `${id}.json`), "utf8");
  const meta = JSON.parse(raw) as Meta;
  if (!meta?.slug || (meta.kind !== "page" && meta.kind !== "folder")) {
    throw new Error("Invalid deleted page");
  }
  const slug = normalizeSlug(meta.slug);
  if (!isValidSlug(slug)) throw new Error("Invalid deleted page");
  return { ...meta, slug };
}

export async function moveToTrash(input: {
  source: string;
  slug: string;
  kind: TrashKind;
  title: string;
}): Promise<string> {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const id = `${stamp}__${encodeURIComponent(input.slug)}`;
  await fs.mkdir(TRASH_DIR, { recursive: true });
  const target = path.join(
    TRASH_DIR,
    input.kind === "page" ? `${id}.md` : id,
  );
  await fs.rename(input.source, target);
  const meta: Meta = {
    slug: input.slug,
    kind: input.kind,
    title: input.title,
    deletedAt: new Date().toISOString(),
  };
  await fs.writeFile(
    path.join(TRASH_DIR, `${id}.json`),
    JSON.stringify(meta),
    "utf8",
  );
  return id;
}

export async function listTrash(): Promise<TrashEntry[]> {
  let names: string[];
  try {
    names = await fs.readdir(TRASH_DIR);
  } catch {
    return [];
  }
  const entries: TrashEntry[] = [];
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    const id = name.slice(0, -".json".length);
    try {
      entries.push({ id, ...(await readMeta(id)) });
    } catch {
      // Skip unreadable entries instead of hiding the whole list.
    }
  }
  return entries.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

/** Puts the entry back where it was. Returns the restored slug. */
export async function restoreTrash(
  id: string,
  actor?: string | null,
): Promise<string> {
  safeId(id);
  const meta = await readMeta(id);
  const source = path.join(
    TRASH_DIR,
    meta.kind === "page" ? `${id}.md` : id,
  );
  const destination =
    meta.kind === "page" ? slugToFile(meta.slug) : folderToDir(meta.slug);

  try {
    await fs.access(destination);
    throw new Error(`"${meta.slug}" already exists`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.rename(source, destination);
  await fs.rm(path.join(TRASH_DIR, `${id}.json`), { force: true });
  await recordChange(`Restore ${meta.slug}`, actor);
  return meta.slug;
}

export async function purgeTrash(id: string): Promise<void> {
  safeId(id);
  for (const candidate of [`${id}.md`, id]) {
    await fs.rm(path.join(TRASH_DIR, candidate), {
      recursive: true,
      force: true,
    });
  }
  await fs.rm(path.join(TRASH_DIR, `${id}.json`), { force: true });
}
