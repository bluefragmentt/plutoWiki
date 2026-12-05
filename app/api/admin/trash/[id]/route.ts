import { badRequest, json, notFound } from "@/lib/api";
import { apiAuth } from "@/lib/admin-api";
import { listTrash, purgeTrash } from "@/lib/trash";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(req: Request, { params }: Params) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const entry = (await listTrash()).find((item) => item.id === id);
  if (!entry) return notFound("That deleted item does not exist");

  try {
    await purgeTrash(id);
    return json({ ok: true, purged: entry.slug });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not delete the item",
    );
  }
}
