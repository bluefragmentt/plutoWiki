import { badRequest, json, readJson } from "@/lib/api";
import { apiActor, apiAuth } from "@/lib/admin-api";
import { createFolder, deletePath, getTree } from "@/lib/pages";
import type { PageTreeNode } from "@/lib/types";

export const dynamic = "force-dynamic";

function folderPaths(nodes: PageTreeNode[], found: string[] = []): string[] {
  for (const node of nodes) {
    if (node.type !== "branch") continue;
    found.push(node.path);
    folderPaths(node.children, found);
  }
  return found;
}

export async function GET(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;
  return json({ folders: folderPaths(await getTree()) });
}

export async function POST(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const body = await readJson<{ name?: string; parent?: string }>(req);
  if (!body || typeof body.name !== "string" || !body.name.trim()) {
    return badRequest("A folder name is required");
  }
  try {
    const path = await createFolder({
      name: body.name,
      parent: typeof body.parent === "string" ? body.parent : undefined,
    });
    return json({ ok: true, path }, 201);
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not create the folder",
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const path = new URL(req.url).searchParams.get("path");
  if (!path) return badRequest("A folder path is required");
  try {
    await deletePath(path, apiActor(auth.token));
    return json({ ok: true, trashed: path });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not delete the folder",
    );
  }
}
