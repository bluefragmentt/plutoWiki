import { badRequest, json, notFound, readJson } from "@/lib/api";
import { apiActor, apiAuth } from "@/lib/admin-api";
import { emptyTrash, listTrash, restoreTrash } from "@/lib/trash";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;
  return json({ entries: await listTrash() });
}

export async function POST(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const body = await readJson<{ id?: string }>(req);
  if (!body || typeof body.id !== "string") {
    return badRequest("A deleted item id is required");
  }
  const entry = (await listTrash()).find((item) => item.id === body.id);
  if (!entry) return notFound("That deleted item does not exist");

  try {
    const result = await restoreTrash(body.id, apiActor(auth.token));
    return json({ ok: true, ...result, slug: entry.slug });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not restore the item",
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;
  try {
    await emptyTrash();
    return json({ ok: true });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not empty the trash",
    );
  }
}
