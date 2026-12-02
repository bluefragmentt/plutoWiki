import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  readJson,
  unauthorized,
} from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { purgeTrash } from "@/lib/trash";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.role !== "admin") {
    return forbidden("Only administrators can delete pages permanently");
  }

  const body = await readJson<{ id?: string }>(req);
  if (!body || typeof body.id !== "string") {
    return badRequest("A deleted page is required");
  }

  try {
    await purgeTrash(body.id);
    return json({ ok: true });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not delete the page",
    );
  }
}
