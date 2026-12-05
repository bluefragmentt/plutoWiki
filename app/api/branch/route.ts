import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  readJson,
  unauthorized,
} from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { saveBranchDescription } from "@/lib/branches";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const body = await readJson<{ path?: string; description?: string }>(req);
  if (!body || typeof body.path !== "string" || !body.path.trim()) {
    return badRequest("A branch path is required");
  }
  try {
    const description = await saveBranchDescription(body.path, body.description);
    return json({ ok: true, description });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not save the description",
    );
  }
}
