import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  readJson,
  unauthorized,
} from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { createFolder, deletePath } from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const body = await readJson<{ name?: string; parent?: string }>(req);
  if (!body || typeof body.name !== "string" || !body.name.trim()) {
    return badRequest("A folder name is required");
  }
  try {
    const path = await createFolder({ name: body.name, parent: body.parent });
    return json({ ok: true, path });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not create folder",
    );
  }
}

export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const target = new URL(req.url).searchParams.get("path");
  if (!target) return badRequest("A folder path is required");
  try {
    await deletePath(target, user.username ?? user.name);
    return json({ ok: true });
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : "Could not delete");
  }
}
