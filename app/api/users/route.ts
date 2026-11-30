import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  readJson,
  unauthorized,
} from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { deleteUser, listUsers, updateUserRole } from "@/lib/users";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") return null;
  return user;
}

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return unauthorized();
  return json({ users: await listUsers() });
}

export async function PATCH(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const admin = await requireAdmin();
  if (!admin) return unauthorized();
  const body = await readJson<{ id?: string; role?: string }>(req);
  if (!body?.id) return badRequest("A user id is required");
  if (body.role !== "admin" && body.role !== "user") return badRequest("Invalid role");
  if (body.id === admin.id && body.role !== "admin") {
    return badRequest("You cannot demote your own account");
  }
  await updateUserRole(body.id, body.role);
  return json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const admin = await requireAdmin();
  if (!admin) return unauthorized();
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return badRequest("A user id is required");
  if (id === admin.id) return badRequest("You cannot delete your own account");
  try {
    await deleteUser(id);
    return json({ ok: true });
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : "Could not delete user");
  }
}
