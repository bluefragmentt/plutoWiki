import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  readJson,
  unauthorized,
} from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { restoreTrash } from "@/lib/trash";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const body = await readJson<{ id?: string }>(req);
  if (!body || typeof body.id !== "string") {
    return badRequest("A deleted page is required");
  }

  try {
    const result = await restoreTrash(body.id, user.username ?? user.name);
    return json({ ok: true, ...result });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not restore the page",
    );
  }
}
