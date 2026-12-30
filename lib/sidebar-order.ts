import fs from "node:fs/promises";
import path from "node:path";
import { assertInsideData, CONFIG_DIR } from "./paths";

/** Custom sidebar order: parent path -> ordered list of treeNodeKey keys. */
const ORDER_FILE = path.join(CONFIG_DIR, "sidebar-order.json");

export type SidebarOrder = Record<string, string[]>;

function parentOf(id: string): string {
  return id.includes("/") ? id.slice(0, id.lastIndexOf("/")) : "";
}

function cleanKeys(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (key): key is string =>
        typeof key === "string" && key.length > 0 && key.length <= 600,
    )
    .slice(0, 1000);
}

export async function readSidebarOrder(): Promise<SidebarOrder> {
  try {
    const raw = await fs.readFile(ORDER_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const order: SidebarOrder = {};
    for (const [parent, keys] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      const clean = cleanKeys(keys);
      if (clean.length > 0) order[parent] = clean;
    }
    return order;
  } catch {
    return {};
  }
}

async function writeSidebarOrder(order: SidebarOrder): Promise<void> {
  await fs.mkdir(CONFIG_DIR, { recursive: true });
  const file = assertInsideData(ORDER_FILE);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(order, null, 2) + "\n", "utf8");
  await fs.rename(tmp, file);
}

export async function saveSidebarOrder(
  parent: string,
  keys: string[],
): Promise<void> {
  const order = await readSidebarOrder();
  const clean = cleanKeys(keys);
  if (clean.length > 0) order[parent] = clean;
  else delete order[parent];
  await writeSidebarOrder(order);
}

/** Keep custom positions attached to an item after a move or rename. */
export async function renameInSidebarOrder(
  kind: "page" | "folder",
  from: string,
  to: string,
): Promise<void> {
  const current = await readSidebarOrder();
  if (Object.keys(current).length === 0) return;

  const fromParent = parentOf(from);
  const toParent = parentOf(to);
  const parentChanged = fromParent !== toParent;
  const next: SidebarOrder = {};
  let changed = false;

  for (const [parent, keys] of Object.entries(current)) {
    let nextParent = parent;
    let mapped = keys;

    if (kind === "folder" && (parent === from || parent.startsWith(from + "/"))) {
      // The order lists for children of the moved folder follow the folder.
      nextParent = to + parent.slice(from.length);
      changed = true;
      mapped = keys.map((key) => {
        if (key === `branch:${from}`) return `branch:${to}`;
        if (key.startsWith(`branch:${from}/`)) {
          return `branch:${to}` + key.slice(`branch:${from}`.length);
        }
        if (key.startsWith(`page:${from}/`)) {
          return `page:${to}/` + key.slice(`page:${from}/`.length);
        }
        return key;
      });
    }

    if (parent === fromParent) {
      const selfKey = kind === "folder" ? `branch:${from}` : `page:${from}`;
      if (!parentChanged) {
        const nextKey = kind === "folder" ? `branch:${to}` : `page:${to}`;
        mapped = mapped.map((key) => {
          if (key === selfKey) {
            changed = true;
            return nextKey;
          }
          if (key.startsWith(selfKey + "/")) {
            changed = true;
            return nextKey + key.slice(selfKey.length);
          }
          return key;
        });
      } else {
        const filtered = mapped.filter((key) => key !== selfKey);
        if (filtered.length !== mapped.length) changed = true;
        mapped = filtered;
      }
    }

    if (mapped.length > 0) next[nextParent] = mapped;
    else if (parent in current) changed = true;
  }

  if (changed) await writeSidebarOrder(next);
}
