import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  readJson,
  unauthorized,
} from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { saveSidebarOrder } from "@/lib/sidebar-order";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const body = await readJson<{ parent?: unknown; order?: unknown }>(req);
  if (
    !body ||
    typeof body.parent !== "string" ||
    !Array.isArray(body.order) ||
    body.order.some((key) => typeof key !== "string")
  ) {
    return badRequest("Parent and order are required");
  }
  try {
    await saveSidebarOrder(body.parent, body.order as string[]);
    return json({ ok: true });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not save the order",
    );
  }
}
