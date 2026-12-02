import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  readJson,
  unauthorized,
} from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { movePath } from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const body = await readJson<{ from?: string; to?: string }>(req);
  if (!body || typeof body.from !== "string" || typeof body.to !== "string") {
    return badRequest("Source and destination are required");
  }
  try {
    const destination = await movePath(
      body.from,
      body.to,
      user.username ?? user.name,
    );
    return json({ ok: true, path: destination });
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : "Could not move");
  }
}
