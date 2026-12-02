import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  unauthorized,
} from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { emptyTrash } from "@/lib/trash";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.role !== "admin") {
    return forbidden("Only administrators can empty the trash");
  }

  try {
    await emptyTrash();
    return json({ ok: true });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not empty the trash",
    );
  }
}
