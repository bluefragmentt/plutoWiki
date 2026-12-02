import fs from "node:fs/promises";
import path from "node:path";
import { DATA_DIR, folderToDir, isValidSlug, normalizeSlug, slugToFile } from "./paths";
import { recordChange } from "./history";

const TRASH_DIR = path.join(DATA_DIR, "trash");

type TrashKind = "page" | "folder";

export type TrashEntry = {
  id: string;
  slug: string;
  kind: TrashKind;
  deletedAt: string;
  deletedBy: string | null;
};

export type RestoreResult = { restored: number; skipped: number };

type Meta = Omit<TrashEntry, "id">;

/** Ids are `<timestamp>__<encoded slug>` plus `%` escapes, nothing exotic. */
const ID_PATTERN = /^[A-Za-z0-9._%~-]+$/;

function safeId(id: string): string {
  if (!ID_PATTERN.test(id) || id.includes("..")) {
    throw new Error("Invalid deleted page");
  }
  return id;
}

function entryFile(entry: { id: string; kind: TrashKind }): string {
  return path.join(TRASH_DIR, entry.kind === "page" ? `${entry.id}.md` : entry.id);
}

function metaFile(id: string): string {
  return path.join(TRASH_DIR, `${id}.json`);
}

function person(value: unknown): string | null {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, 80)
    : null;
}

async function readMeta(id: string): Promise<Meta> {
  const meta = JSON.parse(
    await fs.readFile(metaFile(id), "utf8"),
  ) as Partial<Meta>;
  const slug = normalizeSlug(meta?.slug ?? "");
  if ((meta?.kind !== "page" && meta?.kind !== "folder") || !isValidSlug(slug)) {
    throw new Error("Invalid deleted page");
  }
  return {
    slug,
    kind: meta.kind,
    deletedAt: typeof meta.deletedAt === "string" ? meta.deletedAt : "",
    deletedBy: person(meta.deletedBy),
  };
}

export async function moveToTrash(input: {
  source: string;
  slug: string;
  kind: TrashKind;
  deletedBy?: string | null;
}): Promise<void> {
  const id = `${new Date().toISOString().replace(/[:.]/g, "-")}__${encodeURIComponent(input.slug)}`;
  await fs.mkdir(TRASH_DIR, { recursive: true });
  await fs.rename(input.source, entryFile({ id, kind: input.kind }));
  const meta: Meta = {
    slug: input.slug,
    kind: input.kind,
    deletedAt: new Date().toISOString(),
    deletedBy: person(input.deletedBy),
  };
  await fs.writeFile(metaFile(id), JSON.stringify(meta), "utf8");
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

/**
 * Move the files of a trashed folder back one by one, keeping any file that
 * already exists at the destination instead of overwriting it.
 */
async function mergeFolder(
  source: string,
  destination: string,
): Promise<RestoreResult> {
  let restored = 0;
  let skipped = 0;
  const entries = await fs.readdir(source, { withFileTypes: true });
  for (const entry of entries) {
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      const nested = await mergeFolder(from, to);
      restored += nested.restored;
      skipped += nested.skipped;
      continue;
    }
    try {
      await fs.access(to);
      skipped += 1;
    } catch {
      await fs.mkdir(destination, { recursive: true });
      await fs.rename(from, to);
      restored += 1;
    }
  }
  return { restored, skipped };
}

export async function restoreTrash(
  id: string,
  actor?: string | null,
): Promise<RestoreResult> {
  safeId(id);
  const meta = await readMeta(id);
  const source = entryFile({ id, kind: meta.kind });
  const destination =
    meta.kind === "page" ? slugToFile(meta.slug) : folderToDir(meta.slug);

  let result: RestoreResult = { restored: 1, skipped: 0 };
  if (meta.kind === "page") {
    try {
      await fs.access(destination);
      throw new Error(`"${meta.slug}" already exists`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.rename(source, destination);
  } else {
    const existing = await fs.stat(destination).catch(() => null);
    if (existing && !existing.isDirectory()) {
      throw new Error(`"${meta.slug}" already exists`);
    }
    await fs.mkdir(destination, { recursive: true });
    result = await mergeFolder(source, destination);
  }

  await fs.rm(source, { recursive: true, force: true });
  await fs.rm(metaFile(id), { force: true });
  await recordChange(`Restore ${meta.slug}`, actor, [
    meta.kind === "folder" ? meta.slug : `${meta.slug}.md`,
  ]);
  return result;
}

export async function purgeTrash(id: string): Promise<void> {
  safeId(id);
  const meta = await readMeta(id);
  await fs.rm(entryFile({ id, kind: meta.kind }), { recursive: true, force: true });
  await fs.rm(metaFile(id), { force: true });
}

export async function emptyTrash(): Promise<void> {
  await fs.rm(TRASH_DIR, { recursive: true, force: true });
}
